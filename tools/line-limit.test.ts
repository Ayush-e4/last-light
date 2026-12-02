import { describe, expect, it } from 'vitest';
import { countLines, findLongFiles } from './line-limit';

describe('countLines', () => {
  it('counts an empty file as no lines', () => {
    expect(countLines('')).toBe(0);
  });

  it('does not count the final newline as a line', () => {
    expect(countLines('a\nb\n')).toBe(2);
    expect(countLines('a\nb')).toBe(2);
  });
});

describe('findLongFiles', () => {
  const files: Record<string, string> = {
    'src/long.ts': 'x\n'.repeat(301),
    'src/limit.ts': 'x\n'.repeat(300),
    'src/shader.frag': 'x\n'.repeat(400),
    'docs/notes.md': 'x\n'.repeat(900),
  };
  const read = (path: string) => files[path] ?? '';

  it('reports code and shaders over the limit, longest first', () => {
    expect(findLongFiles(Object.keys(files), read)).toEqual([
      { path: 'src/shader.frag', lines: 400 },
      { path: 'src/long.ts', lines: 301 },
    ]);
  });

  it('allows a file exactly at the limit and ignores other file types', () => {
    const paths = ['src/limit.ts', 'docs/notes.md'];
    expect(findLongFiles(paths, read)).toEqual([]);
  });
});
