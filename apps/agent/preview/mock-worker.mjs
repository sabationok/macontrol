#!/usr/bin/env node
// Мок-воркер stage preview (owner, 2026-12-09): той самий протокол, що й справжній воркер
// (`packages/contracts/src/worker.ts`, JSON lines через stdin / stdout), але macOS не чіпає. Стан Mac вигаданий:
// заряд повільно тече, процеси «їдять» памʼять і трафік, запити (гучність, сон, блокування) змінюють лише цей стан.
// Охорону сесій веде як справжній: на `until` / `sleepAt` шле подію кінця. Запускає його лише сервер preview
// (`scripts/server-preview.sh`, `MACONTROL_WORKER`).
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

/** @typedef {import('@macontrol/contracts').WorkerState} WorkerState */
/** @typedef {import('@macontrol/contracts').GuardEvent} GuardEvent */
/** @typedef {import('@macontrol/contracts').GuardSnapshot} GuardSnapshot */
/** @typedef {import('@macontrol/contracts').GuardLeaseState} GuardLeaseState */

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

/** Знімок охорони, який надіслав сервер (`guard.snapshot`): які зміни можна брати. */
/** @type {GuardSnapshot | null} */
let snapshot = null;
/** Чинні оренди охорони, як у справжнього guard (`guard.leases`). */
/** @type {GuardLeaseState[]} */
let leases = [];
/** Плани сесій від сервера (`plugin.config` awake / sleeper): їх виконують «плагіни» цього мока. */
/** @type {{ awake: any, sleeper: any }} */
const plans = { awake: null, sleeper: null };
/** Ключі змін сесій з `plugin.config`: у мока немає плагінів, тож він бере і повертає їх сам. */
const sessionKeys = { awake: 'awake.sleep', sleeper: 'sleep.timer' };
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
  { title: 'Google Chrome', bundlePath: '/Applications/Google Chrome.app', path: '/Applications/Google Chrome.app', base: 2.9, processes: 41 },
  { title: 'Claude', bundlePath: '/Applications/Claude.app', path: '/Applications/Claude.app', base: 2.4, processes: 30 },
  { title: 'WebStorm', bundlePath: '/Applications/WebStorm.app', path: '/Applications/WebStorm.app', base: 2.1, processes: 6 },
  { title: 'Slack', bundlePath: '/Applications/Slack.app', path: '/Applications/Slack.app', base: 0.9, processes: 9 },
  { title: 'node', bundlePath: null, path: '/opt/homebrew/bin/node', base: 0.7, processes: 12 },
  { title: 'Telegram', bundlePath: '/Applications/Telegram.app', path: '/Applications/Telegram.app', base: 0.4, processes: 3 },
];

/** Довгий хвіст дрібних програм без `.app` (5–80 МБ): показує довгий список і рядок «Решта». */
const TAIL_APPS = [
  ['claude', '~/Library/Application Support/Claude/claude-code/claude', 80],
  ['postgres', '/opt/homebrew/bin/postgres', 72],
  ['redis-server', '/opt/homebrew/bin/redis-server', 38],
  ['mdworker_shared', '/System/Library/Frameworks/CoreServices.framework/Frameworks/Metadata.framework/Versions/A/Support/mdworker_shared', 64],
  ['mds_stores', '/System/Library/Frameworks/CoreServices.framework/Frameworks/Metadata.framework/Versions/A/Support/mds_stores', 58],
  ['cfprefsd', '/usr/sbin/cfprefsd', 24],
  ['trustd', '/usr/libexec/trustd', 22],
  ['sharingd', '/usr/libexec/sharingd', 31],
  ['bluetoothd', '/usr/sbin/bluetoothd', 12],
  ['rapportd', '/usr/libexec/rapportd', 18],
  ['nsurlsessiond', '/usr/libexec/nsurlsessiond', 27],
  ['tailscaled', '/opt/homebrew/bin/tailscaled', 46],
  ['ollama', '/opt/homebrew/bin/ollama', 52],
  ['pnpm', '/opt/homebrew/bin/pnpm', 9],
  ['fseventsd', '/System/Library/CoreServices/fseventsd', 6],
].map(([title, path, mb]) => ({ title, bundlePath: null, path, base: mb / 1024, processes: 1 }));

