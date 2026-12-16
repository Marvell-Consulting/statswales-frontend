import React from 'react';
import { clsx } from 'clsx';

import { useLocals } from '../../../shared/views/context/Locals';
import { statusToColour } from '../../../shared/utils/status-to-colour';
import { dateFormat } from '../../../shared/utils/date-format';
import { DatasetStatus } from '../../../shared/enums/dataset-status';
import T from '../../../shared/views/components/T';
import { SearchResultDTO, SimilarWord } from '../../../shared/dtos/search-result';
import { SIMILAR_WORD_CLASS, similarWordsPattern } from '../../../shared/utils/similar-words';

// Marks each of the similar words in text, as a whole word and in any case, with a style other than the highlight
// given to the search's own words
const markSimilarWords = (text: string, similar: SimilarWord[]): React.ReactNode => {
  const pattern = similarWordsPattern(similar);
  if (!pattern) return text;
  return text.split(pattern).map((part, i) =>
    i % 2 === 1 ? (
      <span className={SIMILAR_WORD_CLASS} key={i}>
        {part}
      </span>
    ) : (
      part
    )
  );
};

// Why the result was found, from what the backend says, with a line for each reason, or nothing if it doesn't say.
// A result with the search's words can also have a filter value with them, so it gets a line for each.
function Reason({ dataset }: { dataset: SearchResultDTO }) {
  const list = (items: React.ReactNode[]) =>
    items.map((item, i) => (
      <React.Fragment key={i}>
        {i > 0 && ', '}
        {item}
      </React.Fragment>
    ));

  const reasons: React.ReactNode[] = [];

  if (dataset.found_by === 'words' && dataset.matched_words?.length) {
    reasons.push(
      <>
        <T>consumer.search.reason.contains</T>{' '}
        {list(
          dataset.matched_words.map((m) =>
            m.word === m.searched ? (
              <T key={`${m.word}:${m.searched}`} word={m.word} raw={true}>
                consumer.search.reason.word
              </T>
            ) : (
              <T key={`${m.word}:${m.searched}`} word={m.word} searched={m.searched} raw={true}>
                consumer.search.reason.word_form
              </T>
            )
          )
        )}
      </>
    );
  }

  if ((dataset.found_by === 'words' || dataset.found_by === 'filter') && dataset.filter_matches?.length) {
    reasons.push(
      list(
        dataset.filter_matches.map((f) => (
          <T key={`${f.column}:${f.reference}`} value={f.value} dimension={f.dimension} raw={true}>
            consumer.search.reason.filter
          </T>
        ))
      )
    );
  }

  if (dataset.found_by === 'meaning' && dataset.similar_words?.length) {
    reasons.push(
      <>
        <T>consumer.search.reason.similar</T>{' '}
        {list(
          dataset.similar_words.map((s) => (
            <T key={`${s.word}:${s.similar_to}`} word={s.word} similar_to={s.similar_to} raw={true}>
              consumer.search.reason.similar_word
            </T>
          ))
        )}
      </>
    );
  } else if (dataset.found_by === 'meaning') {
    reasons.push(<T>consumer.search.reason.related</T>);
  }

  return (
    <>
      {reasons.map((reason, i) => (
        <p className="govuk-body-s search-reason govuk-!-margin-bottom-1" key={i}>
          {reason}
        </p>
      ))}
    </>
  );
}

interface SearchResultsProps {
  results: SearchResultDTO[];
}

export default function SearchResults({ results }: SearchResultsProps) {
  const { buildUrl, i18n } = useLocals();

  const renderTitle = (dataset: SearchResultDTO) => {
    if (dataset.match_title?.includes('<mark>')) {
      return <span dangerouslySetInnerHTML={{ __html: dataset.match_title }} />;
    }
    return markSimilarWords(dataset.title, dataset.similar_words ?? []);
  };

  const renderSummary = (dataset: SearchResultDTO) => {
    if (dataset.match_summary?.includes('<mark>')) {
      return <span dangerouslySetInnerHTML={{ __html: dataset.match_summary }} />;
    }
    return markSimilarWords(dataset.summary ?? '', dataset.similar_words ?? []);
  };

  return (
    <ul className="govuk-list">
      {results.map((dataset) => (
        <li
          className="index-list__item search-result"
          key={dataset.id}
          data-rank={dataset.rank ? parseFloat(dataset.rank).toFixed(4) : 0}
        >
          <a
            className="govuk-heading-s govuk-!-margin-bottom-0 govuk-link inline"
            href={buildUrl(`/${dataset.id}/start`, i18n.language)}
          >
            {renderTitle(dataset)}
          </a>
          <div className="index-list__meta">
            <p className="govuk-!-margin-top-0">
              {dataset.archived_at && (
                <strong
                  className={clsx(
                    'govuk-tag',
                    'dataset-status ',
                    `govuk-tag--${statusToColour(DatasetStatus.Archived)}`,
                    'govuk-!-margin-right-2'
                  )}
                >
                  <T>consumer.topic_list.status.archived</T>
                </strong>
              )}
              {dataset.first_published_at && (
                <span className="govuk-body-s caption index-list__item__meta">
                  <T published={dateFormat(dataset.first_published_at, 'd MMMM yyyy', { locale: i18n.language })}>
                    consumer.topic_list.dataset.first_published
                  </T>
                </span>
              )}

              {dataset.last_updated_at && dataset.last_updated_at !== dataset.first_published_at && (
                <span className="govuk-body-s caption index-list__item__meta">
                  <T updated={dateFormat(dataset.last_updated_at, 'd MMMM yyyy', { locale: i18n.language })}>
                    consumer.topic_list.dataset.last_updated
                  </T>
                </span>
              )}
              {dataset.archived_at && (
                <span className="govuk-body-s caption index-list__item__meta">
                  <T archived={dateFormat(dataset.archived_at, 'd MMMM yyyy', { locale: i18n.language })}>
                    consumer.topic_list.dataset.archived
                  </T>
                </span>
              )}
            </p>
          </div>
          <Reason dataset={dataset} />
          {dataset.summary && <p className="govuk-body summary govuk-!-margin-bottom-6">{renderSummary(dataset)}</p>}
        </li>
      ))}
    </ul>
  );
}
