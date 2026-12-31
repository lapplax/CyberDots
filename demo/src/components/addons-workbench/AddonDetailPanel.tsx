'use client';

import { Badge, Button, Code, FileInput, Group, Image, Stack, Text, Title } from '@mantine/core';
import {
  Bot,
  Crosshair,
  FileText,
  Globe,
  Image as ImageIcon,
  Network,
  Play,
  RefreshCw,
  ScanSearch,
  ShieldCheck,
  Tv,
  Upload,
} from 'lucide-react';
import CliCopyBar from '@/components/CliCopyBar';
import LiveViewportCard, { type LiveViewportPoint } from '@/components/LiveViewportCard';
import type { LocaleMeta, SiteLocale } from '@/lib/linggo-i18n';
import type { AddonCatalogItem, AddonGroup, AddonId } from './catalog';
import type { AddonsWbCopy } from './presets-types';

export interface AddonRunResult {
  ok: boolean;
  action: string;
  summary?: string;
  outputText?: string;
  inspectImageUrl?: string | null;
  message?: string;
}

export function getAddonIcon(id: AddonId, size = 16) {
  switch (id) {
    case 'addon-live-viewport':
      return <Tv size={size} />;
    case 'addon-image-tools':
      return <ImageIcon size={size} />;
    case 'addon-vision-diff':
      return <Play size={size} />;
    case 'addon-vision-locate':
      return <Crosshair size={size} />;
    case 'addon-doc-parser':
      return <FileText size={size} />;
    case 'addon-i18n':
      return <Globe size={size} />;
    case 'addon-vision-hybrid':
      return <ScanSearch size={size} />;
    case 'addon-net-observer':
      return <Network size={size} />;
    case 'addon-game-qa-kit':
      return <ShieldCheck size={size} />;
    case 'addon-tool-loopback':
      return <RefreshCw size={size} />;
    case 'addon-pi-runner':
      return <Bot size={size} />;
  }
}

export function getGroupBadgeColor(group: AddonGroup): string {
  if (group === 'live') return 'teal';
  if (group === 'server') return 'blue';
  return 'gray';
}

