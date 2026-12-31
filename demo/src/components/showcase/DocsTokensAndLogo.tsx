'use client';

import { Box, Group, SimpleGrid, Stack, Table, Text } from '@mantine/core';
import CliCopyBar from '@/components/CliCopyBar';
import BrandDotLogo from '@/components/common/BrandDotLogo';
import CyberDotsMark from '@/components/common/CyberDotsMark';
import { DocPreview, DocSection } from '@/components/DocPreview';
import DotLogoWorkbench from '@/components/DotLogoWorkbench';
import { CODE_SNIPPETS, type ShowcaseCopy } from './constants';
import { ThemeControls } from './ShowcaseShared';

export function DocsTokensAndLogo({
  activeDoc,
  copy,
}: {
  activeDoc: 'tokens' | 'logo';
  copy: ShowcaseCopy;
}) {
  if (activeDoc === 'tokens') {
    return (
      <>
        <DocSection
          id="theme-switch"
          title={copy.docs.tokens.themeSwitchTitle}
          description={copy.docs.tokens.themeSwitchDesc}
        >
          <DocPreview code={CODE_SNIPPETS.theme} dotted>
            <Stack align="center" gap="sm">
              <ThemeControls copy={copy} justify="center" />
              <Text size="xs" c="dimmed">
                {copy.docs.tokens.themeSwitchHint}
              </Text>
            </Stack>
          </DocPreview>
        </DocSection>

        <DocSection
          id="semantic-tokens"
          title={copy.docs.tokens.semanticTitle}
          description={copy.docs.tokens.semanticDesc}
        >
          <SimpleGrid cols={{ base: 2, sm: 3 }} spacing="sm">
            {copy.docs.tokens.swatches.map((item) => (
              <Box
                key={item.token}
                p="sm"
                style={{
                  borderRadius: 8,
                  border: '1px solid var(--cyberdots-border)',
                  background: 'var(--cyberdots-surface)',
                }}
              >
                <Box
                  mb={8}
                  style={{
                    height: 40,
                    borderRadius: 6,
                    background: item.bg,
                    border: '1px solid var(--cyberdots-border)',
                  }}
                />
                <Text size="xs" fw={600}>{item.label}</Text>
                <Text size="xs" c="dimmed" style={{ fontFamily: 'monospace', fontSize: 11 }}>
                  {item.token}
                </Text>
              </Box>
            ))}
          </SimpleGrid>
        </DocSection>

        <DocSection
          id="surface-hierarchy"
          title={copy.docs.tokens.hierarchyTitle}
          description={copy.docs.tokens.hierarchyDesc}
        >
          <DocPreview align="stretch">
            <Stack gap="sm">
              <Text style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>
                {copy.docs.tokens.displayHeading}
              </Text>
              <Text style={{ fontSize: 16, fontWeight: 600 }}>
                {copy.docs.tokens.sectionTitle}
              </Text>
              <Text size="sm">
                {copy.docs.tokens.bodyText}
              </Text>
              <Text size="xs" c="dimmed">
                {copy.docs.tokens.captionText}
              </Text>
            </Stack>
          </DocPreview>
        </DocSection>
      </>
    );
  }

  return (
    <>
      <DocSection
        id="brand-dot-logo-workbench"
        title={copy.docs.logo.workbenchTitle}
        description={copy.docs.logo.workbenchDesc}
      >
        <DotLogoWorkbench />
      </DocSection>

      <DocSection
        id="brand-dot-logo-variants"
        title={copy.docs.logo.variantsTitle}
        description={copy.docs.logo.variantsDesc}
      >
        <DocPreview code={CODE_SNIPPETS.brandDotLogo} dotted>
          <Stack gap="lg" align="center">
            <Group gap="xl" wrap="wrap" justify="center">
              {[
                { label: 'Orbit C-Dot · Blue (Default)', framed: true, accent: 'blue' as const },
                { label: 'Orbit C-Dot · Mono', framed: true, accent: 'mono' as const },
                { label: 'Orbit C-Dot · Cyan', framed: true, accent: 'cyan' as const },
                { label: 'Unframed · Auto', framed: false, accent: 'blue' as const },
              ].map((mark) => (
                <Stack key={`${mark.framed}-${mark.accent}`} gap={8} align="center">
                  <Box style={{ width: 48, height: 48 }}>
                    <CyberDotsMark
                      framed={mark.framed}
                      accent={mark.accent}
                      className="h-full w-full"
                    />
                  </Box>
                  <Text size="xs" c="dimmed">{mark.label}</Text>
                </Stack>
              ))}
            </Group>
            <Group gap="xl" wrap="wrap" justify="center">
              {[
                { title: copy.docs.logo.variantLabels[0], framed: true, accent: 'mono' as const },
                { title: copy.docs.logo.variantLabels[1], framed: true, accent: 'gold' as const },
                { title: copy.docs.logo.variantLabels[2], framed: false, accent: 'mono' as const },
                { title: copy.docs.logo.variantLabels[3], framed: false, accent: 'gold' as const },
              ].map((item) => (
                <Stack key={`${item.framed}-${item.accent}`} gap={8} align="center">
                  <Box style={{ width: 56, height: 56 }}>
                    <BrandDotLogo
                      framed={item.framed}
                      accent={item.accent}
                      className="h-full w-full"
                    />
                  </Box>
                  <Text size="xs" c="dimmed">{item.title}</Text>
                </Stack>
              ))}
            </Group>
          </Stack>
        </DocPreview>
      </DocSection>

      <DocSection
        id="brand-dot-logo-sizes"
        title={copy.docs.logo.sizesTitle}
        description={copy.docs.logo.sizesDesc}
      >
        <DocPreview dotted>
          <Stack gap="lg" align="center">
            <Group gap="xl" wrap="wrap" justify="center" align="flex-end">
              {[24, 32, 48, 64, 96].map((sz) => (
                <Stack key={sz} gap={6} align="center">
                  <Box style={{ width: sz, height: sz }}>
                    <BrandDotLogo className="h-full w-full" />
                  </Box>
                  <Text size="xs" c="dimmed" style={{ fontFamily: 'monospace', fontSize: 11 }}>
                    {sz}px
                  </Text>
                </Stack>
              ))}
            </Group>
            <Text size="xs" c="dimmed" style={{ fontFamily: 'monospace' }}>
              {copy.docs.logo.staticPathLabel}
            </Text>
          </Stack>
        </DocPreview>
      </DocSection>

      <DocSection
        id="brand-dot-logo-workflow"
        title={copy.docs.logo.workflowTitle}
        description={copy.docs.logo.workflowDesc}
      >
        <Stack gap="md">
          <CliCopyBar
            label={copy.docs.logo.workflowCliLabel}
            prompt={copy.docs.logo.workflowCliPrompt}
          />

          <Box className="docs-table-wrap">
            <Table.ScrollContainer minWidth={560}>
              <Table highlightOnHover horizontalSpacing="md" verticalSpacing="xs">
                <Table.Thead>
                  <Table.Tr>
                    {copy.docs.logo.gridHeaders.map((header) => (
                      <Table.Th key={header}>{header}</Table.Th>
                    ))}
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {copy.docs.logo.gridRows.map((row) => (
                    <Table.Tr key={row.n}>
                      <Table.Td className="docs-table-cell-code" fw={600}>
                        {row.n}
                      </Table.Td>
                      <Table.Td className="docs-table-cell-code">{row.pad}</Table.Td>
                      <Table.Td className="docs-table-cell-code">{row.ratio}</Table.Td>
                      <Table.Td className="docs-table-desc">{row.use}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
          </Box>
        </Stack>
      </DocSection>
    </>
  );
}
