import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readAgentConfig, type AgentConfig } from '../src/config/agent-config';
import { SECURITY_LEVELS } from '../src/security/constants/security-level';
import { SecurityBot } from '../src/security/security.bot';
import { SecurityLevelService } from '../src/security/services/security-level.service';
import type { SecurityPolicyService } from '../src/security/services/security-policy.service';
import type { SettingsService } from '../src/settings/settings.service';

function config(stage: string): AgentConfig {
  return readAgentConfig({ MACONTROL_STAGE: stage } as NodeJS.ProcessEnv);
}

function service(stage: string, stored?: string) {
  const values = new Map<string, string>(stored ? [['level', stored]] : []);
  const settings = {
    get: (_module: string, key: string) => values.get(key),
    set: (_module: string, key: string, value: string) => void values.set(key, value),
  } as unknown as SettingsService;
  return new SecurityLevelService(settings, config(stage));
}

test('the default level follows the stage', () => {
  assert.equal(service('dev').level().value, 'low');
  assert.equal(service('preview').level().value, 'low');
  assert.equal(service('production').level().value, 'high');
});

test('a stored level wins over the stage default', () => {
  assert.equal(service('production', 'low').level().value, 'low');
  assert.equal(service('dev', 'high').level().value, 'high');
  assert.equal(service('dev', 'garbage').level().value, 'low');
});

test('the password minimum comes from the level', () => {
  for (const level of SECURITY_LEVELS) assert.equal(service('dev', level.value).passwordMinLength(), level.passwordMinLength);
  assert.deepEqual(SECURITY_LEVELS.map((level) => level.passwordMinLength), [4, 8, 12]);
});

test('a level write from anywhere but the Mac app is refused', () => {
  const levels = service('dev');
  const bot = new SecurityBot({} as SecurityPolicyService, levels);
  for (const source of ['web', 'telegram', 'tailscale'] as const) {
    assert.throws(() => bot.level('high', source as never), /лише в аппці на Mac/);
  }
  assert.equal(levels.level().value, 'low');
  bot.level('high', 'mac');
  assert.equal(levels.level().value, 'high');
  assert.equal(levels.passwordMinLength(), 12);
});
