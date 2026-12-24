import { ENTRY_POINT_DICT, type UiFormField, type UiForm, type UiMenuItem, type UiShow } from '@macontrol/contracts';
import { IDLE_MAX_MINUTES, IDLE_MIN_MINUTES, REMEMBER_MAX_MINUTES, REMEMBER_MIN_MINUTES } from '../../web-auth';
import type { EntryContext } from '../../web-auth';
import { menuItem } from '../../modules/helpers/menu-item';
import { webUiAction } from '../helpers/web-ui-action';
import { WEB_UI_MODULE } from '../constants/web-ui';
import type { ConnectionsRegistry } from '../../connections';

/** Параметри дії точки: `entry` і, для `web`, `connection`. Це ж контекст виклику форми (`ctx.<поле>`). */
export function entryParams(context: EntryContext): Record<string, string> {
  return { entry: context.entry, ...(context.connection ? { connection: context.connection } : {}) };
}

/** Заголовок модалки: «Веб · Проксі · Webhooxy» для з'єднання, інакше назва точки. */
export function entryTitle(context: EntryContext, connections: ConnectionsRegistry): string {
  const label = ENTRY_POINT_DICT[context.entry].label;
  const connection = connections.label(context.connection ?? null);
  return connection ? `${label} · ${connection}` : label;
}

/** Поля форми, які не стосуються `web`: вхід і сесія там ще не діють (webhooxy їх не застосовує), лишаються «Нові пристрої». */
const NOT_WEB: UiShow = { path: 'ctx.entry', when: ['local', 'lan', 'tailnet'] };

/**
 * Де в стейті поточні значення входу точки (`webui.view.login.*`): `entry.<точка>` або, для `web`, `connection.<type>.<provider>`.
 * Окремі гілки, щоб `web` і `web.proxy.webhooxy` не ділили шлях. Значення — рядки (числа теж).
 */
export function loginValuePath(context: EntryContext, field: string): string {
  return context.connection ? `${WEB_UI_MODULE}.view.login.connection.${context.connection}.${field}` : `${WEB_UI_MODULE}.view.login.entry.${context.entry}.${field}`;
}

/**
 * Форма налаштувань входу точки (чи з'єднання), будується раз у розмітці: значення полів беруться зі стейту через
 * `bind` (`loginValuePath`), а не з розмітки. Поля, яких точці не треба, ховає `show` за контекстом виклику
 * (`ctx.entry`). Варіант `none` лише для цього Mac. `subtitleBind` — шлях адреси точки в стейті.
 */
export function entrySettingsForm(context: EntryContext, connections: ConnectionsRegistry, subtitleBind?: string): UiForm {
  const params = entryParams(context);
  const strategies = [
    ...(context.entry === 'local' ? [{ value: 'none', label: 'Без пароля' }] : []),
    { value: 'password', label: 'Пароль' },
  ];
  const fields: UiFormField[] = [
    { name: 'strategy', label: 'Стратегія', kind: 'select', section: 'Вхід', bind: loginValuePath(context, 'strategy'), show: NOT_WEB, options: strategies },
    {
      name: 'rememberMinutes',
      label: 'Пам’ятати вхід',
      kind: 'duration',
      section: 'Сесія',
      bind: loginValuePath(context, 'rememberMinutes'),
      show: NOT_WEB,
      duration: { units: ['hour', 'day'], minMinutes: REMEMBER_MIN_MINUTES, maxMinutes: REMEMBER_MAX_MINUTES, off: 'не пам’ятати' },
      limitLabel: 'до 90 днів',
    },
    {
      name: 'idleMinutes',
      label: 'Вихід при бездіяльності',
      kind: 'duration',
      section: 'Сесія',
      bind: loginValuePath(context, 'idleMinutes'),
      show: NOT_WEB,
      duration: { units: ['min', 'hour'], minMinutes: IDLE_MIN_MINUTES, maxMinutes: IDLE_MAX_MINUTES, off: 'ніколи' },
      limitLabel: 'від 1 хв до 24 год',
    },
    {
      name: 'sessions',
      label: 'Активні сесії',
      kind: 'action',
      section: 'Сесія',
      show: NOT_WEB,
      action: menuItem('end-sessions', 'Завершити всі', webUiAction('endEntrySessions', params), {
        variant: 'danger',
        confirm: { title: 'Завершити всі сесії?', text: 'Усі браузери з цим входом доведеться увійти знову.', ok: 'Завершити' },
      }),
    },
    {
      name: 'newDevices',
      label: 'Спосіб',
      kind: 'select',
      section: 'Нові пристрої',
      bind: loginValuePath(context, 'newDevices'),
      show: { path: 'ctx.entry', when: ['lan', 'tailnet', 'web'] },
      options: [
        { value: 'off', label: 'Заборонено' },
        { value: 'code', label: 'За кодом' },
      ],
    },
    {
      name: 'approveDevices',
      label: 'Хто дозволяє',
      kind: 'select',
      section: 'Нові пристрої',
      bind: loginValuePath(context, 'approveDevices'),
      show: { path: 'ctx.entry', when: ['lan', 'tailnet', 'web'] },
      options: [
        { value: 'off', label: 'Лише Mac' },
        { value: 'control', label: 'Пристрої з Керуванням' },
        { value: 'signed-in', label: 'Усі, хто увійшов' },
      ],
    },
  ];
  return { title: entryTitle(context, connections), ...(subtitleBind ? { subtitleBind } : {}), badge: 'нове', fields, submit: 'Зберегти' };
}

/** Шестірня точки чи з'єднання: Touch ID, далі її форма. Сталий пункт дії: значення полів приходять зі стейту. */
export function entryGear(context: EntryContext, connections: ConnectionsRegistry, subtitleBind?: string): UiMenuItem {
  return menuItem('entry-settings', 'Налаштування входу', webUiAction('saveEntryLogin', entryParams(context)), {
    form: entrySettingsForm(context, connections, subtitleBind),
    auth: 'touchId',
  } satisfies Partial<UiMenuItem>);
}
