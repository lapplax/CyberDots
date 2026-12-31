import type { SiteLocale } from './linggo-i18n/locales';

/**
 * 官网首页与站点描述文案的唯一维护点。
 * 次/大版本发版（如 2.0 → 2.1 或 3.0）时，须随功能变化审校本文件并同步更新 `reviewedForMinor`；
 * `scripts/linggo.test.mjs` 会校验该字段与 `registry.json` 的 `major.minor` 一致。
 */
export interface LandingPillar {
  docId: 'tokens' | 'core' | 'controls';
  badge: string;
  badgeColor: 'teal' | 'gray';
  title: string;
  desc: string;
}

export interface LandingCopyEntry {
  siteTitle: string;
  siteDescription: string;
  hero: {
    eyebrowSuffix: string;
    titleLines: readonly [string, string];
    formatSubtitle: (itemCount: number) => string;
    formatSubtitleLines: (itemCount: number) => readonly [string, string];
  };
  pillars: readonly LandingPillar[];
}

export const LANDING_COPY = {
  reviewedForMinor: '2.1',
  siteTitle: 'CyberDots · 赛博点阵设计与灵构 LingGo AI Agent 套件',
  siteDescription:
    'CyberDots 赛博点阵视觉体系、点阵动效、内置灵构（LingGo）零 UI Agent 内核、多租户生产服务端与整套 Preset 交互展厅',
  hero: {
    eyebrowSuffix: '赛博点阵视觉 × 内置灵构（LingGo）Agent 套件',
    titleLines: ['整套拿来即用，', '模块随心组合。'] as const,
    formatSubtitleLines(itemCount: number): readonly [string, string] {
      return [
        `以 CyberDots 赛博点阵设计系统为底座，内置灵构（LingGo）AI Agent 套件，共 ${itemCount} 个源码模块。`,
        '既可通过 starter-full / starter-lite 一键落盘，也能在 Mantine、shadcn/ui 与无头重宿主间自由按需拼装。',
      ];
    },
    formatSubtitle(itemCount: number): string {
      return `以 CyberDots 赛博点阵设计系统为底座，内置灵构（LingGo）AI Agent 套件，共 ${itemCount} 个源码模块。既可通过 starter-full / starter-lite 一键落盘，也能在 Mantine、shadcn/ui 与无头重宿主间自由按需拼装。`;
    },
  },
  pillars: [
    {
      docId: 'tokens' as const,
      badge: '跨框架通用',
      badgeColor: 'teal' as const,
      title: 'CyberDots 点阵视觉、图表与图标',
      desc: '统一维护 --cyberdots-* 语义令牌、三套主题、28 枚点阵图标、点阵图表、DotWipeOverlay 与点阵按钮，shadcn/ui、Mantine 或 Tailwind 均可零改造接入。',
    },
    {
      docId: 'core' as const,
      badge: '内置 LingGo',
      badgeColor: 'teal' as const,
      title: '灵构（LingGo）Agent 套件与服务端',
      desc: '保留完整的 LingGo 纯运行时内核、多租户生产服务端、零 Mantine 侧边抽屉与 11 个工具插件，支持标准与无头重宿主。',
    },
    {
      docId: 'controls' as const,
      badge: 'Mantine 适配层',
      badgeColor: 'gray' as const,
      title: '可选后台表单控件与整套 Preset',
      desc: '提供 6 个高频 Mantine 表单控件与 starter-full / starter-lite 一键预设；非 Mantine 项目用自身组件映射视觉令牌即可。',
    },
  ],
} as const;

