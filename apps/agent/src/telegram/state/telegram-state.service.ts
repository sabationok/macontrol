import { Injectable } from '@nestjs/common';
import { BehaviorSubject } from 'rxjs';
import type { TelegramRunState } from '../types/telegram-run-state.types';

/**
 * Стан polling-у Telegram без залежностей: пише TelegramBotService, читає модуль Telegram у MaControl.
 * Окремо від сервісу бота, щоб реєстр модулів не залежав від Telegraf.
 */
@Injectable()
export class TelegramStateService {
  readonly state$ = new BehaviorSubject<TelegramRunState>({ running: false, since: null, username: null });

  get state(): TelegramRunState {
    return this.state$.value;
  }

  setRunning(running: boolean, username: string | null = null) {
    const current = this.state;
    if (current.running === running && current.username === username) return;
    const since = current.running === running ? current.since : new Date().toISOString();
    this.state$.next({ running, since, username });
  }
}
