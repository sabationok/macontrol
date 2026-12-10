import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';
import type { UiEvent } from '@macontrol/contracts';
import type { BotViaInfo } from '../../bot';
import { API_ERROR_CODES, AppException } from '../../common/app-exception';
import { AGENT_CONFIG, type AgentConfig } from '../../config/agent-config';
import type { ModuleSource } from '../../modules/types/module-source';
import { SettingsService } from '../../settings/settings.service';
import { COMMAND_GROUPS, DEFAULT_POLICIES, PREVIEW_DEFAULT_POLICIES, SECURITY_CHANNELS, SECURITY_MODULE } from '../constants/security';
import { channelOf } from '../helpers/channel-of';
import { commandGroupOf } from '../helpers/command-group-of';
import type { ChannelPolicy, ResolvedPolicy } from '../types/security.types';

/** Збережене «своє значення не задано»: вузол бере значення батька, навіть якщо в коробці мав власне. */
const INHERIT = 'inherit';

const CHANNELS = new Map(SECURITY_CHANNELS.map((channel) => [channel.id, channel]));

/**
 * Політика каналів: що з якого каналу дозволено. Значення вузла — своє (у settings як `security.<канал>:<група>`)
 * або успадковане від батьківського; корінь має значення завжди. Змінює її лише Mac (SecurityBot).
 */
@Injectable()
export class SecurityPolicyService {
  readonly changed$ = new Subject<void>();

  private readonly _defaults: typeof DEFAULT_POLICIES;

  constructor(
    private readonly _settings: SettingsService,
    @Inject(AGENT_CONFIG) config: AgentConfig,
  ) {
    this._defaults = config.stage === 'preview' ? PREVIEW_DEFAULT_POLICIES : DEFAULT_POLICIES;
  }

  /** Своє значення вузла; null — успадковує. */
  own(channel: string, group: string): ChannelPolicy | null {
    const stored = this._settings.get(SECURITY_MODULE, `${channel}:${group}`);
    if (stored === 'allow' || stored === 'deny') return stored;
    if (stored === INHERIT) return null;
    return this._defaults[channel]?.[group] ?? null;
  }

  resolve(channel: string, group: string): ResolvedPolicy {
    for (let node = CHANNELS.get(channel); node; node = node.parent ? CHANNELS.get(node.parent) : undefined) {
      const value = this.own(node.id, group);
      if (value) return { value, from: node.id };
    }
    // Корінь завжди має значення з коробки; сюди дійде лише невідомий канал.
    return { value: 'deny', from: channel };
  }

  /** Своє значення вузла або null — брати від батька. Кореню успадковувати нема від кого. */
  set(channel: string, group: string, value: ChannelPolicy | null) {
    const node = CHANNELS.get(channel);
    if (!node || !COMMAND_GROUPS.some((item) => item.id === group)) throw new Error(`Невідомий канал чи група: ${channel} / ${group}`);
    if (value === null && !node.parent) throw new Error('Корінь не може успадковувати');
    this._settings.set(SECURITY_MODULE, `${channel}:${group}`, value ?? INHERIT);
    this.changed$.next();
  }

  /** Кількість своїх значень вузла: показується в дереві. */
  ownCount(channel: string): number {
    return COMMAND_GROUPS.filter((group) => this.own(channel, group.id) !== null).length;
  }

  /** Перевірка перед виконанням: команда з групи, забороненої в цьому каналі, — 403 з назвою каналу. */
  assert(event: UiEvent, source: ModuleSource, via: BotViaInfo) {
    const channel = channelOf(source, via);
    const group = channel ? commandGroupOf(event) : null;
    if (!channel || !group) return;
    if (this.resolve(channel, group).value === 'allow') return;
    const label = COMMAND_GROUPS.find((item) => item.id === group)?.label ?? group;
    throw new AppException(
      API_ERROR_CODES.channelForbidden,
      `«${label}» заборонено з каналу «${CHANNELS.get(channel)?.label ?? channel}». Дозволити можна на Mac: Безпека.`,
      HttpStatus.FORBIDDEN,
    );
  }
}
