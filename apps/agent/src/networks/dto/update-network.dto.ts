import type { NetworkEntity } from '../entities/network.entity';

/** Що власник міняє в мережі: назву, вид, «дорога», довіру. */
export class UpdateNetworkDto implements Partial<Pick<NetworkEntity, 'name' | 'kind' | 'costly' | 'trustedAt'>> {
  name?: string | null;
  kind?: NetworkEntity['kind'];
  costly?: NetworkEntity['costly'];
  trustedAt?: string | null;
}
