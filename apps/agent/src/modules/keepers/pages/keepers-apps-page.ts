import { defineProps } from '@macontrol/contracts';
import type { LiveValue, StatePath, UiItemEntry, UiItems, UiList, UiMenuItem, UiPage, UiSection } from '@macontrol/contracts';
import { formatHhmm } from '../../../common/format-hhmm';
import { dayTimeLabel } from '../../../memory/helpers/day-time-label';
import { KEEPERS_APPS_PAGE, KEEPERS_MODULE } from '../constants/keepers';
import type { KeepersPolicyDto } from '../dto/keepers-policy.dto';
import type { KeeperRequestEntity } from '../entities/keeper-request.entity';
import type { KeeperRuleEntity } from '../entities/keeper-rule.entity';
import { keeperAppKey } from '../helpers/keeper-app-key';
import { keeperHoldLabel } from '../helpers/keeper-hold-label';
import { keeperRequestStatus } from '../helpers/keeper-request-status';
import type { Keeper } from '../types/keeper.types';

/** Що потрібно живим значенням сторінки «Програми» (`live.keepers.apps`): усе вже прочитане сервісами Keepers. */
export interface KeepersAppsPageData {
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

function holdingRow({ keeper, counted }: KeepersAppsPageData['holding'][number]): UiItemEntry {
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
 * `live.keepers.apps`: заголовки з лічильниками і записи секцій «Програм» — запити (відповісти), хто зараз тримає
 * (зважати чи ні), програми з дозволом (відкликати) і останні запити.
 */
export function keepersAppsLive(data: KeepersAppsPageData): Record<string, LiveValue> {
  const holdByApp = new Map(data.holds.map((hold) => [keeperAppKey(hold.app), hold]));
  return {
    requests: { title: `Запити · ${data.pending.length}`, items: data.pending.map(requestRow) },
    holding: { title: `Зараз тримають · ${data.holding.length}`, items: data.holding.map(holdingRow) },
    allowed: {
      title: `З дозволом · ${data.allowed.length}`,
      items: data.allowed.map((rule) => allowedRow(rule, holdByApp.get(rule.app), data.policy)),
    },
    recent: data.recent.map(recentItem),
  };
}

/** Шлях у `live.keepers.apps` (`keepersAppsLive`). */
const appsPath = (key: string): StatePath => `live.${KEEPERS_MODULE}.apps.${key}`;

/** Секція зі заголовком-лічильником і картками з `live.keepers.apps.<секція>`. */
function cardsSection(id: string, title: string, footer: string, empty: string): UiSection {
  return {
    id,
    type: 'section',
    title,
    footer,
    bind: defineProps<UiSection>({ title: appsPath(`${id}.title`) }),
    children: [{ id: `${id}-list`, type: 'items', items: [], empty, bind: defineProps<UiItems>({ items: appsPath(`${id}.items`) }) }],
  };
}

/**
 * Keepers → «Програми»: запити програм тримати Mac без сну (відповісти), хто зараз тримає (зважати чи ні), програми з
 * дозволом (відкликати) і останні запити. Лише структура: записи — з `live.keepers.apps` (`keepersAppsLive`).
 */
export function buildKeepersAppsPage(): UiPage {
  return {
    id: KEEPERS_APPS_PAGE,
    module: KEEPERS_MODULE,
    title: 'Програми',
    icon: { symbol: 'macwindow', tone: 'orange' },
    group: 'modules',
    children: [
      cardsSection(
        'requests',
        'Запити',
        'Програма просить MaControl потримати Mac без сну на час своєї роботи. Дозвіл діє, доки ти його не забереш.',
        'Запитів немає',
      ),
      cardsSection(
        'holding',
        'Зараз тримають',
        'Програми, що самі попросили macOS не засинати. Увімкнено — MaControl зважає на програму. Вимкнено — не зважає; з самою програмою і macOS нічого не робить.',
        'Ніхто не тримає',
      ),
      // TODO(worker): тримати Mac для дозволеної програми буде воркер (примітив утримання, нотатка keepers-apps-rules).
      cardsSection('allowed', 'З дозволом', 'Поки MaControl лише записує дозвіл і час: тримати Mac для програми почне воркер MaControl.', 'Дозволів немає'),
      {
        id: 'recent',
        type: 'section',
        title: 'Останні запити',
        children: [{ id: 'recent-list', type: 'list', empty: 'Запитів ще не було', items: [], bind: defineProps<UiList>({ items: appsPath('recent') }) }],
      },
    ],
  };
}
