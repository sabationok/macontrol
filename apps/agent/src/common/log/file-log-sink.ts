import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';

const MAX_LOG_BYTES = 5 * 1024 * 1024;
const ARCHIVES = 3;

export class FileLogSink {
  private reportedFailure = false;

  constructor(private readonly directory: string) {}

  append(message: string): void {
    const line = stripVTControlCharacters(message);
    const path = this.path(0);
    try {
      mkdirSync(this.directory, { recursive: true, mode: 0o700 });
      const size = statSync(path, { throwIfNoEntry: false })?.size ?? 0;
      if (size > 0 && size + Buffer.byteLength(line) > MAX_LOG_BYTES) this.rotate();
      appendFileSync(path, line, { encoding: 'utf8', mode: 0o600 });
      this.reportedFailure = false;
    } catch {
      if (this.reportedFailure) return;
      this.reportedFailure = true;
      process.stderr.write('[agent] Could not write server.log\n');
    }
  }

  private path(index: number): string {
    return join(this.directory, index === 0 ? 'server.log' : `server.${index}.log`);
  }

  private rotate(): void {
    for (let index = ARCHIVES - 1; index >= 0; index--) {
      try {
        renameSync(this.path(index), this.path(index + 1));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    }
  }
}

export function createServerLogSink(directory: string | undefined, preview: boolean): FileLogSink {
  const root = directory ?? join(homedir(), 'Library', 'Logs', 'MaControl');
  return new FileLogSink(preview ? join(root, 'preview') : root);
}
