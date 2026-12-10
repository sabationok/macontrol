import { Injectable } from '@nestjs/common';
import type { KeepersPolicyDto } from '../dto/keepers-policy.dto';
import { keeperCounted, keeperOwn } from '../helpers/keeper-counted';
import { KeepersService } from '../keepers.service';
import type { Keeper } from '../types/keeper.types';
import { KeeperRulesService } from './keeper-rules.service';

/** Утримання macOS через правила Keepers: кого показувати як сторонніх і на кого MaControl зважає. */
@Injectable()
export class KeepersCountedService {
  constructor(
    private readonly _keepers: KeepersService,
    private readonly _rules: KeeperRulesService,
  ) {}

  /** Сторонні процеси з утримань, без наших власних. */
  others(): Keeper[] {
    return this._keepers.keepers().filter((keeper) => !keeperOwn(keeper.process));
  }

  /** Сторонні, на яких MaControl зважає: усі, крім заборонених. */
  counted(policy: KeepersPolicyDto): Keeper[] {
    return this.others().filter((keeper) => keeperCounted(this._rules.find(keeper.process), policy));
  }
}
