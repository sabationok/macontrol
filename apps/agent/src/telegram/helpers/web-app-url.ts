/** Telegram приймає для Mini App лише HTTPS. */
export function webAppUrl(url?: string | null): string | null {
  return url && URL.parse(url)?.protocol === 'https:' ? url : null;
}
