/** Скільки байт може стояти в буфері запису живого каналу, поки клієнт не читає: більше — канал закривається. */
export const LIVE_MAX_BUFFERED_BYTES = 1024 * 1024;
/** Скільки мс сокет може стояти у backpressure (`write` дав false, `drain` не було): довше — канал закривається. */
export const LIVE_MAX_STALL_MS = 30_000;
