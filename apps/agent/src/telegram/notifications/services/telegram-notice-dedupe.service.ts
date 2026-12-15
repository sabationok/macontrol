import { Injectable } from '@nestjs/common';
import { TelegramNoticeSentRepository } from '../repositories/telegram-notice-sent.repository';
import type { TelegramNoticeDedupeDto } from '../dto/telegram-notice-dedupe.dto';

/** Старші за це записи нікому не потрібні: найдовше вікно — години. */
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

/** Коли ключ сповіщення йшов востаннє (SQLite): один спільний захист від повторів для всіх джерел. */
@Injectable()
export class TelegramNoticeDedupeService {
  constructor(private readonly _sent: TelegramNoticeSentRepository) {}

  /** Ключ уже йшов у вікні: нове сповіщення зайве. Нічого не записує. */
  isRecent({ key, windowSec }: TelegramNoticeDedupeDto, now = Date.now()): boolean {
    const sentAt = this._sent.findOne({ key }, { select: ['sentAt'] })?.sentAt;
    return sentAt != null && now - Date.parse(sentAt) < windowSec * 1000;
  }

  /** Ключ у вікні — `false`; інакше запам'ятовує, що він іде зараз, і `true`. */
  take(dedupe: TelegramNoticeDedupeDto, now = Date.now()): boolean {
    if (this.isRecent(dedupe, now)) return false;
    this._sent.upsert({ key: dedupe.key, sentAt: new Date(now).toISOString() }, { conflict: ['key'], update: ['sentAt'] });
    this._sent.hardDelete({ sentBefore: new Date(now - KEEP_MS).toISOString() });
    return true;
  }
}
