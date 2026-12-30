'use client';

import { Badge, Box, Button, Group, SimpleGrid, Stack, Text } from '@mantine/core';
import { ArrowRight, Sparkles } from 'lucide-react';
import CliCopyBar from '@/components/CliCopyBar';
import AdminDotButton from '@/components/admin/AdminDotButton';
import {
  DotMatrixInlineLoader,
  FloatingDotSyncPill,
  LingGoMark,
  triggerDotWipe,
} from '@/components/linggo/effects';
import type { DocId, LandingTab } from '@/lib/showcase-copy';
import type { DemoStatusResponse, LandingCopy, ShowcaseCopy } from './constants';
import { StatusCardsGrid, ThemeControls } from './ShowcaseShared';

export function LandingView({
  version,
  subtitleLines,
  landingCopy,
  copy,
  landingTab,
  onLandingTabChange,
  cardActionNotice,
  onActionNotice,
  status,
  onOpenDoc,
  onOpenDrawer,
}: {
  version: string;
  subtitleLines: readonly string[];
  landingCopy: LandingCopy;
  copy: ShowcaseCopy;
  landingTab: LandingTab;
  onLandingTabChange: (tab: LandingTab) => void;
  cardActionNotice: string | null;
  onActionNotice: (notice: string) => void;
  status: DemoStatusResponse | null;
  onOpenDoc: (id: DocId) => void;
  onOpenDrawer: () => void;
}) {
  return (
    <main className="landing-container">
      <section className="landing-hero">
        <button
          type="button"
          className="landing-eyebrow"
          onClick={() => onOpenDoc('getting-started')}
        >
          <span className="landing-eyebrow-dot" />
          <span>
            v{version} · {landingCopy.hero.eyebrowSuffix}
          </span>
          <ArrowRight size={13} />
        </button>

        <h1 className="landing-title">
          {landingCopy.hero.titleLines[0]}
          <br />
          {landingCopy.hero.titleLines[1]}
        </h1>

        <p className="landing-subtitle">
          {subtitleLines[0]}
          <br className="landing-subtitle-br" />
          {subtitleLines[1]}
        </p>

        <div className="landing-actions">
          <AdminDotButton direction="right" onClick={() => onOpenDoc('getting-started')}>
            {copy.hero.primaryCta}
          </AdminDotButton>
          <Button variant="default" onClick={() => onOpenDoc('buttons')}>
            {copy.hero.secondaryCta}
          </Button>
          <Button variant="subtle" onClick={onOpenDrawer} leftSection={<LingGoMark className="h-[15px] w-[15px]" tone="current" />}>
            {copy.hero.aiCta}
          </Button>
        </div>

        <Box mt="xs">
          <CliCopyBar
            label={copy.hero.cliLabel}
            prompt={copy.hero.cliPrompt}
          />
        </Box>
      </section>

      {/* shadcn 风格首页实时交互画布 */}
      <section aria-label={copy.canvas.sectionAria}>
        <div className="landing-showcase-tabs">
          <div className="landing-tab-list" role="tablist">
            {copy.canvas.tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={landingTab === t.id}
                className="landing-tab-btn"
                data-active={landingTab === t.id ? 'true' : undefined}
                onClick={() => onLandingTabChange(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <Button
            size="xs"
            variant="subtle"
            rightSection={<ArrowRight size={13} />}
            onClick={() =>
              onOpenDoc(
                landingTab === 'cards'
                  ? 'cards'
                  : landingTab === 'theme'
                    ? 'tokens'
                    : landingTab === 'effects'
                      ? 'effects'
                      : 'core',
              )
            }
          >
            {copy.canvas.viewFullDoc}
          </Button>
        </div>

        <div className="landing-canvas">
          <div className="landing-canvas-topbar">
            <Group gap="xs">
              <Badge color="teal" variant="light" size="xs">
                {copy.canvas.livePreviewBadge}
              </Badge>
              <Text size="xs" c="dimmed">
                {copy.canvas.topDescriptions[landingTab]}
              </Text>
            </Group>
            <Text size="xs" c="dimmed" style={{ fontFamily: 'monospace' }}>
              {copy.canvas.topTags[landingTab]}
            </Text>
          </div>

          <div className="landing-canvas-body">
            {landingTab === 'cards' && (
              <StatusCardsGrid
                copy={copy}
                cardActionNotice={cardActionNotice}
                onActionNotice={onActionNotice}
              />
            )}

            {landingTab === 'theme' && (
              <Stack gap="lg">
                <Group justify="space-between" align="center" wrap="wrap" gap="md">
                  <div>
                    <Text fw={600} size="sm" mb={4}>
                      {copy.canvas.themeTitle}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {copy.canvas.themeDesc}
                    </Text>
                  </div>
                  <ThemeControls copy={copy} justify="flex-end" />
                </Group>
                <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
                  {copy.canvas.themeSwatches.map((sw) => (
                    <Box
                      key={sw.token}
                      p="sm"
                      style={{
                        borderRadius: 8,
                        border: '1px solid var(--cyberdots-border)',
                      }}
                    >
                      <Box
                        mb={8}
                        style={{
                          height: 36,
                          borderRadius: 6,
                          background: sw.bg,
                          border: '1px solid var(--cyberdots-border)',
                        }}
                      />
                      <Text size="xs" fw={600}>{sw.label}</Text>
                      <Text size="xs" c="dimmed" style={{ fontFamily: 'monospace', fontSize: 11 }}>
                        {sw.token}
                      </Text>
                    </Box>
                  ))}
                </SimpleGrid>
              </Stack>
            )}

            {landingTab === 'effects' && (
              <Stack gap="lg" align="center" py="md">
                <Group gap="md" wrap="wrap" justify="center">
                  <AdminDotButton
                    direction="right"
                    onClick={() => triggerDotWipe()}
                  >
                    {copy.canvas.effectsTriggerBtn}
                  </AdminDotButton>
                  <Button
                    variant="default"
                    leftSection={<Sparkles size={14} />}
                    onClick={() => onOpenDoc('effects')}
                  >
                    {copy.canvas.effectsViewAllBtn}
                  </Button>
                </Group>
                <Group gap="xl" wrap="wrap" justify="center">
                  <DotMatrixInlineLoader label={copy.canvas.effectsLoaderLabel} />
                  <FloatingDotSyncPill label={copy.canvas.effectsSyncLabel} />
                </Group>
              </Stack>
            )}

            {landingTab === 'agent' && (
              <Group justify="space-between" align="center" wrap="wrap" gap="lg">
                <Stack gap={6} style={{ maxWidth: 520 }}>
                  <Group gap="xs">
                    <Badge color="teal" variant="light" size="xs">{copy.canvas.agentZeroMantineBadge}</Badge>
                    <Badge color="gray" variant="light" size="xs">
                      {copy.canvas.formatAgentStatsBadge(status?.conversationCount ?? 0, status?.tools?.length ?? 0)}
                    </Badge>
                  </Group>
                  <Text fw={600} size="md">
                    {copy.canvas.agentTitle}
                  </Text>
                  <Text size="xs" c="dimmed" style={{ lineHeight: 1.65 }}>
                    {copy.canvas.agentDesc}
                  </Text>
                </Stack>
                <Group gap="sm">
                  <AdminDotButton direction="right" onClick={onOpenDrawer}>
                    {copy.canvas.agentOpenDrawerBtn}
                  </AdminDotButton>
                  <Button variant="default" onClick={() => onOpenDoc('addons')}>
                    {copy.canvas.agentDebugAddonsBtn}
                  </Button>
                </Group>
              </Group>
            )}
          </div>
        </div>
      </section>

      {/* 底部极简三栏特性带 */}
      <section className="landing-pillars" aria-label={copy.canvas.pillarsAria}>
        {landingCopy.pillars.map((pillar) => (
          <div
            key={pillar.docId}
            className="landing-pillar"
            onClick={() => onOpenDoc(pillar.docId)}
          >
            <Badge color={pillar.badgeColor} variant="light" size="xs" w="fit-content">
              {pillar.badge}
            </Badge>
            <div className="landing-pillar-title">
              <span>{pillar.title}</span>
              <ArrowRight size={15} />
            </div>
            <p className="landing-pillar-desc">{pillar.desc}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
