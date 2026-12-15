import { Injectable, OnApplicationBootstrap, BeforeApplicationShutdown, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { pairwise, type Subscription } from 'rxjs';
import { RelayStateService } from '../../../relay/state/relay-state.service';
import type { RelayViewerSession } from '../../../relay/types/relay-status.types';
import { SettingsService } from '../../../settings/settings.service';
import { ModuleEventsService } from '../../../common/events/module-events.service';
import { ModuleNotifyEvent } from '../../../common/events/module-notify.event';
import { AGENT_RUN_SETTINGS } from '../constants/agent-run-settings';

/** Той самий пристрій: користувач Web UI і браузер. Новий квиток при перезавантаженні сторінки — не новий пристрій. */
const deviceKey = (viewer: RelayViewerSession) => `${viewer.sub}|${viewer.userAgent ?? ''}`;

/**
 * Сповіщення Агента: «агент запущено» лише коли попередній запуск не завершився чисто (збій, kill -9, вимкнене
 * живлення): звичайний перезапуск мовчить. Чисте завершення — позначка часу в налаштуваннях (`AGENT_RUN_SETTINGS`).
 * І «новий пристрій», коли підключився viewer, якого ще не було серед останніх сесій. Telegram тримає «запущено»,
 * поки не підніметься polling.
 */
@Injectable()
export class BotEventsListener implements OnModuleInit, OnApplicationBootstrap, BeforeApplicationShutdown, OnModuleDestroy {
  private _subscription: Subscription | null = null;

  constructor(
    private readonly _relay: RelayStateService,
    private readonly _events: ModuleEventsService,
    private readonly _settings: SettingsService,
  ) {}

  onModuleInit() {
    this._subscription = this._relay.state$.pipe(pairwise()).subscribe(([before, after]) => {
      if (after.viewers === before.viewers) return;
      const known = new Set(before.viewers.map(deviceKey));
      after.viewers
        .filter((viewer) => !known.has(deviceKey(viewer)) && !before.viewers.some((old) => old.viewerId === viewer.viewerId))
        .forEach((viewer) => this._notifyDevice(viewer));
    });
  }

  onApplicationBootstrap() {
    const { module, bootedAt, cleanShutdownAt } = AGENT_RUN_SETTINGS;
    const booted = this._settings.get(module, bootedAt);
    const clean = this._settings.get(module, cleanShutdownAt);
    // Перший запуск (запису ще немає) теж мовчить: нічого не обірвалось.
    const crashed = typeof booted === 'string' && booted !== '' && (typeof clean !== 'string' || clean < booted);
    this._settings.set(module, bootedAt, new Date().toISOString());
    if (crashed) this._events.notify(new ModuleNotifyEvent({ source: 'bot', type: 'started', title: '🟢 Агент запущено', body: 'Попередній запуск завершився не чисто.', fields: { pid: process.pid } }));
  }

  /** Чисте завершення (SIGTERM / SIGINT через shutdown hooks): наступний запуск не вважатиме це збоєм. */
  beforeApplicationShutdown() {
    this._settings.set(AGENT_RUN_SETTINGS.module, AGENT_RUN_SETTINGS.cleanShutdownAt, new Date().toISOString());
  }

  onModuleDestroy() {
    this._subscription?.unsubscribe();
  }

  private _notifyDevice(viewer: RelayViewerSession) {
    this._events.notify(new ModuleNotifyEvent({
      source: 'bot',
      type: 'device',
      title: '📱 Новий пристрій підключено',
      fields: { user: viewer.sub, origin: viewer.origin ?? '—', userAgent: viewer.userAgent ?? '—', via: viewer.proxy ?? 'напряму' },
    }));
  }
}
