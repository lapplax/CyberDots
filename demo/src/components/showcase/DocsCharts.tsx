'use client';

import { useState } from 'react';
import { Button, Group, SegmentedControl, SimpleGrid, Stack } from '@mantine/core';
import { DocPreview, DocSection } from '@/components/DocPreview';
import {
  CyberDotsBarChart,
  CyberDotsChartCard,
  CyberDotsHorizontalBarChart,
  CyberDotsStackedBarChart,
  type CyberDotsChartDensity,
  type CyberDotsChartDatum,
  type CyberDotsChartLedStatus,
  type CyberDotsChartRangeSelection,
  type CyberDotsChartSeriesDef,
  type CyberDotsChartValueDisplay,
  type CyberDotsStackedDatum,
} from '@/components/cyberdots-charts';
import { CODE_SNIPPETS, type ShowcaseCopy } from './constants';

const DATA_24H: CyberDotsChartDatum[] = [
  { id: 0, label: '00', tooltipLabel: '00:00', value: 18 },
  { id: 2, label: '02', tooltipLabel: '02:00', value: 0 },
  { id: 4, label: '04', tooltipLabel: '04:00', value: 42 },
  { id: 6, label: '06', tooltipLabel: '06:00', value: 96 },
  { id: 8, label: '08', tooltipLabel: '08:00', value: 312 },
  { id: 10, label: '10', tooltipLabel: '10:00', value: 640 },
  { id: 12, label: '12', tooltipLabel: '12:00', value: 890, tone: 'success' },
  { id: 14, label: '14', tooltipLabel: '14:00', value: 520 },
  { id: 16, label: '16', tooltipLabel: '16:00', value: 760 },
  { id: 18, label: '18', tooltipLabel: '18:00', value: 940, tone: 'warning' },
  { id: 20, label: '20', tooltipLabel: '20:00', value: 410 },
  { id: 22, label: '22', tooltipLabel: '22:00', value: 148 },
];

const DATA_30D: CyberDotsChartDatum[] = Array.from({ length: 24 }, (_, idx) => {
  const day = String(idx + 1).padStart(2, '0');
  const val = Math.round(280 + Math.sin(idx * 0.55) * 240 + (idx % 5 === 3 ? 420 : 90));
  return { id: day, label: `12-${day}`, value: Math.max(80, val) };
});

const HBAR_DATA: CyberDotsChartDatum[] = [
  { id: 'for-you', label: 'For You', value: 428, tone: 'accent' },
  { id: 'following', label: 'Following', value: 312, tone: 'success' },
  { id: 'comments', label: 'Home Comments', value: 184 },
  { id: 'list', label: 'Follow List', value: 96, tone: 'warning' },
  { id: 'search', label: 'Search', value: 42, tone: 'danger' },
];

const STACKED_SERIES: CyberDotsChartSeriesDef[] = [
  { key: 'ok', label: 'Success', tone: 'success' },
  { key: 'skip', label: 'Skipped', tone: 'warning' },
  { key: 'err', label: 'Failed', tone: 'danger' },
];

const STACKED_DATA: CyberDotsStackedDatum[] = [
  { id: '12-24', label: '12-24', values: { ok: 390, skip: 62, err: 25 } },
  { id: '12-25', label: '12-25', values: { ok: 482, skip: 70, err: 24 } },
  { id: '12-26', label: '12-26', values: { ok: 355, skip: 58, err: 23 } },
  { id: '12-27', label: '12-27', values: { ok: 610, skip: 76, err: 28 } },
  { id: '12-28', label: '12-28', values: { ok: 545, skip: 82, err: 24 } },
  { id: '12-29', label: '12-29', values: { ok: 678, skip: 85, err: 28 } },
  { id: '12-30', label: '12-30', values: { ok: 458, skip: 52, err: 22 } },
];

