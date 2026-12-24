import type { DeviceInfo, UiFormField, UiItemEntry, UiMenuItem } from '@macontrol/contracts';
import { menuItem } from '../../modules/helpers/menu-item';
import type { ModuleDictionaries } from '../../modules/types/module-manifest';
import type { DeviceSessionKey } from '../../devices/types/device-session.types';
import type { EntryContext, EntryLogin } from '../../web-auth';
import { DEVICE_SESSION_OPTIONS, deviceSessionLabel } from '../constants/device-session';
import { PAIRING_CHANNELS } from '../constants/pairing-channels';
import { WEB_UI_MODULE } from '../constants/web-ui';
import { deviceAccessBadge, deviceControl, deviceRevokeAction, type ProfileName } from './devices-view';
import { formatWhen } from './format-when';
import { webUiAction } from './web-ui-action';

/** Контекст входу, за яким пристрій заходить: шлях сполучення відповідає точці входу. */
const ENTRY_OF_VIA: Record<DeviceInfo['via'], EntryContext> = {
  local: { entry: 'lan' },
  tailnet: { entry: 'tailnet' },
  remote: { entry: 'web' },
};

/** Значення однієї сторінки пристрою: `webui.view.device.<id>.*` (сторінка лише читає їх через `bind`). */
export interface DeviceView {
  title: string;
  name: string;
  label: string;
  path: string;
  profile: string;
  paired: string;
  seen: string;
  access: UiItemEntry[];
  session: { idleMinutes: string; rememberMinutes: string; idleComment: string; rememberComment: string };
}

/**
 * `webui.view.device.<id>`: усе, що показує сторінка пристрою. Перевизначення «Сесії» — сирим рядком (`''` — за
 * замовчуванням) для форми; у `…Comment` — чинне значення і типове точки входу.
 */
export function deviceViews(
  devices: DeviceInfo[],
  profileName: ProfileName,
  entryLogin: (context: EntryContext) => EntryLogin,
): Record<string, DeviceView> {
  const views: Record<string, DeviceView> = {};
  for (const device of devices) {
    const entry = entryLogin(ENTRY_OF_VIA[device.via]);
    const profile = device.pairedBy && device.pairedBy !== 'mac' && device.pairedBy !== 'local' && device.externalId != null
      ? profileName(device.pairedBy, device.externalId)
      : null;
    const idle = device.idleMinutes ?? null;
    const remember = device.rememberMinutes ?? null;
    views[device.id] = {
      title: device.name,
      name: device.name,
      label: device.label ?? '',
      path: PAIRING_CHANNELS.find((channel) => channel.mode === device.via)?.tab ?? device.via,
      profile: profile ?? '—',
      paired: formatWhen(device.createdAt),
      seen: device.lastSeenAt ? formatWhen(device.lastSeenAt) : 'ще не заходив',
      access: [{ id: `webui-device-access-${device.id}`, title: 'Керування', status: deviceAccessBadge(device), control: deviceControl(device) }],
      session: {
        idleMinutes: idle == null ? '' : String(idle),
        rememberMinutes: remember == null ? '' : String(remember),
        idleComment: sessionComment('idleMinutes', idle ?? entry.idleMinutes, entry.idleMinutes),
        rememberComment: sessionComment('rememberMinutes', remember ?? entry.rememberMinutes, entry.rememberMinutes),
      },
    };
  }
  return views;
}

/** «15 хв — за замовчуванням 15 хв»: чинне значення і типове точки входу. */
function sessionComment(key: DeviceSessionKey, value: number, entryDefault: number): string {
  return `${deviceSessionLabel(key, value)} — за замовчуванням ${deviceSessionLabel(key, entryDefault)}`;
}

/**
 * Дії сторінки пристрою в довіднику `webui.device.<id>.<поле>`: назва (форма), «Вихід після бездіяльності» і
 * «Пам'ятати вхід» (форми з варіантами), «Відкликати». Довідник зібраний під кожен пристрій, тож шляхи полів
 * конкретні; сторінка тягне їх через `dict` з `{id}` з роуту. Назву «Цей Mac» не міняємо (див. `setLabel`).
 */
export function deviceDicts(devices: DeviceInfo[]): ModuleDictionaries {
  const actions: Record<string, UiMenuItem[]> = {};
  for (const device of devices) {
    const id = device.id;
    actions[`device.${id}.name`] = device.pairedBy === 'local' ? [] : [renameItem(device)];
    actions[`device.${id}.idle`] = [sessionItem(id, 'idleMinutes')];
    actions[`device.${id}.remember`] = [sessionItem(id, 'rememberMinutes')];
    actions[`device.${id}.revoke`] = [deviceRevokeAction(device)];
  }
  return { actions };
}

function renameItem(device: DeviceInfo): UiMenuItem {
  const field: UiFormField = {
    name: 'label',
    label: 'Назва',
    kind: 'text',
    bind: `${WEB_UI_MODULE}.view.device.${device.id}.label`,
    required: true,
    minLength: 1,
    placeholder: 'До 40 символів',
  };
  return menuItem(`webui-device-rename-${device.id}`, 'Змінити', webUiAction('setDeviceLabel', { id: device.id }), {
    form: { title: 'Назва пристрою', fields: [field], submit: 'Зберегти' },
  });
}

function sessionItem(id: number, key: DeviceSessionKey): UiMenuItem {
  const title = key === 'idleMinutes' ? 'Вихід після бездіяльності' : 'Пам’ятати вхід';
  const field: UiFormField = {
    name: 'value',
    label: title,
    kind: 'select',
    bind: `${WEB_UI_MODULE}.view.device.${id}.session.${key}`,
    options: [
      { value: '', label: 'За замовчуванням' },
      ...DEVICE_SESSION_OPTIONS[key].map((option) => ({ value: String(option.minutes), label: option.label })),
    ],
  };
  return menuItem(`webui-device-${key}-${id}`, 'Змінити', webUiAction('setDeviceSession', { id, key }), {
    form: { title, fields: [field], submit: 'Зберегти' },
  });
}
