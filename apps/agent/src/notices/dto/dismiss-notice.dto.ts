import type { NoticeStateEntity } from '../entities/notice-state.entity';

/** Закрити одноразове сповіщення: ID з `UiNotice.once`. */
export class DismissNoticeDto implements Pick<NoticeStateEntity, 'notice'> {
  notice!: string;
}
