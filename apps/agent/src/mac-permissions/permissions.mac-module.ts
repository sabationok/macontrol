import { Inject, Injectable } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import type { GrantState, MacPermission, PermissionGrant, PermissionsState, SudoersState, UiPage } from '@macontrol/contracts';
import { AGENT_CONFIG, AgentConfig } from '../config/agent-config';
import { ModulesService } from '../modules/modules.service';
import type { ModuleManifest, ModuleContext } from '../modules/types/module-manifest';
import { PERMISSIONS_MODULE } from './constants/permissions';
import { MacPermissionsService } from './mac-permissions.service';
import { buildPermissionsPage, moduleGrants, permissionsView } from './pages/permissions-page';

/** Модуль «Дозволи»: сторінка з системними дозволами (лише стан) і перемикачами для кожного модуля. */
@Injectable()
export class PermissionsMacModule implements ModuleManifest {
  readonly id = PERMISSIONS_MODULE;
  readonly title = 'Дозволи';
  readonly description = 'Що macOS дозволила серверу і що з цього лишено кожному модулю.';
  readonly icon = { symbol: 'lock.fill', tone: 'accent' } as const;
  readonly permissions: ModuleManifest['permissions'] = [];
  readonly settings: ModuleManifest['settings'] = [];

  constructor(
    @Inject(AGENT_CONFIG) private readonly _config: AgentConfig,
    private readonly _permissions: MacPermissionsService,
    private readonly _moduleRef: ModuleRef,
  ) {}

  /** Зі старим транспортом (сервер — підпроцес аппки) дозволами володіє аппка. */
  disabled(): string | null {
    return this._config.standalone ? null : 'Працює лише коли сервер запущений сам';
  }

  pages(): UiPage[] {
    return [buildPermissionsPage(this._modules())];
  }

  /** `permissions.view.*`: стан і дії дозволів, перемикачі модулів; «Відкликати» сіре, поки Awake тримає сон. */
  view(ctx: ModuleContext): Record<string, unknown> {
    return permissionsView(this._permissions.snapshot(), this._permissions.privacyAccess(), ctx.mac?.active ?? false);
  }

  grants(): Pick<PermissionsState, 'system' | 'modules'> {
    return {
      system: this._systemGrants(),
      modules: this.disabled() ? {} : moduleGrants(this._permissions.snapshot(), this._modules()),
    };
  }

  /** Один список грантів: macOS (`via: 'privacy'`) і правила sudoers (`via: 'sudoers'`). */
  private _systemGrants(): PermissionsState['system'] {
    const granted = this._permissions.snapshot().granted;
    const access = this._permissions.privacyAccess();
    const privacy = (value: string | undefined): PermissionGrant<GrantState, 'privacy'> => ({ state: (value as GrantState | undefined) ?? 'notDetermined', via: 'privacy' });
    const sudoers = (permission: MacPermission): PermissionGrant<SudoersState, 'sudoers'> => ({ state: granted.includes(permission) ? 'granted' : 'missing', via: 'sudoers' });
    return { location: privacy(access?.location), bluetooth: privacy(access?.bluetooth), sleepControl: sudoers('sleepControl'), thermalRead: sudoers('thermalRead') };
  }
  /** ModulesService сам отримує цей модуль у списку, тож беремо його при потребі, а не в конструкторі. */
  private _modules(): ModuleManifest[] {
    return this._moduleRef.get(ModulesService, { strict: false }).list();
  }
}
