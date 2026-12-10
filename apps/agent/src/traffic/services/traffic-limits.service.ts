import { Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';
import type { ResizeTrafficAppLimitDto } from '../dto/resize-traffic-app-limit.dto';
import { SaveTrafficAppLimitDto } from '../dto/save-traffic-app-limit.dto';
import type { TrafficAppLimitIdDto } from '../dto/traffic-app-limit-id.dto';
import type { TrafficAppLimitEntity } from '../entities/traffic-app-limit.entity';
import { TrafficAppLimitsRepository } from '../repositories/traffic-app-limits.repository';

/** Денні ліміти програм: список на сторінці «Ліміти». Що робити при перевищенні — не тут. */
@Injectable()
export class TrafficLimitsService {
  /** Ліміт додали, змінили чи зняли: сторінка «Ліміти» міняє структуру. */
  readonly changed$ = new Subject<void>();

  constructor(private readonly _limits: TrafficAppLimitsRepository) {}

  list(): TrafficAppLimitEntity[] {
    return this._limits.findMany({}, { order: { id: 'ASC' } });
  }

  /** Новий ліміт або новий розмір уже наявного. */
  save(dto: SaveTrafficAppLimitDto) {
    const existing = this._limits.findOne({ app: dto.app });
    if (existing) {
      if (existing.limitMb === dto.limitMb) return;
      this._limits.update({ id: existing.id }, { limitMb: dto.limitMb });
    } else {
      this._limits.create(dto);
    }
    this.changed$.next();
  }

  remove(dto: TrafficAppLimitIdDto) {
    if (this._limits.delete({ id: dto.id }) > 0) this.changed$.next();
  }

  /** Новий розмір ліміту за id рядка. */
  resize(dto: ResizeTrafficAppLimitDto) {
    const existing = this._limits.findOne({ id: dto.id });
    if (!existing || existing.limitMb === dto.limitMb) return;
    this._limits.update({ id: dto.id }, { limitMb: dto.limitMb });
    this.changed$.next();
  }
}
