import React from 'react';
import qs from 'qs';

import Layout from './components/Layout';
import SearchResults from './components/SearchResults';
import Pagination from '../../shared/views/components/Pagination';
import T from '../../shared/views/components/T';
import { SearchMode } from '../../shared/enums/search-mode';
import { PAGE_NUMBER_CAP } from '../../shared/utils/pagination';
import { useLocals } from '../../shared/views/context/Locals';

function NoResults() {
  return (
    <div>
      <p className="govuk-body">
        <strong>
          <T>consumer.search.no_results.try_1</T>
        </strong>
      </p>
      <ul className="govuk-list govuk-list--bullet">
        <li>
          <T>consumer.search.no_results.try_2</T>
        </li>
        <li>
          <T>consumer.search.no_results.try_3</T>
        </li>
      </ul>
    </div>
  );
}

function ResultCount({ total }) {
  return (
    <p className="govuk-heading-m search-result-count">
      <T total={total} count={total} raw={true}>
        consumer.search.result_count
      </T>
    </p>
  );
}

// A count split between results that match the search and those on related subjects. When the related results start
// on a later page that can be opened by number, their part of the count links to that page.
function SplitCount({ matchCount, relatedCount, currentPage, pageSize, totalPages }) {
  const { buildUrl, url, i18n } = useLocals();
  const relatedPage = Math.floor(matchCount / pageSize) + 1;
  const related = <T count={relatedCount}>consumer.search.split.related</T>;
  let relatedPart = related;
  if (relatedPage > (currentPage || 1) && relatedPage <= Math.min(totalPages || 1, PAGE_NUMBER_CAP)) {
    const [baseUrl, query] = url.split('?');
    const href = buildUrl(baseUrl, i18n.language, { ...qs.parse(query), page_number: relatedPage });
    relatedPart = (
      <a className="govuk-link" href={href}>
        {related}
      </a>
    );
  }
  return (
    <p className="govuk-body search-split-count">
      <T count={matchCount}>consumer.search.split.matches</T> <T>consumer.search.split.and</T> {relatedPart}.
    </p>
  );
}

function CorrectedNotice({ keywords, searched }) {
  const { buildUrl, i18n } = useLocals();
  return (
    <div className="search-notice">
      <p className="govuk-body govuk-!-margin-bottom-1">
        <T searched={searched} raw={true}>
          consumer.search.notice.showing_results_for
        </T>
      </p>
      <p className="govuk-body">
        <a className="govuk-link" href={buildUrl('/search', i18n.language, { keywords, exact: 'true' })}>
          <T keywords={keywords} raw={true}>
            consumer.search.notice.search_instead
          </T>
        </a>
      </p>
    </div>
  );
}

// The phrase of a search that is all one phrase in quotes, without its quotes. Smart search keeps a phrase in straight
// or curly quotes, and the other searches only one in straight quotes.
const QUOTES = /["“”]/;
const exactPhrase = (keywords, mode) => {
  const match = /^\s*(["“”])(.+)(["“”])\s*$/.exec(keywords || '');
  if (!match || QUOTES.test(match[2])) return undefined;
  if (mode !== SearchMode.Smart && (match[1] !== '"' || match[3] !== '"')) return undefined;
  return match[2].trim() || undefined;
};

function ExactPhraseNotice({ phrase }) {
  return (
    <p className="govuk-body search-notice">
      <T phrase={phrase} raw={true}>
        consumer.search.notice.exact_phrase
      </T>
    </p>
  );
}

function RelatedHeading({ keywords }) {
  return (
    <p className="govuk-heading-m search-related">
      <T keywords={keywords} raw={true}>
        consumer.search.notice.related
      </T>
    </p>
  );
}

export default function Search(props) {
  const title = props.t('consumer.search.heading');
  const { keywords } = props;
  const phrase = exactPhrase(keywords, props.mode);
  const matchCount = props.match_count || 0;
  const relatedCount = props.related_count || 0;
  const related = props.confidence === 'related' && matchCount === 0;

  return (
    <Layout {...props} noPad={true} title={title}>
      <div className="govuk-grid-row">
        <div className="govuk-grid-column-two-thirds">
          <h1 className="govuk-label-wrapper govuk-!-margin-top-6">
            <label className="govuk-label govuk-heading-l govuk-!-margin-bottom-3" htmlFor="search-input">
              {title}
            </label>
          </h1>

          <form method="get" className="govuk-!-margin-bottom-2 search-form">
            <input
              className="govuk-input"
              id="search-input"
              name="keywords"
              type="search"
              defaultValue={keywords}
              aria-describedby="search-hint"
            />
            <button type="submit" className="govuk-button govuk-button-small" data-module="govuk-button">
              {props.t('consumer.search.button')}
            </button>
          </form>
          <p id="search-hint" className="govuk-hint govuk-!-margin-bottom-6 search-hint">
            <T>consumer.search.hint</T>
          </p>

          {props.searched && <CorrectedNotice keywords={keywords} searched={props.searched} />}
          {props.results?.length > 0 && phrase && <ExactPhraseNotice phrase={phrase} />}
          {props.results?.length > 0 && related && <RelatedHeading keywords={keywords} />}
          {props.results && !related && <ResultCount total={props.count || 0} />}
          {props.results && !related && matchCount > 0 && relatedCount > 0 && (
            <SplitCount
              matchCount={matchCount}
              relatedCount={relatedCount}
              currentPage={props.current_page}
              pageSize={props.page_size}
              totalPages={props.total_pages}
            />
          )}
          {props.results?.length > 0 && <SearchResults results={props.results} />}
          {props.results?.length === 0 && <NoResults />}
        </div>
      </div>

      {props.total_pages > 1 && <Pagination {...props} />}
    </Layout>
  );
}
