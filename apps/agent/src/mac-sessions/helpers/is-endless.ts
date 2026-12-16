import type { AwakeSession, SleeperSession } from '../types/mac-session.types';

// Сервер поки не створює безстрокових сесій.
export function isEndless(_session: AwakeSession | SleeperSession): boolean { return false; }
