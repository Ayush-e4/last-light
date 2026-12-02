/** The repo's file-length rule: no source file longer than this many lines. */
export const MAX_LINES = 300;

/** Files the rule applies to: code, styles and shaders. */
export const CHECKED = /\.(ts|tsx|mts|js|mjs|css|glsl|vert|frag)$/;

export interface LongFile {
  path: string;
  lines: number;
}

/** Counts lines the way an editor shows them: a final newline doesn't start a new line. */
export function countLines(text: string): number {
  if (text === '') return 0;
  const lines = text.split('\n').length;
  return text.endsWith('\n') ? lines - 1 : lines;
}

/** The checked files among [paths] that are longer than [max] lines, longest first. */
export function findLongFiles(
  paths: readonly string[],
  read: (path: string) => string,
  max = MAX_LINES,
): LongFile[] {
  return paths
    .filter((path) => CHECKED.test(path))
    .map((path) => ({ path, lines: countLines(read(path)) }))
    .filter((file) => file.lines > max)
    .sort((a, b) => b.lines - a.lines);
}
