'use client';

import { useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Code,
  FileInput,
  Group,
  Image,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import {
  Crosshair,
  FileText,
  Image as ImageIcon,
  Network,
  Play,
  ScanSearch,
  ShieldCheck,
  Tv,
  Upload,
} from 'lucide-react';
import CliCopyBar from '@/components/CliCopyBar';
import LiveViewportCard, { type LiveViewportPoint } from '@/components/LiveViewportCard';
import { useLingGoLocale } from '@/lib/linggo-i18n';
import { WB_COPY } from './addons-workbench/presets';

interface AddonRunResult {
  ok: boolean;
  action: string;
  summary?: string;
  outputText?: string;
  inspectImageUrl?: string | null;
  message?: string;
  samples?: {
    designUrl: string;
    diffUrl: string;
    ctaSliceUrl: string;
    badgeSliceUrl: string;
  };
}

export default function AddonsWorkbench() {
  const { locale, meta } = useLingGoLocale();
  const c = WB_COPY[locale] ?? WB_COPY.zh_CN;
  const [pickedCoord, setPickedCoord] = useState<LiveViewportPoint | null>(null);
  const [runningAction, setRunningAction] = useState<string | null>(null);
  const [addonResult, setAddonResult] = useState<AddonRunResult | null>(null);

  const [parseFile, setParseFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [parsedOutput, setParsedOutput] = useState<string>('');
  const [colorScheme, setColorScheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const syncScheme = () => {
      const root = document.documentElement;
      const scheme =
        root.getAttribute('data-cyberdots-scheme') ||
        root.getAttribute('data-mantine-color-scheme');
      setColorScheme(scheme === 'dark' ? 'dark' : 'light');
    };
    syncScheme();
    const observer = new MutationObserver(syncScheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-cyberdots-scheme', 'data-mantine-color-scheme'],
    });
    return () => observer.disconnect();
  }, []);

  const runVisionAddon = async (action: string) => {
    setRunningAction(action);
    try {
      const res = await fetch('/api/demo/addon-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json()) as AddonRunResult;
      setAddonResult(data);
    } catch (err) {
      setAddonResult({
        ok: false,
        action,
        message: err instanceof Error ? err.message : c.requestFailed,
      });
    } finally {
      setRunningAction(null);
    }
  };

  const handleParseFile = async () => {
    if (!parseFile) return;
    setParsing(true);
    setParsedOutput('');
    try {
      const form = new FormData();
      form.append('file', parseFile);
      const res = await fetch('/api/linggo/parse-file', {
        method: 'POST',
        body: form,
      });
      const data = (await res.json()) as Record<string, unknown>;
      setParsedOutput(JSON.stringify(data, null, 2));
    } catch (err) {
      setParsedOutput(err instanceof Error ? err.message : c.parseFailed);
    } finally {
      setParsing(false);
    }
  };

  return (
    <Stack gap="lg">
      {/* 1. 实时直播视口插件 (addon-live-viewport) */}
      <Stack gap="xs">
        <LiveViewportCard
          title={c.viewportTitle}
          streamUrl={`/api/demo/live-stream?theme=${colorScheme}`}
          snapshotUrl={`/api/demo/live-snapshot?theme=${colorScheme}`}
          logicalWidth={1920}
          logicalHeight={1080}
          storageKey="linggo_demo_live_viewport_v1"
          pickedCoord={pickedCoord}
          onPickCoord={(pt) => setPickedCoord(pt)}
          captionLeft={c.captionLeft}
          captionRight={
            pickedCoord ? c.pickedPrefix(pickedCoord.x, pickedCoord.y) : c.pickPrompt
          }
        />
        <CliCopyBar
          compact
          label={c.sendToAi}
          prompt={c.viewportPrompt}
        />
      </Stack>

      {/* 2. 在线真跑的后端插件：图像与文档（4 个工具插件） */}
      <Stack gap="md">
        <Card withBorder radius="md" p="lg" style={{ minWidth: 0 }}>
          <Stack gap="sm">
            <Group justify="space-between" wrap="wrap" gap="xs">
              <Group gap="xs">
                <ImageIcon size={18} />
                <Title order={2}>{c.visionTitle}</Title>
              </Group>
              <Badge color="teal" variant="light">
                {c.onlineDemo}
              </Badge>
            </Group>
            <Text c="dimmed">
              {c.visionDesc}
            </Text>
            <Group gap="xs" wrap="wrap">
              <Button
                size="sm"
                variant="default"
                loading={runningAction === 'image_inspect'}
                leftSection={<ScanSearch size={14} />}
                onClick={() => void runVisionAddon('image_inspect')}
              >
                image_inspect
              </Button>
              <Button
                size="sm"
                variant="default"
                loading={runningAction === 'image_crop'}
                leftSection={<ImageIcon size={14} />}
                onClick={() => void runVisionAddon('image_crop')}
              >
                image_crop
              </Button>
              <Button
                size="sm"
                variant="default"
                loading={runningAction === 'image_pixel_diff'}
                leftSection={<Play size={14} />}
                onClick={() => void runVisionAddon('image_pixel_diff')}
              >
                image_pixel_diff
              </Button>
              <Button
                size="sm"
                color="blue"
                loading={runningAction === 'image_match_slices'}
                leftSection={<Crosshair size={14} />}
                onClick={() => void runVisionAddon('image_match_slices')}
              >
                image_match_slices
              </Button>
            </Group>

            <Stack gap="xs">
              <CliCopyBar
                compact
                label={c.aiLabelImageTools}
                prompt={c.aiPromptImageTools}
              />
              <CliCopyBar
                compact
                label={c.aiLabelVisionDiff}
                prompt={c.aiPromptVisionDiff}
              />
              <CliCopyBar
                compact
                label={c.aiLabelVisionLocate}
                prompt={c.aiPromptVisionLocate}
              />
            </Stack>

            {addonResult && (
              <Stack gap="xs">
                <Group justify="space-between" wrap="wrap" gap="xs">
                  <Text fw={600}>
                    {addonResult.action} · {addonResult.ok ? c.execOk : c.execFail}
                  </Text>
                  {addonResult.summary && (
                    <Badge variant="light" color={addonResult.ok ? 'teal' : 'red'}>
                      {addonResult.summary}
                    </Badge>
                  )}
                </Group>
                {addonResult.inspectImageUrl && (
                  <Image
                    src={addonResult.inspectImageUrl}
                    alt={addonResult.action}
                    radius="sm"
                    mah={220}
                    fit="contain"
                    style={{ border: '1px solid var(--mantine-color-default-border)', background: '#111' }}
                  />
                )}
                <Code block style={{ fontSize: 12, maxHeight: 220, overflow: 'auto', maxWidth: '100%' }}>
                  {addonResult.outputText || addonResult.message || '(empty)'}
                </Code>
              </Stack>
            )}
          </Stack>
        </Card>

        <Card withBorder radius="md" p="lg" style={{ minWidth: 0 }}>
          <Stack gap="sm">
            <Group justify="space-between" wrap="wrap" gap="xs">
              <Group gap="xs">
                <FileText size={18} />
                <Title order={2}>{c.docTitle}</Title>
              </Group>
              <Badge color="teal" variant="light">
                POST /api/linggo/parse-file
              </Badge>
            </Group>
            <Text c="dimmed">
              {c.docDesc}
            </Text>
            <CliCopyBar
              compact
              label={c.aiLabelDocParser}
              prompt={c.aiPromptDocParser}
            />
            <FileInput
              label={c.fileLabel}
              placeholder={c.filePlaceholder}
              leftSection={<Upload size={14} />}
              value={parseFile}
              onChange={setParseFile}
              accept=".txt,.md,.csv,.json"
            />
            <Group justify="flex-end">
              <Button
                color="blue"
                disabled={!parseFile}
                loading={parsing}
                onClick={() => void handleParseFile()}
              >
                {c.parseBtn}
              </Button>
            </Group>
            {parsedOutput && (
              <Code block style={{ fontSize: 12, maxHeight: 220, overflow: 'auto', maxWidth: '100%' }}>
                {parsedOutput}
              </Code>
            )}
          </Stack>
        </Card>

        <Card withBorder radius="md" p="lg" style={{ minWidth: 0 }}>
          <Stack gap="sm">
            <Group justify="space-between" wrap="wrap" gap="xs">
              <Title order={2}>{c.i18nTitle}</Title>
              <Badge color="teal" variant="light">
                {c.i18nBadge}
              </Badge>
            </Group>
            <Text c="dimmed">{c.i18nDesc}</Text>
            <Group gap="xs" wrap="wrap">
              <Badge variant="outline" color="gray">
                {c.i18nCurrentPrefix}
                {meta.label} ({locale})
              </Badge>
              <Text size="xs" c="dimmed">
                {c.i18nHint}
              </Text>
            </Group>
            <Code block style={{ fontSize: 12, overflowX: 'auto', maxWidth: '100%' }}>
{`import { LingGoLocaleProvider, LingGoLocaleSwitcher } from '@/lib/linggo-i18n';

// Wrap root layout + place switcher in header
<LingGoLocaleProvider>
  <LingGoLocaleSwitcher />
  {children}
</LingGoLocaleProvider>`}
            </Code>
            <CliCopyBar
              compact
              label={c.aiLabelI18n}
              prompt={c.aiPromptI18n}
            />
          </Stack>
        </Card>
      </Stack>

      {/* 3. 依赖本机硬件/权限/游戏环境的 3 个工具插件样例卡 */}
      <Stack gap="md">
        <Card withBorder radius="md" p="lg" style={{ minWidth: 0 }}>
          <Stack gap="sm">
            <Group justify="space-between" wrap="wrap" gap="xs">
              <Group gap="xs">
                <Tv size={16} />
                <Title order={2} style={{ fontSize: 16 }}>
                  vision-hybrid
                </Title>
              </Group>
              <Badge variant="light" color="gray">
                {c.visionHybridBadge}
              </Badge>
            </Group>
            <Text size="sm" c="dimmed">
              {c.visionHybridDesc}
            </Text>
            <Code block style={{ fontSize: 12, overflowX: 'auto', maxWidth: '100%' }}>
{`{
  "text": "开始战斗",
  "lang": "zh-Hans",
  "cx": 960,
  "cy": 842,
  "fallback": "match_template"
}`}
            </Code>
            <CliCopyBar
              compact
              label={c.aiLabelVisionHybrid}
              prompt={c.aiPromptVisionHybrid}
            />
          </Stack>
        </Card>

        <Card withBorder radius="md" p="lg" style={{ minWidth: 0 }}>
          <Stack gap="sm">
            <Group justify="space-between" wrap="wrap" gap="xs">
              <Group gap="xs">
                <Network size={16} />
                <Title order={2} style={{ fontSize: 16 }}>
                  net-observer
                </Title>
              </Group>
              <Badge variant="light" color="gray">
                {c.netBadge}
              </Badge>
            </Group>
            <Text size="sm" c="dimmed">
              {c.netDesc}
            </Text>
            <Code block style={{ fontSize: 12, overflowX: 'auto', maxWidth: '100%' }}>
{`{
  "action": "claim_mail",
  "c2s_msg_id": 1024,
  "s2c_ack_id": 1025,
  "rtt_ms": 48
}`}
            </Code>
            <CliCopyBar
              compact
              label={c.aiLabelNet}
              prompt={c.aiPromptNet}
            />
          </Stack>
        </Card>

        <Card withBorder radius="md" p="lg" style={{ minWidth: 0 }}>
          <Stack gap="sm">
            <Group justify="space-between" wrap="wrap" gap="xs">
              <Group gap="xs">
                <ShieldCheck size={16} />
                <Title order={2} style={{ fontSize: 16 }}>
                  game-qa-kit
                </Title>
              </Group>
              <Badge variant="light" color="gray">
                {c.qaBadge}
              </Badge>
            </Group>
            <Text size="sm" c="dimmed">
              {c.qaDesc}
            </Text>
            <Code block style={{ fontSize: 12, overflowX: 'auto', maxWidth: '100%' }}>
{`{
  "tier": "TIER_2",
  "verdict": "NEEDS_CLARIFY",
  "beforeShot": "step_04_before.png",
  "afterShot": "step_04_after.png"
}`}
            </Code>
            <CliCopyBar
              compact
              label={c.aiLabelQa}
              prompt={c.aiPromptQa}
            />
          </Stack>
        </Card>
      </Stack>
    </Stack>
  );
}
