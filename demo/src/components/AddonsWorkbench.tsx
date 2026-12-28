'use client';

import { useEffect, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  Code,
  FileInput,
  Group,
  Image,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import {
  Crosshair,
  FileText,
  Image as ImageIcon,
  Network,
  Play,
  ScanSearch,
  ShieldCheck,
  Tv,
  Upload,
} from 'lucide-react';
import CliCopyBar from '@/components/CliCopyBar';
import LiveViewportCard, { type LiveViewportPoint } from '@/components/LiveViewportCard';
import { useLingGoLocale, type SiteLocale } from '@/lib/linggo-i18n';

interface AddonRunResult {
  ok: boolean;
  action: string;
  summary?: string;
  outputText?: string;
  inspectImageUrl?: string | null;
  message?: string;
  samples?: {
    designUrl: string;
    diffUrl: string;
    ctaSliceUrl: string;
    badgeSliceUrl: string;
  };
}

interface AddonsWbCopy {
  requestFailed: string;
  parseFailed: string;
  viewportTitle: string;
  captionLeft: string;
  pickedPrefix: (x: number, y: number) => string;
  pickPrompt: string;
  sendToAi: string;
  viewportPrompt: string;
  visionTitle: string;
  onlineDemo: string;
  visionDesc: string;
  aiLabelImageTools: string;
  aiPromptImageTools: string;
  aiLabelVisionDiff: string;
  aiPromptVisionDiff: string;
  aiLabelVisionLocate: string;
  aiPromptVisionLocate: string;
  execOk: string;
  execFail: string;
  docTitle: string;
  docDesc: string;
  aiLabelDocParser: string;
  aiPromptDocParser: string;
  fileLabel: string;
  filePlaceholder: string;
  parseBtn: string;
  i18nTitle: string;
  i18nBadge: string;
  i18nDesc: string;
  i18nCurrentPrefix: string;
  i18nHint: string;
  aiLabelI18n: string;
  aiPromptI18n: string;
  visionHybridBadge: string;
  visionHybridDesc: string;
  aiLabelVisionHybrid: string;
  aiPromptVisionHybrid: string;
  netBadge: string;
  netDesc: string;
  aiLabelNet: string;
  aiPromptNet: string;
  qaBadge: string;
  qaDesc: string;
  aiLabelQa: string;
  aiPromptQa: string;
}

const WB_COPY: Record<SiteLocale, AddonsWbCopy> = {
  zh_CN: {
    requestFailed: '请求失败',
    parseFailed: '解析失败',
    viewportTitle: '实时直播视口插件（addon-live-viewport）',
    captionLeft: '支持切换实时/静态模式、防闪烁底图与大图放大预览',
    pickedPrefix: (x, y) => `已拾取逻辑坐标：(${x}, ${y})`,
    pickPrompt: '点击画面任意位置拾取坐标',
    sendToAi: '发给 AI',
    viewportPrompt: '请参考 https://linggo.lapplax.com/llms.txt，帮当前项目接入 LingGo 实时直播视口插件（addon-live-viewport）。',
    visionTitle: '视觉与图像插件（3 项）',
    onlineDemo: '在线演示',
    visionDesc: '对应 image-tools（看图/裁图）、vision-diff（像素级对比）与 vision-locate（1px 切图定位）3 个独立插件。',
    aiLabelImageTools: '发给 AI · image-tools',
    aiPromptImageTools: '请参考 https://linggo.lapplax.com/llms.txt，帮当前项目接入 LingGo 图像查看与裁剪插件（addon-image-tools）。',
    aiLabelVisionDiff: '发给 AI · vision-diff',
    aiPromptVisionDiff: '请参考 https://linggo.lapplax.com/llms.txt，帮当前项目接入 LingGo 像素级视觉对比插件（addon-vision-diff）。',
    aiLabelVisionLocate: '发给 AI · vision-locate',
    aiPromptVisionLocate: '请参考 https://linggo.lapplax.com/llms.txt，帮当前项目接入 LingGo 切图定位插件（addon-vision-locate）。',
    execOk: '执行成功',
    execFail: '执行失败',
    docTitle: '文档解析插件（addon-doc-parser）',
    docDesc: '内置文本解析能力与独立鉴权接口，默认零额外依赖支持 .txt / .md / .csv / .json，按需扩展表格、Word 与 PDF 解析。',
    aiLabelDocParser: '发给 AI · doc-parser',
    aiPromptDocParser: '请参考 https://linggo.lapplax.com/llms.txt，帮当前项目接入 LingGo 文档解析插件（addon-doc-parser）。',
    fileLabel: '选择待解析文件',
    filePlaceholder: '点击选择 .txt / .md / .csv / .json',
    parseBtn: '调用接口解析文本',
    i18nTitle: '可插拔国际化插件（addon-i18n）',
    i18nBadge: '5 语种 · 零 Mantine 依赖',
    i18nDesc: '内置简繁英日韩 5 套词典与全局轻量桥接。安装后全站、AI 抽屉与全部组件即时联动；未安装时自动回退简体中文，零报错、零侵入。',
    i18nCurrentPrefix: '当前全局语言：',
    i18nHint: '使用顶部导航栏语言开关或下方代码片段即可在任意宿主项目启用多语言切换。',
    aiLabelI18n: '发给 AI · addon-i18n',
    aiPromptI18n: '请参考 https://linggo.lapplax.com/llms.txt，帮当前项目安装并配置 LingGo 可插拔多语言插件（addon-i18n）。',
    visionHybridBadge: 'macOS 本地',
    visionHybridDesc: 'Apple Vision 本地简繁英 OCR（纯 CPU、热态约 300ms）+ 红点连通域 / RGB 占比 / 1px 模板混合定位。',
    aiLabelVisionHybrid: '发给 AI · vision-hybrid',
    aiPromptVisionHybrid: '请参考 https://linggo.lapplax.com/llms.txt，帮当前项目接入 LingGo 本地 OCR 混合定位插件（addon-vision-hybrid）。',
    netBadge: 'BPF 只读抓包',
    netDesc: '只读被动 TCP 抓包、/dev/bpf0 权限检测与点击回包校验，绝不修改、注入或重放任何网络包。',
    aiLabelNet: '发给 AI · net-observer',
    aiPromptNet: '请参考 https://linggo.lapplax.com/llms.txt，帮当前项目接入 LingGo 只读抓包观测插件（addon-net-observer）。',
    qaBadge: '手游测试契约',
    qaDesc: '数据驱动状态机、GM 造数驱动接口、未决输入锁与四级用例（TIER_1~TIER_4）留证裁决契约。',
    aiLabelQa: '发给 AI · game-qa-kit',
    aiPromptQa: '请参考 https://linggo.lapplax.com/llms.txt，帮当前项目接入 LingGo 手游测试契约插件（addon-game-qa-kit）。',
  },
  zh_HK: {
    requestFailed: '請求失敗',
    parseFailed: '解析失敗',
    viewportTitle: '即時直播視口外掛（addon-live-viewport）',
    captionLeft: '支援切換即時/靜態模式、防閃爍底圖與大圖放大預覽',
    pickedPrefix: (x, y) => `已拾取邏輯座標：(${x}, ${y})`,
    pickPrompt: '點擊畫面任意位置拾取座標',
    sendToAi: '傳給 AI',
    viewportPrompt: '請參考 https://linggo.lapplax.com/llms.txt，幫目前專案接入 LingGo 即時直播視口外掛（addon-live-viewport）。',
    visionTitle: '視覺與圖像外掛（3 項）',
    onlineDemo: '線上示範',
    visionDesc: '對應 image-tools（看圖/裁圖）、vision-diff（像素級對比）與 vision-locate（1px 切圖定位）3 個獨立外掛。',
    aiLabelImageTools: '傳給 AI · image-tools',
    aiPromptImageTools: '請參考 https://linggo.lapplax.com/llms.txt，幫目前專案接入 LingGo 圖像檢視與裁剪外掛（addon-image-tools）。',
    aiLabelVisionDiff: '傳給 AI · vision-diff',
    aiPromptVisionDiff: '請參考 https://linggo.lapplax.com/llms.txt，幫目前專案接入 LingGo 像素級視覺對比外掛（addon-vision-diff）。',
    aiLabelVisionLocate: '傳給 AI · vision-locate',
    aiPromptVisionLocate: '請參考 https://linggo.lapplax.com/llms.txt，幫目前專案接入 LingGo 切圖定位外掛（addon-vision-locate）。',
    execOk: '執行成功',
    execFail: '執行失敗',
    docTitle: '文件解析外掛（addon-doc-parser）',
    docDesc: '內建文字解析能力與獨立鑑權介面，預設零額外依賴支援 .txt / .md / .csv / .json，按需擴充表格、Word 與 PDF 解析。',
    aiLabelDocParser: '傳給 AI · doc-parser',
    aiPromptDocParser: '請參考 https://linggo.lapplax.com/llms.txt，幫目前專案接入 LingGo 文件解析外掛（addon-doc-parser）。',
    fileLabel: '選擇待解析檔案',
    filePlaceholder: '點擊選擇 .txt / .md / .csv / .json',
    parseBtn: '呼叫介面解析文字',
    i18nTitle: '可插拔國際化外掛（addon-i18n）',
    i18nBadge: '5 語系 · 零 Mantine 依賴',
    i18nDesc: '內建簡繁英日韓 5 套詞典與全域輕量橋接。安裝後全站、AI 抽屜與全部元件即時聯動；未安裝時自動回退簡體中文，零報錯、零侵入。',
    i18nCurrentPrefix: '目前全域語言：',
    i18nHint: '使用頂部導覽列語言開關或下方程式碼片段即可在任意宿主專案啟用多語系切換。',
    aiLabelI18n: '傳給 AI · addon-i18n',
    aiPromptI18n: '請參考 https://linggo.lapplax.com/llms.txt，幫目前專案安裝並設定 LingGo 可插拔多語系外掛（addon-i18n）。',
    visionHybridBadge: 'macOS 本機',
    visionHybridDesc: 'Apple Vision 本機簡繁英 OCR（純 CPU、熱態約 300ms）+ 紅點連通域 / RGB 佔比 / 1px 範本混合定位。',
    aiLabelVisionHybrid: '傳給 AI · vision-hybrid',
    aiPromptVisionHybrid: '請參考 https://linggo.lapplax.com/llms.txt，幫目前專案接入 LingGo 本機 OCR 混合定位外掛（addon-vision-hybrid）。',
    netBadge: 'BPF 唯讀抓包',
    netDesc: '唯讀被動 TCP 抓包、/dev/bpf0 權限檢測與點擊回包校驗，絕不修改、注入或重放任何網路封包。',
    aiLabelNet: '傳給 AI · net-observer',
    aiPromptNet: '請參考 https://linggo.lapplax.com/llms.txt，幫目前專案接入 LingGo 唯讀抓包觀測外掛（addon-net-observer）。',
    qaBadge: '手遊測試契約',
    qaDesc: '資料驅動狀態機、GM 造數驅動介面、未決輸入鎖與四級用例（TIER_1~TIER_4）留證裁決契約。',
    aiLabelQa: '傳給 AI · game-qa-kit',
    aiPromptQa: '請參考 https://linggo.lapplax.com/llms.txt，幫目前專案接入 LingGo 手遊測試契約外掛（addon-game-qa-kit）。',
  },
  en_US: {
    requestFailed: 'Request failed',
    parseFailed: 'Parse failed',
    viewportTitle: 'Live Viewport Addon (addon-live-viewport)',
    captionLeft: 'Live/snapshot toggle, flicker-free base frame, and lightbox zoom',
    pickedPrefix: (x, y) => `Picked logical coords: (${x}, ${y})`,
    pickPrompt: 'Click anywhere on the viewport to pick coordinates',
    sendToAi: 'Send to AI',
    viewportPrompt: 'Please read https://linggo.lapplax.com/llms.txt and integrate LingGo addon-live-viewport into this project.',
    visionTitle: 'Vision & Image Addons (3 items)',
    onlineDemo: 'Live Demo',
    visionDesc: 'Covers 3 standalone addons: image-tools (inspect/crop), vision-diff (pixelmatch), and vision-locate (1px slice locator).',
    aiLabelImageTools: 'Send to AI · image-tools',
    aiPromptImageTools: 'Please read https://linggo.lapplax.com/llms.txt and integrate LingGo addon-image-tools into this project.',
    aiLabelVisionDiff: 'Send to AI · vision-diff',
    aiPromptVisionDiff: 'Please read https://linggo.lapplax.com/llms.txt and integrate LingGo addon-vision-diff into this project.',
    aiLabelVisionLocate: 'Send to AI · vision-locate',
    aiPromptVisionLocate: 'Please read https://linggo.lapplax.com/llms.txt and integrate LingGo addon-vision-locate into this project.',
    execOk: 'Success',
    execFail: 'Failed',
    docTitle: 'Document Parser Addon (addon-doc-parser)',
    docDesc: 'Built-in text extraction and auth route. Zero extra deps for .txt / .md / .csv / .json; add Excel, Word, or PDF parsers on demand.',
    aiLabelDocParser: 'Send to AI · doc-parser',
    aiPromptDocParser: 'Please read https://linggo.lapplax.com/llms.txt and integrate LingGo addon-doc-parser into this project.',
    fileLabel: 'Select file to parse',
    filePlaceholder: 'Choose .txt / .md / .csv / .json',
    parseBtn: 'Parse File via API',
    i18nTitle: 'Pluggable i18n Addon (addon-i18n)',
    i18nBadge: '5 Locales · Zero Mantine',
    i18nDesc: 'Ships 5-locale dictionaries and a tiny global bridge. When installed, site, AI drawer, and controls switch together; omitted hosts stay Chinese with zero errors.',
    i18nCurrentPrefix: 'Active locale: ',
    i18nHint: 'Use the top-bar language switcher or wrap your root layout with <LingGoLocaleProvider>.',
    aiLabelI18n: 'Send to AI · addon-i18n',
    aiPromptI18n: 'Please read https://linggo.lapplax.com/llms.txt and install LingGo pluggable i18n addon (addon-i18n) in this project.',
    visionHybridBadge: 'macOS Local',
    visionHybridDesc: 'Apple Vision local CJK/EN OCR (~300ms warm CPU) + red-dot components / RGB ratio / 1px template matching.',
    aiLabelVisionHybrid: 'Send to AI · vision-hybrid',
    aiPromptVisionHybrid: 'Please read https://linggo.lapplax.com/llms.txt and integrate LingGo addon-vision-hybrid into this project.',
    netBadge: 'Read-Only BPF',
    netDesc: 'Passive read-only TCP capture, /dev/bpf0 checks, and click-to-ACK verification with zero packet injection.',
    aiLabelNet: 'Send to AI · net-observer',
    aiPromptNet: 'Please read https://linggo.lapplax.com/llms.txt and integrate LingGo addon-net-observer into this project.',
    qaBadge: 'Game QA Kit',
    qaDesc: 'Data-driven state machine, GM seeding hooks, pending input locks, and TIER_1~TIER_4 evidence verdicts.',
    aiLabelQa: 'Send to AI · game-qa-kit',
    aiPromptQa: 'Please read https://linggo.lapplax.com/llms.txt and integrate LingGo addon-game-qa-kit into this project.',
  },
  ja_JP: {
    requestFailed: 'リクエスト失敗',
    parseFailed: '解析失敗',
    viewportTitle: 'リアルタイムライブビューポート（addon-live-viewport）',
    captionLeft: 'ライブ/静止画切替、ちらつき防止ベースフレーム、ライトボックス拡大に対応',
    pickedPrefix: (x, y) => `取得済み論理座標：(${x}, ${y})`,
    pickPrompt: '画面をクリックして座標を取得',
    sendToAi: 'AI へ送信',
    viewportPrompt: 'https://linggo.lapplax.com/llms.txt を参照し、現在のプロジェクトに addon-live-viewport を導入してください。',
    visionTitle: 'ビジョン・画像アドオン（3 件）',
    onlineDemo: 'オンラインデモ',
    visionDesc: 'image-tools（画像確認/切抜き）、vision-diff（ピクセル比較）、vision-locate（1px パーツ特定）の 3 種。',
    aiLabelImageTools: 'AI へ送信 · image-tools',
    aiPromptImageTools: 'https://linggo.lapplax.com/llms.txt を参照し、addon-image-tools を導入してください。',
    aiLabelVisionDiff: 'AI へ送信 · vision-diff',
    aiPromptVisionDiff: 'https://linggo.lapplax.com/llms.txt を参照し、addon-vision-diff を導入してください。',
    aiLabelVisionLocate: 'AI へ送信 · vision-locate',
    aiPromptVisionLocate: 'https://linggo.lapplax.com/llms.txt を参照し、addon-vision-locate を導入してください。',
    execOk: '成功',
    execFail: '失敗',
    docTitle: 'ドキュメント解析アドオン（addon-doc-parser）',
    docDesc: 'テキスト抽出と独立認証APIを内蔵。.txt / .md / .csv / .json は追加依存なしで対応し、Excel/Word/PDF も拡張可能。',
    aiLabelDocParser: 'AI へ送信 · doc-parser',
    aiPromptDocParser: 'https://linggo.lapplax.com/llms.txt を参照し、addon-doc-parser を導入してください。',
    fileLabel: '解析するファイルを選択',
    filePlaceholder: '.txt / .md / .csv / .json を選択',
    parseBtn: 'API でテキスト抽出',
    i18nTitle: 'プラグ可能な多言語アドオン（addon-i18n）',
    i18nBadge: '5 言語 · ゼロ Mantine',
    i18nDesc: '5 言語辞書と軽量グローバルブリッジを同梱。導入するとサイト・AI ドロワー・全部品が即時連動し、未導入時は自動で中国語（簡体）にフォールバックします。',
    i18nCurrentPrefix: '現在の言語：',
    i18nHint: '上部バーの言語スイッチャー、またはルートでの <LingGoLocaleProvider> ラップで利用できます。',
    aiLabelI18n: 'AI へ送信 · addon-i18n',
    aiPromptI18n: 'https://linggo.lapplax.com/llms.txt を参照し、現在のプロジェクトに addon-i18n を導入してください。',
    visionHybridBadge: 'macOS ローカル',
    visionHybridDesc: 'Apple Vision ローカル OCR（CPU 約 300ms）＋赤バッジ連結成分 / RGB 比率 / 1px テンプレート統合特定。',
    aiLabelVisionHybrid: 'AI へ送信 · vision-hybrid',
    aiPromptVisionHybrid: 'https://linggo.lapplax.com/llms.txt を参照し、addon-vision-hybrid を導入してください。',
    netBadge: 'BPF 読取専用',
    netDesc: 'パッシブ TCP キャプチャ、/dev/bpf0 権限検査、クリック応答検証（パケット注入なし）。',
    aiLabelNet: 'AI へ送信 · net-observer',
    aiPromptNet: 'https://linggo.lapplax.com/llms.txt を参照し、addon-net-observer を導入してください。',
    qaBadge: 'ゲーム QA 契約',
    qaDesc: 'データ駆動ステートマシン、GM データ生成フック、未決入力ロックと TIER_1~TIER_4 証跡判定契約。',
    aiLabelQa: 'AI へ送信 · game-qa-kit',
    aiPromptQa: 'https://linggo.lapplax.com/llms.txt を参照し、addon-game-qa-kit を導入してください。',
  },
  ko_KR: {
    requestFailed: '요청 실패',
    parseFailed: '파싱 실패',
    viewportTitle: '실시간 라이브 뷰포트 애드온 (addon-live-viewport)',
    captionLeft: '라이브/정적 모드 전환, 깜빡임 방지 베이스 프레임 및 확대 라이트박스 지원',
    pickedPrefix: (x, y) => `선택된 논리 좌표: (${x}, ${y})`,
    pickPrompt: '화면을 클릭하여 좌표를 선택하세요',
    sendToAi: 'AI에게 전달',
    viewportPrompt: 'https://linggo.lapplax.com/llms.txt를 참고하여 현재 프로젝트에 addon-live-viewport를 적용해 주세요.',
    visionTitle: '비전 & 이미지 애드온 (3종)',
    onlineDemo: '온라인 데모',
    visionDesc: 'image-tools(보기/자르기), vision-diff(픽셀 비교), vision-locate(1px 슬라이스 위치 찾기) 3개 독립 애드온.',
    aiLabelImageTools: 'AI에게 전달 · image-tools',
    aiPromptImageTools: 'https://linggo.lapplax.com/llms.txt를 참고하여 addon-image-tools를 적용해 주세요.',
    aiLabelVisionDiff: 'AI에게 전달 · vision-diff',
    aiPromptVisionDiff: 'https://linggo.lapplax.com/llms.txt를 참고하여 addon-vision-diff를 적용해 주세요.',
    aiLabelVisionLocate: 'AI에게 전달 · vision-locate',
    aiPromptVisionLocate: 'https://linggo.lapplax.com/llms.txt를 참고하여 addon-vision-locate를 적용해 주세요.',
    execOk: '실행 성공',
    execFail: '실행 실패',
    docTitle: '문서 파서 애드온 (addon-doc-parser)',
    docDesc: '텍스트 추출 및 인증 라우트 내장. .txt / .md / .csv / .json은 추가 의존성 없이 지원하며 Excel/Word/PDF 확장 가능.',
    aiLabelDocParser: 'AI에게 전달 · doc-parser',
    aiPromptDocParser: 'https://linggo.lapplax.com/llms.txt를 참고하여 addon-doc-parser를 적용해 주세요.',
    fileLabel: '파싱할 파일 선택',
    filePlaceholder: '.txt / .md / .csv / .json 선택',
    parseBtn: 'API로 텍스트 파싱',
    i18nTitle: '플러그형 다국어 애드온 (addon-i18n)',
    i18nBadge: '5개 언어 · 제로 Mantine',
    i18nDesc: '5개 언어 사전과 경량 전역 브리지를 제공합니다. 설치 시 사이트·AI 드로어·모든 컴포넌트가 연동되며 미설치 시 오류 없이 중국어(간체)로 동작합니다.',
    i18nCurrentPrefix: '현재 전역 언어: ',
    i18nHint: '상단 언어 스위처나 <LingGoLocaleProvider> 래핑으로 어느 프로젝트에서나 활성화할 수 있습니다.',
    aiLabelI18n: 'AI에게 전달 · addon-i18n',
    aiPromptI18n: 'https://linggo.lapplax.com/llms.txt를 참고하여 addon-i18n을 설치하고 설정해 주세요.',
    visionHybridBadge: 'macOS 로컬',
    visionHybridDesc: 'Apple Vision 로컬 OCR(CPU 약 300ms) + 레드닷 연결 요소 / RGB 비율 / 1px 템플릿 하이브리드 매칭.',
    aiLabelVisionHybrid: 'AI에게 전달 · vision-hybrid',
    aiPromptVisionHybrid: 'https://linggo.lapplax.com/llms.txt를 참고하여 addon-vision-hybrid를 적용해 주세요.',
    netBadge: 'BPF 읽기 전용',
    netDesc: '패시브 읽기 전용 TCP 캡처, /dev/bpf0 점검 및 클릭 응답 검증(패킷 변조/주입 없음).',
    aiLabelNet: 'AI에게 전달 · net-observer',
    aiPromptNet: 'https://linggo.lapplax.com/llms.txt를 참고하여 addon-net-observer를 적용해 주세요.',
    qaBadge: '모바일 게임 QA 키트',
    qaDesc: '데이터 기반 상태 머신, GM 데이터 시딩 훅, 미결 입력 잠금 및 TIER_1~TIER_4 증빙 판정 규약.',
    aiLabelQa: 'AI에게 전달 · game-qa-kit',
    aiPromptQa: 'https://linggo.lapplax.com/llms.txt를 참고하여 addon-game-qa-kit을 적용해 주세요.',
  },
};

export default function AddonsWorkbench() {
  const { locale, meta } = useLingGoLocale();
  const c = WB_COPY[locale] ?? WB_COPY.zh_CN;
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
        root.getAttribute('data-bbg-scheme') ||
        root.getAttribute('data-mantine-color-scheme');
      setColorScheme(scheme === 'dark' ? 'dark' : 'light');
    };
    syncScheme();
    const observer = new MutationObserver(syncScheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-bbg-scheme', 'data-mantine-color-scheme'],
    });
    return () => observer.disconnect();
  }, []);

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

  return (
    <Stack gap="lg">
      {/* 1. 实时直播视口插件 (addon-live-viewport) */}
      <Stack gap="xs">
        <LiveViewportCard
          title={c.viewportTitle}
          streamUrl={`/api/demo/live-stream?theme=${colorScheme}`}
          snapshotUrl={`/api/demo/live-snapshot?theme=${colorScheme}`}
          logicalWidth={1920}
          logicalHeight={1080}
          storageKey="linggo_demo_live_viewport_v1"
          pickedCoord={pickedCoord}
          onPickCoord={(pt) => setPickedCoord(pt)}
          captionLeft={c.captionLeft}
          captionRight={
            pickedCoord ? c.pickedPrefix(pickedCoord.x, pickedCoord.y) : c.pickPrompt
          }
        />
        <CliCopyBar
          compact
          label={c.sendToAi}
          prompt={c.viewportPrompt}
        />
      </Stack>

      {/* 2. 在线真跑的后端插件：图像与文档（4 个工具插件） */}
      <Stack gap="md">
        <Card withBorder radius="md" p="lg" style={{ minWidth: 0 }}>
          <Stack gap="sm">
            <Group justify="space-between" wrap="wrap" gap="xs">
              <Group gap="xs">
                <ImageIcon size={18} />
                <Title order={2}>{c.visionTitle}</Title>
              </Group>
              <Badge color="teal" variant="light">
                {c.onlineDemo}
              </Badge>
            </Group>
            <Text c="dimmed">
              {c.visionDesc}
            </Text>
            <Group gap="xs" wrap="wrap">
              <Button
                size="sm"
                variant="default"
                loading={runningAction === 'image_inspect'}
                leftSection={<ScanSearch size={14} />}
                onClick={() => void runVisionAddon('image_inspect')}
              >
                image_inspect
              </Button>
              <Button
                size="sm"
                variant="default"
                loading={runningAction === 'image_crop'}
                leftSection={<ImageIcon size={14} />}
                onClick={() => void runVisionAddon('image_crop')}
              >
                image_crop
              </Button>
              <Button
                size="sm"
                variant="default"
                loading={runningAction === 'image_pixel_diff'}
                leftSection={<Play size={14} />}
                onClick={() => void runVisionAddon('image_pixel_diff')}
              >
                image_pixel_diff
              </Button>
              <Button
                size="sm"
                color="blue"
                loading={runningAction === 'image_match_slices'}
                leftSection={<Crosshair size={14} />}
                onClick={() => void runVisionAddon('image_match_slices')}
              >
                image_match_slices
              </Button>
            </Group>

            <Stack gap="xs">
              <CliCopyBar
                compact
                label={c.aiLabelImageTools}
                prompt={c.aiPromptImageTools}
              />
              <CliCopyBar
                compact
                label={c.aiLabelVisionDiff}
                prompt={c.aiPromptVisionDiff}
              />
              <CliCopyBar
                compact
                label={c.aiLabelVisionLocate}
                prompt={c.aiPromptVisionLocate}
              />
            </Stack>

            {addonResult && (
              <Stack gap="xs">
                <Group justify="space-between" wrap="wrap" gap="xs">
                  <Text fw={600}>
                    {addonResult.action} · {addonResult.ok ? c.execOk : c.execFail}
                  </Text>
                  {addonResult.summary && (
                    <Badge variant="light" color={addonResult.ok ? 'teal' : 'red'}>
                      {addonResult.summary}
                    </Badge>
                  )}
                </Group>
                {addonResult.inspectImageUrl && (
                  <Image
                    src={addonResult.inspectImageUrl}
                    alt={addonResult.action}
                    radius="sm"
                    mah={220}
                    fit="contain"
                    style={{ border: '1px solid var(--mantine-color-default-border)', background: '#111' }}
                  />
                )}
                <Code block style={{ fontSize: 12, maxHeight: 220, overflow: 'auto', maxWidth: '100%' }}>
                  {addonResult.outputText || addonResult.message || '(empty)'}
                </Code>
              </Stack>
            )}
          </Stack>
        </Card>

        <Card withBorder radius="md" p="lg" style={{ minWidth: 0 }}>
          <Stack gap="sm">
            <Group justify="space-between" wrap="wrap" gap="xs">
              <Group gap="xs">
                <FileText size={18} />
                <Title order={2}>{c.docTitle}</Title>
              </Group>
              <Badge color="teal" variant="light">
                POST /api/linggo/parse-file
              </Badge>
            </Group>
            <Text c="dimmed">
              {c.docDesc}
            </Text>
            <CliCopyBar
              compact
              label={c.aiLabelDocParser}
              prompt={c.aiPromptDocParser}
            />
            <FileInput
              label={c.fileLabel}
              placeholder={c.filePlaceholder}
              leftSection={<Upload size={14} />}
              value={parseFile}
              onChange={setParseFile}
              accept=".txt,.md,.csv,.json"
            />
            <Group justify="flex-end">
              <Button
                color="blue"
                disabled={!parseFile}
                loading={parsing}
                onClick={() => void handleParseFile()}
              >
                {c.parseBtn}
              </Button>
            </Group>
            {parsedOutput && (
              <Code block style={{ fontSize: 12, maxHeight: 220, overflow: 'auto', maxWidth: '100%' }}>
                {parsedOutput}
              </Code>
            )}
          </Stack>
        </Card>

        <Card withBorder radius="md" p="lg" style={{ minWidth: 0 }}>
          <Stack gap="sm">
            <Group justify="space-between" wrap="wrap" gap="xs">
              <Title order={2}>{c.i18nTitle}</Title>
              <Badge color="teal" variant="light">
                {c.i18nBadge}
              </Badge>
            </Group>
            <Text c="dimmed">{c.i18nDesc}</Text>
            <Group gap="xs" wrap="wrap">
              <Badge variant="outline" color="gray">
                {c.i18nCurrentPrefix}
                {meta.label} ({locale})
              </Badge>
              <Text size="xs" c="dimmed">
                {c.i18nHint}
              </Text>
            </Group>
            <Code block style={{ fontSize: 12, overflowX: 'auto', maxWidth: '100%' }}>
{`import { LingGoLocaleProvider, LingGoLocaleSwitcher } from '@/lib/linggo-i18n';

// Wrap root layout + place switcher in header
<LingGoLocaleProvider>
  <LingGoLocaleSwitcher />
  {children}
</LingGoLocaleProvider>`}
            </Code>
            <CliCopyBar
              compact
              label={c.aiLabelI18n}
              prompt={c.aiPromptI18n}
            />
          </Stack>
        </Card>
      </Stack>

      {/* 3. 依赖本机硬件/权限/游戏环境的 3 个工具插件样例卡 */}
      <Stack gap="md">
        <Card withBorder radius="md" p="lg" style={{ minWidth: 0 }}>
          <Stack gap="sm">
            <Group justify="space-between" wrap="wrap" gap="xs">
              <Group gap="xs">
                <Tv size={16} />
                <Title order={2} style={{ fontSize: 16 }}>
                  vision-hybrid
                </Title>
              </Group>
              <Badge variant="light" color="gray">
                {c.visionHybridBadge}
              </Badge>
            </Group>
            <Text size="sm" c="dimmed">
              {c.visionHybridDesc}
            </Text>
            <Code block style={{ fontSize: 12, overflowX: 'auto', maxWidth: '100%' }}>
{`{
  "text": "开始战斗",
  "lang": "zh-Hans",
  "cx": 960,
  "cy": 842,
  "fallback": "match_template"
}`}
            </Code>
            <CliCopyBar
              compact
              label={c.aiLabelVisionHybrid}
              prompt={c.aiPromptVisionHybrid}
            />
          </Stack>
        </Card>

        <Card withBorder radius="md" p="lg" style={{ minWidth: 0 }}>
          <Stack gap="sm">
            <Group justify="space-between" wrap="wrap" gap="xs">
              <Group gap="xs">
                <Network size={16} />
                <Title order={2} style={{ fontSize: 16 }}>
                  net-observer
                </Title>
              </Group>
              <Badge variant="light" color="gray">
                {c.netBadge}
              </Badge>
            </Group>
            <Text size="sm" c="dimmed">
              {c.netDesc}
            </Text>
            <Code block style={{ fontSize: 12, overflowX: 'auto', maxWidth: '100%' }}>
{`{
  "action": "claim_mail",
  "c2s_msg_id": 1024,
  "s2c_ack_id": 1025,
  "rtt_ms": 48
}`}
            </Code>
            <CliCopyBar
              compact
              label={c.aiLabelNet}
              prompt={c.aiPromptNet}
            />
          </Stack>
        </Card>

        <Card withBorder radius="md" p="lg" style={{ minWidth: 0 }}>
          <Stack gap="sm">
            <Group justify="space-between" wrap="wrap" gap="xs">
              <Group gap="xs">
                <ShieldCheck size={16} />
                <Title order={2} style={{ fontSize: 16 }}>
                  game-qa-kit
                </Title>
              </Group>
              <Badge variant="light" color="gray">
                {c.qaBadge}
              </Badge>
            </Group>
            <Text size="sm" c="dimmed">
              {c.qaDesc}
            </Text>
            <Code block style={{ fontSize: 12, overflowX: 'auto', maxWidth: '100%' }}>
{`{
  "tier": "TIER_2",
  "verdict": "NEEDS_CLARIFY",
  "beforeShot": "step_04_before.png",
  "afterShot": "step_04_after.png"
}`}
            </Code>
            <CliCopyBar
              compact
              label={c.aiLabelQa}
              prompt={c.aiPromptQa}
            />
          </Stack>
        </Card>
      </Stack>
    </Stack>
  );
}
