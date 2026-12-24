import { Injectable } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import type { SettingValue, UiNode, UiPage } from '@macontrol/contracts';
import { SessionsService } from '../../sessions/sessions.service';
import { UiModuleView } from '../declarations';
import { sessionCardLive, sessionPlan } from '../helpers/session-card';
import { appSessionState, serverSessionState } from '../helpers/state-tree';
import { ModulesService } from '../modules.service';
import type { ModuleContext } from '../types/module-manifest';
import { AWAKE_ID, AwakeUiModule } from './awake.decorators';
import { awakeDockMenu } from './helpers/awake-dock-menu';
import { PowerSwitchTracker, powerNowLive } from './helpers/power-now';
import { buildAwakeHistoryPage } from './pages/history-page';
import { buildLogPage } from './pages/log-page';
import { buildSessionPage } from './pages/session-page';
import { buildSessionSettingsPage } from './pages/session-settings-page';
import { buildTrackingPage } from './pages/tracking-page';

/** Awake's pages, state and menu entry: a session (the Mac does not sleep), its settings, history and log. */
@AwakeUiModule({ title: 'Awake', icon: { symbol: 'cup.and.saucer.fill', tone: 'orange' } })
@Injectable()
export class AwakeView extends UiModuleView {
  private readonly _powerSwitch = new PowerSwitchTracker();

  constructor(
    private readonly _sessions: SessionsService,
    private readonly _moduleRef: ModuleRef,
  ) {
    super();
  }

  /**
   * `awake.session`: the server runs the session (through the registry; ModulesService is taken when needed, it
   * receives this module in its list), otherwise the old app, from the Mac state.
   */
  override getSession(ctx: ModuleContext) {
    const server = this._moduleRef.get(ModulesService, { strict: false }).serverSession(AWAKE_ID);
    if (server !== undefined) return server && serverSessionState(server, 'until');
    return ctx.mac?.active ? appSessionState(ctx.mac.startedAt ?? '', ctx.mac.until, 'until') : null;
  }

  override pages(ctx: ModuleContext): UiPage[] {
    return [
      buildSessionPage(ctx),
      buildSessionSettingsPage(ctx),
      buildTrackingPage(ctx, (kind, window) => this._sessions.chartPoints(kind, window)),
      buildAwakeHistoryPage(),
      buildLogPage(),
    ];
  }

  /** Session card (`awake.view.card` / `.plan`) and the line «Now: from mains · 84%» (`awake.view.powerNow`). */
  override view(ctx: ModuleContext): Record<string, unknown> {
    const plan = sessionPlan(ctx, () => ctx.sessionSetting<number>('duration') * 60);
    const since = ctx.mac ? this._powerSwitch.observe(ctx.mac.power, new Date()) : null;
    return {
      ...sessionCardLive(ctx.mac !== null, ctx.session() !== null || Boolean(ctx.mac?.active), plan, ctx.missingPermission('sleepControl')),
      ...powerNowLive(ctx.mac, since),
    };
  }

  override dockMenu(ctx: ModuleContext): UiNode[] {
    return awakeDockMenu(ctx);
  }

  override onSettingChanged(key: string, value: SettingValue, ctx: ModuleContext) {
    ctx.sendToMac({ action: 'setting', key: `awake.${key}`, value: value ?? undefined }, 'web');
  }
}
