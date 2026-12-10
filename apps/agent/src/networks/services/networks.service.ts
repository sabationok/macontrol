import { Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';
import type { CreateNetworkDto } from '../dto/create-network.dto';
import type { ObserveNetworkDto } from '../dto/observe-network.dto';
import type { UpdateNetworkDto } from '../dto/update-network.dto';
import type { NetworkEntity } from '../entities/network.entity';
import { isPaidCost, maskRouterMac, NETWORK_KIND_COST, type NetworkCostLevel } from '../constants/networks';
import { NetworksRepository } from '../repositories/networks.repository';

/** «Востаннє тут» пишемо не частіше: стан воркера приходить кожні кілька секунд. */
const SEEN_WRITE_MS = 60_000;

/**
 * Реєстр мереж. Воркер каже лише, де Mac зараз (MAC роутера, назва Wi-Fi, що macOS думає про дорожнечу); сервіс
 * знаходить або створює мережу, і вартість бере з її позначок (рівень власника, інакше за видом), не з macOS.
 */
@Injectable()
export class NetworksService {
  /**
   * Індекс і списки мереж: мережа зʼявилась, нова назва Wi-Fi, власна назва (назва сторінки в індексі роутів) або
   * довіра (список у «Web UI → Мережі»). Сторінка мережі від цього не міняється: її значення й доступні дії — у стейті
   * (`currentChanged$`).
   */
  readonly changed$ = new Subject<void>();
  /** Живі значення: Mac перейшов в іншу мережу, змінилась назва Wi-Fi, думка macOS чи позначки мережі. */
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

  /** Платна мережа зараз (середня чи висока вартість). Мережі не знаємо (роутера не видно) — null. */
  get costly(): boolean | null {
    return this._current ? isPaidCost(this.costOf(this._current)) : null;
  }

  /** Вартість мережі: рівень від власника, інакше за видом. null — не вказана (рахується як безкоштовна). */
  costOf(network: NetworkEntity): NetworkCostLevel | null {
    return network.cost !== 'auto' ? network.cost : this.kindCostOf(network);
  }

  /** Вартість, яку дав би вид мережі. */
  kindCostOf(network: NetworkEntity): NetworkCostLevel | null {
    return network.kind ? NETWORK_KIND_COST[network.kind] : null;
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
          cost: 'auto',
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
    if (dto.name !== undefined || dto.trustedAt !== undefined) this.changed$.next();
    this.currentChanged$.next();
  }
}
