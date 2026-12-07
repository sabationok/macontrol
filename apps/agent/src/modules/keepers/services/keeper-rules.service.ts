import { Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';
import type { KeeperRuleIdDto } from '../dto/keeper-rule-id.dto';
import type { SaveKeeperRuleDto } from '../dto/save-keeper-rule.dto';
import type { SetKeeperRuleDto } from '../dto/set-keeper-rule.dto';
import type { KeeperRuleEntity } from '../entities/keeper-rule.entity';
import { keeperAppKey } from '../helpers/keeper-app-key';
import { KeeperRulesRepository } from '../repositories/keeper-rules.repository';

/** Правила програм Keepers: сторінка «Правила» і «З дозволом» на «Програмах». */
@Injectable()
export class KeeperRulesService {
  /** Правило додали, змінили чи прибрали: сторінки Keepers міняють структуру. */
  readonly changed$ = new Subject<void>();

  constructor(private readonly _rules: KeeperRulesRepository) {}

  list(): KeeperRuleEntity[] {
    return this._rules.findMany({}, { order: { title: 'ASC' } });
  }

  /** Живі `allow`: програми з дозволом. */
  allowed(): KeeperRuleEntity[] {
    return this._rules.findMany({ rule: 'allow' }, { order: { title: 'ASC' } });
  }

  find(app: string): KeeperRuleEntity | null {
    return this._rules.findOne({ app: keeperAppKey(app) });
  }

  findById(dto: KeeperRuleIdDto): KeeperRuleEntity | null {
    return this._rules.findOne({ id: dto.id });
  }

  /** Нове правило або нове значення правила тієї ж програми. */
  save(dto: SaveKeeperRuleDto): KeeperRuleEntity {
    const app = keeperAppKey(dto.app);
    const existing = this._rules.findOne({ app });
    if (existing) {
      this._rules.update({ id: existing.id }, { title: dto.title, rule: dto.rule, maxHoldMinutes: dto.maxHoldMinutes, origin: dto.origin });
    } else {
      this._rules.create({ ...dto, app });
    }
    this.changed$.next();
    return this._rules.findOne({ app }) as KeeperRuleEntity;
  }

  set(dto: SetKeeperRuleDto) {
    const existing = this._rules.findOne({ id: dto.id });
    if (!existing || existing.rule === dto.rule) return;
    this._rules.update({ id: dto.id }, { rule: dto.rule });
    this.changed$.next();
  }

  /** Прибрати правило: далі програма йде за налаштуваннями «Нові програми». */
  remove(dto: KeeperRuleIdDto): KeeperRuleEntity | null {
    const existing = this._rules.findOne({ id: dto.id });
    if (!existing) return null;
    this._rules.delete({ id: dto.id });
    this.changed$.next();
    return existing;
  }
}
