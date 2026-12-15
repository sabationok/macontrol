import type { UiItemEntry, UiList, UiMenuItem } from '@macontrol/contracts';
import { formatHhmm } from '../../../common/format-hhmm';
import { dayTimeLabel } from '../../../memory/helpers/day-time-label';
import { KEEPERS_MODULE } from '../constants/keepers';
import type { KeepersPolicyDto } from '../dto/keepers-policy.dto';
import type { KeeperRequestEntity } from '../entities/keeper-request.entity';
import type { KeeperRuleEntity } from '../entities/keeper-rule.entity';
import type { DataParts } from '../../helpers/data-part';
import { keeperAppKey } from './keeper-app-key';
import { keeperHoldLabel } from './keeper-hold-label';
import { keeperRequestStatus } from './keeper-request-status';
import type { Keeper } from '../types/keeper.types';

/** Що потрібно джерелу `keepers.apps`: усе вже прочитане сервісами Keepers. */
export interface KeepersAppsViewData {
  policy: KeepersPolicyDto;
  pending: KeeperRequestEntity[];
  /** Сторонні процеси з утримань macOS і чи MaControl на них зважає. */
  holding: { keeper: Keeper; counted: boolean }[];
  allowed: KeeperRuleEntity[];
  holds: KeeperRequestEntity[];
  recent: KeeperRequestEntity[];
}

const KIND_LABEL: Record<Keeper['kind'], string> = { system: 'система', display: 'екран' };

const RECENT_VALUE: Record<string, string> = { pending: 'чекає', allowed: 'дозволено', denied: 'відхилено' };
const END_VALUE: Record<string, string> = { released: 'відпустила', expired: 'час вийшов', revoked: 'забрано' };

function action(name: string, params: Record<string, string | number | boolean>) {
  return { module: KEEPERS_MODULE, name, params };
}

function requestComment(request: KeeperRequestEntity): string {
  const parts: string[] = [];
  if (request.holdMinutes) parts.push(`Хоче тримати ${keeperHoldLabel(request.holdMinutes)}`);
  if (request.reason) parts.push(request.reason);
  parts.push(request.via === 'app' ? 'через MaControl' : 'сам блокує сон');
  return parts.join(' · ');
}

function requestRow(request: KeeperRequestEntity): UiItemEntry {
  const answer: UiMenuItem[] = [
    { id: 'allow', label: 'Дозволити', variant: 'accent', action: action('allow', { id: request.id }) },
    { id: 'deny', label: 'Відхилити', variant: 'default', action: action('deny', { id: request.id }) },
  ];
  return {
    id: `req-${request.id}`,
    title: request.title,
    icon: { symbol: request.via === 'app' ? 'terminal' : 'moon.zzz', tone: 'accent' },
    status: { label: 'чекає', tone: 'orange', pulse: true },
    comment: requestComment(request),
    actions: answer,
  };
}

function holdingRow({ keeper, counted }: KeepersAppsViewData['holding'][number]): UiItemEntry {
  const params = { app: keeper.process };
  return {
    id: `hold-${keeper.id}`,
    title: keeper.process,
    icon: { symbol: 'macwindow', tone: counted ? 'green' : 'gray' },
    status: { label: KIND_LABEL[keeper.kind], tone: counted ? 'green' : 'gray' },
    comment: `з ${formatHhmm(keeper.since) ?? '—'}${keeper.reason ? ` · ${keeper.reason}` : ''}`,
    control: { type: 'switch', value: counted, on: action('respect', { ...params, value: true }), off: action('respect', { ...params, value: false }) },
  };
}

function allowedRow(rule: KeeperRuleEntity, hold: KeeperRequestEntity | undefined, policy: KeepersPolicyDto): UiItemEntry {
  const until = hold ? (hold.holdUntil ? `тримає до ${formatHhmm(hold.holdUntil)}` : 'тримає') : keeperHoldLabel(rule.maxHoldMinutes ?? policy.maxHoldMinutes);
  return {
    id: `allowed-${rule.id}`,
    title: rule.title,
    icon: { symbol: 'macwindow', tone: 'accent' },
    status: { label: until, tone: hold ? 'green' : 'accent' },
    comment: [hold?.reason, rule.origin === 'request' ? 'з запиту' : 'додано вручну'].filter(Boolean).join(' · '),
    actions: [
      {
        id: 'revoke',
        label: 'Відкликати',
        variant: 'danger',
        action: action('revoke', { id: rule.id }),
        confirm: { title: 'Забрати дозвіл?', text: `${rule.title} знову питатиме або йтиме за «Новими програмами».`, ok: 'Відкликати' },
      },
    ],
  };
}

function recentItem(request: KeeperRequestEntity): UiList['items'][number] {
  const status = keeperRequestStatus(request);
  const value = status === 'ended' ? (END_VALUE[request.endReason ?? ''] ?? 'скінчено') : RECENT_VALUE[status];
  return { id: `r${request.id}`, label: request.title, value, hint: dayTimeLabel(request.createdAt) };
}

/**
 * Джерело `keepers.apps`: пропи вузлів сторінки «Програми» за частиною — заголовок-лічильник (`<секція>.title`) і
 * картки (`<секція>.items`) запитів, тих, хто зараз тримає (зважати чи ні), програм з дозволом (відкликати), і
 * `recent` — останні запити.
 */
export function keepersAppsParts(data: KeepersAppsViewData): DataParts {
  const holdByApp = new Map(data.holds.map((hold) => [keeperAppKey(hold.app), hold]));
  return {
    'requests.title': () => ({ title: `Запити · ${data.pending.length}` }),
    'requests.items': () => ({ items: data.pending.map(requestRow) }),
    'holding.title': () => ({ title: `Зараз тримають · ${data.holding.length}` }),
    'holding.items': () => ({ items: data.holding.map(holdingRow) }),
    'allowed.title': () => ({ title: `З дозволом · ${data.allowed.length}` }),
    'allowed.items': () => ({ items: data.allowed.map((rule) => allowedRow(rule, holdByApp.get(rule.app), data.policy)) }),
    recent: () => ({ items: data.recent.map(recentItem) }),
  };
}
