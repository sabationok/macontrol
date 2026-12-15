import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Telegraf } from 'telegraf';
import type { Update } from 'telegraf/types';
import type { BotNamespace } from '../src/bot';
import { WebUiAddressesChangedEvent } from '../src/common/events/webui-addresses-changed.event';
import { buildWebUiPinKeyboard } from '../src/telegram/helpers/build-web-ui-pin-keyboard';
import { buildHomeKeyboard } from '../src/telegram/services/telegram-bot/helpers/build-home-keyboard';
import { buildMenuKeyboard } from '../src/telegram/services/telegram-bot/helpers/build-menu-keyboard';
import { decodeCallback, encodeHome } from '../src/telegram/services/telegram-bot/helpers/callback-data';
import { showMenu } from '../src/telegram/services/telegram-bot/helpers/show-menu';
import { TelegramLastMessageService } from '../src/telegram/services/telegram-last-message.service';

test('кнопка редагує останнє повідомлення в топіку, зі старого надсилає нове', async () => {
  const bot = new Telegraf('test');
  const user = { id: 1, is_bot: false as const, first_name: 'Власник' };
  const chat = { id: -10, type: 'supergroup' as const, title: 'Mac' };
  const message = (messageId: number, threadId = 7) => ({
    message_id: messageId, message_thread_id: threadId, is_topic_message: true as const,
    date: 1, chat, from: user, text: 'Повідомлення',
  });
  const button = (messageId: number): Update => ({
    update_id: messageId,
    callback_query: { id: 'button', from: user, chat_instance: 'chat', data: encodeHome(), message: message(messageId) },
  });
  bot.botInfo = {
    id: 2, is_bot: true, first_name: 'MaControl', username: 'test_bot',
    can_join_groups: true, can_read_all_group_messages: false, supports_inline_queries: false,
  };
  const calls: unknown[] = [];
  const keyboard = buildHomeKeyboard([]);
  bot.telegram.callApi = (async (method: string, payload: unknown) => {
    calls.push([method, payload]);
    return method === 'sendMessage' ? message(21) : true;
  }) as typeof bot.telegram.callApi;

  const lastMessage = new TelegramLastMessageService();
  lastMessage.attach(bot);
  bot.action(encodeHome(), (ctx) => showMenu(ctx, lastMessage, 'Головна', keyboard));

  await bot.handleUpdate(button(9)); // Після рестарту можна редагувати, доки немає новіших повідомлень.
  assert.equal(lastMessage.isOlder(message(8)), false); // Кнопка не повідомляє новий id.
  await bot.handleUpdate({ update_id: 10, message: message(10) });
  await bot.handleUpdate({ update_id: 20, message: message(20, 8) });
  await bot.handleUpdate(button(10));
  await bot.handleUpdate(button(9));
  await bot.handleUpdate({ update_id: 8, message: message(8) }); // Запізнілий апдейт не зменшує id.
  await bot.handleUpdate(button(10)); // Відповідь через Context теж оновила id.
  await bot.handleUpdate(button(21));

  const extra = { text: 'Головна', parse_mode: 'HTML', reply_markup: keyboard, chat_id: chat.id };
  const edit = (messageId: number) => ['editMessageText', { ...extra, message_id: messageId, inline_message_id: undefined }];
  const reply = ['sendMessage', { ...extra, message_thread_id: 7 }];
  assert.deepEqual(calls, [edit(9), edit(10), reply, reply, edit(21)]);
});

test('Головна групує команди по дві та ставить Web UI в останній ряд', () => {
  const namespaces: BotNamespace[] = [
    { bot: 'MaControl', namespace: 'one', command: 'first', description: 'Перший' },
    { bot: 'MaControl', namespace: 'two', command: 'second', description: 'Другий' },
    { bot: 'MaControl', namespace: 'hidden' },
    { bot: 'MaControl', namespace: 'three', command: 'third' },
  ];
  const url = 'https://example.com';
  const moduleRows = [
    [{ text: 'Перший', callback_data: 'nav:one:' }, { text: 'Другий', callback_data: 'nav:two:' }],
    [{ text: 'third', callback_data: 'nav:three:' }],
  ];
  assert.deepEqual(buildHomeKeyboard(namespaces).inline_keyboard, moduleRows);
  assert.deepEqual(buildHomeKeyboard(namespaces, 'http://example.com').inline_keyboard, moduleRows);
  assert.deepEqual(buildHomeKeyboard(namespaces, url).inline_keyboard, [...moduleRows, [{ text: 'Web UI', web_app: { url } }]]);
});

test('у підвалі екрана кнопка Головна стоїть поруч з Оновити', () => {
  const keyboard = buildMenuKeyboard('one', '', { text: 'Екран', buttons: [] });
  assert.deepEqual(keyboard.inline_keyboard, [[
    { text: '↻ Оновити', callback_data: 'nav:one:' },
    { text: '🏠 Головна', callback_data: encodeHome() },
  ]]);
  assert.deepEqual(decodeCallback(encodeHome()), { kind: 'home' });
  assert.ok(Buffer.byteLength(encodeHome()) <= 64);
});

test('закріплене повідомлення додає «Відкрити» лише для HTTPS і зберігає звичайні посилання', () => {
  const link = { label: 'LAN', url: 'http://192.168.1.2' };
  const rows = (webUrl: string) => buildWebUiPinKeyboard(
    new WebUiAddressesChangedEvent({ html: 'Web UI', links: [link], webUrl }),
  ).inline_keyboard;
  const links = [[{ text: link.label, url: link.url }]];
  assert.deepEqual(rows('http://example.com'), links);
  const url = 'https://example.com';
  assert.deepEqual(rows(url), [[{ text: 'Відкрити', web_app: { url } }], ...links]);
});
