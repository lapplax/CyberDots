'use client';

import { useMemo, useState } from 'react';
import { Box, Group, Stack, Table, Text, TextInput } from '@mantine/core';
import { Check, Copy } from 'lucide-react';
import { DocPreview, DocSection } from '@/components/DocPreview';
import {
  CYBERDOTS_ICON_COMPONENTS,
  CYBERDOTS_ICON_LIST,
  CYBERDOTS_ICON_MAP,
  CyberDotsCheckIcon,
  CyberDotsGlobeIcon,
  CyberDotsIcon,
  CyberDotsSearchIcon,
  CyberDotsSparklesIcon,
  CyberDotsSunIcon,
  renderCyberDotsIconSvg,
  type CyberDotsIconCategory,
  type CyberDotsIconName,
} from '@/components/cyberdots-icons';
import { CODE_SNIPPETS, type ShowcaseCopy } from './constants';

type CategoryFilter = 'all' | CyberDotsIconCategory;

const ICON_SIZES = [16, 20, 24, 32] as const;

export function DocsIcons({ copy }: { copy: ShowcaseCopy }) {
  const iconsCopy = copy.docs.icons;
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [iconSize, setIconSize] = useState<number>(22);
  const [dotScale, setDotScale] = useState<number>(1);
  const [selectedName, setSelectedName] = useState<CyberDotsIconName>('globe');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const categoryOptions: ReadonlyArray<{ id: CategoryFilter; label: string; count: number }> = useMemo(() => {
    const countBy = (cat: CyberDotsIconCategory) =>
      CYBERDOTS_ICON_LIST.filter((i) => i.category === cat).length;
    return [
      { id: 'all', label: iconsCopy.catAll, count: CYBERDOTS_ICON_LIST.length },
      { id: 'brand', label: iconsCopy.catBrand, count: countBy('brand') },
      { id: 'navigation', label: iconsCopy.catNavigation, count: countBy('navigation') },
      { id: 'action', label: iconsCopy.catAction, count: countBy('action') },
      { id: 'status', label: iconsCopy.catStatus, count: countBy('status') },
      { id: 'system', label: iconsCopy.catSystem, count: countBy('system') },
    ];
  }, [iconsCopy]);

  const densityOptions = useMemo(
    () => [
      { value: 0.85, label: iconsCopy.densityFine },
      { value: 1, label: iconsCopy.densityRegular },
      { value: 1.2, label: iconsCopy.densityBold },
    ],
    [iconsCopy]
  );

  const filteredIcons = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CYBERDOTS_ICON_LIST.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.componentName.toLowerCase().includes(q) ||
        item.label.toLowerCase().includes(q) ||
        item.keywords.some((kw) => kw.toLowerCase().includes(q))
      );
    });
  }, [query, category]);

  const selectedMeta = CYBERDOTS_ICON_MAP[selectedName] ?? CYBERDOTS_ICON_LIST[0];
  const SelectedIcon = CYBERDOTS_ICON_COMPONENTS[selectedMeta.name];

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const buildTsxSnippet = (componentName: string) =>
    `<${componentName} size={${iconSize}}${dotScale !== 1 ? ` dotScale={${dotScale}}` : ''} />`;

  return (
    <>
      <DocSection
        id="icons-gallery"
        title={iconsCopy.galleryTitle}
        description={iconsCopy.galleryDesc}
      >
        <Stack gap="md">
          {/* 搜索 + 尺寸与点密度控制 */}
          <Box
            p="md"
            style={{
              borderRadius: 10,
              border: '1px solid var(--cyberdots-border)',
              background: 'var(--cyberdots-surface)',
            }}
          >
            <Stack gap="sm">
              <Group gap="sm" wrap="wrap" justify="space-between" align="center">
                <TextInput
                  value={query}
                  onChange={(e) => setQuery(e.currentTarget.value)}
                  placeholder={iconsCopy.searchPlaceholder}
                  leftSection={<CyberDotsSearchIcon size={15} />}
                  style={{ flex: '1 1 260px', minWidth: 220 }}
                  size="sm"
                />

                <Group gap="xs" wrap="wrap">
                  <Text size="xs" c="dimmed">
                    {iconsCopy.sizeLabel}
                  </Text>
                  {ICON_SIZES.map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      className="demo-mobile-pill"
                      data-active={iconSize === sz ? 'true' : undefined}
                      onClick={() => setIconSize(sz)}
                    >
                      {sz}px
                    </button>
                  ))}

                  <Text size="xs" c="dimmed" ml={4}>
                    {iconsCopy.densityLabel}
                  </Text>
                  {densityOptions.map((d) => (
                    <button
                      key={d.value}
                      type="button"
                      className="demo-mobile-pill"
                      data-active={dotScale === d.value ? 'true' : undefined}
                      onClick={() => setDotScale(d.value)}
                    >
                      {d.label}
                    </button>
                  ))}
                </Group>
              </Group>

              {/* 分类过滤胶囊 */}
              <Group gap={6} wrap="wrap">
                {categoryOptions.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    className="demo-mobile-pill"
                    data-active={category === cat.id ? 'true' : undefined}
                    onClick={() => setCategory(cat.id)}
                  >
                    {cat.label} ({cat.count})
                  </button>
                ))}
              </Group>
            </Stack>
          </Box>

          {/* 当前选中图标速查条 */}
          <Box
            p="md"
            style={{
              borderRadius: 10,
              border: '1px solid var(--cyberdots-border-strong)',
              background: 'var(--cyberdots-surface-subtle)',
            }}
          >
            <Group justify="space-between" wrap="wrap" gap="md">
              <Group gap="md" wrap="nowrap">
                <Box
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 10,
                    border: '1px solid var(--cyberdots-border)',
                    background: 'var(--cyberdots-surface)',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <SelectedIcon size={24} dotScale={dotScale} />
                </Box>
                <Stack gap={2}>
                  <Group gap={8}>
                    <Text size="sm" fw={700} style={{ fontFamily: 'monospace' }}>
                      {selectedMeta.componentName}
                    </Text>
                    <Text size="xs" c="dimmed">
                      {selectedMeta.label} · {selectedMeta.dots.length} {iconsCopy.dotsSuffix}
                    </Text>
                  </Group>
                  <Text size="xs" c="dimmed" style={{ fontFamily: 'monospace' }}>
                    {`import { ${selectedMeta.componentName} } from '@/components/cyberdots-icons';`}
                  </Text>
                </Stack>
              </Group>

              <Group gap="xs">
                <button
                  type="button"
                  className="demo-mobile-pill"
                  data-active={copiedKey === 'bar-tsx' ? 'true' : undefined}
                  onClick={() => void handleCopy('bar-tsx', buildTsxSnippet(selectedMeta.componentName))}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                >
                  {copiedKey === 'bar-tsx' ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copiedKey === 'bar-tsx' ? iconsCopy.copied : iconsCopy.copyTsx}</span>
                </button>
                <button
                  type="button"
                  className="demo-mobile-pill"
                  data-active={copiedKey === 'bar-svg' ? 'true' : undefined}
                  onClick={() =>
                    void handleCopy(
                      'bar-svg',
                      renderCyberDotsIconSvg(selectedMeta.name, { size: iconSize, dotScale })
                    )
                  }
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                >
                  {copiedKey === 'bar-svg' ? <Check size={12} /> : <Copy size={12} />}
                  <span>{copiedKey === 'bar-svg' ? iconsCopy.copied : iconsCopy.copySvg}</span>
                </button>
              </Group>
            </Group>
          </Box>

          {/* 图标网格 */}
          {filteredIcons.length === 0 ? (
            <Box
              p="xl"
              style={{
                borderRadius: 10,
                border: '1px dashed var(--cyberdots-border-strong)',
                textAlign: 'center',
              }}
            >
              <Text size="sm" c="dimmed">
                {iconsCopy.emptySearch}
              </Text>
            </Box>
          ) : (
            <Box
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(156px, 1fr))',
                gap: 10,
              }}
            >
              {filteredIcons.map((meta) => {
                const IconComp = CYBERDOTS_ICON_COMPONENTS[meta.name];
                const isSelected = meta.name === selectedMeta.name;
                const tsxId = `tsx-${meta.name}`;
                const svgId = `svg-${meta.name}`;
                return (
                  <Box
                    key={meta.name}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedName(meta.name)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedName(meta.name);
                      }
                    }}
                    p="sm"
                    style={{
                      borderRadius: 10,
                      border: isSelected
                        ? '1px solid var(--cyberdots-text)'
                        : '1px solid var(--cyberdots-border)',
                      background: isSelected
                        ? 'var(--cyberdots-surface-subtle)'
                        : 'var(--cyberdots-surface)',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 8,
                      transition: 'border-color 140ms ease, background-color 140ms ease',
                    }}
                  >
                    <Box
                      style={{
                        height: 44,
                        display: 'grid',
                        placeItems: 'center',
                        color: 'var(--cyberdots-text)',
                      }}
                    >
                      <IconComp size={iconSize} dotScale={dotScale} />
                    </Box>

                    <Stack gap={1} align="center">
                      <Text size="xs" fw={600} style={{ fontFamily: 'monospace' }}>
                        {meta.name}
                      </Text>
                      <Text size="xs" c="dimmed" style={{ fontSize: 11 }}>
                        {meta.label}
                      </Text>
                    </Stack>

                    <Group gap={4} mt={2}>
                      <button
                        type="button"
                        className="demo-mobile-pill"
                        style={{ padding: '2px 7px', fontSize: 11 }}
                        data-active={copiedKey === tsxId ? 'true' : undefined}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleCopy(tsxId, buildTsxSnippet(meta.componentName));
                        }}
                      >
                        {copiedKey === tsxId ? iconsCopy.copied : 'TSX'}
                      </button>
                      <button
                        type="button"
                        className="demo-mobile-pill"
                        style={{ padding: '2px 7px', fontSize: 11 }}
                        data-active={copiedKey === svgId ? 'true' : undefined}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleCopy(
                            svgId,
                            renderCyberDotsIconSvg(meta.name, { size: iconSize, dotScale })
                          );
                        }}
                      >
                        {copiedKey === svgId ? iconsCopy.copied : 'SVG'}
                      </button>
                    </Group>
                  </Box>
                );
              })}
            </Box>
          )}
        </Stack>
      </DocSection>

      <DocSection
        id="icons-usage"
        title={iconsCopy.usageTitle}
        description={iconsCopy.usageDesc}
      >
        <DocPreview code={CODE_SNIPPETS.icons} dotted>
          <Group gap="xl" wrap="wrap" justify="center">
            <CyberDotsGlobeIcon size={22} />
            <CyberDotsSunIcon size={22} dotScale={1.1} />
            <CyberDotsSearchIcon size={22} />
            <CyberDotsCheckIcon size={22} color="#16a34a" />
            <CyberDotsSparklesIcon size={22} color="#2563eb" />
            <CyberDotsIcon name="terminal" size={22} />
          </Group>
        </DocPreview>
      </DocSection>

      <DocSection
        id="icons-spec"
        title={iconsCopy.specTitle}
        description={iconsCopy.specDesc}
      >
        <Box className="docs-table-wrap">
          <Table.ScrollContainer minWidth={560}>
            <Table highlightOnHover horizontalSpacing="md" verticalSpacing="xs">
              <Table.Tbody>
                {iconsCopy.specRows.map((row) => (
                  <Table.Tr key={row.rule}>
                    <Table.Td fw={600} className="docs-table-cell-nowrap">
                      {row.rule}
                    </Table.Td>
                    <Table.Td className="docs-table-cell-code">
                      {row.value}
                    </Table.Td>
                    <Table.Td className="docs-table-desc">
                      <Text size="xs" c="dimmed">
                        {row.note}
                      </Text>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Table.ScrollContainer>
        </Box>
      </DocSection>
    </>
  );
}
