/** Last meaningful FFmpeg line, e.g. "Invalid data found when processing input". */
export function lastLogLine(log: string): string {
  const lines = log
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return lines[lines.length - 1] ?? '';
}
