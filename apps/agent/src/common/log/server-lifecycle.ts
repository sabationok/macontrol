import type { LoggerService } from '@nestjs/common';

export function memoryMegabytes(bytes: number): string {
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

export function logServerLifecycle(logger: LoggerService): void {
  let ended = false;
  function logEnd(reason: string): void {
    if (ended) return;
    ended = true;
    const { rss, heapUsed } = process.memoryUsage();
    logger.log(`server ended: ${reason}, uptime ${process.uptime().toFixed(1)} s, rss ${memoryMegabytes(rss)}, heap ${memoryMegabytes(heapUsed)}`);
  }

  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    // Nest runs its shutdown hooks, removes its listeners and sends the signal again.
    process.once(signal, () => {
      logEnd(signal);
      // Restore native signal termination if the signal arrived before Nest installed its hooks.
      if (process.listenerCount(signal) === 0) process.kill(process.pid, signal);
    });
  }

  function crash(reason: string, error: unknown): never {
    logger.error(error instanceof Error ? error.stack ?? error.message : error);
    logEnd(reason);
    process.exit(1);
  }

  process.on('uncaughtException', (error, origin) => crash(origin, error));
  process.on('unhandledRejection', (error) => crash('unhandledRejection', error));
  process.on('exit', (code) => logEnd(`exit code ${code}`));
}
