import type { LiveValue, MacState, UiComponentStates, UiIcon } from '@macontrol/contracts';

/** `live.media.*`: іконка гучності (без звуку — перекреслений динамік) і стан перемикача «Без звуку». */
export function mediaLive(mac: MacState | null): Record<string, LiveValue> {
  const icon: UiIcon = { symbol: mac?.muted ? 'speaker.slash.fill' : 'speaker.wave.2.fill', tone: 'indigo' };
  const mute: UiComponentStates['switch'] = mac?.volume == null ? 'disabled' : mac.muted ? 'on' : 'off';
  return { volume: { icon }, mute };
}
