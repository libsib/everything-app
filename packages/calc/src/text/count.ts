import { graphemes, unicodeRegex } from './graphemes';

export type TextStats = {
  characters: number;
  charactersNoSpaces: number;
  words: number;
  sentences: number;
  paragraphs: number;
  lines: number;
  /** Seconds at ~200 words per minute. */
  readingSeconds: number;
  /** Seconds at ~130 words per minute. */
  speakingSeconds: number;
};

const READING_WPM = 200;
const SPEAKING_WPM = 130;

/** Han, kana: no spaces between words, so each character counts as a word. */
const CJK = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g;
/** A token is a word if it has at least one letter or digit. */
const WORDISH = unicodeRegex('[\\p{L}\\p{N}]', /[^\s!-/:-@[-`{-~]/);
/** Ends at . ! ? … followed by space/end (closing quotes allowed), or at CJK full stops. */
const SENTENCE_END = /[.!?\u2026]+["'\u201d\u2019)\]]*(?:\s+|$)|[\u3002\uff01\uff1f]+/;

export function countWords(text: string): number {
  let words = 0;
  for (const token of text.split(/\s+/)) {
    if (!token) continue;
    const cjk = token.match(CJK)?.length ?? 0;
    const rest = cjk ? token.replace(CJK, ' ') : token;
    words += cjk + rest.split(' ').filter((part) => WORDISH.test(part)).length;
  }
  return words;
}

function countSentences(text: string): number {
  return text.split(SENTENCE_END).filter((s) => WORDISH.test(s)).length;
}

export function textStats(text: string): TextStats {
  const clusters = graphemes(text);
  const words = countWords(text);
  return {
    characters: clusters.length,
    charactersNoSpaces: clusters.filter((c) => c.trim() !== '').length,
    words,
    sentences: countSentences(text),
    paragraphs: text.split(/\n\s*\n/).filter((p) => p.trim() !== '').length,
    lines: text ? text.split(/\r\n|\r|\n/).length : 0,
    readingSeconds: Math.round((words / READING_WPM) * 60),
    speakingSeconds: Math.round((words / SPEAKING_WPM) * 60),
  };
}

/** "0 sec", "45 sec", "3 min 20 sec", "2 hr 5 min". */
export function formatSpan(seconds: number): string {
  if (seconds < 60) return `${seconds} sec`;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h} hr ${m} min`;
  return s ? `${m} min ${s} sec` : `${m} min`;
}
