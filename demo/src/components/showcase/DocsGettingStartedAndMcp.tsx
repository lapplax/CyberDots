'use client';

import { useState } from 'react';
import { Accordion, Badge, Box, Group, SegmentedControl, Stack, Table, Text } from '@mantine/core';
import CliCopyBar from '@/components/CliCopyBar';
import { DocSection } from '@/components/DocPreview';
import type { ShowcaseCopy } from './constants';

export function DocsGettingStartedAndMcp({
  activeDoc,
  copy,
}: {
  activeDoc: 'getting-started' | 'mcp';
  copy: ShowcaseCopy;
}) {
  const [installTrack, setInstallTrack] = useState<'agnostic' | 'mantine'>('agnostic');

  if (activeDoc === 'getting-started') {
    return (
      <>
        <DocSection
          id="architecture"
          title={copy.docs.gettingStarted.archTitle}
          description={copy.docs.gettingStarted.archDesc}
        >
          <div className="docs-table-wrap"><Table.ScrollContainer minWidth={680}>
            <Table highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  {copy.docs.gettingStarted.archHeaders.map((header) => (
                    <Table.Th key={header}>{header}</Table.Th>
                  ))}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {copy.docs.gettingStarted.archRows.map((row) => (
                  <Table.Tr key={row.module}>
                    <Table.Td fw={600} className="docs-table-cell-nowrap">
                      {row.module}
                    </Table.Td>
                    <Table.Td style={{ minWidth: 190 }}>
                      <span>
                        {row.items.map((item, idx) => (
                          <span key={item}>
                            {idx > 0 && ' · '}
                            <code>{item}</code>
                          </span>
                        ))}
                      </span>
                      {row.itemSuffix && (
                        <span
                          style={{
                            display: 'block',
                            marginTop: 2,
                            fontSize: 12,
                            color: 'var(--cyberdots-text-muted)',
                          }}
                        >
                          {row.itemSuffix}
                        </span>
                      )}
                    </Table.Td>
                    <Table.Td className="docs-table-cell-nowrap">
                      <Badge color={row.badgeColor} variant="light" size="xs">
                        {row.badge}
                      </Badge>
                    </Table.Td>
                    <Table.Td className="docs-table-desc">{row.capability}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer></div>
        </DocSection>

        <DocSection
          id="install"
          title={copy.docs.gettingStarted.installTitle}
          description={copy.docs.gettingStarted.installDesc}
        >
          <Stack gap="sm">
            <SegmentedControl
              size="xs"
              w="fit-content"
              value={installTrack}
              onChange={(v) => setInstallTrack(v as 'agnostic' | 'mantine')}
              data={[
                { label: copy.docs.gettingStarted.installTrackAgnostic, value: 'agnostic' },
                { label: copy.docs.gettingStarted.installTrackMantine, value: 'mantine' },
              ]}
            />
            {installTrack === 'agnostic' ? (
              <CliCopyBar
                label={copy.docs.gettingStarted.installLabelAgnostic}
                prompt={copy.docs.gettingStarted.installPromptAgnostic}
              />
            ) : (
              <CliCopyBar
                label={copy.docs.gettingStarted.installLabelMantine}
                prompt={copy.docs.gettingStarted.installPromptMantine}
              />
            )}
          </Stack>
        </DocSection>

        <DocSection
          id="workflow"
          title={copy.docs.gettingStarted.workflowTitle}
          description={copy.docs.gettingStarted.workflowDesc}
        >
          <Stack gap="xs">
            <CliCopyBar
              compact
              label={copy.docs.gettingStarted.upgradeLabel}
              prompt={copy.docs.gettingStarted.upgradePrompt}
            />
            <CliCopyBar
              compact
              label={copy.docs.gettingStarted.diffLabel}
              prompt={copy.docs.gettingStarted.diffPrompt}
            />
          </Stack>
        </DocSection>
      </>
    );
  }

  return (
    <>
      <DocSection
        id="mcp-config"
        title={copy.docs.mcp.configTitle}
        description={copy.docs.mcp.configDesc}
      >
        <Stack gap="sm">
          <Box
            p="md"
            style={{
              borderRadius: 10,
              border: '1px solid var(--cyberdots-border)',
              background: 'var(--cyberdots-surface)',
            }}
          >
            <Group justify="space-between" align="center" wrap="wrap" gap="xs" mb={8}>
              <Text size="sm" fw={600}>{copy.docs.mcp.flowTitle}</Text>
              <Badge color="teal" variant="light" size="xs">{copy.docs.mcp.flowBadge}</Badge>
            </Group>
            <Text size="xs" c="dimmed" style={{ lineHeight: 1.7 }}>
              {copy.docs.mcp.flowSteps[0]}
              <br />
              {copy.docs.mcp.flowSteps[1]}
              <br />
              {copy.docs.mcp.flowSteps[2]}
            </Text>
          </Box>

          <Accordion variant="separated" radius="md">
            <Accordion.Item value="manual-ref">
              <Accordion.Control>
                <Text size="xs" fw={500} c="dimmed">
                  {copy.docs.mcp.manualAccordionLabel}
                </Text>
              </Accordion.Control>
              <Accordion.Panel>
                <Text size="xs" c="dimmed" style={{ lineHeight: 1.7 }}>
                  {copy.docs.mcp.manualTextPrefix}
                  <code>https://cyberdots.lapplax.com/index.json</code>
                  {copy.docs.mcp.manualTextMiddle}
                  <code>https://cyberdots.lapplax.com/llms.txt</code>
                  {copy.docs.mcp.manualTextSuffix}
                </Text>
              </Accordion.Panel>
            </Accordion.Item>
          </Accordion>
        </Stack>
      </DocSection>

      <DocSection
        id="mcp-tools"
        title={copy.docs.mcp.toolsTitle}
        description={copy.docs.mcp.toolsDesc}
      >
        <div className="docs-table-wrap">
          <Table.ScrollContainer minWidth={600}>
            <Table highlightOnHover>
              <Table.Thead>
                <Table.Tr>
                  {copy.docs.mcp.toolsHeaders.map((header) => (
                    <Table.Th key={header}>{header}</Table.Th>
                  ))}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {copy.docs.mcp.toolsRows.map((row) => (
                  <Table.Tr key={row.name}>
                    <Table.Td fw={600} className="docs-table-cell-nowrap">
                      {row.name}
                    </Table.Td>
                    <Table.Td className="docs-table-cell-nowrap">
                      <Badge color={row.modeColor} variant="light" size="xs">
                        {row.mode}
                      </Badge>
                    </Table.Td>
                    <Table.Td className="docs-table-desc">{row.desc}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        </div>
      </DocSection>

      <DocSection
        id="mcp-prompts"
        title={copy.docs.mcp.promptsTitle}
        description={copy.docs.mcp.promptsDesc}
      >
        <Stack gap="xs">
          {copy.docs.mcp.prompts.map((promptText) => (
            <CliCopyBar
              key={promptText}
              compact
              label={copy.docs.mcp.promptsCliLabel}
              prompt={promptText}
            />
          ))}
        </Stack>
      </DocSection>
    </>
  );
}
