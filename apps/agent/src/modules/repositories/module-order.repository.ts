import { EntityRepository, SqliteRepository } from '@my-nestjs-kit/sqlite';
import { ModuleOrderEntity } from '../entities/module-order.entity';
import { FindManyModuleOrderQuery } from '../query/find-many-module-order.query';
import { FindOneModuleOrderQuery } from '../query/find-one-module-order.query';

@EntityRepository(ModuleOrderEntity)
export class ModuleOrderRepository extends SqliteRepository<ModuleOrderEntity, FindOneModuleOrderQuery, FindManyModuleOrderQuery> {}