export const LANDING_COPY_BY_LOCALE: Record<SiteLocale, LandingCopyEntry> = {
  zh_CN: LANDING_COPY,
  zh_HK: {
    siteTitle: 'CyberDots · 賽博點陣設計與靈構 LingGo AI Agent 套件',
    siteDescription:
      'CyberDots 賽博點陣視覺體系、點陣動效、內置靈構（LingGo）零 UI Agent 核心、多租戶生產服務端與整套 Preset 互動展廳',
    hero: {
      eyebrowSuffix: '賽博點陣視覺 × 內置靈構（LingGo）Agent 套件',
      titleLines: ['整套拿來即用，', '模組隨心組合。'],
      formatSubtitleLines: (itemCount) => [
        `以 CyberDots 賽博點陣設計系統為底座，內置靈構（LingGo）AI Agent 套件，共 ${itemCount} 個源碼模組。`,
        '既可透過 starter-full / starter-lite 一鍵落盤，也能在 Mantine、shadcn/ui 與無頭重宿主間自由按需拼裝。',
      ],
      formatSubtitle: (itemCount) =>
        `以 CyberDots 賽博點陣設計系統為底座，內置靈構（LingGo）AI Agent 套件，共 ${itemCount} 個源碼模組。既可透過 starter-full / starter-lite 一鍵落盤，也能在 Mantine、shadcn/ui 與無頭重宿主間自由按需拼裝。`,
    },
    pillars: [
      {
        docId: 'tokens',
        badge: '跨框架通用',
        badgeColor: 'teal',
        title: 'CyberDots 點陣視覺、圖表與圖示',
        desc: '統一維護 --cyberdots-* 語義令牌、三套主題、28 枚點陣圖示、點陣圖表、DotWipeOverlay 與點陣按鈕，shadcn/ui、Mantine 或 Tailwind 皆可零改造接入。',
      },
      {
        docId: 'core',
        badge: '內置 LingGo',
        badgeColor: 'teal',
        title: '靈構（LingGo）Agent 套件與服務端',
        desc: '保留完整的 LingGo 純執行時核心、多租戶生產服務端、零 Mantine 側邊抽屜與 11 個工具外掛，支援標準與無頭重宿主。',
      },
      {
        docId: 'controls',
        badge: 'Mantine 適配層',
        badgeColor: 'gray',
        title: '可選後台表單控制項與整套 Preset',
        desc: '提供 6 個高頻 Mantine 表單控制項與 starter-full / starter-lite 一鍵預設；非 Mantine 專案用自身元件對應視覺令牌即可。',
      },
    ],
  },
  en_US: {
    siteTitle: 'CyberDots · Dot-Matrix UI System & Built-in LingGo Agent Kit',
    siteDescription:
      'CyberDots cyber dot-matrix design tokens, effects, built-in LingGo zero-UI AI Agent core, multi-tenant production server, and starter presets.',
    hero: {
      eyebrowSuffix: 'CyberDots Design System × Built-in LingGo Agent Suite',
      titleLines: ['Ready out of the box,', 'modular by choice.'],
      formatSubtitleLines: (itemCount) => [
        `Built on the CyberDots dot-matrix design system with the built-in LingGo AI Agent suite across ${itemCount} source-distributed modules.`,
        'Install in one shot via starter-full / starter-lite presets, or compose freely for Mantine, shadcn/ui, and headless backends.',
      ],
      formatSubtitle: (itemCount) =>
        `Built on the CyberDots dot-matrix design system with the built-in LingGo AI Agent suite across ${itemCount} source-distributed modules. Install in one shot via starter-full / starter-lite presets, or compose freely for Mantine, shadcn/ui, and headless backends.`,
    },
    pillars: [
      {
        docId: 'tokens',
        badge: 'Framework-agnostic',
        badgeColor: 'teal',
        title: 'CyberDots Tokens, Charts & Icons',
        desc: 'Unified --cyberdots-* semantic tokens, 3 themes, 28 dot icons, zero-dep dot charts, DotWipeOverlay, and dot buttons for shadcn/ui, Mantine, or Tailwind.',
      },
      {
        docId: 'core',
        badge: 'Built-in LingGo',
        badgeColor: 'teal',
        title: 'LingGo Agent Core & Production Server',
        desc: 'Pure runtime core, multi-tenant server (U1/U2/U3 hooks), zero-Mantine drawer, and 11 optional addons including pluggable i18n.',
      },
      {
        docId: 'controls',
        badge: 'Mantine Layer',
        badgeColor: 'gray',
        title: 'Admin Controls & Full-Stack Presets',
        desc: 'Six admin form controls plus starter-full / starter-lite presets for Mantine backends; other stacks simply bind tokens.',
      },
    ],
  },
  ja_JP: {
    siteTitle: 'CyberDots · ドットマトリクスUI × 内蔵 LingGo Agent キット',
    siteDescription:
      'CyberDots ビジュアルトークン、ドット演出、内蔵 LingGo ゼロUI Agent コア、マルチテナント本番サーバー＆統合プリセット。',
    hero: {
      eyebrowSuffix: 'CyberDots デザイン体系 × 内蔵 LingGo Agent スイート',
      titleLines: ['まるごと即戦力、', '必要な分だけ自由に。'],
      formatSubtitleLines: (itemCount) => [
        `CyberDots ドットマトリクス設計体系を基盤に、LingGo AI Agent スイートを内蔵した ${itemCount} 個のソース配布モジュール。`,
        'starter-full / starter-lite で一括導入でき、Mantine・shadcn/ui・ヘッドレス基盤に合わせて柔軟に組み合わせられます。',
      ],
      formatSubtitle: (itemCount) =>
        `CyberDots ドットマトリクス設計体系を基盤に、LingGo AI Agent スイートを内蔵した ${itemCount} 個のソース配布モジュール。starter-full / starter-lite で一括導入でき、Mantine・shadcn/ui・ヘッドレス基盤に合わせて柔軟に組み合わせられます。`,
    },
    pillars: [
      {
        docId: 'tokens',
        badge: 'フレームワーク非依存',
        badgeColor: 'teal',
        title: 'CyberDots トークン・図表・アイコン',
        desc: '--cyberdots-* トークン・3 テーマ・28 種ドットアイコン・非依存ドット図表・DotWipeOverlay を独立管理。shadcn/ui / Mantine / Tailwind にそのまま導入可能。',
      },
      {
        docId: 'core',
        badge: '内蔵 LingGo',
        badgeColor: 'teal',
        title: 'LingGo Agent コア＆本番サーバー',
        desc: '純粋ランタイムコア、マルチテナントサーバー、ドロワーUI、プラグ可能な多言語を含む 11 個のアドオンを同梱。',
      },
      {
        docId: 'controls',
        badge: 'Mantine 層',
        badgeColor: 'gray',
        title: '管理フォーム部品＆統合プリセット',
        desc: 'Mantine 向け 6 種のコントロールと starter-full / starter-lite プリセットを提供。他スタックはトークン連携のみで利用できます。',
      },
    ],
  },
  ko_KR: {
    siteTitle: 'CyberDots · 도트 매트릭스 UI & 내장 LingGo Agent 키트',
    siteDescription:
      'CyberDots 비주얼 토큰, 도트 모션, 내장 LingGo 제로-UI Agent 코어, 멀티테넌트 프로덕션 서버 및 통합 프리셋.',
    hero: {
      eyebrowSuffix: 'CyberDots 디자인 시스템 × 내장 LingGo Agent 스위트',
      titleLines: ['통째로 바로 쓰고,', '필요한 모듈만 조합.'],
      formatSubtitleLines: (itemCount) => [
        `CyberDots 도트 매트릭스 디자인 시스템을 기반으로 LingGo AI Agent 스위트를 내장한 ${itemCount}개 소스 배포 모듈입니다.`,
        'starter-full / starter-lite 프리셋으로 원클릭 설치하거나 Mantine·shadcn/ui·헤드리스 백엔드에 맞게 자유롭게 조합할 수 있습니다.',
      ],
      formatSubtitle: (itemCount) =>
        `CyberDots 도트 매트릭스 디자인 시스템을 기반으로 LingGo AI Agent 스위트를 내장한 ${itemCount}개 소스 배포 모듈입니다. starter-full / starter-lite 프리셋으로 원클릭 설치하거나 Mantine·shadcn/ui·헤드리스 백엔드에 맞게 자유롭게 조합할 수 있습니다.`,
    },
    pillars: [
      {
        docId: 'tokens',
        badge: '프레임워크 공통',
        badgeColor: 'teal',
        title: 'CyberDots 토큰 · 차트 · 아이콘',
        desc: '--cyberdots-* 시맨틱 토큰, 3가지 테마, 28종 도트 아이콘, 무의존 도트 차트, DotWipeOverlay를 독립 관리해 shadcn/ui·Mantine·Tailwind에 바로 적용합니다.',
      },
      {
        docId: 'core',
        badge: '내장 LingGo',
        badgeColor: 'teal',
        title: 'LingGo Agent 코어 & 프로덕션 서버',
        desc: '순수 런타임 코어, 멀티테넌트 서버, 제로-Mantine 드로어, 플러그형 다국어를 포함한 11개 애드온을 제공합니다.',
      },
      {
        docId: 'controls',
        badge: 'Mantine 어댑터',
        badgeColor: 'gray',
        title: '관리자 폼 컨트롤 & 통합 프리셋',
        desc: 'Mantine 백오피스용 6개 폼 컨트롤과 starter-full / starter-lite 프리셋을 제공하며, 타 스택은 토큰만 연결하면 됩니다.',
      },
    ],
  },
};

export function getLandingCopy(locale: SiteLocale): LandingCopyEntry {
  return LANDING_COPY_BY_LOCALE[locale] ?? LANDING_COPY;
}
