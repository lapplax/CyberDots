import type { SiteLocale } from '@/lib/linggo-i18n';

export interface DotLogoWbCopy {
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
  accentCustom: string;
  customColorLabel: string;
  customHexInputLabel: string;
  lightPanelPrefix: string;
  darkPanelPrefix: string;
  componentNameLabel: string;
  downloadSvg: string;
  copiedTsx: string;
  copyTsx: string;
  copiedMatrix: string;
  copyMatrix: string;
}

export const DOT_WB_COPY: Record<SiteLocale, DotLogoWbCopy> = {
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
    accentCustom: '自定义',
    customColorLabel: '点阵亮色取色器',
    customHexInputLabel: '十六进制色值',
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
    accentCustom: '自訂',
    customColorLabel: '點陣亮色取色器',
    customHexInputLabel: '十六進位色值',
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
    accentCustom: 'Custom',
    customColorLabel: 'Dot Accent Color Picker',
    customHexInputLabel: 'Hex Color',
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
    accentCustom: 'カスタム',
    customColorLabel: 'ドットカラーピッカー',
    customHexInputLabel: '16進カラーコード',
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
    accentCustom: '사용자 지정',
    customColorLabel: '도트 색상 선택기',
    customHexInputLabel: 'Hex 색상 코드',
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
