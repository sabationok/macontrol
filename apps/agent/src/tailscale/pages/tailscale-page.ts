import { defineProps, showUnless } from '@macontrol/contracts';
import { TAILSCALE_LABEL } from '../../connections';
import type { UiItem, UiNode, UiPage, UiStatusBadge } from '@macontrol/contracts';
import { settingControl } from '../../modules/helpers/menu-item';
import { TAILSCALE_MODULE, TAILSCALE_PAGE } from '../constants/tailscale-settings';
import type { TailscaleState } from '../types/tailscale-state.types';

/** Шлях у `tailscale.view.*` (`tailscaleView`). */
const livePath = (key: string): `tailscale.view.${string}` => `${TAILSCALE_MODULE}.view.${key}`;

/** Стан Tailscale одним рядком: від «не встановлено» до «не піднявся serve». «Web UI працює» сюди не входить: це не стан модуля. */
function tailnetLive(state: TailscaleState, active: boolean): Record<string, unknown> | null {
  const item = (label: string, tone: 'gray' | 'orange', comment?: string): Record<string, unknown> => ({
    status: { label, tone },
    ...(comment ? { comment } : {}),
  });
  if (!state.installed) return item('Не встановлено', 'gray', 'Tailscale не встановлено на цьому Mac.');
  if (!state.running) return item('Mac не в tailnet', 'gray', state.error ?? undefined);
  if (state.serving) return null;
  return active ? item('serve не піднявся', 'orange', state.error ?? undefined) : item('serve вимкнено', 'gray', state.error ?? 'Mac у tailnet, але serve вимкнено.');
}

/**
 * `tailscale.view.*`: стан модуля (`module`: «Працює» лише коли serve справді віддає https), рядок tailnet (`tailnet`,
 * null — усе гаразд) і адреса (`address`, null — поки Mac не в tailnet).
 */
export function tailscaleView(state: TailscaleState, enabled: boolean, active: boolean): Record<string, unknown> {
  const module: UiStatusBadge = !enabled
    ? { label: 'Вимкнено', tone: 'gray' }
    : state.serving
      ? { label: 'Працює', tone: 'green' }
      : { label: 'Не працює', tone: 'orange' };
  return {
    module: { status: module },
    tailnet: tailnetLive(state, active),
    address: state.url ? { copy: { value: state.url } } : null,
  };
}

/**
 * Головна вкладка Tailscale: перемикач модуля, стан tailnet і адреса. Чи йде Web UI саме через Tailscale,
 * вмикають на Огляді Агента («Віддалений доступ», перемикачі); вимкнений тут модуль там сірий. Стан і адреса — з
 * `tailscale.view.*` (`tailscaleView`).
 */
export function buildTailscalePage(enabledNode: UiNode): UiPage {
  const control = settingControl(enabledNode);
  // Рядок модуля: перемикач праворуч і статус «Працює» / «Вимкнено»; причину «Не працює» каже рядок стану нижче.
  const moduleRow: UiNode =
    control && enabledNode.type === 'switch'
      ? {
          id: enabledNode.id,
          type: 'item',
          title: enabledNode.label,
          comment: enabledNode.hint,
          status: { label: 'Вимкнено', tone: 'gray' },
          bind: defineProps<UiItem>({ status: livePath('module.status') }),
          control,
        }
      : enabledNode;
  return {
    id: TAILSCALE_PAGE,
    module: TAILSCALE_MODULE,
    title: TAILSCALE_LABEL,
    icon: { symbol: 'point.3.connected.trianglepath.dotted', tone: 'accent' },
    group: 'modules',
    scope: 'mac',
    children: [
      {
        id: 'tailscale',
        type: 'section',
        title: TAILSCALE_LABEL,
        footer: 'Web UI і сполучення з твоїх пристроїв у tailnet з будь-якої мережі: https на *.ts.net з власним портом через tailscale serve.',
        children: [
          moduleRow,
          {
            id: 'status',
            type: 'item',
            title: 'Tailnet',
            show: showUnless(livePath('tailnet'), 'null'),
            bind: defineProps<UiItem>({ status: livePath('tailnet.status'), comment: livePath('tailnet.comment') }),
          },
          {
            id: 'host',
            type: 'item',
            title: 'Адреса',
            show: showUnless(livePath('address'), 'null'),
            bind: defineProps<UiItem>({ copy: livePath('address.copy') }),
          },
        ],
      },
    ],
  };
}
