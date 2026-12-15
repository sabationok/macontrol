import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from '@my-nestjs-kit/sqlite';

/**
 * Коли ключ сповіщення йшов востаннє (міграція `2026-12-10-025-telegram-notice-sent`): один рядок на ключ
 * (`dedupe.key`, унікальний індекс). Переживає рестарт, тому те саме попередження не повторюється після нього.
 */
@Index(['key'], { unique: true, name: 'telegram_notice_sent_key' })
@Entity('telegram_notice_sent')
export class TelegramNoticeSentEntity {
  @PrimaryGeneratedColumn() id!: number;
  @Column({ type: 'text' }) key!: string;
  @Column({ type: 'text' }) sentAt!: string;
  @CreateDateColumn() createdAt!: string;
}
