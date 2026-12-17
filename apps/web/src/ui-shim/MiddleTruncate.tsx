// TODO(cleanup): move to umbra-ui (MiddleTruncate) with the next lib batch, then import it from '@sabationok/umbra-ui' and delete this file.
const TAIL = 18;

/** Один рядок, обрізаний посередині «…» (шлях, id): початок стискається, останні символи завжди видно. Повний текст — у `title`. */
export function MiddleTruncate({ text, className }: { text: string; className?: string }) {
  const cut = text.length > TAIL * 2 ? text.length - TAIL : text.length;
  return (
    <div className={className ? `u-mid ${className}` : 'u-mid'} title={text}>
      <span className="u-mid-start">{text.slice(0, cut)}</span>
      {cut < text.length ? <span className="u-mid-end">{text.slice(cut)}</span> : null}
    </div>
  );
}
