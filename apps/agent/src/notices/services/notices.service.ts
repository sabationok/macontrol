import { HttpStatus, Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';
import type { NoticesDismissed } from '@macontrol/contracts';
import { API_ERROR_CODES, AppException } from '../../common/app-exception';
import type { DismissNoticeDto } from '../dto/dismiss-notice.dto';
import { NoticeStatesRepository } from '../repositories/notice-states.repository';

/** ID одноразового сповіщення: сегменти через крапку, остання — з версією (`proximity.bluetooth@1`). */
const NOTICE_ID = /^[a-z][a-z0-9-]*(\.[a-z0-9-]+)*@\d+$/i;
const MAX_NOTICE_ID = 80;

/**
 * Одноразові сповіщення (`UiNotice.once`): хто що закрив, у SQLite. Стейт `notices.dismissed` збирається звідси;
 * layout сторінок від цього не залежить, сервер не додає і не прибирає вузли.
 */
@Injectable()
export class NoticesService {
  /** Закрили сповіщення: стейт перезбирається. */
  readonly changed$ = new Subject<void>();

  constructor(private readonly _states: NoticeStatesRepository) {}

  dismiss(dto: DismissNoticeDto) {
    if (dto.notice.length > MAX_NOTICE_ID || !NOTICE_ID.test(dto.notice)) {
      throw new AppException(API_ERROR_CODES.invalidCommand, 'Невідоме сповіщення', HttpStatus.BAD_REQUEST);
    }
    const now = new Date().toISOString();
    const existing = this._states.findOne({ notice: dto.notice });
    if (existing?.dismissedAt) return;
    if (existing) this._states.update({ id: existing.id }, { dismissedAt: now });
    else this._states.create({ notice: dto.notice, dismissedAt: now });
    this.changed$.next();
  }

  /** `notices.dismissed`: ID розкладено за крапками, листок — true. */
  state(): { dismissed: NoticesDismissed } {
    const dismissed: NoticesDismissed = {};
    for (const row of this._states.findMany({}, { order: { id: 'ASC' } })) {
      if (!row.dismissedAt) continue;
      const segments = row.notice.split('.');
      const leaf = segments.pop() as string;
      let node: NoticesDismissed | null = dismissed;
      for (const segment of segments) {
        const next: true | NoticesDismissed | undefined = node[segment];
        // ID, що є префіксом іншого, не буває (листок завжди з `@<версія>`); якщо раптом — рядок пропускаємо.
        if (next === true) {
          node = null;
          break;
        }
        node = node[segment] = next ?? {};
      }
      if (node) node[leaf] = true;
    }
    return { dismissed };
  }
}
