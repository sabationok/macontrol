import type { NetworkEntity } from '../entities/network.entity';

export class CreateNetworkDto implements Omit<NetworkEntity, 'id'> {
  routerMac!: string;
  name!: string | null;
  kind!: NetworkEntity['kind'];
  costly!: NetworkEntity['costly'];
  ssids!: string[];
  firstSeenAt!: string;
  lastSeenAt!: string;
  trustedAt!: string | null;
}
