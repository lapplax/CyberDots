'use client';

import { Badge, Box, Button, Group, SimpleGrid, Stack, Text } from '@mantine/core';
import { Database, RefreshCw } from 'lucide-react';
import AddonsWorkbench from '@/components/AddonsWorkbench';
import AdminControlsPlayground from '@/components/AdminControlsPlayground';
import { DocPreview, DocSection } from '@/components/DocPreview';
import AdminDotButton from '@/components/admin/AdminDotButton';
import { CODE_SNIPPETS, type DemoStatusResponse, type ShowcaseCopy } from './constants';

export function DocsCoreAndAddons({
  activeDoc,
  copy,
  status,
  savingNote,
  onOpenDrawer,
  onAddSampleNote,
  onRefreshStatus,
}: {
  activeDoc: 'controls' | 'core' | 'addons';
  copy: ShowcaseCopy;
  status: DemoStatusResponse | null;
  savingNote: boolean;
  onOpenDrawer: () => void;
  onAddSampleNote: () => void;
  onRefreshStatus: () => void;
}) {
  if (activeDoc === 'controls') {
    return (
      <DocSection
        id="controls-playground"
        title={copy.docs.controls.title}
        description={copy.docs.controls.desc}
      >
        <AdminControlsPlayground />
      </DocSection>
    );
  }

  if (activeDoc === 'addons') {
    return (
      <DocSection
        id="addons-workbench"
        title={copy.docs.addons.title}
        description={copy.docs.addons.desc}
      >
        <AddonsWorkbench />
      </DocSection>
    );
  }

  return (
    <>
      <DocSection
        id="live-runtime"
        title={copy.docs.core.liveTitle}
        description={copy.docs.core.liveDesc}
      >
        <DocPreview align="stretch">
          <Stack gap="md">
            <Group justify="space-between" align="center" wrap="wrap" gap="sm">
              <Group gap="xs">
                <Database size={16} />
                <Text size="sm" fw={600}>
                  {copy.docs.core.storagePrefix}{status?.storage ?? copy.docs.core.storageLoading}
                </Text>
              </Group>
              <Group gap="xs" wrap="wrap">
                <AdminDotButton direction="right" onClick={onOpenDrawer}>
                  {copy.docs.core.openDrawerBtn}
                </AdminDotButton>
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

            <Text size="xs" c="dimmed">
              {copy.docs.core.formatStatsSummary(status?.conversationCount ?? 0, status?.notes?.length ?? 0)}
            </Text>
          </Stack>
        </DocPreview>
      </DocSection>

      <DocSection
        id="registered-tools"
        title={copy.docs.core.toolsTitle}
        description={copy.docs.core.toolsDesc}
      >
        <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
          <Box
            p="md"
            style={{
              borderRadius: 10,
              border: '1px solid var(--cyberdots-border)',
              background: 'var(--cyberdots-surface)',
            }}
          >
            <Text fw={600} size="sm" mb="sm">
              {copy.docs.core.formatRegisteredToolsHeading(status?.tools?.length ?? 0)}
            </Text>
            <Stack gap="xs">
              {(status?.tools ?? []).map((t) => (
                <Group key={t.name} justify="space-between" align="flex-start" wrap="nowrap">
                  <div style={{ minWidth: 0 }}>
                    <Text size="xs" fw={600}>{t.title}</Text>
                    <Text size="xs" c="dimmed" truncate>{t.description}</Text>
                  </div>
                  <Badge
                    size="xs"
                    variant="light"
                    style={{ flexShrink: 0 }}
                    color={
                      t.risk === 'destructive'
                        ? 'red'
                        : t.risk === 'write'
                          ? 'yellow'
                          : 'teal'
                    }
                  >
                    {t.risk}
                  </Badge>
                </Group>
              ))}
            </Stack>
          </Box>

          <Box
            p="md"
            style={{
              borderRadius: 10,
              border: '1px solid var(--cyberdots-border)',
              background: 'var(--cyberdots-surface)',
            }}
          >
            <Text fw={600} size="sm" mb="sm">
              {copy.docs.core.formatDemoNotesHeading(status?.notes?.length ?? 0)}
            </Text>
            {(status?.notes?.length ?? 0) === 0 ? (
              <Text size="xs" c="dimmed">
                {copy.docs.core.emptyNotes}
              </Text>
            ) : (
              <Stack gap="xs">
                {(status?.notes ?? []).slice(0, 6).map((n) => (
                  <Box
                    key={n.id}
                    p="xs"
                    style={{
                      borderRadius: 6,
                      background: 'var(--cyberdots-surface-subtle)',
                    }}
                  >
                    <Text size="xs" fw={600}>{n.title}</Text>
                    <Text size="xs" c="dimmed">{n.content}</Text>
                  </Box>
                ))}
              </Stack>
            )}
          </Box>
        </SimpleGrid>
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
