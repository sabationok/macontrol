/** Ключ програми для правил і запитів: однаково для «Zoom.us» з форми і «zoom.us» з утримань macOS. */
export function keeperAppKey(app: string): string {
  return app.trim().toLowerCase();
}
