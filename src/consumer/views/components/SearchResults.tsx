import React from 'react';
import { clsx } from 'clsx';

import { useLocals } from '../../../shared/views/context/Locals';
import { statusToColour } from '../../../shared/utils/status-to-colour';
import { dateFormat } from '../../../shared/utils/date-format';
import { DatasetStatus } from '../../../shared/enums/dataset-status';
import T from '../../../shared/views/components/T';
import { SearchResultDTO, SimilarWord } from '../../../shared/dtos/search-result';

const NOT_IN_A_WORD = '(?<![\\p{L}\\p{M}\\p{N}])';
const NOT_IN_A_WORD_AFTER = '(?![\\p{L}\\p{M}\\p{N}])';
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Marks each of the similar words in text, as a whole word and in any case, with a style other than the highlight
// given to the search's own words
const markSimilarWords = (text: string, similar: SimilarWord[]): React.ReactNode => {
  const words = [...new Set(similar.map((s) => s.word))].filter((w) => w.length > 0);
  if (words.length === 0) return text;
  const pattern = new RegExp(`${NOT_IN_A_WORD}(${words.map(escapeRegExp).join('|')})${NOT_IN_A_WORD_AFTER}`, 'giu');
  return text.split(pattern).map((part, i) =>
    i % 2 === 1 ? (
      <span className="search-similar-word" key={i}>
        {part}
      </span>
    ) : (
      part
    )
  );
};

// Why the result was found, from what the backend says, or nothing if it doesn't say
function Reason({ dataset }: { dataset: SearchResultDTO }) {
  const list = (items: React.ReactNode[]) =>
    items.map((item, i) => (
      <React.Fragment key={i}>
        {i > 0 && ', '}
        {item}
      </React.Fragment>
    ));

  let reason: React.ReactNode = null;

  if (dataset.found_by === 'words' && dataset.matched_words?.length) {
    reason = (
      <>
        <T>consumer.search.reason.contains</T>{' '}
        {list(
          dataset.matched_words.map((m) =>
            m.word === m.searched ? (
              <T key={m.word} word={m.word} raw={true}>
                consumer.search.reason.word
              </T>
            ) : (
              <T key={m.word} word={m.word} searched={m.searched} raw={true}>
                consumer.search.reason.word_form
              </T>
            )
          )
        )}
      </>
    );
  } else if (dataset.found_by === 'filter' && dataset.filter_matches?.length) {
    reason = list(
      dataset.filter_matches.map((f) => (
        <T key={`${f.column}:${f.reference}`} value={f.value} dimension={f.dimension} raw={true}>
          consumer.search.reason.filter
        </T>
      ))
    );
  } else if (dataset.found_by === 'meaning' && dataset.similar_words?.length) {
    reason = (
      <>
        <T>consumer.search.reason.similar</T>{' '}
        {list(
          dataset.similar_words.map((s) => (
            <T key={s.word} word={s.word} similar_to={s.similar_to} raw={true}>
              consumer.search.reason.similar_word
            </T>
          ))
        )}
      </>
    );
  } else if (dataset.found_by === 'meaning') {
    reason = <T>consumer.search.reason.related</T>;
  }

  if (!reason) return null;
  return <p className="govuk-body-s search-reason govuk-!-margin-bottom-1">{reason}</p>;
}

interface SearchResultsProps {
  results: SearchResultDTO[];
}

export default function SearchResults({ results }: SearchResultsProps) {
  const { buildUrl, i18n } = useLocals();

  const renderTitle = (dataset: SearchResultDTO) => {
    if (dataset.match_title && dataset.match_title.includes('<mark>')) {
      return <span dangerouslySetInnerHTML={{ __html: dataset.match_title }} />;
    }
    return markSimilarWords(dataset.title, dataset.similar_words ?? []);
  };

  const renderSummary = (dataset: SearchResultDTO) => {
    if (dataset.match_summary && dataset.match_summary.includes('<mark>')) {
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
