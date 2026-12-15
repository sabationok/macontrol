/** Конфіг stage належить хостованому вебу. */
export function useHasStageConfig(): boolean {
  return process.env.NEXT_PUBLIC_BUILD_TARGET !== 'local';
}
