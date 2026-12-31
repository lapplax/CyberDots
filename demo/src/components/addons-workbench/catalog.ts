export type AddonId =
  | 'addon-live-viewport'
  | 'addon-image-tools'
  | 'addon-vision-diff'
  | 'addon-vision-locate'
  | 'addon-doc-parser'
  | 'addon-i18n'
  | 'addon-vision-hybrid'
  | 'addon-net-observer'
  | 'addon-game-qa-kit'
  | 'addon-tool-loopback'
  | 'addon-pi-runner';

export type AddonGroup = 'live' | 'local' | 'server';

export interface AddonCatalogItem {
  readonly id: AddonId;
  readonly group: AddonGroup;
  readonly deps: readonly string[];
  readonly actions?: readonly string[];
  readonly sampleCode?: string;
}

export const ADDON_CATALOG: readonly AddonCatalogItem[] = [
  {
    id: 'addon-live-viewport',
    group: 'live',
    deps: ['lucide-react', 'Zero UI Framework'],
  },
  {
    id: 'addon-image-tools',
    group: 'live',
    deps: ['sharp'],
    actions: ['image_inspect', 'image_crop'],
  },
  {
    id: 'addon-vision-diff',
    group: 'live',
    deps: ['sharp', 'pixelmatch'],
    actions: ['image_pixel_diff'],
  },
  {
    id: 'addon-vision-locate',
    group: 'live',
    deps: ['sharp'],
    actions: ['image_match_slices'],
  },
  {
    id: 'addon-doc-parser',
    group: 'live',
    deps: ['Zero extra deps (.txt/.md/.csv/.json)', 'exceljs / mammoth / unpdf (optional)'],
  },
  {
    id: 'addon-i18n',
    group: 'live',
    deps: ['lucide-react', '5 Locales'],
    sampleCode: `import { LingGoLocaleProvider, LingGoLocaleSwitcher } from '@/lib/linggo-i18n';

// Wrap root layout + place switcher in header
<LingGoLocaleProvider>
  <LingGoLocaleSwitcher />
  {children}
</LingGoLocaleProvider>`,
  },
  {
    id: 'addon-vision-hybrid',
    group: 'local',
    deps: ['macOS Apple Vision', 'python3', 'Pillow', 'swiftc'],
    sampleCode: `{
  "text": "开始战斗",
  "lang": "zh-Hans",
  "cx": 960,
  "cy": 842,
  "fallback": "match_template"
}`,
  },
  {
    id: 'addon-net-observer',
    group: 'local',
    deps: ['python3', 'tcpdump', '/dev/bpf0'],
    sampleCode: `{
  "action": "claim_mail",
  "c2s_msg_id": 1024,
  "s2c_ack_id": 1025,
  "rtt_ms": 48
}`,
  },
  {
    id: 'addon-game-qa-kit',
    group: 'local',
    deps: ['python3 >= 3.10'],
    sampleCode: `{
  "tier": "TIER_2",
  "verdict": "NEEDS_CLARIFY",
  "beforeShot": "step_04_before.png",
  "afterShot": "step_04_after.png"
}`,
  },
  {
    id: 'addon-tool-loopback',
    group: 'server',
    deps: ['server', 'scoped.appendMessage'],
    sampleCode: `import { createConfirmHandler } from '@/lib/linggo-server';
import { createToolLoopbackMiddleware } from '@/lib/linggo-server/addons/tool-loopback';

export const POST = createConfirmHandler({
  resolveContext,
  store,
  middlewares: [createToolLoopbackMiddleware()],
});`,
  },
  {
    id: 'addon-pi-runner',
    group: 'server',
    deps: ['server', '@earendil-works/pi-agent-core', '@earendil-works/pi-ai'],
    sampleCode: `import { createChatHandler } from '@/lib/linggo-server';
import { createPiAgentChatRunner } from '@/lib/linggo-server/addons/pi-runner';

export const POST = createChatHandler({
  resolveContext,
  store,
  generateReply: createPiAgentChatRunner({ tools }),
});`,
  },
];

export const ADDON_CATALOG_MAP: Record<AddonId, AddonCatalogItem> = ADDON_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<AddonId, AddonCatalogItem>
);
