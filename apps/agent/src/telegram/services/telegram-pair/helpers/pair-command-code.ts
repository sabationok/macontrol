/** undefined — інша команда, null — запитати код, рядок — перевірити код (навіть порожній після pair-). */
export function pairCommandCode(text: string): string | null | undefined {
  const pair = /^\/pair(?:@\w+)?(?:\s+([\s\S]+))?$/i.exec(text.trim());
  if (pair) return pair[1]?.trim() ?? null;
  return /^\/start(?:@\w+)?\s+pair-([\s\S]*)$/i.exec(text.trim())?.[1];
}
