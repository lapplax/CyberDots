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
import { useLingGoLocale, type SiteLocale } from '@/lib/linggo-i18n';

interface DotLogoWbCopy {
  canvasInitErr: string;
  emptyForegroundErr: string;
  imageLoadErr: string;
  builtInExample: string;
  dragOrUploadHint: string;
  previewAlt: string;
  loadSample: string;
  uploadLogo: string;
  extractModeLabel: string;
  modeDark: string;
  modeLight: string;
  modeAlpha: string;
  gridOrderLabel: string;
  thresholdLabel: string;
  marginCellsLabel: string;
  cell05: string;
  cell10: string;
  cell15: string;
  dotResultTitle: string;
  manualEditedBadge: string;
  preserveSlitsLabel: string;
  resetSample: string;
  statsFormat: (n: number, lit: number, unlit: number) => string;
  aspectLabel: (aspect: number) => string;
  dualBgTitle: string;
  framedLabel: string;
  accentMono: string;
  accentGold: string;
  lightPanelPrefix: string;
  darkPanelPrefix: string;
  componentNameLabel: string;
  downloadSvg: string;
  copiedTsx: string;
  copyTsx: string;
  copiedMatrix: string;
  copyMatrix: string;
}

const DOT_WB_COPY: Record<SiteLocale, DotLogoWbCopy> = {
  zh_CN: {
    canvasInitErr: '浏览器 Canvas 初始化失败',
    emptyForegroundErr: '当前提取模式下未检测到前景像素，请尝试切换「纯剪影」或「浅色图标」模式。',
    imageLoadErr: '图片加载失败，请确认上传的是有效的 PNG / WebP / JPG / SVG 文件。',
    builtInExample: 'logo-mark.png（内置示例）',
    dragOrUploadHint: '支持拖拽或上传 PNG / WebP / JPG / SVG，纯本地浏览器 7×7 面积采样，不上传任何服务器',
    previewAlt: '源图预览',
    loadSample: '加载示例',
    uploadLogo: '上传 Logo 图片',
    extractModeLabel: '前景提取模式',
    modeDark: '深色主体',
    modeLight: '浅色图标',
    modeAlpha: '纯剪影',
    gridOrderLabel: '网格阶数（N×N）',
    thresholdLabel: '采样点亮阈值',
    marginCellsLabel: '呼吸留白格数',
    cell05: '0.5 格',
    cell10: '1 格',
    cell15: '1.5 格',
    dotResultTitle: '点阵结果（支持点击微调）',
    manualEditedBadge: '已手工精修',
    preserveSlitsLabel: '窄缝自动保通',
    resetSample: '恢复采样',
    statsFormat: (n, lit, unlit) => `${n}×${n} · 亮点 ${lit} / 底纹 ${unlit}`,
    aspectLabel: (a) => `源图宽高比 ${a}`,
    dualBgTitle: '浅深双底多尺寸实时验收',
    framedLabel: '有框',
    accentMono: '黑白',
    accentGold: '金色',
    lightPanelPrefix: '浅底 #fafaf9',
    darkPanelPrefix: '深底 #10100f',
    componentNameLabel: '导出组件名（PascalCase）',
    downloadSvg: '下载 SVG',
    copiedTsx: '已复制 TSX',
    copyTsx: '复制 TSX 组件',
    copiedMatrix: '已复制矩阵',
    copyMatrix: '复制 ASCII 矩阵',
  },
  zh_HK: {
    canvasInitErr: '瀏覽器 Canvas 初始化失敗',
    emptyForegroundErr: '目前提取模式下未偵測到前景像素，請嘗試切換「純剪影」或「淺色圖示」模式。',
    imageLoadErr: '圖片載入失敗，請確認上傳的是有效的 PNG / WebP / JPG / SVG 檔案。',
    builtInExample: 'logo-mark.png（內建範例）',
    dragOrUploadHint: '支援拖曳或上傳 PNG / WebP / JPG / SVG，純本機瀏覽器 7×7 面積取樣，不上傳任何伺服器',
    previewAlt: '原圖預覽',
    loadSample: '載入範例',
    uploadLogo: '上傳 Logo 圖片',
    extractModeLabel: '前景提取模式',
    modeDark: '深色主體',
    modeLight: '淺色圖示',
    modeAlpha: '純剪影',
    gridOrderLabel: '網格階數（N×N）',
    thresholdLabel: '取樣點亮閾值',
    marginCellsLabel: '呼吸留白格數',
    cell05: '0.5 格',
    cell10: '1 格',
    cell15: '1.5 格',
    dotResultTitle: '點陣結果（支援點擊微調）',
    manualEditedBadge: '已手工精修',
    preserveSlitsLabel: '窄縫自動保通',
    resetSample: '恢復取樣',
    statsFormat: (n, lit, unlit) => `${n}×${n} · 亮點 ${lit} / 底紋 ${unlit}`,
    aspectLabel: (a) => `原圖寬高比 ${a}`,
    dualBgTitle: '淺深雙底多尺寸即時驗收',
    framedLabel: '有框',
    accentMono: '黑白',
    accentGold: '金色',
    lightPanelPrefix: '淺底 #fafaf9',
    darkPanelPrefix: '深底 #10100f',
    componentNameLabel: '匯出元件名（PascalCase）',
    downloadSvg: '下載 SVG',
    copiedTsx: '已複製 TSX',
    copyTsx: '複製 TSX 元件',
    copiedMatrix: '已複製矩陣',
    copyMatrix: '複製 ASCII 矩陣',
  },
  en_US: {
    canvasInitErr: 'Canvas initialization failed',
    emptyForegroundErr: 'No foreground pixels detected. Try switching to Alpha Silhouette or Light Icon mode.',
    imageLoadErr: 'Failed to load image. Please upload a valid PNG / WebP / JPG / SVG file.',
    builtInExample: 'logo-mark.png (built-in sample)',
    dragOrUploadHint: 'Drag & drop or upload PNG / WebP / JPG / SVG. Local 7×7 browser sampling — nothing leaves your device.',
    previewAlt: 'Source preview',
    loadSample: 'Load Sample',
    uploadLogo: 'Upload Logo',
    extractModeLabel: 'Foreground Extraction',
    modeDark: 'Dark Ink',
    modeLight: 'Light Icon',
    modeAlpha: 'Alpha Mask',
    gridOrderLabel: 'Grid Size (N×N)',
    thresholdLabel: 'Lit Threshold',
    marginCellsLabel: 'Breathing Margin',
    cell05: '0.5 cell',
    cell10: '1 cell',
    cell15: '1.5 cells',
    dotResultTitle: 'Dot Matrix (Click cells to tweak)',
    manualEditedBadge: 'Hand-edited',
    preserveSlitsLabel: 'Preserve Narrow Slits',
    resetSample: 'Reset Sample',
    statsFormat: (n, lit, unlit) => `${n}×${n} · Lit ${lit} / Dim ${unlit}`,
    aspectLabel: (a) => `Aspect ${a}`,
    dualBgTitle: 'Light & Dark Multi-Size Preview',
    framedLabel: 'Framed',
    accentMono: 'Mono',
    accentGold: 'Gold',
    lightPanelPrefix: 'Light #fafaf9',
    darkPanelPrefix: 'Dark #10100f',
    componentNameLabel: 'Component Name (PascalCase)',
    downloadSvg: 'Download SVG',
    copiedTsx: 'TSX Copied',
    copyTsx: 'Copy TSX Component',
    copiedMatrix: 'Matrix Copied',
    copyMatrix: 'Copy ASCII Matrix',
  },
  ja_JP: {
    canvasInitErr: 'ブラウザ Canvas の初期化に失敗しました',
    emptyForegroundErr: '前景ピクセルが検出されませんでした。「純シルエット」または「淡色アイコン」をお試しください。',
    imageLoadErr: '画像の読み込みに失敗しました。有効な PNG / WebP / JPG / SVG を選択してください。',
    builtInExample: 'logo-mark.png（内蔵サンプル）',
    dragOrUploadHint: 'PNG / WebP / JPG / SVG をドラッグ＆アップロード。ブラウザ内 7×7 サンプリングで外部送信なし。',
    previewAlt: '元画像プレビュー',
    loadSample: 'サンプル読込',
    uploadLogo: 'Logo 画像をアップロード',
    extractModeLabel: '前景抽出モード',
    modeDark: '濃色本体',
    modeLight: '淡色アイコン',
    modeAlpha: 'シルエット',
    gridOrderLabel: 'グリッド数（N×N）',
    thresholdLabel: '点灯しきい値',
    marginCellsLabel: '余白セル数',
    cell05: '0.5 セル',
    cell10: '1 セル',
    cell15: '1.5 セル',
    dotResultTitle: 'ドット結果（クリックで微調整）',
    manualEditedBadge: '手動調整済み',
    preserveSlitsLabel: '狭スリット保持',
    resetSample: 'サンプルに戻す',
    statsFormat: (n, lit, unlit) => `${n}×${n} · 点灯 ${lit} / 下地 ${unlit}`,
    aspectLabel: (a) => `元画像アスペクト比 ${a}`,
    dualBgTitle: '明暗デュアル背景・マルチサイズ確認',
    framedLabel: '枠あり',
    accentMono: 'モノクロ',
    accentGold: 'ゴールド',
    lightPanelPrefix: '明背景 #fafaf9',
    darkPanelPrefix: '暗背景 #10100f',
    componentNameLabel: '出力コンポーネント名（PascalCase）',
    downloadSvg: 'SVG をダウンロード',
    copiedTsx: 'TSX コピー済み',
    copyTsx: 'TSX コンポーネントをコピー',
    copiedMatrix: '行列コピー済み',
    copyMatrix: 'ASCII 行列をコピー',
  },
  ko_KR: {
    canvasInitErr: '브라우저 Canvas 초기화에 실패했습니다',
    emptyForegroundErr: '전경 픽셀이 감지되지 않았습니다. 실루엣 또는 밝은 아이콘 모드를 시도해 보세요.',
    imageLoadErr: '이미지 로드에 실패했습니다. 유효한 PNG / WebP / JPG / SVG 파일인지 확인하세요.',
    builtInExample: 'logo-mark.png (내장 샘플)',
    dragOrUploadHint: 'PNG / WebP / JPG / SVG 드래그 또는 업로드. 브라우저 로컬 7×7 샘플링(서버 전송 없음).',
    previewAlt: '원본 미리보기',
    loadSample: '샘플 불러오기',
    uploadLogo: '로고 이미지 업로드',
    extractModeLabel: '전경 추출 모드',
    modeDark: '어두운 로고',
    modeLight: '밝은 아이콘',
    modeAlpha: '순수 실루엣',
    gridOrderLabel: '그리드 크기 (N×N)',
    thresholdLabel: '점등 임계값',
    marginCellsLabel: '여백 칸 수',
    cell05: '0.5칸',
    cell10: '1칸',
    cell15: '1.5칸',
    dotResultTitle: '도트 결과 (클릭하여 미세 조정)',
    manualEditedBadge: '수동 보정됨',
    preserveSlitsLabel: '좁은 틈 자동 유지',
    resetSample: '샘플로 복원',
    statsFormat: (n, lit, unlit) => `${n}×${n} · 점등 ${lit} / 배경 ${unlit}`,
    aspectLabel: (a) => `원본 종횡비 ${a}`,
    dualBgTitle: '라이트/다크 다중 크기 실시간 검수',
    framedLabel: '프레임',
    accentMono: '흑백',
    accentGold: '골드',
    lightPanelPrefix: '밝은 배경 #fafaf9',
    darkPanelPrefix: '어두운 배경 #10100f',
    componentNameLabel: '내보낼 컴포넌트명 (PascalCase)',
    downloadSvg: 'SVG 다운로드',
    copiedTsx: 'TSX 복사됨',
    copyTsx: 'TSX 컴포넌트 복사',
    copiedMatrix: '매트릭스 복사됨',
    copyMatrix: 'ASCII 매트릭스 복사',
  },
};

