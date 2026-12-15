/** Де Mac зараз, зі стану воркера: MAC роутера, назва Wi-Fi і що macOS каже про дорожнечу. */
export class ObserveNetworkDto {
  routerMac!: string | null;
  ssid!: string | null;
  osCostly!: boolean | null;
}
