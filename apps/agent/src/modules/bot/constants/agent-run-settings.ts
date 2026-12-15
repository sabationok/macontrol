/**
 * Де агент пам'ятає свій запуск: час останнього старту і час останнього чистого завершення. Старт без чистого
 * завершення після попереднього — збій. Окремий ключ у таблиці налаштувань, у UI не показується.
 */
export const AGENT_RUN_SETTINGS = {
  module: 'agent',
  bootedAt: 'run.bootedAt',
  cleanShutdownAt: 'run.cleanShutdownAt',
} as const;
