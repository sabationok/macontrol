// TEMP umbra-ui shim — target: @sabationok/umbra-ui CopyValue
'use client';
import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { IconButton } from '@sabationok/umbra-ui';

export function CopyValue({ value, label }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="u-copy">
      {label ? <small>{label}</small> : null}
      <code>{value}</code>
      <IconButton
        icon={done ? Check : Copy}
        label="Копіювати"
        onClick={() => {
          navigator.clipboard?.writeText(value).then(
            () => setDone(true),
            () => setDone(false),
          );
          setTimeout(() => setDone(false), 1500);
        }}
      />
    </div>
  );
}
