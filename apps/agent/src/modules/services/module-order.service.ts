import { Injectable } from '@nestjs/common';
import { DEFAULT_MODULE_ORDER, MODULE_ORDER_STEP } from '../constants/module-order';
import { SaveModuleOrderDto } from '../dto/save-module-order.dto';
import { ModuleOrderRepository } from '../repositories/module-order.repository';

/**
 * Порядок модулів у бічному меню, спільний для Mac-аппки і вебу: таблиця `module_order` (id модуля + позиція).
 * Власник перетягує модулі в «Упорядкувати» (`set`); модуль без рядка отримує його на старті (`ensure`) на місці
 * зі `DEFAULT_MODULE_ORDER`, а не в кінці за порядком реєстрації.
 */
@Injectable()
export class ModuleOrderService {
  private _cache: string[] | null = null;

  constructor(private readonly _rows: ModuleOrderRepository) {}

  /** Id модулів за позицією. */
  get(): string[] {
    this._cache ??= this._rows.findMany({}, { order: { position: 'ASC' } }).map((row) => row.moduleId);
    return this._cache;
  }

  /** Нова послідовність: переданий порядок, далі вже збережені модулі, яких у ньому немає (у своєму порядку). */
  set(ids: string[]) {
    const unique = [...new Set(ids)];
    const rest = this.get().filter((id) => !unique.includes(id));
    const now = new Date().toISOString();
    [...unique, ...rest].forEach((moduleId, index) => {
      const dto: SaveModuleOrderDto = { moduleId, position: (index + 1) * MODULE_ORDER_STEP, updatedAt: now };
      this._rows.upsert(dto, { conflict: ['moduleId'], update: ['position', 'updatedAt'] });
    });
    this._cache = null;
  }

  /**
   * Стартова звірка: кожному зареєстрованому модулю без рядка дається місце за `DEFAULT_MODULE_ORDER`, одразу після
   * найближчого попередника зі списку, що вже має рядок (немає попередника — перед першим наступником). Не з
   * списку за замовчуванням — у кінець.
   */
  ensure(registered: string[]) {
    const order = [...this.get()];
    const missing = registered.filter((id) => !order.includes(id));
    if (!missing.length) return;
    const rank = (id: string) => {
      const index = DEFAULT_MODULE_ORDER.indexOf(id);
      return index === -1 ? Number.MAX_SAFE_INTEGER : index;
    };
    for (const id of [...missing].sort((a, b) => rank(a) - rank(b))) {
      const own = rank(id);
      let after = -1;
      order.forEach((other, index) => {
        if (rank(other) < own && rank(other) !== Number.MAX_SAFE_INTEGER) after = index;
      });
      if (own === Number.MAX_SAFE_INTEGER) order.push(id);
      else if (after !== -1) order.splice(after + 1, 0, id);
      else {
        const next = order.findIndex((other) => rank(other) > own);
        order.splice(next === -1 ? order.length : next, 0, id);
      }
    }
    this.set(order);
  }

  /** `items` у збереженому порядку; без рядка — після, у своєму порядку. */
  sort<T extends { id: string }>(items: T[]): T[] {
    const order = this.get();
    const rank = (id: string) => {
      const index = order.indexOf(id);
      return index === -1 ? order.length + items.findIndex((item) => item.id === id) : index;
    };
    return [...items].sort((a, b) => rank(a.id) - rank(b.id));
  }
}