type ExtractMode = 'dark' | 'light' | 'alpha';

interface GeometrySpec {
  n: number;
  pad: number;
  step: number;
  litRatio: number;
  unlitRatio: number;
  rLit: number;
  rUnlit: number;
}

function defaultPadForN(n: number): number {
  if (n <= 13) return 12.5;
  if (n <= 17) return 10.0;
  if (n <= 19) return 9.5;
  if (n <= 21) return 9.2;
  return 8.8;
}

function defaultUnlitRatioForN(n: number): number {
  if (n <= 15) return 0.175;
  if (n <= 19) return 0.155;
  return 0.15;
}

function resolveGeometry(n: number): GeometrySpec {
  const pad = defaultPadForN(n);
  const litRatio = 0.425;
  const unlitRatio = defaultUnlitRatioForN(n);
  const step = (100 - 2 * pad) / (n - 1);
  return {
    n,
    pad,
    step,
    litRatio,
    unlitRatio,
    rLit: Math.round(step * litRatio * 100) / 100,
    rUnlit: Math.round(step * unlitRatio * 100) / 100,
  };
}

function fmtNum(val: number): string {
  const rounded = Math.round(val * 100) / 100;
  return Number.isInteger(rounded) ? `${rounded}` : `${rounded}`;
}

function sampleImageToMatrix(
  img: HTMLImageElement,
  n: number,
  mode: ExtractMode,
  threshold: number,
  marginCells: number,
  lumThreshold: number,
  preserveSlits = true,
  errCopy?: Pick<DotLogoWbCopy, 'canvasInitErr' | 'emptyForegroundErr'>
): { rows: string[]; origAspect: number; error?: string } {
  const maxDim = 512;
  const natW = img.naturalWidth || img.width || 256;
  const natH = img.naturalHeight || img.height || 256;
  const ratio = Math.min(1, maxDim / Math.max(natW, natH));
  const w = Math.max(16, Math.round(natW * ratio));
  const h = Math.max(16, Math.round(natH * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { rows: [], origAspect: 1, error: errCopy?.canvasInitErr ?? '浏览器 Canvas 初始化失败' };

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  const mask = new Uint8Array(w * h);
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];
      if (a <= 100) continue;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      let hit = false;
      if (mode === 'dark') hit = lum < lumThreshold;
      else if (mode === 'light') hit = lum > lumThreshold;
      else hit = true;
      if (hit) {
        mask[y * w + x] = 1;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }

  if (x1 < x0 || y1 < y0) {
    return {
      rows: Array.from({ length: n }, () => '.'.repeat(n)),
      origAspect: 1,
      error: errCopy?.emptyForegroundErr ?? '当前提取模式下未检测到前景像素，请尝试切换「纯剪影」或「浅色图标」模式。',
    };
  }

  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  const usable = Math.max(2, n - 2 * marginCells);
  const scale = Math.max(bw, bh) / usable;
  const bCols = bw / scale;
  const bRows = bh / scale;
  const xStart = (n - 1) / 2 - (bCols - 1) / 2;
  const yStart = (n - 1) / 2 - (bRows - 1) / 2;

  // 通用窄缝/负空间检测：识别被两侧前景夹住、宽度 <= 1.15 * scale 且连续长度 >= 1.5 * scale 的真实细缝
  const vSlit = new Uint8Array(w * h);
  const hSlit = new Uint8Array(w * h);
  let bestDx = 0;
  let bestDy = 0;

  if (preserveSlits) {
    const maxGap = Math.max(2, Math.round(scale * 1.15));
    const minLen = Math.max(3, Math.ceil(scale * 1.5));
    const vRaw = new Uint8Array(w * h);
    const hRaw = new Uint8Array(w * h);
    for (let y = y0; y <= y1; y += 1) {
      let x = x0;
      while (x <= x1) {
        if (mask[y * w + x] === 0) {
          const xs = x;
          while (x <= x1 && mask[y * w + x] === 0) x += 1;
          const xe = x - 1;
          if (
            xs > x0 &&
            xe < x1 &&
            mask[y * w + (xs - 1)] === 1 &&
            mask[y * w + (xe + 1)] === 1 &&
            xe - xs + 1 <= maxGap
          ) {
            for (let k = xs; k <= xe; k += 1) vRaw[y * w + k] = 1;
          }
        } else {
          x += 1;
        }
      }
    }
    for (let x = x0; x <= x1; x += 1) {
      let y = y0;
      while (y <= y1) {
        if (mask[y * w + x] === 0) {
          const ys = y;
          while (y <= y1 && mask[y * w + x] === 0) y += 1;
          const ye = y - 1;
          if (
            ys > y0 &&
            ye < y1 &&
            mask[(ys - 1) * w + x] === 1 &&
            mask[(ye + 1) * w + x] === 1 &&
            ye - ys + 1 <= maxGap
          ) {
            for (let k = ys; k <= ye; k += 1) hRaw[k * w + x] = 1;
          }
        } else {
          y += 1;
        }
      }
    }
    // 连续长度过滤：剔除 1~2px 曲率小凹口，避免误伤弯勾笔画
    for (let x = x0; x <= x1; x += 1) {
      let y = y0;
      while (y <= y1) {
        if (vRaw[y * w + x] === 1) {
          const ys = y;
          while (y <= y1 && vRaw[y * w + x] === 1) y += 1;
          if (y - ys >= minLen) {
            for (let k = ys; k < y; k += 1) vSlit[k * w + x] = 1;
          }
        } else {
          y += 1;
        }
      }
    }
    for (let y = y0; y <= y1; y += 1) {
      let x = x0;
      while (x <= x1) {
        if (hRaw[y * w + x] === 1) {
          const xs = x;
          while (x <= x1 && hRaw[y * w + x] === 1) x += 1;
          if (x - xs >= minLen) {
            for (let k = xs; k < x; k += 1) hSlit[y * w + k] = 1;
          }
        } else {
          x += 1;
        }
      }
    }

    // 温和子像素相位对齐（±0.25 格内），保持四边居中同时把内部细缝对准格心
    const shifts = [-0.25, -0.125, 0, 0.125, 0.25].map((f) => f * scale);
    let bestScoreX = -1e9;
    for (const dx of shifts) {
      let sc = 0;
      for (let gy = 0; gy < n; gy += 1) {
        const iyc = Math.round(y0 + (gy - yStart) * scale);
        if (iyc < 0 || iyc >= h) continue;
        for (let gx = 0; gx < n; gx += 1) {
          const ixc = Math.round(x0 + (gx - xStart) * scale + dx);
          if (ixc >= 0 && ixc < w && vSlit[iyc * w + ixc] === 1) sc += 1;
        }
      }
      sc -= Math.abs(dx / scale) * 0.5;
      if (sc > bestScoreX) {
        bestScoreX = sc;
        bestDx = dx;
      }
    }
    let bestScoreY = -1e9;
    for (const dy of shifts) {
      let sc = 0;
      for (let gy = 0; gy < n; gy += 1) {
        const iyc = Math.round(y0 + (gy - yStart) * scale + dy);
        if (iyc < 0 || iyc >= h) continue;
        for (let gx = 0; gx < n; gx += 1) {
          const ixc = Math.round(x0 + (gx - xStart) * scale + bestDx);
          if (ixc >= 0 && ixc < w && hSlit[iyc * w + ixc] === 1) sc += 1;
        }
      }
      sc -= Math.abs(dy / scale) * 0.5;
      if (sc > bestScoreY) {
        bestScoreY = sc;
        bestDy = dy;
      }
    }
  }

  // 二维高斯中心加权 7x7 采样核（sigma=0.28）：优先采样圆点中心，抑制相邻笔画边缘渗入小弯勾空腔
  const gaussSigma = 0.28;
  const gaussW: number[][] = [];
  let gaussSum = 0;
  for (let ky = 0; ky < 7; ky += 1) {
    const rowW: number[] = [];
    const dyNorm = ky / 6 - 0.5;
    for (let kx = 0; kx < 7; kx += 1) {
      const dxNorm = kx / 6 - 0.5;
      const wVal = Math.exp(-(dxNorm * dxNorm + dyNorm * dyNorm) / (2 * gaussSigma * gaussSigma));
      rowW.push(wVal);
      gaussSum += wVal;
    }
    gaussW.push(rowW);
  }

  const rows: string[] = [];
  for (let gy = 0; gy < n; gy += 1) {
    let line = '';
    const syCenter = y0 + (gy - yStart) * scale + bestDy;
    for (let gx = 0; gx < n; gx += 1) {
      const sxCenter = x0 + (gx - xStart) * scale + bestDx;
      let wHits = 0;
      let vSlitRows = 0;
      let vBgRows = 0;
      const hSlitCols = [false, false, false, false, false, false, false];
      const hBgCols = [false, false, false, false, false, false, false];
      for (let ky = 0; ky < 7; ky += 1) {
        const sy = syCenter + ((ky / 6) - 0.5) * 0.9 * scale;
        const iy = Math.round(sy);
        let rowHasVSlit = false;
        let rowHasBg = false;
        for (let kx = 0; kx < 7; kx += 1) {
          const sx = sxCenter + ((kx / 6) - 0.5) * 0.9 * scale;
          const ix = Math.round(sx);
          if (iy >= 0 && iy < h && ix >= 0 && ix < w) {
            const pidx = iy * w + ix;
            if (mask[pidx] === 1) {
              wHits += gaussW[ky][kx];
            } else if (preserveSlits) {
              if (kx >= 1 && kx <= 5) rowHasBg = true;
              if (ky >= 1 && ky <= 5) hBgCols[kx] = true;
            }
            if (preserveSlits) {
              if (kx >= 1 && kx <= 5 && vSlit[pidx] === 1) rowHasVSlit = true;
              if (ky >= 1 && ky <= 5 && hSlit[pidx] === 1) hSlitCols[kx] = true;
            }
          }
        }
        if (rowHasVSlit) vSlitRows += 1;
        if (rowHasBg) vBgRows += 1;
      }
      let on = wHits / gaussSum >= threshold;
      if (preserveSlits && on) {
        let hSlitCount = 0;
        let hBgCount = 0;
        for (let i = 0; i < 7; i += 1) {
          if (hSlitCols[i]) hSlitCount += 1;
          if (hBgCols[i]) hBgCount += 1;
        }
        // 真实细缝本身及细缝通往宽镂空的缝口均保持贯通
        if ((vSlitRows >= 2 && vBgRows >= 5) || (hSlitCount >= 2 && hBgCount >= 5)) {
          on = false;
        }
      }
      line += on ? '#' : '.';
    }
    rows.push(line);
  }

  return { rows, origAspect: Math.round((bw / bh) * 1000) / 1000 };
}

function buildSvgString(
  rows: string[],
  geom: GeometrySpec,
  framed: boolean,
  accent: 'mono' | 'gold'
): string {
  const litColor = accent === 'gold' ? '#f6ce18' : '#f5f5f3';
  const unlitColor = '#30302d';
  const unlitCircles: string[] = [];
  const litCircles: string[] = [];

  for (let gy = 0; gy < rows.length; gy += 1) {
    const cy = fmtNum(geom.pad + gy * geom.step);
    const row = rows[gy];
    for (let gx = 0; gx < row.length; gx += 1) {
      const cx = fmtNum(geom.pad + gx * geom.step);
      if (row[gx] === '#') {
        litCircles.push(`    <circle cx="${cx}" cy="${cy}" r="${fmtNum(geom.rLit)}" />`);
      } else {
        unlitCircles.push(`    <circle cx="${cx}" cy="${cy}" r="${fmtNum(geom.rUnlit)}" />`);
      }
    }
  }

  const lines = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100" fill="none">',
    ...(framed
      ? [
          '  <rect x="3.125" y="3.125" width="93.75" height="93.75" rx="21.875" fill="#141413" stroke="#2e2e2b" stroke-width="4.6875" />',
          '',
        ]
      : []),
    `  <!-- ${rows.length}x${rows.length} 微暗底纹点阵 -->`,
    `  <g fill="${unlitColor}">`,
    ...unlitCircles,
    '  </g>',
    '',
    `  <!-- ${rows.length}x${rows.length} 品牌主体亮点阵 -->`,
    `  <g fill="${litColor}">`,
    ...litCircles,
    '  </g>',
    '</svg>',
    '',
  ];
  return lines.join('\n');
}

