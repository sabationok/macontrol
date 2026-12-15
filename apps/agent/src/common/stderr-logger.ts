import { ConsoleLogger } from '@nestjs/common';
import { stripVTControlCharacters } from 'node:util';
import { FileLogSink } from './log/file-log-sink';
import { secretRedactor } from './log/secret-redactor';

/** stdout зайнятий протоколом з Mac-аппкою, тому логи Nest ідуть у stderr. */
export class StderrLogger extends ConsoleLogger {
  constructor(context: string, private readonly sink: FileLogSink) {
    super(context, { colors: false });
  }

  protected printMessages(...args: Parameters<ConsoleLogger['printMessages']>): void {
    const [messages, context = '', level = 'log'] = args;
    for (const message of messages) {
      this.write(this.formatMessage(
        level, message, this.formatPid(process.pid), level.toUpperCase().padStart(7),
        this.formatContext(context), this.updateAndGetTimestampDiff(),
      ));
    }
  }

  protected printStackTrace(stack: string): void {
    if (stack) this.write(`${stack}\n`);
  }

  private write(text: string): void {
    const line = secretRedactor.redact(stripVTControlCharacters(text));
    this.sink.append(line);
    process.stderr.write(line);
  }
}
