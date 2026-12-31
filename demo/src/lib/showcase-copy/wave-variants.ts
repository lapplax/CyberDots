import type { SiteLocale } from '@/lib/linggo-i18n';

export interface WaveVariantsCopy {
  readonly sectionTitle: string;
  readonly sectionDesc: string;
  readonly sweepTitle: string;
  readonly sweepBadge: string;
  readonly sweepDesc: string;
  readonly bloomTitle: string;
  readonly bloomBadge: string;
  readonly bloomDesc: string;
  readonly skeletonHint: string;
  readonly replaySkeletonBtn: string;
}

const WAVE_VARIANTS_COPY: Record<SiteLocale, WaveVariantsCopy> = {
  zh_CN: {
    sectionTitle: '六边形点阵波浪变体（HexDotWaveCanvas）',
    sectionDesc:
      '提供 sweep 与 bloom 两种扫光算法，自动适配明暗/极简蓝主题，并支持在动态骨架屏中通过 data-skeleton-wave 属性按区域指定。',
    sweepTitle: 'variant="sweep" · 图表与数据区扫光',
    sweepBadge: '默认 / 图表',
    sweepDesc:
      '细密点阵（STEP=10、920ms）沿固定斜率横扫，配合槽位底框与虚线参考线，不受宽扁卡片宽高比变形。',
    bloomTitle: 'variant="bloom" · 生图与媒体过渡波纹',
    bloomBadge: '生图 / 媒体',
    bloomDesc:
      '呼吸点阵（STEP=12、1450ms）沿对角线脉动扩散，适合 AI 生图或视觉内容生成期间的过渡舞台。',
    skeletonHint:
      '动态骨架屏标记：data-skeleton="wave" 默认渲染 sweep；补充 data-skeleton-wave="bloom" 自动切换为 bloom。',
    replaySkeletonBtn: '重放骨架对比',
  },
  zh_HK: {
    sectionTitle: '六邊形點陣波浪變體（HexDotWaveCanvas）',
    sectionDesc:
      '提供 sweep 與 bloom 兩種掃光演算法，自動適配明暗/極簡藍主題，並支援在動態骨架屏中透過 data-skeleton-wave 屬性按區域指定。',
    sweepTitle: 'variant="sweep" · 圖表與數據區掃光',
    sweepBadge: '預設 / 圖表',
    sweepDesc:
      '細密點陣（STEP=10、920ms）沿固定斜率橫掃，配合槽位底框與虛線參考線，不受寬扁卡片寬高比變形。',
    bloomTitle: 'variant="bloom" · 生圖與媒體過渡波紋',
    bloomBadge: '生圖 / 媒體',
    bloomDesc:
      '呼吸點陣（STEP=12、1450ms）沿對角線脈動擴散，適合 AI 生圖或視覺內容生成期間的過渡舞台。',
    skeletonHint:
      '動態骨架屏標記：data-skeleton="wave" 預設渲染 sweep；補充 data-skeleton-wave="bloom" 自動切換為 bloom。',
    replaySkeletonBtn: '重放骨架對比',
  },
  en_US: {
    sectionTitle: 'Hexagonal Dot Wave Variants (HexDotWaveCanvas)',
    sectionDesc:
      'Supports sweep and bloom wave modes with Light/Dark/Blue theme awareness and per-node selection via data-skeleton-wave.',
    sweepTitle: 'variant="sweep" · Chart & Data Sweep',
    sweepBadge: 'Default / Charts',
    sweepDesc:
      'Fine dot matrix (STEP=10, 920ms) sweeping at a fixed diagonal angle inside a gridlined slot without aspect-ratio distortion.',
    bloomTitle: 'variant="bloom" · Image & Media Pulse',
    bloomBadge: 'GenAI / Media',
    bloomDesc:
      'Larger breathing dots (STEP=12, 1450ms) pulsing diagonally across the stage, suited for AI image generation or media placeholders.',
    skeletonHint:
      'Dynamic skeleton marker: data-skeleton="wave" defaults to sweep; add data-skeleton-wave="bloom" to switch to bloom.',
    replaySkeletonBtn: 'Replay Skeleton Diff',
  },
  ja_JP: {
    sectionTitle: '六角ドット波紋バリアント（HexDotWaveCanvas）',
    sectionDesc:
      'sweep と bloom の 2 種類の走査モードを備え、ライト/ダーク/ブルーテーマおよび data-skeleton-wave 属性による領域指定に対応します。',
    sweepTitle: 'variant="sweep" · チャート・データ走査',
    sweepBadge: '既定 / チャート',
    sweepDesc:
      '高密度ドット（STEP=10、920ms）が一定の斜め角で水平走査し、横長カードでも比率崩れせずグリッド線付きスロットに収まります。',
    bloomTitle: 'variant="bloom" · 画像生成・メディア遷移',
    bloomBadge: '画像生成 / メディア',
    bloomDesc:
      '大きめの呼吸ドット（STEP=12、1450ms）が対角線状に脈動拡散し、AI 画像生成やメディア読込中のプレースホルダに適しています。',
    skeletonHint:
      '動的スケルトン指定：data-skeleton="wave" は既定で sweep、data-skeleton-wave="bloom" を併記すると bloom に切り替わります。',
    replaySkeletonBtn: 'スケルトン比較を再生',
  },
  ko_KR: {
    sectionTitle: '육각 도트 웨이브 변형 (HexDotWaveCanvas)',
    sectionDesc:
      'sweep과 bloom 두 가지 스캔 모드를 제공하며 라이트/다크/블루 테마와 data-skeleton-wave 속성을 통한 영역별 지정을 지원합니다.',
    sweepTitle: 'variant="sweep" · 차트 및 데이터 스윕',
    sweepBadge: '기본 / 차트',
    sweepDesc:
      '조밀한 도트(STEP=10, 920ms)가 고정된 사선 각도로 가로 스윕하며 그리드 슬롯과 함께 비율 왜곡 없이 표시됩니다.',
    bloomTitle: 'variant="bloom" · 이미지/미디어 생성 전환',
    bloomBadge: '생성 / 미디어',
    bloomDesc:
      '큰 호흡 도트(STEP=12, 1450ms)가 대각선으로 맥동 확산되어 AI 이미지 생성이나 미디어 로딩 전환 무대에 적합합니다.',
    skeletonHint:
      '동적 스켈레톤 지정: data-skeleton="wave"는 기본 sweep이며 data-skeleton-wave="bloom" 추가 시 bloom으로 전환됩니다.',
    replaySkeletonBtn: '스켈레톤 비교 재생',
  },
};

export function getWaveVariantsCopy(locale: SiteLocale): WaveVariantsCopy {
  return WAVE_VARIANTS_COPY[locale] ?? WAVE_VARIANTS_COPY.zh_CN;
}
