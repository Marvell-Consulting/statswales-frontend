import { http, HttpResponse } from 'msw';
import request from 'supertest';
import { JSDOM } from 'jsdom';

import app from '../src/consumer/app';
import { config } from '../src/shared/config';
import { AppEnv } from '../src/shared/config/env.enum';
import en from '../src/shared/i18n/en.json';

import { mockBackend } from './mocks/backend';

// The page's text without its tags, as each part of a sentence may be in its own element
const visibleText = (html: string) => new JSDOM(html).window.document.body.textContent ?? '';

const dataset = { id: 'ds-1', title: 'Dental appointments', summary: 'Appointments at NHS dental practices' };

describe('Search', () => {
  let searches: URLSearchParams[] = [];
  let response: Record<string, unknown> = { data: [], count: 0 };
  const originalEnv = config.env;
  const originalSmartForEveryone = config.search.smartForEveryone;

  beforeAll(() => {
    mockBackend.listen({ onUnhandledRequest: 'bypass' });
  });

  beforeEach(() => {
    searches = [];
    response = { data: [], count: 0 };
    mockBackend.use(
      http.get(`${config.backend.url}/v2/search`, ({ request: req }) => {
        searches.push(new URL(req.url).searchParams);
        return HttpResponse.json(response);
      })
    );
  });

  afterEach(() => {
    mockBackend.resetHandlers();
    config.env = originalEnv;
    config.search.smartForEveryone = originalSmartForEveryone;
  });

  afterAll(() => mockBackend.close());

  describe('which search it asks the backend for', () => {
    // The backend stems English searches in fts mode, so "accidents" finds "accident". It searches Welsh without
    // stemming in either mode.
    test.each(['en-GB', 'cy-GB'])('asks for an fts search in %s when smart search is not on', async (lang) => {
      config.env = AppEnv.Staging;

      const res = await request(app).get(`/${lang}/search?keywords=road%20accidents`);

      expect(res.status).toBe(200);
      expect(searches).toHaveLength(1);
      expect(searches[0].get('mode')).toBe('fts');
      expect(searches[0].get('keywords')).toBe('road accidents');
      expect(searches[0].get('lang')).toBe(lang);
    });

    test('asks for a smart search when the smart-search feature is in the link', async () => {
      config.env = AppEnv.Staging;

      await request(app).get('/en-GB/search?keywords=teeth&feature=smart-search');

      expect(searches[0].get('mode')).toBe('smart');
    });

    test('asks for a smart search when the smart-search feature is in the cookie', async () => {
      config.env = AppEnv.Staging;

      await request(app).get('/en-GB/search?keywords=teeth').set('Cookie', 'features=smart-search');

      expect(searches[0].get('mode')).toBe('smart');
    });

    test('asks for a smart search for everyone when the setting is on', async () => {
      config.env = AppEnv.Staging;
      config.search.smartForEveryone = true;

      await request(app).get('/en-GB/search?keywords=teeth');

      expect(searches[0].get('mode')).toBe('smart');
    });

    test('asks for a smart search where feature flags are not checked', async () => {
      config.env = AppEnv.Ci;

      await request(app).get('/en-GB/search?keywords=teeth');

      expect(searches[0].get('mode')).toBe('smart');
    });

    test('asks for an fts search when the person asked to search exactly what they typed', async () => {
      config.env = AppEnv.Ci;

      await request(app).get('/en-GB/search?keywords=censis&exact=true');

      expect(searches[0].get('mode')).toBe('fts');
      expect(searches[0].get('keywords')).toBe('censis');
    });
  });

  describe('what the page says', () => {
    beforeEach(() => {
      config.env = AppEnv.Ci;
    });

    test('says when it searched for a corrected spelling, with a link to search exactly what was typed', async () => {
      response = { data: [dataset], count: 1, searched: 'census', corrected: { censis: 'census' } };

      const res = await request(app).get('/en-GB/search?keywords=censis');

      expect(res.text).toContain('Showing results for “census”');
      expect(res.text).toContain('href="/en-GB/search?keywords=censis&amp;exact=true"');
      expect(res.text).toContain('Search instead for “censis”');
      expect(res.text).toContain('Dental appointments');
    });

    test('says when the results are only possibly related, instead of the number of results', async () => {
      response = { data: [dataset], count: 1, confidence: 'related' };

      const res = await request(app).get('/en-GB/search?keywords=teeth');

      expect(res.text).toContain('No results for “teeth”. These datasets may be related:');
      expect(res.text).not.toContain('search-result-count');
      expect(res.text).toContain('Dental appointments');
    });

    test('only suggests other searches on a page of possibly related results with nothing on it', async () => {
      response = { data: [], count: 1, confidence: 'related' };

      const res = await request(app).get('/en-GB/search?keywords=teeth&page_number=2');

      expect(res.text).not.toContain('may be related');
      expect(res.text).toContain('double-checking your spelling');
    });

    test('shows the number of results and no notice when the results match the search', async () => {
      response = { data: [dataset], count: 1, confidence: 'match' };

      const res = await request(app).get('/en-GB/search?keywords=dental');

      expect(res.text).toContain('search-result-count');
      expect(res.text).not.toContain('may be related');
      expect(res.text).not.toContain('Showing results for');
    });

    test('shows the notices in Welsh on the Welsh site', async () => {
      response = { data: [dataset], count: 1, searched: 'cyfrifiad', corrected: { cyfrifad: 'cyfrifiad' } };

      const corrected = await request(app).get('/cy-GB/search?keywords=cyfrifad');

      expect(corrected.text).toContain('Yn dangos canlyniadau ar gyfer “cyfrifiad”');
      expect(corrected.text).toContain('Chwilio am “cyfrifad” yn lle hynny');

      response = { data: [dataset], count: 1, confidence: 'related' };

      const related = await request(app).get('/cy-GB/search?keywords=dannedd');

      expect(related.text).toContain(
        'Dim canlyniadau ar gyfer “dannedd”. Efallai bod y setiau data hyn yn berthnasol:'
      );
    });

    test('says that a search in quotes shows only the exact phrase, without doubling the quotes', async () => {
      response = { data: [dataset], count: 1, confidence: 'match' };

      const straight = await request(app).get(`/en-GB/search?keywords=${encodeURIComponent('"dental care"')}`);
      const curly = await request(app).get(`/en-GB/search?keywords=${encodeURIComponent('“dental care”')}`);

      for (const res of [straight, curly]) {
        expect(res.text).toContain('Only datasets containing the exact phrase “dental care” are shown.');
        expect(res.text).not.toContain('““');
      }
    });

    test('says nothing about an exact phrase when the search in quotes found nothing', async () => {
      response = { data: [], count: 0 };

      const res = await request(app).get(`/en-GB/search?keywords=${encodeURIComponent('"dental care"')}`);

      expect(res.text).not.toContain('exact phrase');
    });

    test('says nothing about an exact phrase for curly quotes when smart search is off, as only straight ones keep it', async () => {
      config.env = AppEnv.Staging;
      response = { data: [dataset], count: 1 };

      const curly = await request(app).get(`/en-GB/search?keywords=${encodeURIComponent('“dental care”')}`);
      const straight = await request(app).get(`/en-GB/search?keywords=${encodeURIComponent('"dental care"')}`);

      expect(curly.text).not.toContain('exact phrase');
      expect(straight.text).toContain('Only datasets containing the exact phrase “dental care” are shown.');
    });

    test('says nothing about an exact phrase when only part of the search is in quotes', async () => {
      response = { data: [dataset], count: 1, confidence: 'match' };

      const res = await request(app).get(`/en-GB/search?keywords=${encodeURIComponent('"dental care" wales')}`);

      expect(res.text).not.toContain('exact phrase');
    });

    test('says under the search box how to search for an exact phrase', async () => {
      const res = await request(app).get('/en-GB/search');

      expect(res.text).toContain('To find an exact word or phrase, put it in quotes, for example “dental care”.');
      expect(res.text).toContain('aria-describedby="search-hint"');
      expect(res.text).toContain('id="search-hint"');
    });

    test('splits the number of results between those that match and those similar in meaning', async () => {
      response = { data: [dataset], count: 5, confidence: 'match', match_count: 3, related_count: 2 };

      const res = await request(app).get('/en-GB/search?keywords=dental');

      expect(res.text).toContain('<strong>5</strong> results');
      expect(visibleText(res.text)).toContain('3 match your search words and 2 are similar in meaning.');
    });

    test('splits the number of results in Welsh on the Welsh site', async () => {
      response = { data: [dataset], count: 5, confidence: 'match', match_count: 3, related_count: 2 };

      const res = await request(app).get('/cy-GB/search?keywords=deintyddol');

      expect(visibleText(res.text)).toContain('Mae 3 yn cyfateb i eiriau eich chwiliad ac mae 2 yn debyg o ran ystyr.');
    });

    test('uses the singular for 1 result of each kind', async () => {
      response = { data: [dataset], count: 2, confidence: 'match', match_count: 1, related_count: 1 };

      const res = await request(app).get('/en-GB/search?keywords=dental');

      expect(res.text).toContain('1 matches your search words');
      expect(res.text).toContain('1 is similar in meaning');
    });

    test('says "0 results" when nothing is found', async () => {
      response = { data: [], count: 0 };

      const res = await request(app).get('/en-GB/search?keywords=zzzz');

      expect(res.text).toContain('<strong>0</strong> results<');
      expect(res.text).not.toContain('consumer.search.result_count');
    });

    test('does not split the number of results when none are similar in meaning', async () => {
      response = { data: [dataset], count: 3, confidence: 'match', match_count: 3, related_count: 0 };

      const res = await request(app).get('/en-GB/search?keywords=dental');

      expect(res.text).toContain('<strong>3</strong> results');
      expect(res.text).not.toContain('match your search words');
    });

    test('links to the page where the related results start when it is a later page', async () => {
      response = { data: [dataset], count: 35, confidence: 'match', match_count: 25, related_count: 10 };

      const res = await request(app).get('/en-GB/search?keywords=dental&feature=smart-search');

      expect(res.text).toMatch(
        /<a class="govuk-link" href="\/en-GB\/search\?keywords=dental&amp;feature=smart-search&amp;page_number=2">(<span>)?10 are similar in meaning/
      );
    });

    test('links to the page after the matches when they fill their last page exactly', async () => {
      // 20 results a page, so 20 matches fill page 1 and the related results start on page 2
      response = { data: [dataset], count: 30, confidence: 'match', match_count: 20, related_count: 10 };

      const res = await request(app).get('/en-GB/search?keywords=dental');

      expect(res.text).toMatch(
        /<a class="govuk-link" href="\/en-GB\/search\?keywords=dental&amp;page_number=2">(<span>)?10 are similar in meaning/
      );
    });

    test('does not link to related results that start past the last page that can be opened by number', async () => {
      response = { data: [dataset], count: 2210, confidence: 'match', match_count: 2200, related_count: 10 };

      const res = await request(app).get('/en-GB/search?keywords=dental');

      expect(res.text).toContain('10 are similar in meaning');
      expect(res.text).not.toContain('page_number=111');
    });

    test('does not link to related results that start on the page shown', async () => {
      response = { data: [dataset], count: 35, confidence: 'match', match_count: 25, related_count: 10 };

      const res = await request(app).get('/en-GB/search?keywords=dental&page_number=2');

      expect(res.text).toContain('10 are similar in meaning');
      expect(res.text).not.toContain('page_number=2">');
    });

    test('shows the number of results, not "No results", when only filter values match', async () => {
      const filtered = {
        ...dataset,
        found_by: 'filter',
        filter_matches: [{ dimension: 'Condition', column: 'condition', reference: 'AST', value: 'Asthma' }]
      };
      response = { data: [filtered], count: 1, confidence: 'match', match_count: 1, related_count: 0 };

      const res = await request(app).get('/en-GB/search?keywords=asthma');

      expect(res.text).toContain('<strong>1</strong> result<');
      expect(res.text).not.toContain('No results');
      expect(res.text).not.toContain('may be related');
    });

    test('shows the split count, not the related heading, when any result matches', async () => {
      response = { data: [dataset], count: 3, confidence: 'related', match_count: 1, related_count: 2 };

      const res = await request(app).get('/en-GB/search?keywords=asthma');

      expect(res.text).not.toContain('may be related');
      expect(visibleText(res.text)).toContain('1 matches your search words and 2 are similar in meaning.');
    });

    describe('why each result was found', () => {
      const search = async (result: Record<string, unknown>, lang = 'en-GB') => {
        response = { data: [{ ...dataset, ...result }], count: 1, confidence: 'match', match_count: 1 };
        return (await request(app).get(`/${lang}/search?keywords=dental%20appointments`)).text;
      };

      test('gives the words it contains, and the search word each is a form of', async () => {
        const text = await search({
          found_by: 'words',
          matched_words: [
            { word: 'dental', searched: 'dental' },
            { word: 'appointment', searched: 'appointments' }
          ]
        });

        expect(visibleText(text)).toContain('Contains “dental”, “appointment” (a form of “appointments”)');
      });

      test('gives the filter value it has', async () => {
        const text = await search({
          found_by: 'filter',
          filter_matches: [{ dimension: 'Condition', column: 'condition', reference: 'AST', value: 'Asthma' }]
        });

        expect(text).toContain('Has “Asthma” in its Condition filter');
      });

      test('gives the words it contains and the filter value it has, each on its own line, when it has both', async () => {
        const text = await search({
          found_by: 'words',
          matched_words: [{ word: 'cardiff', searched: 'cardiff' }],
          filter_matches: [{ dimension: 'Area', column: 'area', reference: 'W06000015', value: 'Cardiff' }]
        });

        expect(text.match(/class="[^"]*search-reason[^"]*"/g)).toHaveLength(2);
        expect(visibleText(text)).toContain('Contains “cardiff”');
        expect(visibleText(text)).toContain('Has “Cardiff” in its Area filter');
      });

      test('gives only the words it contains when it has no filter value', async () => {
        const text = await search({
          found_by: 'words',
          matched_words: [{ word: 'dental', searched: 'dental' }],
          filter_matches: []
        });

        expect(text.match(/class="[^"]*search-reason[^"]*"/g)).toHaveLength(1);
        expect(visibleText(text)).toContain('Contains “dental”');
      });

      test('gives the similar words it has, and marks them in its title and summary', async () => {
        const text = await search({
          title: 'Dental practices',
          summary: 'Checks at dental practices',
          found_by: 'meaning',
          similar_words: [{ word: 'Dental', similar_to: 'teeth' }]
        });

        expect(visibleText(text)).toContain('Similar words: “Dental” (like “teeth”)');
        expect(text).toContain('<span class="search-similar-word">Dental</span> practices');
        expect(text).toContain('Checks at <span class="search-similar-word">dental</span> practices');
      });

      test('marks similar words in a title that also has highlighted search words', async () => {
        const text = await search({
          title: 'Dental practices',
          match_title: '<mark>Dental</mark> practices',
          found_by: 'meaning',
          similar_words: [{ word: 'practices', similar_to: 'clinics' }]
        });

        expect(text).toContain('<mark>Dental</mark> <span class="search-similar-word">practices</span>');
      });

      test('says its title or summary is similar in meaning when it has no similar words', async () => {
        const text = await search({ found_by: 'meaning', similar_words: [] });

        expect(text).toContain('Its title or summary is similar in meaning to your search');
      });

      test('gives no reason when the backend does not say how it was found', async () => {
        const text = await search({});

        expect(text).not.toContain('search-reason');
      });

      test('shows the words and values as text, not as HTML', async () => {
        const text = await search({
          found_by: 'filter',
          filter_matches: [{ dimension: '<i>Type</i>', column: 'type', reference: 'X', value: '<b>x</b>' }]
        });

        expect(text).toContain('Has “&lt;b&gt;x&lt;');
        expect(text).toContain('in its &lt;i&gt;Type&lt;');
        expect(text).not.toContain('<b>x</b>');
      });

      test('gives the reasons in Welsh on the Welsh site', async () => {
        const text = await search(
          { found_by: 'words', matched_words: [{ word: 'apwyntiad', searched: 'apwyntiadau' }] },
          'cy-GB'
        );

        expect(visibleText(text)).toContain('Yn cynnwys “apwyntiad” (ffurf ar “apwyntiadau”)');
      });
    });

    describe('on the Welsh site', () => {
      const welshDataset = { id: 'ds-cy', title: 'Apwyntiadau deintyddol', summary: 'Apwyntiadau mewn practisau' };

      const welsh = async (keywords: string, body: Record<string, unknown>, query = '') => {
        response = body;
        const res = await request(app).get(`/cy-GB/search?keywords=${encodeURIComponent(keywords)}${query}`);
        expect(res.status).toBe(200);
        return res.text;
      };

      // Every piece of English text that the search page's notices, counts and reasons can show, without its
      // placeholders and tags. A Welsh page that shows any of them has fallen back to English.
      const englishSearchText = (): string[] => {
        const search = en.consumer.search;
        const values = [
          search.hint,
          ...Object.values(search.notice),
          ...Object.values(search.reason),
          ...Object.entries(search.split)
            .filter(([key]) => key !== 'and')
            .map(([, value]) => value),
          search.result_count_one,
          search.result_count_other,
          search.result_count_truncated
        ];
        return values
          .flatMap((value) => visibleText(value).split(/\{\{[^}]*\}\}/))
          .map((part) => part.trim())
          .filter((part) => part.length >= 4);
      };

      test('says under the search box, in Welsh, how to search for an exact phrase', async () => {
        const text = await welsh('', { data: [], count: 0 });

        expect(text).toContain(
          'I ddod o hyd i union air neu ymadrodd, rhowch ef mewn dyfynodau, er enghraifft “gofal deintyddol”.'
        );
        expect(text).toContain('aria-describedby="search-hint"');
      });

      test('says in Welsh that a search in quotes shows only the exact phrase', async () => {
        const text = await welsh('"gofal deintyddol"', { data: [welshDataset], count: 1, confidence: 'match' });

        expect(text).toContain(
          'Dim ond setiau data sy’n cynnwys yr union ymadrodd “gofal deintyddol” sy’n cael eu dangos.'
        );
      });

      test.each([
        [1, 'canlyniad'],
        [2, 'canlyniadau'],
        [3, 'canlyniadau'],
        [6, 'canlyniadau'],
        [20, 'canlyniadau']
      ])('gives a count of %i as "%s" in Welsh', async (count, word) => {
        const text = await welsh('deintyddol', { data: [welshDataset], count, confidence: 'match' });

        expect(text).toContain(`<strong>${count}</strong> ${word}<`);
      });

      test('splits the number of results in Welsh for 1 of each kind', async () => {
        const text = await welsh('deintyddol', {
          data: [welshDataset],
          count: 2,
          confidence: 'match',
          match_count: 1,
          related_count: 1
        });

        expect(visibleText(text)).toContain('Mae 1 yn cyfateb i eiriau eich chwiliad ac mae 1 yn debyg o ran ystyr.');
      });

      test('links to the Welsh page where the related results start', async () => {
        const text = await welsh('deintyddol', {
          data: [welshDataset],
          count: 35,
          confidence: 'match',
          match_count: 25,
          related_count: 10
        });

        expect(text).toMatch(
          /<a class="govuk-link" href="\/cy-GB\/search\?keywords=deintyddol&amp;page_number=2">(<span>)?mae 10 yn debyg o ran ystyr/
        );
      });

      test('gives each kind of reason in Welsh', async () => {
        const text = visibleText(
          await welsh('dannedd', {
            data: [
              {
                ...welshDataset,
                id: 'words',
                found_by: 'words',
                matched_words: [{ word: 'dannedd', searched: 'dannedd' }]
              },
              {
                ...welshDataset,
                id: 'filter',
                found_by: 'filter',
                filter_matches: [{ dimension: 'Cyflwr', column: 'cyflwr', reference: 'AST', value: 'Asthma' }]
              },
              {
                ...welshDataset,
                id: 'similar',
                found_by: 'meaning',
                similar_words: [{ word: 'deintyddol', similar_to: 'dannedd' }]
              },
              { ...welshDataset, id: 'related', found_by: 'meaning', similar_words: [] }
            ],
            count: 4,
            confidence: 'match',
            match_count: 2,
            related_count: 2
          })
        );

        expect(text).toContain('Yn cynnwys “dannedd”');
        expect(text).toContain('Mae “Asthma” yn ei hidlydd Cyflwr');
        expect(text).toContain('Geiriau tebyg: “deintyddol” (fel “dannedd”)');
        expect(text).toContain('Mae ei theitl neu ei chrynodeb yn debyg o ran ystyr i’ch chwiliad');
      });

      test('gives both the words and the filter value in Welsh when a result has both', async () => {
        const text = visibleText(
          await welsh('caerdydd', {
            data: [
              {
                ...welshDataset,
                found_by: 'words',
                matched_words: [{ word: 'caerdydd', searched: 'caerdydd' }],
                filter_matches: [{ dimension: 'Ardal', column: 'ardal', reference: 'W06000015', value: 'Caerdydd' }]
              }
            ],
            count: 1,
            confidence: 'match',
            match_count: 1,
            related_count: 0
          })
        );

        expect(text).toContain('Yn cynnwys “caerdydd”');
        expect(text).toContain('Mae “Caerdydd” yn ei hidlydd Ardal');
      });

      test('shows none of the English search text on Welsh pages', async () => {
        const pages = [
          await welsh('cyfrifad', {
            data: [
              { ...welshDataset, found_by: 'words', matched_words: [{ word: 'cyfrifiad', searched: 'cyfrifiad' }] }
            ],
            count: 1,
            searched: 'cyfrifiad',
            corrected: { cyfrifad: 'cyfrifiad' }
          }),
          await welsh('dannedd', { data: [welshDataset], count: 1, confidence: 'related' }),
          await welsh('"gofal deintyddol"', { data: [welshDataset], count: 1, confidence: 'match' }),
          await welsh('dannedd', {
            data: [
              {
                ...welshDataset,
                id: 'filter',
                found_by: 'filter',
                filter_matches: [{ dimension: 'Cyflwr', column: 'cyflwr', reference: 'AST', value: 'Asthma' }]
              },
              {
                ...welshDataset,
                id: 'similar',
                found_by: 'meaning',
                similar_words: [{ word: 'deintyddol', similar_to: 'dannedd' }]
              },
              { ...welshDataset, id: 'related', found_by: 'meaning', similar_words: [] }
            ],
            count: 3,
            confidence: 'match',
            match_count: 1,
            related_count: 2
          })
        ].map(visibleText);

        const english = englishSearchText();
        expect(english.length).toBeGreaterThan(10);
        for (const page of pages) {
          for (const part of english) expect(page).not.toContain(part);
        }
      });
    });

    test('shows the search in a notice as text, not as HTML', async () => {
      response = { data: [dataset], count: 1, confidence: 'related' };

      const res = await request(app).get(`/en-GB/search?keywords=${encodeURIComponent('<b>pay</b> & grade')}`);

      expect(res.text).toContain('No results for “&lt;b&gt;pay&lt;');
      expect(res.text).toContain('&amp; grade”.');
      expect(res.text).not.toContain('<b>pay');
      expect(res.text).not.toContain('&amp;amp;');
    });
  });
});
