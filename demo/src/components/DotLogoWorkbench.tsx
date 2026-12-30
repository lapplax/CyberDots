'use client';

import AdminDotButton from '@/components/admin/AdminDotButton';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Badge,
  Box,
  Group,
  SegmentedControl,
  SimpleGrid,
  Slider,
  Stack,
  Switch,
  Text,
  TextInput,
} from '@mantine/core';
import { Check, Copy, Download, RotateCcw, Sparkles, Upload } from 'lucide-react';
import { useLingGoLocale } from '@/lib/linggo-i18n';
import {
  AccentColorControl,
  DEFAULT_CUSTOM_ACCENT,
  normalizeHexColor,
  type DotAccentMode,
} from './dot-logo/AccentColorControl';
import { DOT_WB_COPY } from './dot-logo/copy';
import { DotPreviewSvg } from './dot-logo/DotPreviewSvg';
import { buildSvgString, buildTsxString } from './dot-logo/emitters';
import {
  resolveGeometry,
  sampleImageToMatrix,
  type ExtractMode,
} from './dot-logo/sampler';

export default function DotLogoWorkbench() {
  const { locale } = useLingGoLocale();
  const c = DOT_WB_COPY[locale] ?? DOT_WB_COPY.zh_CN;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const loadedImgRef = useRef<HTMLImageElement | null>(null);

  const [sourceUrl, setSourceUrl] = useState<string>('/images/common/logo-mark.png');
  const [customSourceName, setCustomSourceName] = useState<string | null>(null);
  const sourceName = customSourceName ?? c.builtInExample;
  const [gridN, setGridN] = useState<number>(23);
  const [mode, setMode] = useState<ExtractMode>('dark');
  const [threshold, setThreshold] = useState<number>(0.41);
  const [marginCells, setMarginCells] = useState<number>(1.0);
  const [preserveSlits, setPreserveSlits] = useState<boolean>(true);
  const [framed, setFramed] = useState<boolean>(true);
  const [accent, setAccent] = useState<DotAccentMode>('mono');
  const [customColor, setCustomColor] = useState<string>(DEFAULT_CUSTOM_ACCENT);
  const [componentName, setComponentName] = useState<string>('CustomDotLogo');

  const [autoRows, setAutoRows] = useState<string[]>([]);
  const [rows, setRows] = useState<string[]>([]);
  const [origAspect, setOrigAspect] = useState<number>(1);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const geom = useMemo(() => resolveGeometry(gridN), [gridN]);

  const runSample = useCallback(
    (img: HTMLImageElement, n: number, m: ExtractMode, th: number, mg: number, slits: boolean) => {
      const lumTh = m === 'dark' ? 110 : 145;
      const res = sampleImageToMatrix(img, n, m, th, mg, lumTh, slits, c);
      setAutoRows(res.rows);
      setRows(res.rows);
      setOrigAspect(res.origAspect);
      setSampleError(res.error ?? null);
    },
    [c]
  );

  // Load image whenever sourceUrl changes
  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      loadedImgRef.current = img;
      runSample(img, gridN, mode, threshold, marginCells, preserveSlits);
    };
    img.onerror = () => {
      if (cancelled) return;
      setSampleError(c.imageLoadErr);
    };
    img.src = sourceUrl;
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceUrl]);

  // Re-sample when parameters change
  useEffect(() => {
    if (!loadedImgRef.current) return;
    runSample(loadedImgRef.current, gridN, mode, threshold, marginCells, preserveSlits);
  }, [gridN, mode, threshold, marginCells, preserveSlits, runSample]);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSourceUrl(reader.result);
        setCustomSourceName(file.name);
        const base = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9]+/g, ' ');
        const pascal = base
          .split(' ')
          .filter(Boolean)
          .map((w) => w[0].toUpperCase() + w.slice(1))
          .join('');
        if (pascal && /^[A-Z]/.test(pascal)) {
          setComponentName(`${pascal}DotLogo`);
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const toggleCell = (gy: number, gx: number) => {
    setRows((prev) =>
      prev.map((row, y) => {
        if (y !== gy) return row;
        const ch = row[gx] === '#' ? '.' : '#';
        return row.slice(0, gx) + ch + row.slice(gx + 1);
      })
    );
  };

  const stats = useMemo(() => {
    let lit = 0;
    for (const r of rows) {
      for (const ch of r) if (ch === '#') lit += 1;
    }
    return {
      lit,
      unlit: Math.max(0, rows.length * rows.length - lit),
      edited: rows.join('\n') !== autoRows.join('\n'),
    };
  }, [rows, autoRows]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const el = document.createElement('textarea');
      el.value = text;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
  };

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const normalizedCustomColor = normalizeHexColor(customColor);
  const isCustomOrGold = accent === 'gold' || accent === 'custom';
  const canvasFrameFill = isCustomOrGold ? '#141413' : 'var(--cyberdots-surface, #ffffff)';
  const canvasFrameStroke = isCustomOrGold ? '#2e2e2b' : 'var(--cyberdots-border, #e5e5e2)';
  const canvasLitFill =
    accent === 'custom'
      ? normalizedCustomColor
      : accent === 'gold'
        ? '#f6ce18'
        : 'var(--cyberdots-text, #171716)';
  const canvasUnlitFill = isCustomOrGold ? '#3a3a36' : 'var(--cyberdots-border, #d4d4d1)';

  const svgText = useMemo(
    () => (rows.length ? buildSvgString(rows, geom, framed, accent, normalizedCustomColor) : ''),
    [rows, geom, framed, accent, normalizedCustomColor]
  );
  const tsxText = useMemo(
    () =>
      rows.length
        ? buildTsxString(
            rows,
            geom,
            componentName,
            `${componentName} Logo`,
            accent,
            normalizedCustomColor
          )
        : '',
    [rows, geom, componentName, accent, normalizedCustomColor]
  );

  return (
    <Stack gap="md">
      {/* 顶部上传与模式控制条 */}
      <Box
        p="md"
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          handleFile(e.dataTransfer.files?.[0]);
        }}
        style={{
          borderRadius: 10,
          border: dragOver
            ? '1.5px dashed var(--cyberdots-mtai-primary-bg, #2563eb)'
            : '1px dashed var(--cyberdots-border-strong, #d4d4d1)',
          background: 'var(--cyberdots-surface-subtle, rgba(23,23,22,0.02))',
          transition: 'border-color 150ms ease',
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/webp,image/jpeg,image/svg+xml"
          style={{ display: 'none' }}
          onChange={(e) => {
            handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <Group justify="space-between" align="center" wrap="wrap" gap="sm">
          <Group gap="sm" align="center">
            <Box
              style={{
                width: 40,
                height: 40,
                borderRadius: 8,
                border: '1px solid var(--cyberdots-border)',
                background: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                padding: 4,
                flexShrink: 0,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={sourceUrl}
                alt={c.previewAlt}
                style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
              />
            </Box>
            <div>
              <Text size="sm" fw={600}>
                {sourceName}
              </Text>
              <Text size="xs" c="dimmed">
                {c.dragOrUploadHint}
              </Text>
            </div>
          </Group>

          <Group gap="xs">
            <AdminDotButton
              size="sm"
              direction="none"
              tone="subtle"
              onClick={() => {
                setSourceUrl('/images/common/logo-mark.png');
                setCustomSourceName(null);
                setMode('dark');
                setGridN(23);
                setThreshold(0.41);
                setMarginCells(1.0);
                setComponentName('BrandDotLogo');
              }}
            >
              <Sparkles size={13} />
              {c.loadSample}
            </AdminDotButton>
            <AdminDotButton
              size="sm"
              direction="none"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={13} />
              {c.uploadLogo}
            </AdminDotButton>
          </Group>
        </Group>
      </Box>

      {/* 参数调节面板 */}
      <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} spacing="sm">
        <Stack gap={4}>
          <Text size="xs" fw={600} c="dimmed">{c.extractModeLabel}</Text>
          <SegmentedControl
            size="xs"
            value={mode}
            onChange={(v) => setMode(v as ExtractMode)}
            data={[
              { label: c.modeDark, value: 'dark' },
              { label: c.modeLight, value: 'light' },
              { label: c.modeAlpha, value: 'alpha' },
            ]}
          />
        </Stack>

        <Stack gap={4}>
          <Text size="xs" fw={600} c="dimmed">{c.gridOrderLabel}</Text>
          <SegmentedControl
            size="xs"
            value={String(gridN)}
            onChange={(v) => setGridN(Number(v))}
            data={[
              { label: '15', value: '15' },
              { label: '19', value: '19' },
              { label: '21', value: '21' },
              { label: '23', value: '23' },
              { label: '27', value: '27' },
            ]}
          />
        </Stack>

        <Stack gap={4}>
          <Group justify="space-between">
            <Text size="xs" fw={600} c="dimmed">{c.thresholdLabel}</Text>
            <Text size="xs" c="dimmed" style={{ fontFamily: 'monospace' }}>
              {threshold.toFixed(2)}
            </Text>
          </Group>
          <Slider
            size="xs"
            min={0.2}
            max={0.68}
            step={0.01}
            value={threshold}
            onChange={setThreshold}
            mt={6}
          />
        </Stack>

        <Stack gap={4}>
          <Text size="xs" fw={600} c="dimmed">{c.marginCellsLabel}</Text>
          <SegmentedControl
            size="xs"
            value={String(marginCells)}
            onChange={(v) => setMarginCells(Number(v))}
            data={[
              { label: c.cell05, value: '0.5' },
              { label: c.cell10, value: '1' },
              { label: c.cell15, value: '1.5' },
            ]}
          />
        </Stack>
      </SimpleGrid>

      {sampleError && (
        <Text size="xs" c="orange">
          {sampleError}
        </Text>
      )}

      {/* 核心编辑 + 双底实时验收区 */}
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
        {/* 左：可点击精修画布 */}
        <Box
          p="md"
          style={{
            borderRadius: 10,
            border: '1px solid var(--cyberdots-border)',
            background: 'var(--cyberdots-surface)',
          }}
        >
          <Group justify="space-between" mb="xs" wrap="wrap" gap="xs">
            <Group gap={6}>
              <Text size="xs" fw={600}>{c.dotResultTitle}</Text>
              {stats.edited && (
                <Badge size="xs" variant="light" color="yellow">
                  {c.manualEditedBadge}
                </Badge>
              )}
            </Group>
            <Group gap="xs">
              <Switch
                size="xs"
                checked={preserveSlits}
                onChange={(e) => setPreserveSlits(e.currentTarget.checked)}
                label={c.preserveSlitsLabel}
              />
              {stats.edited && (
                <AdminDotButton
                  size="sm"
                  direction="none"
                  tone="subtle"
                  style={{ height: 26, padding: '0 8px' }}
                  onClick={() => setRows(autoRows)}
                >
                  <RotateCcw size={12} />
                  {c.resetSample}
                </AdminDotButton>
              )}
            </Group>
          </Group>

          <Box style={{ display: 'flex', justifyContent: 'center', padding: '8px 0' }}>
            <svg
              viewBox="0 0 100 100"
              style={{
                width: '100%',
                maxWidth: 268,
                aspectRatio: '1 / 1',
                borderRadius: 18,
                userSelect: 'none',
                cursor: 'pointer',
              }}
            >
              <rect
                x="3.125"
                y="3.125"
                width="93.75"
                height="93.75"
                rx="21.875"
                fill={canvasFrameFill}
                stroke={canvasFrameStroke}
                strokeWidth="4.6875"
              />
              {rows.map((row, gy) =>
                row.split('').map((ch, gx) => {
                  const cx = Math.round((geom.pad + gx * geom.step) * 100) / 100;
                  const cy = Math.round((geom.pad + gy * geom.step) * 100) / 100;
                  const isLit = ch === '#';
                  return (
                    <g key={`${gy}-${gx}`} onClick={() => toggleCell(gy, gx)} style={{ cursor: 'pointer' }}>
                      <circle cx={cx} cy={cy} r={geom.step * 0.49} fill="transparent" />
                      <circle cx={cx} cy={cy} r={isLit ? geom.rLit : geom.rUnlit} fill={isLit ? canvasLitFill : canvasUnlitFill} />
                    </g>
                  );
                })
              )}
            </svg>
          </Box>

          <Group justify="space-between" mt="xs">
            <Text size="xs" c="dimmed" style={{ fontFamily: 'monospace', fontSize: 11 }}>
              {c.statsFormat(gridN, stats.lit, stats.unlit)}
            </Text>
            <Text size="xs" c="dimmed" style={{ fontFamily: 'monospace', fontSize: 11 }}>
              {c.aspectLabel(origAspect)}
            </Text>
          </Group>
        </Box>

        {/* 右：浅深双底多尺寸验收 + 导出 */}
        <Stack gap="sm" justify="space-between">
          <Box
            p="md"
            style={{
              borderRadius: 10,
              border: '1px solid var(--cyberdots-border)',
              background: 'var(--cyberdots-surface)',
              flex: 1,
            }}
          >
            <Group justify="space-between" mb="sm" wrap="wrap" gap="xs">
              <Text size="xs" fw={600}>{c.dualBgTitle}</Text>
              <Group gap="sm" wrap="wrap">
                <Switch
                  size="xs"
                  checked={framed}
                  onChange={(e) => setFramed(e.currentTarget.checked)}
                  label={c.framedLabel}
                />
                <AccentColorControl
                  accent={accent}
                  customColor={customColor}
                  monoLabel={c.accentMono}
                  goldLabel={c.accentGold}
                  customLabel={c.accentCustom}
                  pickerAriaLabel={c.customColorLabel}
                  hexInputLabel={c.customHexInputLabel}
                  onAccentChange={setAccent}
                  onCustomColorChange={setCustomColor}
                />
              </Group>
            </Group>

            <Stack gap="xs">
              {[
                { title: c.lightPanelPrefix, bg: '#fafaf9', text: '#57534e', onDarkBg: false },
                { title: c.darkPanelPrefix, bg: '#10100f', text: '#a8a29e', onDarkBg: true },
              ].map((panel) => (
                <Box
                  key={panel.title}
                  p="sm"
                  style={{
                    borderRadius: 8,
                    background: panel.bg,
                    border: '1px solid var(--cyberdots-border)',
                  }}
                >
                  <Group justify="space-between" align="flex-end" wrap="wrap" gap="sm">
                    <Text size="xs" style={{ color: panel.text, fontFamily: 'monospace', fontSize: 11 }}>
                      {panel.title}
                    </Text>
                    <Group gap="md" align="flex-end">
                      {[64, 40, 28].map((sz) => (
                        <Stack key={sz} gap={2} align="center">
                          <DotPreviewSvg
                            rows={rows}
                            geom={geom}
                            framed={framed}
                            accent={accent}
                            customColor={normalizedCustomColor}
                            size={sz}
                            onDarkBg={panel.onDarkBg}
                          />
                          <Text style={{ color: panel.text, fontFamily: 'monospace', fontSize: 10 }}>
                            {sz}px
                          </Text>
                        </Stack>
                      ))}
                    </Group>
                  </Group>
                </Box>
              ))}
            </Stack>
          </Box>

          {/* 导出区 */}
          <Box
            p="sm"
            style={{
              borderRadius: 10,
              border: '1px solid var(--cyberdots-border)',
              background: 'var(--cyberdots-surface)',
            }}
          >
            <Group gap="xs" mb="xs" align="flex-end" wrap="wrap">
              <TextInput
                size="xs"
                label={c.componentNameLabel}
                value={componentName}
                onChange={(e) => setComponentName(e.currentTarget.value)}
                style={{ flex: 1, minWidth: 160 }}
              />
            </Group>
            <Group gap="xs" wrap="wrap">
              <AdminDotButton
                size="sm"
                direction="none"
                onClick={() => downloadFile(`${componentName || 'dot-logo'}.svg`, svgText, 'image/svg+xml')}
              >
                <Download size={13} />
                {c.downloadSvg}
              </AdminDotButton>
              <AdminDotButton
                size="sm"
                direction="none"
                tone="subtle"
                onClick={() => void copyText('tsx', tsxText)}
              >
                {copiedKey === 'tsx' ? <Check size={13} /> : <Copy size={13} />}
                {copiedKey === 'tsx' ? c.copiedTsx : c.copyTsx}
              </AdminDotButton>
              <AdminDotButton
                size="sm"
                direction="none"
                tone="subtle"
                onClick={() => void copyText('matrix', rows.join('\n'))}
              >
                {copiedKey === 'matrix' ? <Check size={13} /> : <Copy size={13} />}
                {copiedKey === 'matrix' ? c.copiedMatrix : c.copyMatrix}
              </AdminDotButton>
            </Group>
          </Box>
        </Stack>
      </SimpleGrid>
    </Stack>
  );
}
