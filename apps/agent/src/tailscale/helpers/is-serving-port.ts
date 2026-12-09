import { parseCliJson } from './run-tailscale';

interface ServeJson {
  Web?: Record<string, { Handlers?: Record<string, { Proxy?: string }> }>;
}

/** Хто тримає корінь https-порту `httpsPort` у `tailscale serve`: ціль проксі (`http://127.0.0.1:47802`) або null, якщо корінь вільний. */
export function rootProxyTarget(text: string, httpsPort: number): string | null {
  // Без жодної serve-конфігурації CLI пише текст, а не JSON: корінь вільний.
  if (!text.trim() || /no serve config/i.test(text)) return null;
  const serve = parseCliJson<ServeJson>(text);
  const root = Object.entries(serve.Web ?? {}).find(([host, web]) => host.endsWith(`:${httpsPort}`) && web.Handlers?.['/']);
  return root ? (root[1].Handlers?.['/']?.Proxy ?? '').replace(/\/$/, '') : null;
}

/** Ціль кореня — http-порт агента. */
export function isAgentTarget(target: string | null, port: number): boolean {
  if (!target) return false;
  return new Set([`http://127.0.0.1:${port}`, `http://localhost:${port}`, `127.0.0.1:${port}`, `localhost:${port}`]).has(target);
}

/** `tailscale serve status --json`: чи веде корінь https-порту `httpsPort` на http-порт агента. */
export function isServingPort(text: string, port: number, httpsPort: number): boolean {
  return isAgentTarget(rootProxyTarget(text, httpsPort), port);
}
