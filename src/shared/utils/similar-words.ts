import { SimilarWord } from '../dtos/search-result';

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// A pattern that finds each similar word as a whole word, in any case. Split on it, the similar words are at the odd
// places. Undefined when there are no words to find.
export const similarWordsPattern = (similar: SimilarWord[] | undefined): RegExp | undefined => {
  const words = [...new Set((similar ?? []).map((s) => s.word))].filter((w) => w.length > 0);
  if (words.length === 0) return undefined;
  return new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])(${words.map(escapeRegExp).join('|')})(?![\\p{L}\\p{M}\\p{N}])`, 'giu');
};

export const SIMILAR_WORD_CLASS = 'search-similar-word';