export function DocsCharts({ copy }: { copy: ShowcaseCopy }) {
  const c = copy.docs.charts;
  const [dataset, setDataset] = useState<'24h' | '30d' | 'empty'>('24h');
  const [density, setDensity] = useState<CyberDotsChartDensity>('fine');
  const [valueMode, setValueMode] = useState<'peak' | 'hover' | 'nonzero' | 'true' | 'false'>('peak');
  const [showAvg, setShowAvg] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [showYAxis, setShowYAxis] = useState(true);
  const [useThreshold, setUseThreshold] = useState(true);
  const [loading, setLoading] = useState(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [rangeSel, setRangeSel] = useState<CyberDotsChartRangeSelection | null>(null);

  const activeData = dataset === '24h' ? DATA_24H : dataset === '30d' ? DATA_30D : [];
  const showValuesProp: CyberDotsChartValueDisplay =
    valueMode === 'true' ? true : valueMode === 'false' ? false : valueMode;

  const hoverDatum = hoverIdx !== null ? activeData[hoverIdx] : null;
  const readoutText = loading
    ? c.statusLoading
    : rangeSel
      ? `${rangeSel.items.length} ${c.rangeCountSuffix} · ${rangeSel.total}`
      : hoverDatum
        ? `${hoverDatum.tooltipLabel ?? hoverDatum.label} · ${hoverDatum.value}`
        : dataset === 'empty'
          ? 'EMPTY STAGE'
          : c.barReadoutIdle;

  const ledState: CyberDotsChartLedStatus = loading ? 'blink' : activeData.length > 0 ? 'on' : 'idle';

  return (
    <>
      <DocSection id="charts-bar" title={c.barTitle} description={c.barDesc}>
        <DocPreview code={CODE_SNIPPETS.charts} align="stretch">
          <Stack gap="md">
            <Group gap="xs" wrap="wrap">
              <SegmentedControl
                size="xs"
                value={dataset}
                onChange={(v) => setDataset(v as '24h' | '30d' | 'empty')}
                data={[
                  { value: '24h', label: c.dataset24h },
                  { value: '30d', label: c.dataset30d },
                  { value: 'empty', label: c.datasetEmpty },
                ]}
              />
              <SegmentedControl
                size="xs"
                value={density}
                onChange={(v) => setDensity(v as CyberDotsChartDensity)}
                data={[
                  { value: 'fine', label: 'fine' },
                  { value: 'regular', label: 'regular' },
                  { value: 'coarse', label: 'coarse' },
                ]}
              />
              <SegmentedControl
                size="xs"
                value={valueMode}
                onChange={(v) => setValueMode(v as typeof valueMode)}
                data={[
                  { value: 'peak', label: c.valPeak },
                  { value: 'hover', label: c.valHover },
                  { value: 'nonzero', label: c.valNonzero },
                  { value: 'true', label: c.valAll },
                  { value: 'false', label: c.valNone },
                ]}
              />
            </Group>

            <Group gap={6} wrap="wrap">
              <Button size="xs" variant={showAvg ? 'filled' : 'default'} onClick={() => setShowAvg((v) => !v)}>
                {c.toggleAvg}
              </Button>
              <Button size="xs" variant={showGrid ? 'filled' : 'default'} onClick={() => setShowGrid((v) => !v)}>
                {c.toggleGrid}
              </Button>
              <Button size="xs" variant={showYAxis ? 'filled' : 'default'} onClick={() => setShowYAxis((v) => !v)}>
                {c.toggleYAxis}
              </Button>
              <Button size="xs" variant={useThreshold ? 'filled' : 'default'} onClick={() => setUseThreshold((v) => !v)}>
                {c.toggleThreshold}
              </Button>
              <Button size="xs" variant={loading ? 'filled' : 'default'} onClick={() => setLoading((v) => !v)}>
                {c.toggleWave}
              </Button>
            </Group>

            <CyberDotsChartCard
              code="CYBERDOTS // 01 BAR CHART"
              statusText={dataset.toUpperCase()}
              led={ledState}
              title={c.barCardTitle}
              readout={readoutText}
              isLiveReadout={hoverDatum !== null || rangeSel !== null}
            >
              <CyberDotsBarChart
                data={activeData}
                height={150}
                density={density}
                showValues={showValuesProp}
                compactValues
                showAverageLine={showAvg ? { label: c.avgLabel, tone: 'accent' } : false}
                gridLines={showGrid ? 3 : false}
                showYAxis={showYAxis}
                thresholdTone={useThreshold ? { above: 750, tone: 'success' } : undefined}
                rangeSelectable
                loading={loading}
                onRangeChange={setRangeSel}
                onHoverChange={(_, idx) => setHoverIdx(idx)}
              />
            </CyberDotsChartCard>
          </Stack>
        </DocPreview>
      </DocSection>

      <DocSection id="charts-variants" title={c.variantsTitle} description={c.variantsDesc}>
        <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
          <CyberDotsChartCard
            code="CYBERDOTS // 02 RANK"
            statusText="TOP 5"
            led="on"
            title={c.hbarCardTitle}
            readout={c.hbarReadout}
          >
            <CyberDotsHorizontalBarChart data={HBAR_DATA} showRank showShare density={density} />
          </CyberDotsChartCard>

          <CyberDotsChartCard
            code="CYBERDOTS // 03 STACKED"
            statusText="7 DAYS"
            led="on"
            title={c.stackedCardTitle}
            readout={c.stackedReadout}
          >
            <CyberDotsStackedBarChart
              data={STACKED_DATA}
              series={STACKED_SERIES}
              height={146}
              density={density}
              showValues="nonzero"
              gridLines={3}
            />
          </CyberDotsChartCard>
        </SimpleGrid>
      </DocSection>
    </>
  );
}