/** % одного ядра програми: повільна хвиля навколо бази, як у Моніторі активності (може бути більше 100). */
function appCpu(base, i, t) {
  return Math.max(0, Math.round((base * 8 + 6 * Math.sin((t + i * 11) / 20)) * 10) / 10);
}

function memoryReport(t) {
  const sampledAt = new Date().toISOString();
  const apps = [...APPS, ...TAIL_APPS].map((app, i) => {
    const bytes = Math.round((app.base + (app.base > 0.2 ? 0.15 : 0.002) * Math.sin(t / (90 + i * 17))) * GB);
    const cpu = appCpu(app.base, i, t);
    const main = Math.round(cpu * 0.7 * 10) / 10;
    return {
      title: app.title,
      bundlePath: app.bundlePath,
      path: app.path,
      bytes,
      processes: app.processes,
      cpu,
      ...(i >= APPS.length ? {} : { groups: [
        {
          title: app.title, bytes: Math.round(bytes * 0.7), processes: Math.ceil(app.processes / 2), cpu: main,
          largest: { title: app.title, bytes: Math.round(bytes * 0.4) },
          members: [{ name: app.title, args: '', bytes: Math.round(bytes * 0.4), cpu: main }],
        },
        {
          title: 'Helper', bytes: Math.round(bytes * 0.3), processes: Math.floor(app.processes / 2), cpu: Math.round((cpu - main) * 10) / 10,
          members: [{ name: `${app.title} Helper`, args: '', bytes: Math.round(bytes * 0.3), cpu: Math.round((cpu - main) * 10) / 10 }],
        },
      ] }),
    };
  }).sort((a, b) => b.bytes - a.bytes);
  const used = apps.reduce((sum, app) => sum + app.bytes, 0) + 6 * GB;
  const freeBytes = Math.round((1.1 + 0.3 * Math.sin(t / 100)) * GB);
  return {
    sampledAt,
    cachedBytes: 24 * GB - used - freeBytes,
    freeBytes,
    wiredBytes: Math.round(2.1 * GB),
    pageouts: 31000 + Math.floor(t / 8),
    swapouts: 12000 + Math.floor(t / 30),
    pageSizeBytes: 16384,
    availablePercent: Math.round(100 * (24 * GB - used) / (24 * GB)),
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
  return { total: wobble(22, 8, t, 120), cores: 10, macontrol: { server: 2, worker: 1, app: 0 } };
}

const sendLeases = () => send({ type: 'guard.leases', data: { leases: leases.map((lease) => ({ ...lease })) } });

/** @param {string} key @param {string} lease @param {'applied' | 'released'} event @param {string} reason */
function sendChange(key, lease, event, reason) {
  const title = snapshot?.changes.find((change) => change.key === key)?.title ?? key;
  send({ type: 'guard.change', data: { id: `mock-change-${process.pid}-${++eventSeq}`, at: new Date().toISOString(), key, lease, title, event, ok: true, reason } });
}

/** Сон заблоковано, поки є оренда `awake.sleep`. */
const syncSleepBlock = () => {
  state.sleepBlocked = leases.some((lease) => lease.key === sessionKeys.awake);
};

/** Як `guard.apply`: невідома зміна — відмова; `once` без down не лишає оренди; `transfer` забирає стару оренду ключа. */
function applyLease(request) {
  const change = snapshot?.changes.find((item) => item.key === request.key);
  if (!change) return 'guard change is not declared';
  if (request.key === 'awake.sleep.restore') state.sleepBlocked = false;
  if (request.once && change.down.length === 0) {
    sendChange(request.key, request.lease, 'applied', 'apply');
    return null;
  }
  const existing = leases.find((lease) => lease.key === request.key);
  if (existing && existing.lease !== request.lease && !request.transfer) return 'guard change already has an active lease';
  leases = leases.filter((lease) => lease.key !== request.key);
  leases.push({ key: request.key, lease: request.lease, lastPing: new Date().toISOString(), ...(request.until ? { until: request.until } : {}) });
  syncSleepBlock();
  sendChange(request.key, request.lease, 'applied', 'apply');
  sendLeases();
  return null;
}

function releaseLease(request, reason = 'release') {
  const before = leases.length;
  leases = leases.filter((lease) => !(lease.key === request.key && lease.lease === request.lease));
  if (leases.length === before) return;
  syncSleepBlock();
  sendChange(request.key, request.lease, 'released', reason);
  sendLeases();
}

/** @param {'awake' | 'sleeper'} session @param {import('@macontrol/contracts').GuardEndReason} reason */
function endSession(session, reason) {
  const plan = plans[session];
  if (!plan) return;
  /** @type {GuardEvent} */
  const event = { rev: plan.rev, id: `mock-${process.pid}-${++eventSeq}`, at: new Date().toISOString(), session, event: 'ended', reason, battery: state.battery, thermal: state.thermal, ok: true };
  pending.set(event.id, event);
  plans[session] = null;
  releaseLease({ key: sessionKeys[session], lease: String(plan.rev) }, reason === 'timer' ? 'until' : 'release');
  send({ type: 'guardEvent', data: event });
  sendState();
}

function watchGuard() {
  const now = Date.now();
  const awake = plans.awake;
  if (awake) {
    if (Date.parse(awake.until) <= now) endSession('awake', 'timer');
    else if (awake.batteryStop !== null && state.power === 'BAT' && state.battery !== null && state.battery <= awake.batteryStop) endSession('awake', 'lowBattery');
  }
  const sleeper = plans.sleeper;
  if (sleeper && Date.parse(sleeper.sleepAt) <= now) endSession('sleeper', 'asleep');
}

/** Конфіг плагіна сесії: новий план бере оренду ключа сесії (з переносом), порожній повертає її. */
function configurePlugin(config) {
  const session = config.id === 'awake' ? 'awake' : config.id === 'sleeper' ? 'sleeper' : null;
  if (!session) return;
  const key = Object.values(config.config.keys ?? {}).find((value) => value === sessionKeys[session]) ?? sessionKeys[session];
  const next = config.config.session ?? null;
  const previous = plans[session];
  plans[session] = next;
  if (next && next.rev !== previous?.rev) {
    const until = session === 'awake' ? next.until : new Date(Date.parse(next.sleepAt) + 60_000).toISOString();
    applyLease({ key, lease: String(next.rev), until, transfer: true });
  } else if (!next && previous) {
    releaseLease({ key, lease: String(previous.rev) });
  }
  sendState();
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
  else if (message.type === 'plugin.config') configurePlugin(message.data);
  else if (message.type === 'guard.snapshot') {
    snapshot = message.data;
    sendState();
  } else if (message.type === 'guard.apply') {
    const error = applyLease(message.data);
    send({ type: 'result', data: { id: message.data.id, ok: error === null, ...(error ? { error } : {}) } });
    sendState();
  } else if (message.type === 'guard.release') {
    releaseLease(message.data);
    send({ type: 'result', data: { id: message.data.id, ok: true } });
    sendState();
  } else if (message.type === 'guard.ping') {
    const now = new Date().toISOString();
    leases = leases.map((lease) => ({ ...lease, lastPing: now }));
    sendLeases();
  } else if (message.type === 'guardAck') pending.delete(message.data.id);
});
// Закритий stdin — сервер зупиняється: виходимо й ми (справжній з охороною лишився б «сиротою»).
process.stdin.on('end', () => process.exit(0));

const started = Date.now();
const seconds = () => Math.round((Date.now() - started) / 1000);

send({ type: 'hello', data: { version: VERSION, pid: process.pid, pending: [] } });
// Охорона «підключилась»: сервер у відповідь шле знімок змін і плани сесій.
send({ type: 'guard.state', data: { guard: null, leases: [], system: { sleepBlocked: false, volume: null } } });
sendState();
function sendMemory(t) {
  const { apps, ...fast } = memoryReport(t);
  if (t % 15 === 0) send({ type: 'memory', data: { ...fast, apps } });
  // Остання хвилина кожних десяти — прогалина лише для швидких замірів.
  if (t % 600 < 540) send({ type: 'memory.fast', data: fast });
}
let memoryTick = 0;
sendMemory(memoryTick);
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
setInterval(() => sendMemory(++memoryTick * 5), 5_000);
setInterval(() => send({ type: 'traffic', data: trafficReport() }), 30_000);
setInterval(() => send({ type: 'cpu', data: cpuReport(seconds()) }), 10_000);
