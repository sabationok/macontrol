import type { StoreUiPublishBody } from '@macontrol/contracts';

export type UiPageChange = [id: string, page: NonNullable<StoreUiPublishBody['pages']>[string]];
export type UiSyncPart = 'layout' | 'state' | 'alive';
