import type { EntryContext } from '../types/entry-login.types';

/** Ключ варіанта: `local`, `lan`, `tailnet`, `web.<type>.<provider>` (`web` без з'єднання — просто `web`). */
export const variantOf = (context: EntryContext): string => (context.entry === 'web' && context.connection ? `web.${context.connection}` : context.entry);
