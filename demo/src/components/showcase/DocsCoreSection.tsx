'use client';

import { useState } from 'react';
import { Badge, Box, Button, Group, Stack, Text } from '@mantine/core';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Database,
  Layers,
  Plus,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { DocPreview, DocSection } from '@/components/DocPreview';
import AdminDotButton from '@/components/admin/AdminDotButton';
import { useLingGoLocale } from '@/lib/linggo-i18n';
import { CODE_SNIPPETS, type DemoStatusResponse, type ShowcaseCopy } from './constants';
import { CORE_EXTRA_COPY } from './core-copy';

const PILLAR_ICONS = [Layers, ShieldAlert, Database] as const;

function formatShortStorage(raw?: string): string {
  if (!raw) return '';
  const idx = raw.indexOf('(');
  return idx > 0 ? raw.slice(0, idx).trim() : raw;
}

export function DocsCoreSection({
  copy,
  status,
  savingNote,
  onOpenDrawer,
  onAddSampleNote,
  onRefreshStatus,
}: {
  copy: ShowcaseCopy;
  status: DemoStatusResponse | null;
  savingNote: boolean;
  onOpenDrawer: () => void;
  onAddSampleNote: () => void;
  onRefreshStatus: () => void;
}) {
  const { locale } = useLingGoLocale();
  const extra = CORE_EXTRA_COPY[locale] ?? CORE_EXTRA_COPY.zh_CN;
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'tools' | 'notes'>('tools');
  const [expandedTool, setExpandedTool] = useState<string | null>(null);

  const handleCopyPrompt = async (idx: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      window.setTimeout(() => {
        setCopiedIdx((prev) => (prev === idx ? null : prev));
      }, 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const getRiskBadge = (risk: string) => {
    if (risk === 'destructive') {
      return { color: 'red', label: extra.riskLabels.destructive };
    }
    if (risk === 'write') {
      return { color: 'yellow', label: extra.riskLabels.write };
    }
    return { color: 'teal', label: extra.riskLabels.read };
  };

  const storageShort = formatShortStorage(status?.storage) || copy.docs.core.storageLoading;
  const toolsList = status?.tools ?? [];
  const notesList = status?.notes ?? [];
  const visibleNotes = notesList.slice(0, 5);

  return (
    <>
      <DocSection
        id="core-overview"
        title={copy.docs.core.liveTitle}
        description={copy.docs.core.liveDesc}
      >
        <Stack gap="md">
          <div className="agent-pillars">
            {extra.pillars.map((pillar, idx) => {
              const Icon = PILLAR_ICONS[idx] ?? Layers;
              return (
                <div key={pillar.title} className="agent-pillar-card">
                  <div className="agent-pillar-icon" aria-hidden="true">
                    <Icon size={15} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <Text size="xs" fw={700} mb={2}>
                      {pillar.title}
                    </Text>
                    <Text size="xs" c="dimmed" style={{ lineHeight: 1.5 }}>
                      {pillar.desc}
                    </Text>
                  </div>
                </div>
              );
            })}
          </div>

          <DocPreview align="stretch">
            <Stack gap="md">
              <Group justify="space-between" align="center" wrap="wrap" gap="sm">
                <AdminDotButton direction="right" onClick={onOpenDrawer}>
                  {copy.docs.core.openDrawerBtn}
                </AdminDotButton>

                <Group gap="xs" wrap="wrap">
                  <Button
                    size="xs"
                    variant="default"
                    loading={savingNote}
                    onClick={onAddSampleNote}
                  >
                    {copy.docs.core.addNoteBtn}
                  </Button>
                  <Button
                    size="xs"
                    variant="subtle"
                    leftSection={<RefreshCw size={13} />}
                    onClick={onRefreshStatus}
                  >
                    {copy.docs.core.refreshBtn}
                  </Button>
                </Group>
              </Group>

              <div className="agent-kpi-row">
                <div className="agent-kpi-tile" title={status?.storage ?? undefined}>
                  <div className="agent-kpi-label">{extra.kpiStorage}</div>
                  <div className="agent-kpi-value">{storageShort}</div>
                </div>
                <div className="agent-kpi-tile">
                  <div className="agent-kpi-label">{extra.kpiConversations}</div>
                  <div className="agent-kpi-value">{status?.conversationCount ?? 0}</div>
                </div>
                <div className="agent-kpi-tile">
                  <div className="agent-kpi-label">{extra.kpiNotesAndTools}</div>
                  <div className="agent-kpi-value">
                    {notesList.length} / {toolsList.length}
                  </div>
                </div>
              </div>

              <div className="agent-try-wrap">
                <Text size="xs" c="dimmed" fw={500}>
                  {extra.tryLabel}
                </Text>
                <div className="agent-try-grid">
                  {extra.tryPrompts.map((item, idx) => (
                    <button
                      key={item.text}
                      type="button"
                      className="agent-try-card"
                      onClick={() => void handleCopyPrompt(idx, item.text)}
                    >
                      <div className="agent-try-card-head">
                        <span>{item.tag}</span>
                        {copiedIdx === idx ? <Check size={12} /> : <Copy size={12} />}
                      </div>
                      <span className="agent-try-card-text">
                        {copiedIdx === idx ? extra.tryCopied : item.text}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </Stack>
          </DocPreview>
        </Stack>
      </DocSection>

      <DocSection
        id="registered-tools"
        title={copy.docs.core.toolsTitle}
        description={copy.docs.core.toolsDesc}
      >
        <div className="agent-inspector-card">
          <div className="agent-inspector-head">
            <Group gap={6} wrap="wrap">
              <button
                type="button"
                className="demo-mobile-pill"
                data-active={inspectorTab === 'tools' ? 'true' : undefined}
                onClick={() => setInspectorTab('tools')}
              >
                {extra.tabTools(toolsList.length)}
              </button>
              <button
                type="button"
                className="demo-mobile-pill"
                data-active={inspectorTab === 'notes' ? 'true' : undefined}
                onClick={() => setInspectorTab('notes')}
              >
                {extra.tabNotes(notesList.length)}
              </button>
            </Group>

            {inspectorTab === 'tools' ? (
              <Text size="xs" c="dimmed">
                {extra.expandHint}
              </Text>
            ) : (
              <Group gap="xs">
                <Text size="xs" c="dimmed">
                  {extra.latestNotesHint(visibleNotes.length, notesList.length)}
                </Text>
                <Button
                  size="compact-xs"
                  variant="subtle"
                  leftSection={<Plus size={12} />}
                  loading={savingNote}
                  onClick={onAddSampleNote}
                >
                  {extra.emptyActionBtn}
                </Button>
              </Group>
            )}
          </div>

          {inspectorTab === 'tools' ? (
            <div>
              {toolsList.map((t) => {
                const riskInfo = getRiskBadge(t.risk);
                const isOpen = expandedTool === t.name;
                return (
                  <button
                    key={t.name}
                    type="button"
                    className="agent-tool-item"
                    aria-expanded={isOpen}
                    onClick={() => setExpandedTool((prev) => (prev === t.name ? null : t.name))}
                  >
                    <div className="agent-tool-item-main">
                      <div className="agent-tool-item-left">
                        {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                        <Text size="xs" fw={600}>
                          {t.title}
                        </Text>
                        <Text
                          size="xs"
                          c="dimmed"
                          style={{ fontFamily: 'monospace', fontSize: 11 }}
                        >
                          {t.name}
                        </Text>
                      </div>
                      <Badge
                        size="xs"
                        variant="light"
                        style={{ flexShrink: 0 }}
                        color={riskInfo.color}
                      >
                        {riskInfo.label}
                      </Badge>
                    </div>
                    {isOpen && <div className="agent-tool-desc">{t.description}</div>}
                  </button>
                );
              })}
            </div>
          ) : visibleNotes.length === 0 ? (
            <Box p="md">
              <Stack gap="sm" align="flex-start">
                <Text size="xs" c="dimmed" style={{ lineHeight: 1.6 }}>
                  {copy.docs.core.emptyNotes}
                </Text>
                <Button
                  size="xs"
                  variant="light"
                  loading={savingNote}
                  onClick={onAddSampleNote}
                >
                  {extra.emptyActionBtn}
                </Button>
              </Stack>
            </Box>
          ) : (
            <div>
              {visibleNotes.map((n) => (
                <div key={n.id} className="agent-note-row">
                  <Text size="xs" fw={600} style={{ flexShrink: 0 }}>
                    {n.title}
                  </Text>
                  <Text size="xs" c="dimmed" truncate style={{ minWidth: 0 }}>
                    {n.content}
                  </Text>
                </div>
              ))}
            </div>
          )}
        </div>
      </DocSection>

      <DocSection
        id="mount-usage"
        title={copy.docs.core.mountTitle}
        description={copy.docs.core.mountDesc}
      >
        <DocPreview code={CODE_SNIPPETS.coreMount} dotted>
          <AdminDotButton direction="right" onClick={onOpenDrawer}>
            {copy.docs.core.mountTriggerBtn}
          </AdminDotButton>
        </DocPreview>
      </DocSection>
    </>
  );
}
