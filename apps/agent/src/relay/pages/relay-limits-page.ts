import { defineProps } from '@macontrol/contracts';
import type { UiNode, UiPage, UiSection, UiSelect } from '@macontrol/contracts';
import type { ModuleContext } from '../../modules/types/mac-module';
import { RELAY_LIMIT_KEYS, RELAY_LIMITS_PAGE } from '../constants/relay-settings';
import { relayLimitStateKey } from '../helpers/relay-live';

/** Select ліміту; що реально діє у webhooxy — у підказці зі стейту (`live.relay.limits.hints.<поле>`). */
function limitNode(ctx: ModuleContext, key: string): UiNode {
  const node = ctx.settingNode(key);
  return { ...node, bind: defineProps<UiSelect>({ hint: `live.relay.limits.hints.${relayLimitStateKey(key)}` }) };
}

/** «Ліміти»: перевизначення лімітів кімнати webhooxy і те, що з них діє. */
export function buildRelayLimitsPage(ctx: ModuleContext): UiPage {
  return {
    id: RELAY_LIMITS_PAGE,
    module: 'relay',
    title: 'Ліміти',
    icon: { symbol: 'slider.horizontal.3', tone: 'accent' },
    group: 'modules',
    // Webhooxy налаштовують лише в SwiftUI: Web UI, що йде через нього, сам його не крутить.
    scope: 'mac',
    children: [
      {
        id: 'limits',
        type: 'section',
        title: 'Ліміти кімнати',
        footer: 'Діють одразу, без перепідключення. «Як у webhooxy» — поле не передається.',
        bind: defineProps<UiSection>({ footer: 'live.relay.limits.footer' }),
        children: RELAY_LIMIT_KEYS.map((key) => limitNode(ctx, key)),
      },
    ],
  };
}
