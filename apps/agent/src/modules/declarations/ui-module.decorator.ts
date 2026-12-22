import { createCapabilityDecorator } from '@my-nestjs-kit/discovery';
import type { MacModule } from '../types/mac-module';

/** Menu entry and identity of a module: what the UI reader needs to list it. */
export interface UiModuleOptions {
  id: string;
  title: string;
  icon: MacModule['icon'];
  /** AppState branch when it differs from `id` (module `system` → branch `mac`). */
  stateKey?: string;
  /** Parent module under which the pages stand in the menu. */
  parent?: string;
  /** One or two sentences for the user: what the module does. */
  description?: string;
  navigation?: false;
  navigationSections?: MacModule['navigationSections'];
}

export const UI_MODULE = 'ui.module';

const declareUiModule = createCapabilityDecorator<UiModuleOptions>(UI_MODULE);

/** On an `UiModuleView` subclass: the module's menu entry. The module id is the discovery owner, a duplicate fails the start. */
export const UiModule = (options: UiModuleOptions): ClassDecorator => declareUiModule(options.id, options);
