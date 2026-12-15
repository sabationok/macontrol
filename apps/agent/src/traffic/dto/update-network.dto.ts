import type { NetworkEntity } from '../entities/network.entity';

/** Що власник міняє в мережі: назву, вид, вартість. */
export class UpdateNetworkDto implements Partial<Pick<NetworkEntity, 'name' | 'kind' | 'cost'>> {
  name?: string | null;
  kind?: NetworkEntity['kind'];
  cost?: NetworkEntity['cost'];
}
