import { Column, Entity, PrimaryGeneratedColumn, StateDateColumn } from '@nest-kit/sqlite';
import type { NetworkCostly, NetworkKind } from '../constants/networks';

/** Мережа, де був Mac. Ключ — MAC роутера (унікальний індекс з міграції `2026-12-08-016-networks`). */
@Entity('networks')
export class NetworkEntity {
  @PrimaryGeneratedColumn() id!: number;
  /** `aa:bb:cc:dd:ee:ff`, як шле воркер. */
  @Column({ type: 'text' }) routerMac!: string;
  /** Назва від власника; null — показуємо назву Wi-Fi. */
  @Column({ type: 'text', nullable: true }) name!: string | null;
  @Column({ type: 'text', nullable: true }) kind!: NetworkKind | null;
  @Column({ type: 'text' }) costly!: NetworkCostly;
  /** Назви Wi-Fi, які воркер бачив у цій мережі, у порядку появи. */
  @Column({ type: 'json' }) ssids!: string[];
  @Column({ type: 'text' }) firstSeenAt!: string;
  @Column({ type: 'text' }) lastSeenAt!: string;
  /** Коли власник довірив мережу (Web UI відкривається з інших пристроїв у ній); null — не довірена. */
  @StateDateColumn() trustedAt!: string | null;
}