function buildTsxString(
  rows: string[],
  geom: GeometrySpec,
  rawName: string,
  label: string
): string {
  const safeName = /^[A-Z][A-Za-z0-9]*$/.test(rawName.trim()) ? rawName.trim() : 'CustomDotLogo';
  const matrixLines = rows.map((r) => `  "${r}",`).join('\n');
  const labelEscaped = (label.trim() || `${safeName} Logo`).replace(/"/g, '\\"');
  return `"use client";

import React from "react";

/**
 * ${rows.length}×${rows.length} 极简黑白点阵品牌标识组件（由 LingGo 点阵 Logo 工作台生成）
 * - 对齐 LingGoMark 视觉语言：#141413 深炭底、#2e2e2b 描边、#f5f5f3 亮白点、#30302d 微暗底纹点
 * - 零 Mantine 依赖，支持 framed / unframed 浅深自适应与 accent 切换
 */
const B_MATRIX: readonly string[] = [
${matrixLines}
];

const N = B_MATRIX.length;
const INNER_PAD = ${geom.pad};
const GRID_STEP = (100 - INNER_PAD * 2) / (N - 1);
const R_LIT = ${geom.rLit};
const R_UNLIT = ${geom.rUnlit};

interface DotCoord {
  cx: number;
  cy: number;
}

const LIT_DOTS: readonly DotCoord[] = [];
const UNLIT_DOTS: readonly DotCoord[] = [];

{
  const lit: DotCoord[] = [];
  const unlit: DotCoord[] = [];
  for (let gy = 0; gy < N; gy += 1) {
    const cy = Math.round((INNER_PAD + gy * GRID_STEP) * 100) / 100;
    const row = B_MATRIX[gy];
    for (let gx = 0; gx < row.length; gx += 1) {
      const cx = Math.round((INNER_PAD + gx * GRID_STEP) * 100) / 100;
      if (row[gx] === "#") lit.push({ cx, cy });
      else unlit.push({ cx, cy });
    }
  }
  (LIT_DOTS as DotCoord[]).push(...lit);
  (UNLIT_DOTS as DotCoord[]).push(...unlit);
}

export interface ${safeName}Props {
  className?: string;
  framed?: boolean;
  accent?: "mono" | "gold";
  label?: string;
}

export default function ${safeName}({
  className = "h-10 w-10 shrink-0",
  framed = true,
  accent = "mono",
  label = "${labelEscaped}",
}: ${safeName}Props) {
  const isGold = accent === "gold";
  const litFill = isGold ? "#f6ce18" : "var(--bbg-text, #171716)";
  const unlitFill = isGold && framed ? "#30302d" : "var(--bbg-border, #d4d4d1)";
  const frameFill = isGold ? "#141413" : "var(--bbg-surface, #ffffff)";
  const frameStroke = isGold ? "#2e2e2b" : "var(--bbg-border, #e5e5e2)";

  return (
    <svg viewBox="0 0 100 100" fill="none" role="img" aria-label={label} className={className}>
      {framed && (
        <rect
          x="3.125"
          y="3.125"
          width="93.75"
          height="93.75"
          rx="21.875"
          fill={frameFill}
          stroke={frameStroke}
          strokeWidth="4.6875"
        />
      )}
      <g fill={unlitFill}>
        {UNLIT_DOTS.map((dot, idx) => (
          <circle key={idx} cx={dot.cx} cy={dot.cy} r={R_UNLIT} />
        ))}
      </g>
      <g fill={litFill}>
        {LIT_DOTS.map((dot, idx) => (
          <circle key={idx} cx={dot.cx} cy={dot.cy} r={R_LIT} />
        ))}
      </g>
    </svg>
  );
}
`;
}

function DotPreviewSvg({
  rows,
  geom,
  framed,
  accent,
  size,
  onDarkBg,
}: {
  rows: string[];
  geom: GeometrySpec;
  framed: boolean;
  accent: 'mono' | 'gold';
  size: number;
  onDarkBg: boolean;
}) {
  const isGold = accent === 'gold';
  const litFill = isGold ? '#f6ce18' : onDarkBg ? '#f5f5f3' : '#171716';
  const unlitFill = isGold && framed ? '#30302d' : onDarkBg ? '#30302d' : '#d4d4d1';
  const frameFill = isGold ? '#141413' : onDarkBg ? '#141413' : '#ffffff';
  const frameStroke = isGold ? '#2e2e2b' : onDarkBg ? '#2e2e2b' : '#e5e5e2';

  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      fill="none"
      style={{ display: 'block', flexShrink: 0 }}
    >
      {framed && (
        <rect
          x="3.125"
          y="3.125"
          width="93.75"
          height="93.75"
          rx="21.875"
          fill={frameFill}
          stroke={frameStroke}
          strokeWidth="4.6875"
        />
      )}
      <g fill={unlitFill}>
        {rows.map((row, gy) =>
          row.split('').map((ch, gx) =>
            ch === '.' ? (
              <circle
                key={`u-${gy}-${gx}`}
                cx={Math.round((geom.pad + gx * geom.step) * 100) / 100}
                cy={Math.round((geom.pad + gy * geom.step) * 100) / 100}
                r={geom.rUnlit}
              />
            ) : null
          )
        )}
      </g>
      <g fill={litFill}>
        {rows.map((row, gy) =>
          row.split('').map((ch, gx) =>
            ch === '#' ? (
              <circle
                key={`l-${gy}-${gx}`}
                cx={Math.round((geom.pad + gx * geom.step) * 100) / 100}
                cy={Math.round((geom.pad + gy * geom.step) * 100) / 100}
                r={geom.rLit}
              />
            ) : null
          )
        )}
      </g>
    </svg>
  );
}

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
  const [accent, setAccent] = useState<'mono' | 'gold'>('mono');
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
      for (const c of r) if (c === '#') lit += 1;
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

  const svgText = useMemo(
    () => (rows.length ? buildSvgString(rows, geom, framed, accent) : ''),
    [rows, geom, framed, accent]
  );
  const tsxText = useMemo(
    () => (rows.length ? buildTsxString(rows, geom, componentName, `${componentName} Logo`) : ''),
    [rows, geom, componentName]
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
            ? '1.5px dashed var(--bbg-mtai-primary-bg, #2563eb)'
            : '1px dashed var(--bbg-border-strong, #d4d4d1)',
          background: 'var(--bbg-surface-subtle, rgba(23,23,22,0.02))',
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
                border: '1px solid var(--bbg-border)',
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
            border: '1px solid var(--bbg-border)',
            background: 'var(--bbg-surface)',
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

          <Box
            style={{
              display: 'flex',
              justifyContent: 'center',
              padding: '8px 0',
            }}
          >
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
                fill={accent === 'gold' ? '#141413' : 'var(--bbg-surface, #ffffff)'}
                stroke={accent === 'gold' ? '#2e2e2b' : 'var(--bbg-border, #e5e5e2)'}
                strokeWidth="4.6875"
              />
              {rows.map((row, gy) =>
                row.split('').map((ch, gx) => {
                  const cx = Math.round((geom.pad + gx * geom.step) * 100) / 100;
                  const cy = Math.round((geom.pad + gy * geom.step) * 100) / 100;
                  const isLit = ch === '#';
                  return (
                    <g
                      key={`${gy}-${gx}`}
                      onClick={() => toggleCell(gy, gx)}
                      style={{ cursor: 'pointer' }}
                    >
                      <circle cx={cx} cy={cy} r={geom.step * 0.49} fill="transparent" />
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isLit ? geom.rLit : geom.rUnlit}
                        fill={
                          isLit
                            ? accent === 'gold'
                              ? '#f6ce18'
                              : 'var(--bbg-text, #171716)'
                            : accent === 'gold'
                              ? '#3a3a36'
                              : 'var(--bbg-border, #d4d4d1)'
                        }
                      />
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
              border: '1px solid var(--bbg-border)',
              background: 'var(--bbg-surface)',
              flex: 1,
            }}
          >
            <Group justify="space-between" mb="sm" wrap="wrap" gap="xs">
              <Text size="xs" fw={600}>{c.dualBgTitle}</Text>
              <Group gap="sm">
                <Switch
                  size="xs"
                  checked={framed}
                  onChange={(e) => setFramed(e.currentTarget.checked)}
                  label={c.framedLabel}
                />
                <SegmentedControl
                  size="xs"
                  value={accent}
                  onChange={(v) => setAccent(v as 'mono' | 'gold')}
                  data={[
                    { label: c.accentMono, value: 'mono' },
                    { label: c.accentGold, value: 'gold' },
                  ]}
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
                    border: '1px solid var(--bbg-border)',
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
              border: '1px solid var(--bbg-border)',
              background: 'var(--bbg-surface)',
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
