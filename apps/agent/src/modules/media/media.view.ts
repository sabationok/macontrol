import { Injectable } from '@nestjs/common';
import type { UiPage } from '@macontrol/contracts';
import { UiModuleView } from '../declarations';
import type { ModuleContext } from '../types/module-manifest';
import { MediaStatus, MediaUiModule } from './media.decorators';
import { mediaLive } from './helpers/media-live';
import { mediaStatus } from './helpers/media-status';
import { buildMediaPage } from './pages/media-page';

/** «Медіа»: гучність, вимкнення звуку і яскравість дисплея. Системні виклики робить Mac-аппка. */
@MediaUiModule({ title: 'Медіа', icon: { symbol: 'speaker.wave.2.fill', tone: 'indigo' } })
@Injectable()
export class MediaView extends UiModuleView {
  // TODO(cleanup): the status sits on the view, the module has no service of its own.
  @MediaStatus()
  status(ctx: ModuleContext) {
    return mediaStatus(ctx.mac);
  }

  override pages(): UiPage[] {
    return [buildMediaPage()];
  }

  /** `media.live`: сирі гучність і «без звуку» (вузол береться за `media.live.volume` і ставить гучність). */
  override live(ctx: ModuleContext): Record<string, unknown> {
    return { volume: ctx.mac?.volume ?? null, muted: ctx.mac?.muted ?? false };
  }

  /** `media.view`: іконка гучності й стан перемикача «Без звуку». */
  override view(ctx: ModuleContext): Record<string, unknown> {
    return mediaLive(ctx.mac);
  }
}
