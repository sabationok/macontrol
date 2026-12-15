/** Payload у межах `maxBytes`: що не влазить — голова JSON рядком і `truncated`. */
export function capPayload(value: unknown, maxBytes: number): { payload: unknown; size: number; truncated: boolean } {
  if (value === undefined) return { payload: null, size: 0, truncated: false };
  let text: string;
  try {
    text = JSON.stringify(value) ?? '';
  } catch {
    return { payload: '[unserializable]', size: 0, truncated: true };
  }
  const size = Buffer.byteLength(text);
  if (size <= maxBytes) return { payload: value, size, truncated: false };
  return { payload: Buffer.from(text).subarray(0, maxBytes).toString('utf8'), size, truncated: true };
}

/** Рядок JSON (рядок сокета, NDJSON) показуємо обʼєктом, щоб редагування бачило поля. */
export function parseJsonText(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const first = value.trimStart()[0];
  if (first !== '{' && first !== '[') return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}
