'use client';

import { useEffect, useMemo, useState } from 'react';
import { Badge, Group, Stack } from '@mantine/core';
import { DocSection } from '@/components/DocPreview';
import type { LiveViewportPoint } from '@/components/LiveViewportCard';
import { useLingGoLocale } from '@/lib/linggo-i18n';
import {
  AddonDetailPanel,
  getAddonIcon,
  getGroupBadgeColor,
  type AddonRunResult,
} from './addons-workbench/AddonDetailPanel';
import {
  ADDON_CATALOG,
  ADDON_CATALOG_MAP,
  type AddonGroup,
  type AddonId,
} from './addons-workbench/catalog';
import { WB_COPY } from './addons-workbench/presets';

type FilterKind = 'all' | AddonGroup;

export default function AddonsWorkbench() {
  const { locale, meta } = useLingGoLocale();
  const c = WB_COPY[locale] ?? WB_COPY.zh_CN;
  const [filter, setFilter] = useState<FilterKind>('all');
  const [selectedId, setSelectedId] = useState<AddonId>('addon-live-viewport');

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

  const counts = useMemo(
    () => ({
      all: ADDON_CATALOG.length,
      live: ADDON_CATALOG.filter((a) => a.group === 'live').length,
      local: ADDON_CATALOG.filter((a) => a.group === 'local').length,
      server: ADDON_CATALOG.filter((a) => a.group === 'server').length,
    }),
    []
  );

  const visibleItems = useMemo(
    () => (filter === 'all' ? ADDON_CATALOG : ADDON_CATALOG.filter((a) => a.group === filter)),
    [filter]
  );

  const handleFilterChange = (next: FilterKind) => {
    setFilter(next);
    const nextList = next === 'all' ? ADDON_CATALOG : ADDON_CATALOG.filter((a) => a.group === next);
    if (!nextList.some((a) => a.id === selectedId) && nextList.length > 0) {
      setSelectedId(nextList[0].id);
    }
  };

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

  const selectedItem = ADDON_CATALOG_MAP[selectedId] ?? ADDON_CATALOG[0];

  const filterOptions: ReadonlyArray<{ id: FilterKind; label: string; count: number }> = [
    { id: 'all', label: c.filterAll, count: counts.all },
    { id: 'live', label: c.filterLive, count: counts.live },
    { id: 'local', label: c.filterLocal, count: counts.local },
    { id: 'server', label: c.filterServer, count: counts.server },
  ];

  return (
    <>
      <DocSection
        id="addons-catalog"
        title={c.catalogTitle}
        description={c.catalogDesc}
      >
        <Stack gap="sm">
          <Group gap={6} wrap="wrap">
            {filterOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className="demo-mobile-pill"
                data-active={filter === opt.id ? 'true' : undefined}
                onClick={() => handleFilterChange(opt.id)}
              >
                {opt.label} ({opt.count})
              </button>
            ))}
          </Group>

          <div className="addons-catalog-grid">
            {visibleItems.map((item) => {
              const itemCopy = c.items[item.id];
              const isSelected = item.id === selectedItem.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className="addons-catalog-card"
                  data-active={isSelected ? 'true' : undefined}
                  onClick={() => setSelectedId(item.id)}
                >
                  <div className="addons-catalog-card-top">
                    <span className="addons-catalog-card-title">
                      {getAddonIcon(item.id, 15)}
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {itemCopy.title}
                      </span>
                    </span>
                    <Badge
                      size="xs"
                      variant="light"
                      color={getGroupBadgeColor(item.group)}
                      style={{ flexShrink: 0 }}
                    >
                      {c.groupBadges[item.group]}
                    </Badge>
                  </div>
                  <p className="addons-catalog-card-desc">{itemCopy.shortDesc}</p>
                  <span className="addons-catalog-card-id">{item.id}</span>
                </button>
              );
            })}
          </div>
        </Stack>
      </DocSection>

      <DocSection
        id="addons-playground"
        title={c.playgroundTitle}
        description={c.playgroundDesc}
      >
        <AddonDetailPanel
          item={selectedItem}
          copy={c}
          locale={locale}
          meta={meta}
          colorScheme={colorScheme}
          pickedCoord={pickedCoord}
          onPickCoord={setPickedCoord}
          runningAction={runningAction}
          addonResult={addonResult}
          onRunVisionAction={(act) => void runVisionAddon(act)}
          parseFile={parseFile}
          onSelectParseFile={setParseFile}
          parsing={parsing}
          parsedOutput={parsedOutput}
          onParseFile={() => void handleParseFile()}
        />
      </DocSection>
    </>
  );
}
