import type { Observable } from 'rxjs';
import type { SessionStateOf, SettingValue, UiNode, UiPage, UiPropsBind } from '@macontrol/contracts';
import type { ModuleContext, ModuleDictionaries, ModulePagesContext } from '../types/module-manifest';
import type { UiModuleStats } from '../types/ui-module-stats';

/**
 * The UI part of a module: its methods build the module's pages, live values and dictionaries. One provider per module,
 * decorated with `@UiModule`. Same signatures the `ModuleManifest` page builders have.
 */
export abstract class UiModuleView {
  stats?: UiModuleStats;
  disabledBind?: UiPropsBind;
  liveChanged$?: Observable<void>;

  layout?(ctx: ModulePagesContext): UiPage[];
  /** @deprecated TODO(cleanup): removed when the last module moves to layout (spec Крок 6). */
  pages?(ctx: ModuleContext): UiPage[] | Promise<UiPage[]>;
  live?(ctx: ModuleContext): Record<string, unknown>;
  view?(ctx: ModuleContext): Record<string, unknown>;
  dicts?(ctx: ModuleContext): ModuleDictionaries;
  botState?(): Record<string, unknown>;
  getSession?(ctx: ModuleContext): SessionStateOf<object> | null | undefined;
  dockMenu?(ctx: ModuleContext): UiNode[];
  disabled?(ctx: ModuleContext): string | null;
  rejectSetting?(key: string, value: SettingValue, ctx: ModuleContext): string | null;
  onSettingChanged?(key: string, value: SettingValue, ctx: ModuleContext): void | Promise<void>;
}

/** Methods the reader copies from a view onto the module object. */
export const UI_VIEW_METHODS = ['layout', 'pages', 'live', 'view', 'dicts', 'botState', 'getSession', 'dockMenu', 'disabled', 'rejectSetting', 'onSettingChanged'] as const;
/** Plain members the reader copies from a view onto the module object. */
export const UI_VIEW_FIELDS = ['stats', 'disabledBind', 'liveChanged$'] as const;
