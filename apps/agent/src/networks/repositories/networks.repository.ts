import { EntityRepository, SqliteRepository } from '@nest-kit/sqlite';
import { NetworkEntity } from '../entities/network.entity';
import { FindManyNetworksQuery } from '../query/find-many-networks.query';
import { FindOneNetworkQuery } from '../query/find-one-network.query';

@EntityRepository(NetworkEntity)
export class NetworksRepository extends SqliteRepository<NetworkEntity, FindOneNetworkQuery, FindManyNetworksQuery> {}
