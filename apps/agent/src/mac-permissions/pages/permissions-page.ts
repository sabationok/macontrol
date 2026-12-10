import { defineProps, PRIVACY_ACCESS_KINDS } from '@macontrol/contracts';
import type {
  LiveValue,
  MacPermission,
  PermissionsSnapshot,
  PrivacyAccess,
  PrivacyAccessKind,
  UiItem,
  UiMenuItem,
  UiNode,
  UiPage,
  UiRow,
  UiStatusBadge,
} from '@macontrol/contracts';
import { menuItem } from '../../modules/helpers/menu-item';
import { MAC_PERMISSIONS, PERMISSIONS_MODULE, PERMISSION_INFO, PRIVACY_ACCESS_INFO } from '../constants/permissions';

/** Модуль і системні дозволи, які він декларує. */
export interface ModulePermissions {
  id: string;
  title: string;
  permissions: MacPermission[];
}

const action = (name: string, params: Record<string, string | boolean>) => ({ module: PERMISSIONS_MODULE, name, params });
const onlyMac = { scope: 'mac' as const, hint: 'Змінити можна лише в аппці на Mac' };

const ACCESS_STATUS: Record<PrivacyAccess, UiStatusBadge> = {
  granted: { label: 'Видано', tone: 'green' },
  denied: { label: 'Заборонено', tone: 'red' },
  restricted: { label: 'Обмежено', tone: 'orange' },
  notDetermined: { label: 'Не запитано', tone: 'gray' },
};

/** Шлях у `live.permissions.*` (`permissionsLive`). */
const livePath = (key: string): `live.permissions.${string}` => `live.${PERMISSIONS_MODULE}.${key}`;

/**
 * Дії дозволу macOS воркера. Запит іде лише з кнопки: «Надати…», поки не запитано; «Відкрити налаштування…» після
 * відмови (macOS удруге вікна не покаже). Видано — кнопки немає: відкликають у системних налаштуваннях.
 */
function privacyLive(kind: PrivacyAccessKind, access: PrivacyAccess | null): Record<string, LiveValue> {
  const request = action('requestAccess', { access: kind });
  const actions: UiMenuItem[] =
    access === 'notDetermined'
      ? [menuItem(`permissions-access-${kind}-request`, 'Надати…', request, { ...onlyMac, variant: 'accent' })]
      : access === 'denied' || access === 'restricted'
        ? [menuItem(`permissions-access-${kind}-settings`, 'Відкрити налаштування…', request, onlyMac)]
        : [];
  return { status: access ? ACCESS_STATUS[access] : { label: 'Невідомо', tone: 'gray' }, actions };
}

/** Стан системного дозволу і його дія: «Запит», поки не видано; «Відкликати» — сіра, поки сесія тримає сон цим правилом. */
function systemLive(permission: MacPermission, isGranted: boolean, awakeActive: boolean): Record<string, LiveValue> {
  const info = PERMISSION_INFO[permission];
  return {
    status: isGranted ? { label: 'Видано', tone: 'green' } : { label: 'Немає', tone: 'gray' },
    actions: [
      isGranted
        ? menuItem(`permissions-revoke-${permission}`, 'Відкликати', action('revoke', { permission }), {
            ...onlyMac,
            variant: 'danger',
            confirm: {
              title: `Відкликати «${info.title}»?`,
              text: 'Модулі, яким він потрібен, перестануть це робити. macOS попросить пароль.',
              ok: 'Відкликати',
            },
            // Сесія тримає сон вимкненим цим самим правилом.
            disabled: permission === 'sleepControl' && awakeActive,
          })
        : menuItem(`permissions-grant-${permission}`, 'Запит', action('grant', { permission }), { ...onlyMac, variant: 'accent' }),
    ],
  };
}

/**
 * `live.permissions.*`: стан і дії системних дозволів (`system.<дозвіл>`), дозволів приватності (`privacy.<вид>`) і
 * перемикачі модулів (`modules.<модуль>.<дозвіл>`: чи лишено модулю і підказка, поки в системі не видано).
 */
