import type { ServerWebInfo } from '@macontrol/contracts';

/** Версія збірки вебу з її паспорта. */
export type WebBuildPassport = Pick<ServerWebInfo, 'version' | 'buildNumber' | 'commit'>;

const EMPTY: WebBuildPassport = { version: null, buildNumber: null, commit: null };

const text = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);

/**
 * Паспорт збірки Web UI (`build-info.json`, пише `pnpm gen:dev-build` у вебі): версія, номер збірки, коміт. Що не
 * так — null-и, без помилки: стара збірка паспорта не має.
 */
export function parseWebBuildPassport(json: unknown): WebBuildPassport {
  if (!json || typeof json !== 'object') return EMPTY;
  const raw = json as { version?: unknown; buildNumber?: unknown; git?: { commit?: unknown } };
  return { version: text(raw.version), buildNumber: text(raw.buildNumber), commit: text(raw.git?.commit) };
}

/** «1.3.0 (519) · c69b71b»; без версії — null. */
export function webBuildLabel(passport: WebBuildPassport | null): string | null {
  if (!passport?.version) return null;
  return `${passport.version}${passport.buildNumber ? ` (${passport.buildNumber})` : ''}${passport.commit ? ` · ${passport.commit}` : ''}`;
}
