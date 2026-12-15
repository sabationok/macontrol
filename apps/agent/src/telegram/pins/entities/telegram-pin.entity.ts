import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, StateDateColumn, UpdateDateColumn } from '@my-nestjs-kit/sqlite';

/**
 * Закріплене ботом повідомлення: одне на вид (`kind`, унікальний індекс з міграції `2026-12-10-020-telegram-pins`).
 * `text` — що надіслано востаннє, щоб після рестарту не редагувати те саме; `pinnedAt` — коли закріпили.
 */
@Entity('telegram_pins')
export class TelegramPinEntity {
  @PrimaryGeneratedColumn() id!: number;
  /** Вид закріпленого: `webui.addresses`. */
  @Column({ type: 'text' }) kind!: string;
  @Column({ type: 'text' }) chatId!: string;
  @Column({ type: 'integer' }) messageId!: number;
  @Column({ type: 'text' }) text!: string;
  @StateDateColumn() pinnedAt!: string | null;
  @CreateDateColumn() createdAt!: string;
  @UpdateDateColumn() updatedAt!: string | null;
}
