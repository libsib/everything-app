/** "1 page", "3 pages". */
export function pagesLabel(n: number, noun = 'page'): string {
  return `${n} ${noun}${n === 1 ? '' : 's'}`;
}
