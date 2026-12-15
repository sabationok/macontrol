import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Chat, User } from 'telegraf/types';
import type { UpdateAccessDto } from '../src/telegram/services/telegram-bot/dto/update-access.dto';
import { decideUpdateAccess } from '../src/telegram/services/telegram-bot/helpers/decide-update-access';
import { pairCommandCode } from '../src/telegram/services/telegram-pair/helpers/pair-command-code';

const owner: User = { id: 1, first_name: 'Власник', is_bot: false };
const visitor: User = { id: 2, first_name: 'Гість', is_bot: false };
const privateChat: Chat = { id: visitor.id, type: 'private', first_name: visitor.first_name };
const group: Chat = { id: -10, type: 'supergroup', title: 'Група' };
const base: UpdateAccessDto = {
  ownerId: String(owner.id),
  chat: privateChat,
  from: visitor,
  isCallback: false,
  isPairMessage: false,
  isBoundGroup: false,
  groupCommands: false,
  isTopicService: false,
};

test('чужий приватний чат має доступ лише до сполучення', () => {
  assert.equal(decideUpdateAccess(base), 'silent');
  assert.equal(decideUpdateAccess({ ...base, isPairMessage: true }), 'pair');
  assert.equal(decideUpdateAccess({ ...base, isPairMessage: true, isCallback: true }), 'refuse');
  assert.equal(decideUpdateAccess({ ...base, isPairMessage: true, from: undefined }), 'silent');
});

test('приватний чат власника зберігає звичайний доступ', () => {
  const update = { ...base, chat: { ...privateChat, id: owner.id }, from: owner };
  assert.equal(decideUpdateAccess(update), 'handle');
  assert.equal(decideUpdateAccess({ ...update, isPairMessage: true }), 'handle');
});

test('у групі лишаються правила команд і службових апдейтів', () => {
  const update = { ...base, chat: group, isBoundGroup: true, groupCommands: true, isPairMessage: true };
  assert.equal(decideUpdateAccess(update), 'silent');
  assert.equal(decideUpdateAccess({ ...update, isTopicService: true }), 'topicService');
  assert.equal(decideUpdateAccess({ ...update, from: owner }), 'handle');
  assert.equal(decideUpdateAccess({ ...update, from: owner, senderChat: group }), 'silent');
});

test('розбір команди розрізняє запит коду, payload і звичайний start', () => {
  assert.equal(pairCommandCode('/pair'), null);
  assert.equal(pairCommandCode('/pair 004201'), '004201');
  assert.equal(pairCommandCode('/start pair-004201'), '004201');
  assert.equal(pairCommandCode('/start pair-'), '');
  assert.equal(pairCommandCode('/pair приклад'), 'приклад');
  assert.equal(pairCommandCode('/start'), undefined);
  assert.equal(pairCommandCode('/pairing'), undefined);
});
