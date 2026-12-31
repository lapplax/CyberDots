'use client';

import type { CSSProperties } from 'react';
import { Badge, Card, Group, SegmentedControl, SimpleGrid, Stack, Text } from '@mantine/core';
import { Lock } from 'lucide-react';
import AdminDotButton from '@/components/admin/AdminDotButton';
import { useAdminSiteTheme, type AdminSiteThemeKey } from '@/components/admin/AdminThemeProvider';
import AdminThemeToggle from '@/components/admin/AdminThemeToggle';
import { LingGoDotPerimeterOverlay } from '@/components/linggo/effects';
import type { ShowcaseCopy } from './constants';

export function ThemeControls({
  copy,
  justify = 'flex-end',
}: {
  copy: ShowcaseCopy;
  justify?: 'center' | 'flex-end';
}) {
  const { siteTheme, setSiteTheme } = useAdminSiteTheme();

  return (
    <Group gap="xs" align="center" justify={justify} wrap="wrap">
      <SegmentedControl
        size="xs"
        aria-label={copy.canvas.themePresetAria}
        value={siteTheme}
        onChange={(v) => {
          const next: AdminSiteThemeKey = v === 'blue' ? 'blue' : 'mtai';
          setSiteTheme(next);
        }}
        data={[
          {
            value: 'mtai',
            label: (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
                <span
                  aria-hidden="true"
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '999px',
                    background: 'currentColor',
                    opacity: 0.85,
                    flexShrink: 0,
                  }}
                />
                <span>{copy.canvas.themePresetMtai}</span>
              </span>
            ),
          },
          {
            value: 'blue',
            label: (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
                <span
                  aria-hidden="true"
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '999px',
                    background: '#2563eb',
                    flexShrink: 0,
                  }}
                />
                <span>{copy.canvas.themePresetBlue}</span>
              </span>
            ),
          },
        ]}
      />
      <AdminThemeToggle />
    </Group>
  );
}

export function StatusCardsGrid({
  copy,
  variant = 'sheen',
  cardActionNotice,
  onActionNotice,
}: {
  copy: ShowcaseCopy;
  variant?: 'sheen' | 'perimeter';
  cardActionNotice: string | null;
  onActionNotice: (notice: string) => void;
}) {
  const isSheen = variant === 'sheen';
  const isPerimeter = variant === 'perimeter';
  const sheenCls = isSheen ? ' cyberdots-card-sheen' : '';
  const cardBaseStyle: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    position: 'relative',
    overflow: isSheen ? 'hidden' : 'visible',
  };

  return (
    <Stack gap="sm">
      {cardActionNotice && (
        <Group justify="flex-end">
          <Badge variant="light" size="sm">
            {cardActionNotice}
          </Badge>
        </Group>
      )}
      <SimpleGrid cols={{ base: 1, md: 3 }} spacing="md">
        <Card
          withBorder
          radius="md"
          p="lg"
          className={`demo-hub-card${sheenCls}`}
          style={cardBaseStyle}
        >
          {isPerimeter && <LingGoDotPerimeterOverlay radius={8} hoverOnly />}
          <Group justify="space-between" mb={6} wrap="nowrap" gap="xs">
            <Text fw={600} style={{ fontSize: 15, minWidth: 0 }}>{copy.statusCards.active.title}</Text>
            <Badge color="teal" variant="light" style={{ flexShrink: 0 }}>{copy.statusCards.active.badge}</Badge>
          </Group>
          <Text size="xs" c="dimmed" mb="lg" style={{ flex: 1 }}>
            {isSheen ? copy.statusCards.active.descSheen : copy.statusCards.active.descPerimeter}
          </Text>
          <Group justify="flex-end">
            <AdminDotButton
              direction="right"
              onClick={() => onActionNotice(copy.statusCards.active.notice)}
            >
              {copy.statusCards.active.btn}
            </AdminDotButton>
          </Group>
        </Card>

        <Card
          withBorder
          radius="md"
          p="lg"
          className={`demo-hub-card cyberdots-hub-card-fresh${sheenCls}`}
          style={cardBaseStyle}
        >
          {isPerimeter && <LingGoDotPerimeterOverlay radius={8} hoverOnly tone="amber" />}
          <Group justify="space-between" mb={6} wrap="nowrap" gap="xs">
            <Text fw={600} style={{ fontSize: 15, minWidth: 0 }}>{copy.statusCards.fresh.title}</Text>
            <Badge color="yellow" variant="light" style={{ flexShrink: 0 }}>{copy.statusCards.fresh.badge}</Badge>
          </Group>
          <Text size="xs" c="dimmed" mb="lg" style={{ flex: 1 }}>
            {isSheen ? copy.statusCards.fresh.descSheen : copy.statusCards.fresh.descPerimeter}
          </Text>
          <Group justify="flex-end">
            <AdminDotButton
              direction="right"
              tone="fresh"
              onClick={() => onActionNotice(copy.statusCards.fresh.notice)}
            >
              {copy.statusCards.fresh.btn}
            </AdminDotButton>
          </Group>
        </Card>

        <Card
          withBorder
          radius="md"
          p="lg"
          className={`demo-hub-card cyberdots-hub-card-archived${sheenCls}`}
          style={cardBaseStyle}
        >
          {isPerimeter && <LingGoDotPerimeterOverlay radius={8} hoverOnly />}
          <Group justify="space-between" mb={6} wrap="nowrap" gap="xs">
            <Text fw={600} c="dimmed" style={{ fontSize: 15, minWidth: 0 }}>{copy.statusCards.archived.title}</Text>
            <Badge color="gray" variant="outline" style={{ flexShrink: 0 }} leftSection={<Lock size={11} />}>{copy.statusCards.archived.badge}</Badge>
          </Group>
          <Text size="xs" c="dimmed" mb="lg" style={{ flex: 1 }}>
            {isSheen ? copy.statusCards.archived.descSheen : copy.statusCards.archived.descPerimeter}
          </Text>
          <Group justify="flex-end">
            <AdminDotButton
              direction="right"
              tone="archived"
              onClick={() => onActionNotice(copy.statusCards.archived.notice)}
            >
              {copy.statusCards.archived.btn}
            </AdminDotButton>
          </Group>
        </Card>
      </SimpleGrid>
    </Stack>
  );
}
