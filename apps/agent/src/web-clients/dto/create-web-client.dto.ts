import type { WebHostId } from '../types/web-host.types';

export class CreateWebClientDto {
  host!: WebHostId;
  label!: string;
  address!: string | null;
}
