import { SetMetadata } from '@nestjs/common';

export const PLAIN_ON_LAN = 'plainOnLan';
export type PlainOnLanKind = 'read' | 'hello';

export const PlainOnLan = (kind: PlainOnLanKind) => SetMetadata(PLAIN_ON_LAN, kind);
