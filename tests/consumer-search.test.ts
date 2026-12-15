import { http, HttpResponse } from 'msw';
import request from 'supertest';

import app from '../src/consumer/app';
import { config } from '../src/shared/config';
import { AppEnv } from '../src/shared/config/env.enum';

import { mockBackend } from './mocks/backend';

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

      expect(res.text).toContain('No results for “censis”. We searched for “census” instead.');
      expect(res.text).toContain('href="/en-GB/search?keywords=censis&amp;exact=true"');
      expect(res.text).toContain('Search for “censis” exactly');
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
      expect(res.text).not.toContain('We searched for');
    });

    test('shows the notices in Welsh on the Welsh site', async () => {
      response = { data: [dataset], count: 1, searched: 'cyfrifiad', corrected: { cyfrifad: 'cyfrifiad' } };

      const corrected = await request(app).get('/cy-GB/search?keywords=cyfrifad');

      expect(corrected.text).toContain(
        'Dim canlyniadau ar gyfer “cyfrifad”. Fe wnaethom chwilio am “cyfrifiad” yn lle hynny.'
      );
      expect(corrected.text).toContain('Chwilio am “cyfrifad” yn union');

      response = { data: [dataset], count: 1, confidence: 'related' };

      const related = await request(app).get('/cy-GB/search?keywords=dannedd');

      expect(related.text).toContain(
        'Dim canlyniadau ar gyfer “dannedd”. Efallai bod y setiau data hyn yn berthnasol:'
      );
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