export function AddonDetailPanel({
  item,
  copy,
  locale,
  meta,
  colorScheme,
  pickedCoord,
  onPickCoord,
  runningAction,
  addonResult,
  onRunVisionAction,
  parseFile,
  onSelectParseFile,
  parsing,
  parsedOutput,
  onParseFile,
}: {
  item: AddonCatalogItem;
  copy: AddonsWbCopy;
  locale: SiteLocale;
  meta: LocaleMeta;
  colorScheme: 'light' | 'dark';
  pickedCoord: LiveViewportPoint | null;
  onPickCoord: (pt: LiveViewportPoint) => void;
  runningAction: string | null;
  addonResult: AddonRunResult | null;
  onRunVisionAction: (action: string) => void;
  parseFile: File | null;
  onSelectParseFile: (file: File | null) => void;
  parsing: boolean;
  parsedOutput: string;
  onParseFile: () => void;
}) {
  const itemCopy = copy.items[item.id];
  const activeVisionResult =
    addonResult && item.actions?.includes(addonResult.action) ? addonResult : null;

  return (
    <div className="addons-detail-shell">
      <div className="addons-detail-header">
        <div style={{ minWidth: 0, flex: '1 1 320px' }}>
          <Group gap="xs" wrap="wrap" mb={6}>
            {getAddonIcon(item.id, 18)}
            <Title order={3} style={{ fontSize: 17 }}>
              {itemCopy.title}
            </Title>
            <Badge size="xs" variant="outline" color="gray" style={{ fontFamily: 'monospace' }}>
              {item.id}
            </Badge>
            <Badge size="xs" variant="light" color={getGroupBadgeColor(item.group)}>
              {copy.groupBadges[item.group]}
            </Badge>
          </Group>
          <Text size="sm" c="dimmed" style={{ lineHeight: 1.6 }}>
            {itemCopy.desc}
          </Text>
        </div>
      </div>

      <Stack gap="md">
        {item.id === 'addon-live-viewport' && (
          <LiveViewportCard
            title={itemCopy.title}
            streamUrl={`/api/demo/live-stream?theme=${colorScheme}`}
            snapshotUrl={`/api/demo/live-snapshot?theme=${colorScheme}`}
            logicalWidth={1920}
            logicalHeight={1080}
            storageKey="linggo_demo_live_viewport_v1"
            pickedCoord={pickedCoord}
            onPickCoord={onPickCoord}
            captionLeft={copy.captionLeft}
            captionRight={
              pickedCoord ? copy.pickedPrefix(pickedCoord.x, pickedCoord.y) : copy.pickPrompt
            }
          />
        )}

        {item.actions && item.actions.length > 0 && (
          <Stack gap="sm">
            <Text size="xs" c="dimmed">
              {copy.runPromptHint}
            </Text>
            <Group gap="xs" wrap="wrap">
              {item.actions.map((act) => (
                <Button
                  key={act}
                  size="sm"
                  color={act === 'image_match_slices' ? 'blue' : undefined}
                  variant={act === 'image_match_slices' ? 'filled' : 'default'}
                  loading={runningAction === act}
                  leftSection={getAddonIcon(item.id, 14)}
                  onClick={() => onRunVisionAction(act)}
                >
                  {act}
                </Button>
              ))}
            </Group>

            {activeVisionResult && (
              <Stack gap="xs" mt={4}>
                <Group justify="space-between" wrap="wrap" gap="xs">
                  <Text size="sm" fw={600}>
                    {activeVisionResult.action} ·{' '}
                    {activeVisionResult.ok ? copy.execOk : copy.execFail}
                  </Text>
                  {activeVisionResult.summary && (
                    <Badge variant="light" color={activeVisionResult.ok ? 'teal' : 'red'}>
                      {activeVisionResult.summary}
                    </Badge>
                  )}
                </Group>
                {activeVisionResult.inspectImageUrl && (
                  <Image
                    src={activeVisionResult.inspectImageUrl}
                    alt={activeVisionResult.action}
                    radius="sm"
                    mah={220}
                    fit="contain"
                    style={{
                      border: '1px solid var(--mantine-color-default-border)',
                      background: '#111',
                    }}
                  />
                )}
                <Code
                  block
                  style={{ fontSize: 12, maxHeight: 220, overflow: 'auto', maxWidth: '100%' }}
                >
                  {activeVisionResult.outputText || activeVisionResult.message || '(empty)'}
                </Code>
              </Stack>
            )}
          </Stack>
        )}

        {item.id === 'addon-doc-parser' && (
          <Stack gap="sm">
            <FileInput
              label={copy.fileLabel}
              placeholder={copy.filePlaceholder}
              leftSection={<Upload size={14} />}
              value={parseFile}
              onChange={onSelectParseFile}
              accept=".txt,.md,.csv,.json"
            />
            <Group justify="flex-end">
              <Button
                color="blue"
                size="sm"
                disabled={!parseFile}
                loading={parsing}
                onClick={onParseFile}
              >
                {copy.parseBtn}
              </Button>
            </Group>
            {parsedOutput && (
              <Code
                block
                style={{ fontSize: 12, maxHeight: 220, overflow: 'auto', maxWidth: '100%' }}
              >
                {parsedOutput}
              </Code>
            )}
          </Stack>
        )}

        {item.id === 'addon-i18n' && (
          <Stack gap="sm">
            <Group gap="xs" wrap="wrap">
              <Badge variant="outline" color="gray">
                {copy.i18nCurrentPrefix}
                {meta.label} ({locale})
              </Badge>
              <Text size="xs" c="dimmed">
                {copy.i18nHint}
              </Text>
            </Group>
            {item.sampleCode && (
              <Code block style={{ fontSize: 12, overflowX: 'auto', maxWidth: '100%' }}>
                {item.sampleCode}
              </Code>
            )}
          </Stack>
        )}

        {(item.group === 'local' || item.group === 'server') && (
          <Stack gap="sm">
            <div>
              <Text size="xs" fw={600} c="dimmed" mb={6}>
                {copy.depsLabel}
              </Text>
              <Group gap={6} wrap="wrap">
                {item.deps.map((dep) => (
                  <Badge key={dep} size="xs" variant="light" color="gray">
                    {dep}
                  </Badge>
                ))}
              </Group>
            </div>
            {item.sampleCode && (
              <div>
                <Text size="xs" fw={600} c="dimmed" mb={6}>
                  {copy.sampleCodeLabel}
                </Text>
                <Code block style={{ fontSize: 12, overflowX: 'auto', maxWidth: '100%' }}>
                  {item.sampleCode}
                </Code>
              </div>
            )}
          </Stack>
        )}

        <CliCopyBar compact label={itemCopy.aiLabel} prompt={itemCopy.aiPrompt} />
      </Stack>
    </div>
  );
}
