import { ResultsetWithCount } from '../interfaces/resultset-with-count';

export interface SearchResultDTO {
  id: string;
  title: string;
  summary?: string;
  match_title?: string;
  match_summary?: string;
  rank?: string;
  first_published_at?: string;
  unpublished_at?: string;
  last_updated_at?: string;
  archived_at?: string;
  // With match details: whether the result has the search's words, has a filter value with them, or was found by
  // meaning alone, and what it was found by
  found_by?: 'words' | 'filter' | 'meaning';
  matched_words?: MatchedWord[];
  filter_matches?: FilterMatch[];
  similar_words?: SimilarWord[];
}

// A word in the result, lower case, and the search word it is a form of, which may be the same word
export interface MatchedWord {
  word: string;
  searched: string;
}

// A filter value with all the search's words: the filter's name, its column, and the value's reference and text
export interface FilterMatch {
  dimension: string;
  column: string;
  reference: string;
  value: string;
}

// A word in the result's title or summary, as it is there, and the search word it is close in meaning to
export interface SimilarWord {
  word: string;
  similar_to: string;
}

// A smart search can also say what it did. When nothing matched what was typed and a spelling correction did, the
// results are for the correction: searched is what was searched for and corrected gives each word that was changed.
// confidence is related when no result has the search's words and all were found by meaning.
export interface SearchResultsDTO extends ResultsetWithCount<SearchResultDTO> {
  searched?: string;
  corrected?: Record<string, string>;
  confidence?: 'match' | 'related';
  // With match details: how many of count match the search's words or a filter value, and how many are on related
  // subjects. The matches come first.
  match_count?: number;
  related_count?: number;
}
