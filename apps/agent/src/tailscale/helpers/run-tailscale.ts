import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { TAILSCALE_CLI_PATHS, TAILSCALE_CLI_TIMEOUT_MS } from '../constants/tailscale-settings';

/** Шлях до CLI Tailscale або null, якщо його немає. */
export function findTailscaleCli(): string | null {
  return TAILSCALE_CLI_PATHS.find((path) => existsSync(path)) ?? null;
}

/** Запускає CLI без shell (аргументи не інтерпретуються) і віддає stdout. */
export function runTailscale(cli: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(cli, args, { timeout: TAILSCALE_CLI_TIMEOUT_MS }, (error, stdout, stderr) => {
      if (error) reject(cliError((stderr || error.message).trim().split('\n')[0]));
      else resolve(stdout);
    });
  });
}

/** Відповіді CLI, коли сама програма Tailscale на Mac не запущена (GUI або демон). */
const NOT_RUNNING = [/GUI failed to start/i, /is not running/i, /failed to connect to local tailscaled/i];

/** Помилка для сторінки: знайомий стан — коротко українською, повний рядок CLI лишається в `cause` для журналу. */
function cliError(line: string): Error {
  if (NOT_RUNNING.some((re) => re.test(line))) return new Error('Tailscale не запущено на Mac', { cause: line });
  return new Error(line);
}

/**
 * Розбирає вивід `--json`. CLI може вийти з кодом 0 і відповісти звичайним текстом (стан, який він сам пояснює),
 * тому не довіряємо формату: не JSON → помилка з першим рядком відповіді, а не сирий `SyntaxError`.
 */
export function parseCliJson<T>(text: string): T {
  const trimmed = text.trim();
  if (!trimmed.startsWith('{')) {
    const line = trimmed.split('\n')[0] || 'порожньо';
    const known = cliError(line);
    throw known.cause ? known : new Error(`tailscale відповів текстом: ${line}`);
  }
  return JSON.parse(trimmed) as T;
}
