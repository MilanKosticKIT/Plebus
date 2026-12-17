// HTTP byte ranges for media files: Safari (iPhone, iPad, Mac) only plays <audio> when the server
// answers `Range: bytes=…` with 206 Partial Content.

/** The byte range a `Range` header asks for, inclusive; `invalid` for 416; undefined for the whole file. */
export function parseRange(header: string | undefined, size: number): { start: number; end: number } | 'invalid' | undefined {
  if (!header) return undefined;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  // Several ranges or other units: serve the whole file, which is allowed.
  if (!match) return undefined;
  const [, from, to] = match;
  if (from === '' && to === '') return 'invalid';
  let start: number;
  let end: number;
  if (from === '') {
    // The last n bytes.
    const suffix = Number(to);
    if (suffix === 0) return 'invalid';
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(from);
    end = to === '' ? size - 1 : Math.min(Number(to), size - 1);
  }
  if (start >= size || start > end) return 'invalid';
  return { start, end };
}
