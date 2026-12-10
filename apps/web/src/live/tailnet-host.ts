/** Web UI відкрито через `tailscale serve`: там кукі по https; на будь-якій іншій адресі — шифрований канал. */
export function isTailnetHost(): boolean {
  return typeof location !== 'undefined' && location.hostname.endsWith('.ts.net');
}
