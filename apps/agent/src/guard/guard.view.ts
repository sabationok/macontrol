import { Injectable } from '@nestjs/common';
import type { UiPage } from '@macontrol/contracts';
import { UiModuleView } from '../modules/declarations';
import { GUARD_SETTING_DEFINITIONS } from './constants/guard-settings';
import { GuardSettings, GuardUiModule } from './guard.decorators';

/** «Guard»: the worker guard's own settings; no pages yet. */
// TODO(cleanup): the settings sit on the view, no guard service owns them (`GuardSeenEventsService` is a journal table); move them when one does.
@GuardUiModule({
  title: 'Guard',
  icon: { symbol: 'shield', tone: 'orange' },
  description: 'Охорона змін macOS у воркері: таймаут без звістки від сервера.',
})
@GuardSettings(GUARD_SETTING_DEFINITIONS)
@Injectable()
export class GuardView extends UiModuleView {
  override pages(): UiPage[] {
    return [];
  }
}
