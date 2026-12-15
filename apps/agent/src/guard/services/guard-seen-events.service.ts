import { Injectable } from '@nestjs/common';
import { GuardSeenEventsRepository } from '../repositories/guard-seen-events.repository';

/** Останні `limit` id оброблених подій охорони: воркер повторює непідтверджені, а сервер після рестарту їх не дублює. */
@Injectable()
export class GuardSeenEventsService {
  constructor(private readonly _seen: GuardSeenEventsRepository) {}

  has(eventId: string): boolean {
    return this._seen.exists({ eventId });
  }

  remember(eventId: string, limit: number) {
    if (this.has(eventId)) return;
    this._seen.create({ eventId });
    const extra = this._seen.count({}) - limit;
    if (extra <= 0) return;
    for (const row of this._seen.findMany({ pagination: { limit: extra } }, { order: { id: 'ASC' } })) this._seen.delete({ id: row.id });
  }
}
