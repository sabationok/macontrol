'use client';
// TODO(cleanup): прибрати разом з усією папкою `mocks/`, коли нові екрани прийдуть із сервера.
import { useEffect } from 'react';
import { useRuntime } from '@/sdui/runtime';
import { setPreviewActionHandler } from './preview-interceptor';

const HOW_TO_CONTROL =
  process.env.NEXT_PUBLIC_BUILD_TARGET === 'local' ? "Щоб керувати, вимкни прев'ю на сторінці входу." : 'Керування — лише у Web UI на Mac.';

/**
 * Обробник заборонених дій прев'ю, поставлений у головному лейауті (як обробник захищених дій у хабі): інтерцептор
 * кидає `PreviewActionError`, а тут вона стає тостом. Потрібен рантайм вище.
 */
export function PreviewActionHost() {
  const { toast } = useRuntime();
  useEffect(
    () =>
      setPreviewActionHandler((error) => {
        const what = error.event.type === 'setting' ? 'Зміна налаштування' : 'Дія';
        toast('warning', `Прев'ю: ${what.toLowerCase()} заборонена`, `${what} не надсилається на сервер. ${HOW_TO_CONTROL}`);
      }),
    [toast],
  );
  return null;
}
