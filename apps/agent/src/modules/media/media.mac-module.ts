import { Injectable } from '@nestjs/common';
import type { UiPage } from '@macontrol/contracts';
import type { ModuleManifest, ModuleContext } from '../types/module-manifest';
import { mediaLive } from './helpers/media-live';
import { mediaStatus } from './helpers/media-status';
import { buildMediaPage } from './pages/media-page';

/** Модуль «Медіа»: гучність, вимкнення звуку і яскравість дисплея. Системні виклики робить Mac-аппка. */
@Injectable()
export class MediaMacModule implements ModuleManifest {
  readonly id = 'media';
  readonly title = 'Медіа';
  readonly icon = { symbol: 'speaker.wave.2.fill', tone: 'indigo' } as const;
  readonly permissions: ModuleManifest['permissions'] = [];
  readonly settings = [];

  status(ctx: ModuleContext) {
    return mediaStatus(ctx.mac);
  }

  pages(): UiPage[] {
    return [buildMediaPage()];
  }

  /** `media.live`: сирі гучність і «без звуку» (вузол береться за `media.live.volume` і ставить гучність). */
  live(ctx: ModuleContext): Record<string, unknown> {
    return { volume: ctx.mac?.volume ?? null, muted: ctx.mac?.muted ?? false };
  }

  /** `media.view`: іконка гучності й стан перемикача «Без звуку». */
  view(ctx: ModuleContext): Record<string, unknown> {
    return mediaLive(ctx.mac);
  }
}
