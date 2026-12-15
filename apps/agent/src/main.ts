import 'reflect-metadata';
import { redirectStrayStdout } from './mac-bridge/services/protocol-stdout';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { existsSync } from 'node:fs';
import { extname, join } from 'node:path';
import { createServer } from 'node:http';
import { AppModule } from './app.module';
import { AGENT_CONFIG, AgentConfig, readAgentConfig, withAgentEnvFile } from './config/agent-config';
import { installLocalhostDispatcher } from './common/localhost-dispatcher';
import { createServerLogSink } from './common/log/file-log-sink';
import { secretRedactor } from './common/log/secret-redactor';
import { logServerLifecycle, memoryMegabytes } from './common/log/server-lifecycle';
import { StderrLogger } from './common/stderr-logger';
import { MacBridgeService } from './mac-bridge/services/mac-bridge.service';
import { MemoryService } from './memory';
import { SIGN_HEADERS } from '@macontrol/channel';
import { findLanAddresses } from './presence/helpers/find-lan-addresses';
import { ensureTls } from './tls/helpers/ensure-tls';

// stdout належить протоколу з Mac-аппкою; усе інше, що туди пише, йде в stderr.
redirectStrayStdout();

const env = withAgentEnvFile(process.env);
secretRedactor.registerFromEnv(env);
const logger = new StderrLogger('agent', createServerLogSink(env.MACONTROL_LOG_DIR, env.MACONTROL_STAGE === 'preview'));
logServerLifecycle(logger);

async function bootstrap() {
  installLocalhostDispatcher();
  // httpsOptions читаються лише при створенні застосунку, тож сертифікат готуємо до NestFactory.create.
  const early = readAgentConfig();
  const tls = ensureTls(early.tlsDir, findLanAddresses());
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger,
    // Підпис LAN-запитів рахується з тіла як воно прийшло (`ProtectionGuard`).
    rawBody: true,
    httpsOptions: { key: tls.key, cert: tls.cert },
  });
  const config = app.get<AgentConfig>(AGENT_CONFIG);

  const allowedOrigins = [...config.dashboardOrigins, ...(config.corsOrigin ? [config.corsOrigin] : [])];
  // Chrome шле preflight із Private-Network-Access, коли публічний сайт звертається до приватної IP.
  // Заголовок ставимо до CORS-middleware, щоб він дійшов до відповіді на preflight.
  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (
      req.method === 'OPTIONS' &&
      req.headers['access-control-request-private-network'] === 'true' &&
      origin &&
      allowedOrigins.includes(origin)
    ) {
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
    }
    next();
  });
  app.enableCors({
    origin: allowedOrigins,
    allowedHeaders: ['Authorization', 'Content-Type', ...Object.values(SIGN_HEADERS)],
    methods: ['GET', 'POST'],
    maxAge: 600,
  });
  // Локальна збірка Web UI. Її файли публічні, дані віддає лише API з токеном.
  // Спершу опублікований веб (express.static шукає файл на кожен запит, тож нова публікація діє без перезапуску;
  // папки може ще не бути), потім збірка з бандла аппки як запасна.
  app.useStaticAssets(config.webPublishedDir);
  if (config.webDir && existsSync(config.webDir)) app.useStaticAssets(config.webDir);
  // Шляхи сторінок (`/app/web-ui/devices`) — не файли, а маршрути клієнта: перезавантаження віддає `app/index.html`
  // (docs/web-routes-spec.md). Файл чи папка з індексом (`/app/login`) уже віддані статикою вище; `/api` не чіпаємо.
  const appShells = [config.webPublishedDir, config.webDir].filter((dir): dir is string => !!dir).map((dir) => join(dir, 'app', 'index.html'));
  app.use('/app', (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' || extname(req.path)) return next();
    const shell = appShells.find((file) => existsSync(file));
    return shell ? res.sendFile(shell) : next();
  });
  app.enableShutdownHooks();

  await app.listen(config.port, '0.0.0.0');
  // Той самий express-застосунок ще й на простому http: Web UI у LAN без попереджень про сертифікат. Сторінка (html, js)
  // іде як є, а кожен виклик API на LAN — з підписом пристрою або шифрованим тілом (`ProtectionGuard`, конфіг на `GET /api/encryption`).
  createServer(app.getHttpAdapter().getInstance())
    .on('error', (error) => logger.error(`http :${config.httpPort} failed: ${error.message}`))
    .listen(config.httpPort, '0.0.0.0');
  // Лише для `tailscale serve`: на loopback, тож з LAN сюди не дістатись. Усе, що прийшло сюди, — з tailnet.
  createServer(app.getHttpAdapter().getInstance())
    .on('error', (error) => logger.error(`tailnet :${config.tailnetPort} failed: ${error.message}`))
    .listen(config.tailnetPort, '127.0.0.1');
  app.get(MacBridgeService).sendReady(config.port);

  const memory = app.get(MemoryService);
  setInterval(() => {
    const { rss, heapUsed } = process.memoryUsage();
    const sample = memory.view().sample;
    const swap = sample ? ` swap ${memoryMegabytes(sample.swapUsedBytes)}` : '';
    logger.log(`heartbeat rss ${memoryMegabytes(rss)} heap ${memoryMegabytes(heapUsed)}${swap}`);
  }, 5 * 60 * 1000).unref();
}

void bootstrap();
