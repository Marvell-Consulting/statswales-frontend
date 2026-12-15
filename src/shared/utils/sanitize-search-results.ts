import { JSDOM } from 'jsdom';
import DOMPurify from 'dompurify';
import { SearchResultDTO } from '../dtos/search-result';
import { SIMILAR_WORD_CLASS, similarWordsPattern } from './similar-words';

export const sanitizeSearchResults = (results: SearchResultDTO[]): SearchResultDTO[] => {
  const { window } = new JSDOM(`<!DOCTYPE html>`);
  const domPurify = DOMPurify(window);
  const { document } = window;

  // Cleans highlighted text, then marks the similar words in its text, leaving the highlights as they are
  const clean = (html: string | undefined, pattern: RegExp | undefined): string | undefined => {
    if (!html) return undefined;
    const sanitized = domPurify.sanitize(html);
    if (!pattern) return sanitized;

    const container = document.createElement('div');
    container.innerHTML = sanitized;
    const walker = document.createTreeWalker(container, window.NodeFilter.SHOW_TEXT);
    const textNodes: Text[] = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode as Text);

    for (const node of textNodes) {
      const parts = (node.textContent ?? '').split(pattern);
      if (parts.length === 1) continue;
      const fragment = document.createDocumentFragment();
      parts.forEach((part, i) => {
        if (i % 2 === 1) {
          const span = document.createElement('span');
          span.className = SIMILAR_WORD_CLASS;
          span.textContent = part;
          fragment.append(span);
        } else if (part) {
          fragment.append(document.createTextNode(part));
        }
      });
      node.replaceWith(fragment);
    }
    return domPurify.sanitize(container.innerHTML);
  };

  return results.map((result) => {
    const pattern = similarWordsPattern(result.similar_words);
    return {
      ...result,
      match_title: clean(result.match_title, pattern),
      match_summary: clean(result.match_summary, pattern)
    };
  });
};
