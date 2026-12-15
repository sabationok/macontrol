import { EntityRepository, SqliteRepository } from '@my-nestjs-kit/sqlite';
import { TelegramPinEntity } from '../entities/telegram-pin.entity';
import { FindManyTelegramPinsQuery } from '../query/find-many-telegram-pins.query';
import { FindOneTelegramPinQuery } from '../query/find-one-telegram-pin.query';

@EntityRepository(TelegramPinEntity)
export class TelegramPinsRepository extends SqliteRepository<TelegramPinEntity, FindOneTelegramPinQuery, FindManyTelegramPinsQuery> {}
