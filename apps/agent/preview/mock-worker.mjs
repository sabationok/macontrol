#!/usr/bin/env node
// Мок-воркер stage preview (owner, 2026-12-09): той самий протокол, що й справжній воркер
// (`packages/contracts/src/worker.ts`, JSON lines через stdin / stdout), але macOS не чіпає. Стан Mac вигаданий:
// заряд повільно тече, процеси «їдять» памʼять і трафік, запити (гучність, сон, блокування) змінюють лише цей стан.
// Охорону сесій веде як справжній: на `until` / `sleepAt` шле подію кінця. Запускає його лише сервер preview
// (`scripts/server-preview.sh`, `MACONTROL_WORKER`).
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

/** @typedef {import('@macontrol/contracts').WorkerState} WorkerState */
/** @typedef {import('@macontrol/contracts').WorkerGuard} WorkerGuard */
/** @typedef {import('@macontrol/contracts').GuardEvent} GuardEvent */

const VERSION = JSON.parse(readFileSync(new URL('../../worker/package.json', import.meta.url), 'utf8')).version;
const GB = 1024 ** 3;
const MB = 1024 ** 2;

/** @type {WorkerState} */
const state = {
  host: "MacBook (прев'ю)",
  battery: 82,
  power: 'BAT',
  thermal: 'nominal',
  lidClosed: false,
  sleepBlocked: false,
  ssid: 'Preview Wi-Fi',
  networkCostly: false,
  routerMac: 'a2:00:00:00:00:01',
  volume: 40,
  muted: false,
  brightness: 70,
  idleSeconds: 0,
  granted: ['sleepControl', 'thermalRead'],
  access: { location: 'granted', bluetooth: 'granted' },
};

/** @type {WorkerGuard | null} */
let guard = null;
/** @type {Map<string, GuardEvent>} */
const pending = new Map();
let eventSeq = 0;

/** @param {{ type: string, data: unknown }} message */
function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

const sendState = () => send({ type: 'state', data: { ...state } });

/** Повільний «шум» навколо бази: значення живі, але без стрибків. */
function wobble(base, spread, t, period) {
  return Math.round(base + spread * Math.sin((2 * Math.PI * t) / period));
}

const APPS = [
  { title: 'Google Chrome', bundlePath: '/Applications/Google Chrome.app', base: 2.9, processes: 41 },
  { title: 'Claude', bundlePath: '/Applications/Claude.app', base: 2.4, processes: 30 },
  { title: 'WebStorm', bundlePath: '/Applications/WebStorm.app', base: 2.1, processes: 6 },
  { title: 'Slack', bundlePath: '/Applications/Slack.app', base: 0.9, processes: 9 },
  { title: 'node', bundlePath: null, base: 0.7, processes: 12 },
  { title: 'Telegram', bundlePath: '/Applications/Telegram.app', base: 0.4, processes: 3 },
];

function memoryReport(t) {
  const apps = APPS.map((app, i) => {
    const bytes = Math.round((app.base + 0.15 * Math.sin(t / (90 + i * 17))) * GB);
    return {
      title: app.title,
      bundlePath: app.bundlePath,
      bytes,
      processes: app.processes,
      groups: [
        { title: app.title, bytes: Math.round(bytes * 0.7), processes: Math.ceil(app.processes / 2), largest: { title: app.title, bytes: Math.round(bytes * 0.4) } },
        { title: 'Helper', bytes: Math.round(bytes * 0.3), processes: Math.floor(app.processes / 2) },
      ],
    };
  }).sort((a, b) => b.bytes - a.bytes);
  const used = apps.reduce((sum, app) => sum + app.bytes, 0) + 6 * GB;
  return {
    pressure: used > 20 * GB ? 'warning' : 'normal',
    totalBytes: 24 * GB,
    usedBytes: used,
    compressedBytes: Math.round(3.5 * GB + 0.5 * GB * Math.sin(t / 200)),
    swapUsedBytes: Math.round(1.2 * GB),
    swapTotalBytes: 2 * GB,
    apps,
  };
}

/** Накопичені байти від старту процесу: лише ростуть, дельти рахує сервер. */
const trafficTotals = new Map(APPS.map((app, i) => [app.title, { pid: 1000 + i, bytesIn: 0, bytesOut: 0 }]));
function trafficReport() {
  const processes = APPS.map((app, i) => {
    const row = trafficTotals.get(app.title);
    row.bytesIn += Math.round((4 - i * 0.5) * MB * Math.random());
    row.bytesOut += Math.round((1 - i * 0.1) * MB * Math.random());
    return { pid: row.pid, name: app.title, bytesIn: row.bytesIn, bytesOut: row.bytesOut, startedAt: new Date(Date.now() - 3600_000).toISOString() };
  });
  return { at: new Date().toISOString(), processes };
}

