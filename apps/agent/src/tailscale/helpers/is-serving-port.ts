import { parseCliJson } from './run-tailscale';

interface ServeJson {
  Web?: Record<string, { Handlers?: Record<string, { Proxy?: string }> }>;
}

/** Хто тримає корінь https:443 у `tailscale serve`: ціль проксі (`http://127.0.0.1:47802`) або null, якщо корінь вільний. */
export function rootProxyTarget(text: string): string | null {
  // Без жодної serve-конфігурації CLI пише текст, а не JSON: корінь вільний.
  if (!text.trim() || /no serve config/i.test(text)) return null;
  const serve = parseCliJson<ServeJson>(text);
  const root = Object.entries(serve.Web ?? {}).find(([host, web]) => host.endsWith(':443') && web.Handlers?.['/']);
  return root ? (root[1].Handlers?.['/']?.Proxy ?? '').replace(/\/$/, '') : null;
}

/** Ціль кореня https:443 — http-порт агента. */
export function isAgentTarget(target: string | null, port: number): boolean {
  if (!target) return false;
  return new Set([`http://127.0.0.1:${port}`, `http://localhost:${port}`, `127.0.0.1:${port}`, `localhost:${port}`]).has(target);
}

/** `tailscale serve status --json`: чи веде https:443 (корінь) на http-порт агента. */
export function isServingPort(text: string, port: number): boolean {
  return isAgentTarget(rootProxyTarget(text), port);
}
