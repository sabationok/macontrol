import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync, truncateSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createServerLogSink } from '../src/common/log/file-log-sink';
import { SecretRedactor, secretRedactor } from '../src/common/log/secret-redactor';
import { StderrLogger } from '../src/common/stderr-logger';

test('redacts registered values, preferring the longest match', () => {
  const redactor = new SecretRedactor();
  redactor.registerSecret('SHORT_TOKEN', 'demo.a+b');
  redactor.registerFromEnv({ demoSigningKey: 'demo.a+b-extra', ordinary: 'ordinary-value' });
  assert.equal(redactor.redact('demo.a+b-extra demo.a+b demo.a+b ordinary-value'),
    '‹secret:demoSigningKey› ‹secret:SHORT_TOKEN› ‹secret:SHORT_TOKEN› ordinary-value');
});

test('ignores registered values shorter than eight characters', () => {
  const redactor = new SecretRedactor();
  redactor.registerSecret('PIN', '1234567');
  assert.equal(redactor.redact('PIN 1234567'), 'PIN 1234567');
});

const patterns = [
  ['Authorization: bEaReR demo-bearer', 'Authorization: bEaReR ‹masked›'],
  [`bot 123456:${'aB0_-'.repeat(7)}`, 'bot ‹masked:telegram›'],
  ['https://example.test/?token=demo%20token&key=demo-key&secret=demo-secret#end',
    'https://example.test/?token=‹masked›&key=‹masked›&secret=‹masked›#end'],
  ['{"apiKey":"demo\\\"key","COOKIE": "session-demo","plain":"visible"}',
    '{"apiKey":"‹masked›","COOKIE": "‹masked›","plain":"visible"}'],
] as const;

for (const [index, [input, expected]] of patterns.entries()) {
  test(`masks secret pattern ${index + 1}`, () => {
    assert.equal(new SecretRedactor().redact(input), expected);
  });
}

test('redacts messages and stacks before writing them to the preview log', () => {
  const dir = mkdtempSync(join(tmpdir(), 'macontrol-log-test-'));
  try {
    const logger = new StderrLogger('test', createServerLogSink(dir, true));
    const value = 'registered-demo-only';
    secretRedactor.registerSecret('DEMO_TOKEN', value);
    logger.error(`\u001b[31mfailed: ${value}\u001b[0m`, `Error: failed\n    at demo (/${value}:1:2)`);
    for (const [input] of patterns) logger.log(input);

    const log = readFileSync(join(dir, 'preview', 'server.log'), 'utf8');
    assert.match(log, /failed: ‹secret:DEMO_TOKEN›/);
    assert.match(log, /at demo \(\/‹secret:DEMO_TOKEN›:1:2\)/);
    assert.ok(!log.includes(value));
    assert.ok(!log.includes('\u001b'));
    for (const [input, expected] of patterns) {
      assert.ok(log.includes(expected));
      assert.ok(!log.includes(input));
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('appends and rotates three archives', () => {
  const dir = mkdtempSync(join(tmpdir(), 'macontrol-log-test-'));
  try {
    const sink = createServerLogSink(dir, false);
    const path = join(dir, 'server.log');
    for (let index = 0; index < 4; index++) {
      sink.append(`run ${index}\n`);
      truncateSync(path, 5 * 1024 * 1024);
    }
    sink.append('current\n');
    sink.append('appended\n');

    assert.equal(readFileSync(path, 'utf8'), 'current\nappended\n');
    for (let index = 1; index <= 3; index++) {
      const archive = join(dir, `server.${index}.log`);
      assert.equal(statSync(archive).size, 5 * 1024 * 1024);
      assert.ok(readFileSync(archive, 'utf8').startsWith(`run ${4 - index}\n`));
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
