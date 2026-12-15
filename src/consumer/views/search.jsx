import React from 'react';

import Layout from './components/Layout';
import SearchResults from './components/SearchResults';
import Pagination from '../../shared/views/components/Pagination';
import T from '../../shared/views/components/T';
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
      <T total={total} raw={true}>
        consumer.search.result_count
      </T>
    </p>
  );
}

function CorrectedNotice({ keywords, searched }) {
  const { buildUrl, i18n } = useLocals();
  return (
    <div className="search-notice">
      <p className="govuk-body">
        <T keywords={keywords} searched={searched} raw={true}>
          consumer.search.notice.corrected
        </T>
      </p>
      <p className="govuk-body">
        <a className="govuk-link" href={buildUrl('/search', i18n.language, { keywords, exact: 'true' })}>
          <T keywords={keywords} raw={true}>
            consumer.search.notice.search_exactly
          </T>
        </a>
      </p>
    </div>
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

  return (
    <Layout {...props} noPad={true} title={title}>
      <div className="govuk-grid-row">
        <div className="govuk-grid-column-two-thirds">
          <h1 className="govuk-label-wrapper govuk-!-margin-top-6">
            <label className="govuk-label govuk-heading-l govuk-!-margin-bottom-3" htmlFor="search-input">
              {title}
            </label>
          </h1>

          <form method="get" className="govuk-!-margin-bottom-6 search-form">
            <input className="govuk-input" id="search-input" name="keywords" type="search" defaultValue={keywords} />
            <button type="submit" className="govuk-button govuk-button-small" data-module="govuk-button">
              {props.t('consumer.search.button')}
            </button>
          </form>

          {props.searched && <CorrectedNotice keywords={keywords} searched={props.searched} />}
          {props.results?.length > 0 && props.confidence === 'related' && <RelatedHeading keywords={keywords} />}
          {props.results && props.confidence !== 'related' && <ResultCount total={props.count || 0} />}
          {props.results?.length > 0 && <SearchResults results={props.results} />}
          {props.results?.length === 0 && <NoResults />}
        </div>
      </div>

      {props.total_pages > 1 && <Pagination {...props} />}
    </Layout>
  );
}