export function permissionsLive(
  snapshot: PermissionsSnapshot,
  access: Record<PrivacyAccessKind, PrivacyAccess> | null,
  modules: ModulePermissions[],
  awakeActive: boolean,
): Record<string, LiveValue> {
  const granted = (permission: MacPermission) => snapshot.granted.includes(permission);
  const denied = (module: string, permission: MacPermission) =>
    snapshot.denied.some((entry) => entry.module === module && entry.permission === permission);
  return {
    system: Object.fromEntries(MAC_PERMISSIONS.map((permission) => [permission, systemLive(permission, granted(permission), awakeActive)])),
    privacy: Object.fromEntries(PRIVACY_ACCESS_KINDS.map((kind) => [kind, privacyLive(kind, access?.[kind] ?? null)])),
    modules: Object.fromEntries(
      modules.map((module) => [
        module.id,
        Object.fromEntries(
          module.permissions.map((permission) => {
            const info = PERMISSION_INFO[permission];
            const hint = granted(permission) ? info.purpose : `${info.purpose} Не діє, поки не видано в системі.`;
            return [permission, { allowed: !denied(module.id, permission), hint }];
          }),
        ),
      ]),
    ),
  };
}

/** Картка дозволу: назва, іконка і призначення статичні; стан і дії — зі стейту. */
function permissionItem(id: string, info: { title: string; icon: UiItem['icon']; purpose: string }, path: `live.permissions.${string}`): UiItem {
  return {
    id,
    type: 'item',
    title: info.title,
    icon: info.icon,
    status: { label: 'Невідомо', tone: 'gray' },
    comment: info.purpose,
    bind: defineProps<UiItem>({ status: `${path}.status`, actions: `${path}.actions` }),
  };
}

/**
 * «Дозволи». «Система» — що macOS видала серверу (правила sudoers); їх лише видно, а видати чи відкликати
 * можна тільки за самим Mac (кнопки зі scope mac: потрібне системне вікно пароля). «Приватність macOS» — геолокація і
 * Bluetooth воркера, з тим самим правилом: стан видно всюди, запит — лише кнопкою в аппці на Mac. Модульні секції —
 * що з виданого лишено кожному модулю; це перемикає власник з будь-якого свого клієнта. Лише структура: модулі та їхні
 * дозволи відомі на старті, стан, дії й перемикачі — з `live.permissions.*` (`permissionsLive`).
 */
export function buildPermissionsPage(modules: ModulePermissions[]): UiPage {
  const system: UiNode[] = MAC_PERMISSIONS.map((permission) =>
    permissionItem(`permissions-system-${permission}`, PERMISSION_INFO[permission], livePath(`system.${permission}`)),
  );

  const moduleSections: UiNode[] = modules
    .filter((module) => module.permissions.length > 0)
    .map((module) => ({
      id: `permissions-module-${module.id}`,
      type: 'section',
      title: module.title,
      children: module.permissions.map((permission): UiNode => {
        const info = PERMISSION_INFO[permission];
        const params = { module: module.id, permission };
        const path = livePath(`modules.${module.id}.${permission}`);
        return {
          id: `permissions-module-${module.id}-${permission}`,
          type: 'row',
          label: info.title,
          hint: info.purpose,
          icon: info.icon,
          bind: defineProps<UiRow>({ value: `${path}.allowed`, hint: `${path}.hint` }),
          control: {
            type: 'switch',
            value: true,
            on: action('setModule', { ...params, allowed: true }),
            off: action('setModule', { ...params, allowed: false }),
          },
        };
      }),
    }));

  return {
    id: PERMISSIONS_MODULE,
    module: PERMISSIONS_MODULE,
    title: 'Дозволи',
    icon: { symbol: 'lock.fill', tone: 'accent' },
    group: 'system',
    // Дозволи — справа адміна: через Vercel не віддаємо.
    scope: 'local',
    children: [
      {
        id: 'permissions-system',
        type: 'section',
        title: 'Система',
        footer:
          'Окремі правила sudoers із фіксованими командами без пароля. Видати чи відкликати можна лише за самим Mac: macOS попросить пароль. Модулі не можуть отримати більше, ніж видано тут.',
        children: system,
      },
      {
        id: 'permissions-privacy',
        type: 'section',
        title: 'Приватність macOS',
        footer:
          'Дозволи macOS для MaControl Worker. Системне вікно з\'являється лише після «Надати…» в аппці на Mac; сам MaControl їх не питає.',
        children: PRIVACY_ACCESS_KINDS.map((kind) => permissionItem(`permissions-access-${kind}`, PRIVACY_ACCESS_INFO[kind], livePath(`privacy.${kind}`))),
      },
      ...moduleSections,
    ],
  };
}