function cpuReport(t) {
  const apps = APPS.map((app, i) => ({ title: app.title, bundlePath: app.bundlePath, cpu: Math.max(0, wobble(30 - i * 4, 12, t + i * 7, 60)), processes: app.processes }));
  return { total: wobble(22, 8, t, 120), cores: 10, macontrol: { server: 2, worker: 1, app: 0 }, apps: apps.sort((a, b) => b.cpu - a.cpu) };
}

/** @param {'awake' | 'sleeper'} session @param {import('@macontrol/contracts').GuardEndReason} reason */
function endSession(session, reason) {
  /** @type {GuardEvent} */
  const event = { rev: guard?.rev ?? 0, id: `mock-${process.pid}-${++eventSeq}`, at: new Date().toISOString(), session, event: 'ended', reason, battery: state.battery, thermal: state.thermal, ok: true };
  pending.set(event.id, event);
  if (session === 'awake') state.sleepBlocked = false;
  if (guard) guard = { ...guard, [session]: null };
  send({ type: 'guardEvent', data: event });
  sendState();
}

function watchGuard() {
  const now = Date.now();
  const awake = guard?.awake;
  if (awake) {
    if (Date.parse(awake.until) <= now) endSession('awake', 'timer');
    else if (awake.batteryStop !== null && state.power === 'BAT' && state.battery !== null && state.battery <= awake.batteryStop) endSession('awake', 'lowBattery');
  }
  const sleeper = guard?.sleeper;
  if (sleeper && Date.parse(sleeper.sleepAt) <= now) endSession('sleeper', 'asleep');
}

/** Примітиви: змінюють лише вигаданий стан. Що не має сенсу без Mac — просто «вдалося». */
function run(request) {
  switch (request.action) {
    case 'volume':
      state.volume = Number(request.value);
      break;
    case 'mute':
      state.muted = Boolean(request.value);
      break;
    case 'brightness':
      state.brightness = Number(request.value);
      break;
    case 'sleepDisabled':
      state.sleepBlocked = Boolean(request.value);
      break;
    case 'permissionGrant':
      if (request.name && !state.granted.includes(request.name)) state.granted.push(request.name);
      break;
    case 'permissionRevoke':
      state.granted = state.granted.filter((name) => name !== request.name);
      break;
    case 'bluetoothScan':
      send({ type: 'proximity', data: { bluetooth: 'on', devices: [{ id: 'mock-iphone', name: 'iPhone (прев\'ю)', rssi: -55 }] } });
      break;
    default:
      break;
  }
  send({ type: 'result', data: { id: request.id, ok: true } });
  sendState();
}

createInterface({ input: process.stdin }).on('line', (line) => {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    process.stderr.write(`mock-worker: bad line ${line.slice(0, 120)}\n`);
    return;
  }
  if (message.type === 'request') run(message.data);
  else if (message.type === 'guard') {
    guard = message.data;
    if (guard.awake) state.sleepBlocked = true;
    sendState();
  } else if (message.type === 'guardAck') pending.delete(message.data.id);
});
// Закритий stdin — сервер зупиняється: виходимо й ми (справжній з охороною лишився б «сиротою»).
process.stdin.on('end', () => process.exit(0));

const started = Date.now();
const seconds = () => Math.round((Date.now() - started) / 1000);

send({ type: 'hello', data: { version: VERSION, pid: process.pid, guard: null, pending: [] } });
sendState();
send({ type: 'memory', data: memoryReport(0) });
send({ type: 'traffic', data: trafficReport() });

setInterval(() => {
  const t = seconds();
  state.idleSeconds = t % 300;
  // Заряд тече на батареї й росте від мережі; раз на 20 хвилин живлення перемикається.
  state.power = Math.floor(t / 1200) % 2 === 0 ? 'BAT' : 'AC';
  state.battery = Math.min(100, Math.max(5, state.battery + (state.power === 'BAT' ? -1 : 1)));
  watchGuard();
  sendState();
}, 30_000);
setInterval(() => watchGuard(), 1000);
setInterval(() => send({ type: 'memory', data: memoryReport(seconds()) }), 15_000);
setInterval(() => send({ type: 'traffic', data: trafficReport() }), 30_000);
setInterval(() => send({ type: 'cpu', data: cpuReport(seconds()) }), 10_000);
