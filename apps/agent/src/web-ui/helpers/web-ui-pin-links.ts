import type { WebUiAddress } from '../types/web-ui-snapshot.types';

export function webUiPinLinks(addresses: WebUiAddress[]): { label: string; url: string }[] {
  return addresses.flatMap(({ label, url }) => url ? [{ label, url }] : []);
}
