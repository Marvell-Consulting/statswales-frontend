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
}

// A smart search can also say what it did. When nothing matched what was typed and a spelling correction did, the
// results are for the correction: searched is what was searched for and corrected gives each word that was changed.
// confidence is related when no result has the search's words and all were found by meaning.
export interface SearchResultsDTO extends ResultsetWithCount<SearchResultDTO> {
  searched?: string;
  corrected?: Record<string, string>;
  confidence?: 'match' | 'related';
}
