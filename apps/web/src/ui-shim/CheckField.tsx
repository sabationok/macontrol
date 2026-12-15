// TODO(cleanup): move to umbra-ui (Checkbox) with the next lib batch, then import it from '@sabationok/umbra-ui' and delete this file.
'use client';

/** Галочка з підписом (`label`), для діалогу: «Більше не показувати». Стиль у `shims.css`. */
export function CheckField({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return (
    <label className="u-check">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>{label}</span>
    </label>
  );
}
