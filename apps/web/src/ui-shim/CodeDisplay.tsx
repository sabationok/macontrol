// TODO(cleanup): move to umbra-ui (CodeDisplay) with the next lib batch, then import it from '@sabationok/umbra-ui' and delete this file.
'use client';

/** Код для звірки: великі цифри моноширинним, групами по три («482 913»), основним кольором тексту. */
export function CodeDisplay({ code }: { code: string }) {
  const groups = code.match(/.{1,3}/g) ?? [];
  return (
    <div className="u-code" aria-label={code}>
      {groups.join(' ')}
    </div>
  );
}
