import type { StoreUiPublishBody, StoreUiRevs } from '@macontrol/contracts';
import type { Observable } from 'rxjs';

export interface UiPublishState {
  status: 'off' | 'publishing' | 'ok' | 'error';
  at: string | null;
  error: string | null;
}

export interface UiPublisher {
  readonly state: UiPublishState;
  readonly changed$: Observable<void>;
  publish(body: StoreUiPublishBody): Promise<StoreUiRevs>;
  revs(): Promise<StoreUiRevs>;
  dropAlive(): Promise<void>;
  reportError(error: string | null): void;
}
