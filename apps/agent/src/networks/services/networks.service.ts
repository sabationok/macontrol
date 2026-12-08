import { Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';
import type { CreateNetworkDto } from '../dto/create-network.dto';
import type { ObserveNetworkDto } from '../dto/observe-network.dto';
import type { UpdateNetworkDto } from '../dto/update-network.dto';
import type { NetworkEntity } from '../entities/network.entity';
import { maskRouterMac } from '../constants/networks';
import { NetworksRepository } from '../repositories/networks.repository';

/** «Востаннє тут» пишемо не частіше: стан воркера приходить кожні кілька секунд. */
const SEEN_WRITE_MS = 60_000;

/**
 * Реєстр мереж. Воркер каже лише, де Mac зараз (MAC роутера, назва Wi-Fi, що macOS думає про дорожнечу); сервіс
 * знаходить або створює мережу, і рішення — дорога вона чи ні — бере з її позначок, а не з назви Wi-Fi.
 */
@Injectable()
export class NetworksService {
  /** Мережа зʼявилась або власник її змінив: сторінки міняють структуру. */
  readonly changed$ = new Subject<void>();
  /** Mac перейшов в іншу мережу, змінилась назва Wi-Fi чи думка macOS: лише живі значення. */
  readonly currentChanged$ = new Subject<void>();

  private _current: NetworkEntity | null = null;
  private _ssid: string | null = null;
  private _osCostly: boolean | null = null;

  constructor(private readonly _networks: NetworksRepository) {}

  /** Спершу та, де Mac зараз, далі — за останнім візитом. */
  list(): NetworkEntity[] {
    return this._networks.findMany({}, { order: { lastSeenAt: 'DESC', id: 'ASC' } });
  }

  findOne(id: number): NetworkEntity | null {
    return this._networks.findOne({ id }) ?? null;
  }

  get current(): NetworkEntity | null {
    return this._current;
  }

  get ssid(): string | null {
    return this._ssid;
  }

  get osCostly(): boolean | null {
    return this._osCostly;
  }

  /** Дорога мережа зараз: позначка власника, потім вид (хотспот — дорога), потім macOS. null — невідомо. */
  get costly(): boolean | null {
    return this.costlyOf(this._current);
  }

  costlyOf(network: NetworkEntity | null): boolean | null {
    if (network?.costly === 'yes') return true;
    if (network?.costly === 'no') return false;
    if (network?.kind === 'hotspot') return true;
    return network && network.id !== this._current?.id ? null : this._osCostly;
  }

  /** Mac зараз у довіреній мережі: довіра за MAC роутера, назва Wi-Fi її не дає. Роутера не знаємо — не довірена. */
  get isCurrentTrusted(): boolean {
    return !!this._current?.trustedAt;
  }

  trusted(): NetworkEntity[] {
    return this.list().filter((network) => network.trustedAt);
  }

  setTrusted(id: number, trusted: boolean) {
    this.update(id, { trustedAt: trusted ? new Date().toISOString() : null });
  }

  /** Назва для людей: від власника, інакше остання назва Wi-Fi, інакше MAC роутера. */
  titleOf(network: NetworkEntity): string {
    return network.name ?? network.ssids.at(-1) ?? `Мережа ${maskRouterMac(network.routerMac)}`;
  }

  observe(dto: ObserveNetworkDto) {
    const now = new Date().toISOString();
    let structure = false;
    let network: NetworkEntity | null = null;
    if (dto.routerMac) {
      network = this._networks.findOne({ routerMac: dto.routerMac }) ?? null;
      if (!network) {
        const create: CreateNetworkDto = {
          routerMac: dto.routerMac,
          name: null,
          kind: null,
          costly: 'auto',
          ssids: dto.ssid ? [dto.ssid] : [],
          firstSeenAt: now,
          lastSeenAt: now,
          trustedAt: null,
        };
        network = this._networks.create(create);
        structure = true;
      } else {
        const newSsid = !!dto.ssid && !network.ssids.includes(dto.ssid);
        const arrived = network.id !== this._current?.id;
        if (newSsid || arrived || Date.parse(network.lastSeenAt) < Date.now() - SEEN_WRITE_MS) {
          const ssids = newSsid ? [...network.ssids, dto.ssid as string] : network.ssids;
          this._networks.update({ id: network.id }, { ssids, lastSeenAt: now });
          network = { ...network, ssids, lastSeenAt: now };
          structure = newSsid;
        }
      }
    }
    const moved = network?.id !== this._current?.id || dto.ssid !== this._ssid || dto.osCostly !== this._osCostly;
    this._current = network;
    this._ssid = dto.ssid;
    this._osCostly = dto.osCostly;
    if (structure) this.changed$.next();
    if (moved || structure) this.currentChanged$.next();
  }

  update(id: number, dto: UpdateNetworkDto) {
    if (!this._networks.update({ id }, dto)) return;
    if (this._current?.id === id) this._current = this.findOne(id);
    this.changed$.next();
    this.currentChanged$.next();
  }
}
