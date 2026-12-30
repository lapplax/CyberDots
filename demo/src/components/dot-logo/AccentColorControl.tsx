'use client';

import { useEffect, useState } from 'react';
import {
  ColorPicker,
  Group,
  Popover,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
  Tooltip,
  UnstyledButton,
} from '@mantine/core';

export type DotAccentMode = 'mono' | 'gold' | 'custom';

export const DEFAULT_CUSTOM_ACCENT = '#2563eb';

export const CYBER_ACCENT_SWATCHES: readonly string[] = [
  '#2563eb',
  '#22d3ee',
  '#f6ce18',
  '#22c55e',
  '#f97316',
  '#ec4899',
  '#a855f7',
  '#f5f5f3',
];

export function normalizeHexColor(
  raw: string | undefined,
  fallback = DEFAULT_CUSTOM_ACCENT
): string {
  const trimmed = (raw ?? '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) return `#${trimmed.toLowerCase()}`;
  const short = trimmed.match(/^#?([0-9a-fA-F]{3})$/);
  if (short) {
    const [r, g, b] = short[1].toLowerCase().split('');
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fallback;
}

export function AccentColorControl({
  accent,
  customColor,
  monoLabel,
  goldLabel,
  customLabel,
  pickerAriaLabel,
  hexInputLabel,
  onAccentChange,
  onCustomColorChange,
}: {
  accent: DotAccentMode;
  customColor: string;
  monoLabel: string;
  goldLabel: string;
  customLabel: string;
  pickerAriaLabel: string;
  hexInputLabel: string;
  onAccentChange: (next: DotAccentMode) => void;
  onCustomColorChange: (hex: string) => void;
}) {
  const normalized = normalizeHexColor(customColor);
  const [opened, setOpened] = useState(false);
  const [draftHex, setDraftHex] = useState(normalized);

  useEffect(() => {
    setDraftHex(normalized);
  }, [normalized]);

  const applyHex = (val: string) => {
    setDraftHex(val);
    const trimmed = val.trim();
    if (/^#?([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/.test(trimmed)) {
      onCustomColorChange(normalizeHexColor(trimmed));
      if (accent !== 'custom') onAccentChange('custom');
    }
  };

  return (
    <Group gap={6} wrap="nowrap">
      <SegmentedControl
        size="xs"
        value={accent}
        onChange={(v) => onAccentChange(v as DotAccentMode)}
        data={[
          { label: monoLabel, value: 'mono' },
          { label: goldLabel, value: 'gold' },
          { label: customLabel, value: 'custom' },
        ]}
      />

      <Popover
        opened={opened}
        onChange={setOpened}
        position="bottom-end"
        withArrow
        shadow="md"
        withinPortal
      >
        <Popover.Target>
          <Tooltip label={`${pickerAriaLabel} (${normalized})`} withArrow>
            <UnstyledButton
              type="button"
              aria-label={pickerAriaLabel}
              onClick={() => {
                if (accent !== 'custom') onAccentChange('custom');
                setOpened((o) => !o);
              }}
              style={{
                width: 26,
                height: 26,
                borderRadius: 7,
                padding: 3,
                border:
                  accent === 'custom'
                    ? `1.5px solid ${normalized}`
                    : '1px solid var(--cyberdots-border-strong, rgba(161, 161, 170, 0.35))',
                background: 'var(--cyberdots-surface, transparent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                cursor: 'pointer',
              }}
            >
              <span
                style={{
                  width: '100%',
                  height: '100%',
                  borderRadius: 4,
                  background: normalized,
                  boxShadow: 'inset 0 0 0 1px rgba(0, 0, 0, 0.14)',
                }}
              />
            </UnstyledButton>
          </Tooltip>
        </Popover.Target>

        <Popover.Dropdown p="sm" style={{ width: 236 }}>
          <Stack gap="xs">
            <Group justify="space-between" align="center">
              <Text size="xs" fw={600}>
                {pickerAriaLabel}
              </Text>
              <Text size="xs" c="dimmed" style={{ fontFamily: 'monospace' }}>
                {normalized}
              </Text>
            </Group>

            <ColorPicker
              format="hex"
              size="sm"
              fullWidth
              value={normalized}
              onChange={(hex) => {
                const clean = normalizeHexColor(hex, normalized);
                setDraftHex(clean);
                onCustomColorChange(clean);
                if (accent !== 'custom') onAccentChange('custom');
              }}
              swatches={[...CYBER_ACCENT_SWATCHES]}
              swatchesPerRow={8}
            />

            <TextInput
              size="xs"
              aria-label={hexInputLabel}
              placeholder="#2563eb"
              value={draftHex}
              onChange={(e) => applyHex(e.currentTarget.value)}
              onBlur={() => setDraftHex(normalized)}
              styles={{
                input: {
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                  fontSize: 12,
                },
              }}
            />
          </Stack>
        </Popover.Dropdown>
      </Popover>
    </Group>
  );
}
