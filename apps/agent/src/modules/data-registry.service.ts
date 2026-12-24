import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { UiDataReply, UiScope } from '@macontrol/contracts';
import { API_ERROR_CODES, AppException } from '../common/app-exception';
import { DataQueryDto } from './dto/data-query.dto';
import { isVisibleInScope } from './helpers/is-visible-in-scope';
import { contentRev } from './helpers/normalize-page';
import { MODULE_MANIFESTS, type ModuleManifest } from './types/module-manifest';
import type { ModuleDataSource } from './types/module-data';

/**
 * Реєстр джерел даних: збирає `ModuleManifest.data` з маніфестів (модуль себе не реєструє). Id джерела — `<module>.<name>`.
 * Значення рахує `build` модуля; `rev` — хеш JSON значення, тож те саме значення дає той самий ETag.
 */
@Injectable()
export class DataRegistryService {
  private readonly _sources = new Map<string, ModuleDataSource>();

  constructor(@Inject(MODULE_MANIFESTS) modules: ModuleManifest[]) {
    for (const module of modules) {
      for (const source of module.data ?? []) this._sources.set(`${module.id}.${source.name}`, source);
    }
  }

  /** Джерело є і видиме для цього scope. */
  has(source: string, scope: UiScope): boolean {
    const found = this._sources.get(source);
    return !!found && isVisibleInScope(found, scope);
  }

  /** Значення джерела за запитом клієнта; невідоме або чуже для scope джерело — 404 (не видаємо, що воно є). */
  async read(source: string, scope: UiScope, query: DataQueryDto): Promise<UiDataReply> {
    const found = this._sources.get(source);
    if (!found || !isVisibleInScope(found, scope)) {
      throw new AppException(API_ERROR_CODES.dataNotFound, `Unknown data source ${source.slice(0, 80)}`, HttpStatus.NOT_FOUND);
    }
    const value = (await found.build(query.values)) ?? null;
    return { source, rev: contentRev(value), value };
  }
}
