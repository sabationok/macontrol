import { firstDuplicate } from './duplicates';
import type { ManifestCheck } from './manifest-check.types';

/** Правило Telegram для імені команди. */
const COMMAND_NAME = /^[a-z0-9_]{1,32}$/;

export const checkMessaging: ManifestCheck = (module, fail) => {
  const { events = [], commands = [] } = module.messaging ?? {};
  const duplicateEvent = firstDuplicate(events.map((event) => event.id));
  if (duplicateEvent !== undefined) fail(`id події повідомлень "${duplicateEvent}" задекларовано двічі`);
  for (const event of events) {
    if (event.places.length === 0) fail(`подія "${event.id}" не має жодного місця`);
    const stray = Object.keys(event.defaults ?? {}).find((place) => !event.places.includes(place as never));
    if (stray !== undefined) fail(`подія "${event.id}": початкове значення для місця "${stray}", якого немає серед places`);
  }
  const duplicateCommand = firstDuplicate(commands.map((command) => command.name));
  if (duplicateCommand !== undefined) fail(`команду "${duplicateCommand}" задекларовано двічі`);
  for (const command of commands) {
    if (!COMMAND_NAME.test(command.name)) fail(`ім'я команди "${command.name}" не відповідає правилу Telegram (a-z, 0-9, _, до 32 символів)`);
    if (command.places.length === 0) fail(`команда "${command.name}" не має жодного місця`);
  }
};
