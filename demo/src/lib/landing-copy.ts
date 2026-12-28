import type { SiteLocale } from './linggo-i18n/locales';

/**
 * 官网首页与站点描述文案的唯一维护点。
 * 次/大版本发版（如 1.8 → 1.9 或 2.0）时，须随功能变化审校本文件并同步更新 `reviewedForMinor`；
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
  reviewedForMinor: '1.8',
  siteTitle: '灵构 LingGO · 全能力交互展厅',
  siteDescription:
    'LingGO 跨框架视觉规范、点阵动效、零 UI Agent 内核、多租户生产服务端与按需工具插件交互演示站',
  hero: {
    eyebrowSuffix: '视觉、Agent 内核与服务端全解耦',
    titleLines: ['维护一套底座，', '前端后端随你搭。'] as const,
    formatSubtitleLines(itemCount: number): readonly [string, string] {
      return [
        `从点阵视觉体系到多租户 AI Agent 服务端，${itemCount} 个模块彼此解耦。`,
        '无论是 Mantine、shadcn/ui 还是无头重宿主，都能通过源码分发直接复用。',
      ];
    },
    formatSubtitle(itemCount: number): string {
      return `从点阵视觉体系到多租户 AI Agent 服务端，${itemCount} 个模块彼此解耦。无论是 Mantine、shadcn/ui 还是无头重宿主，都能通过源码分发直接复用。`;
    },
  },
  pillars: [
    {
      docId: 'tokens' as const,
      badge: '跨框架通用',
      badgeColor: 'teal' as const,
      title: '视觉令牌与点阵动效',
      desc: '独立维护一套 CSS 语义令牌、三套主题与点阵交互质感。shadcn/ui、Mantine 或纯 Tailwind 项目均可零改造接入。',
    },
    {
      docId: 'core' as const,
      badge: '前后端解耦',
      badgeColor: 'teal' as const,
      title: '零 UI 内核与生产服务端',
      desc: '拆分为纯运行时内核、多租户生产服务端（含 U1/U2/U3 扩展槽）、原版侧边抽屉与 11 个按需插件（含可插拔多语言），支持标准与无头重宿主。',
    },
    {
      docId: 'controls' as const,
      badge: 'Mantine 适配层',
      badgeColor: 'gray' as const,
      title: '可选后台表单控件',
      desc: '面向现有 Mantine 后台提供 6 个高频表单控件与主题覆写层；非 Mantine 项目用自身组件映射视觉令牌即可。',
    },
  ],
} as const;

export const LANDING_COPY_BY_LOCALE: Record<SiteLocale, LandingCopyEntry> = {
  zh_CN: LANDING_COPY,
  zh_HK: {
    siteTitle: '靈構 LingGO · 全能力互動展廳',
    siteDescription:
      'LingGO 跨框架視覺規範、點陣動效、零 UI Agent 核心、多租戶生產服務端與按需工具外掛互動示範站',
    hero: {
      eyebrowSuffix: '視覺、Agent 核心與服務端全解耦',
      titleLines: ['維護一套底座，', '前端後端隨你搭。'],
      formatSubtitleLines: (itemCount) => [
        `從點陣視覺體系到多租戶 AI Agent 服務端，${itemCount} 個模組彼此解耦。`,
        '無論是 Mantine、shadcn/ui 還是無頭重宿主，都能透過源碼分發直接複用。',
      ],
      formatSubtitle: (itemCount) =>
        `從點陣視覺體系到多租戶 AI Agent 服務端，${itemCount} 個模組彼此解耦。無論是 Mantine、shadcn/ui 還是無頭重宿主，都能透過源碼分發直接複用。`,
    },
    pillars: [
      {
        docId: 'tokens',
        badge: '跨框架通用',
        badgeColor: 'teal',
        title: '視覺令牌與點陣動效',
        desc: '獨立維護一套 CSS 語義令牌、三套主題與點陣互動質感。shadcn/ui、Mantine 或純 Tailwind 專案皆可零改造接入。',
      },
      {
        docId: 'core',
        badge: '前後端解耦',
        badgeColor: 'teal',
        title: '零 UI 核心與生產服務端',
        desc: '拆分為純執行時核心、多租戶生產服務端（含 U1/U2/U3 擴充槽）、原版側邊抽屜與 11 個按需外掛（含可插拔多語系），支援標準與無頭重宿主。',
      },
      {
        docId: 'controls',
        badge: 'Mantine 適配層',
        badgeColor: 'gray',
        title: '可選後台表單控制項',
        desc: '面向現有 Mantine 後台提供 6 個高頻表單控制項與主題覆寫層；非 Mantine 專案用自身元件對應視覺令牌即可。',
      },
    ],
  },
  en_US: {
    siteTitle: 'LingGO · Interactive Showcase',
    siteDescription:
      'Framework-agnostic visual tokens, dot-matrix motion, zero-UI AI Agent core, multi-tenant production server, and pluggable addons.',
    hero: {
      eyebrowSuffix: 'Visuals, Agent Core & Server Decoupled',
      titleLines: ['Maintain one foundation,', 'mix any frontend & backend.'],
      formatSubtitleLines: (itemCount) => [
        `From dot-matrix visual systems to multi-tenant AI Agent servers, ${itemCount} decoupled modules.`,
        'Drop-in source distribution for Mantine, shadcn/ui, and headless hosts alike.',
      ],
      formatSubtitle: (itemCount) =>
        `From dot-matrix visual systems to multi-tenant AI Agent servers, ${itemCount} decoupled modules. Drop-in source distribution for Mantine, shadcn/ui, and headless hosts alike.`,
    },
    pillars: [
      {
        docId: 'tokens',
        badge: 'Framework-agnostic',
        badgeColor: 'teal',
        title: 'Visual Tokens & Dot Effects',
        desc: 'One semantic CSS token set, 3 themes, and tactile dot-matrix interactions for shadcn/ui, Mantine, or plain Tailwind.',
      },
      {
        docId: 'core',
        badge: 'Decoupled Stack',
        badgeColor: 'teal',
        title: 'Zero-UI Core & Production Server',
        desc: 'Pure runtime core, multi-tenant server (U1/U2/U3 hooks), zero-Mantine drawer, and 11 optional addons including pluggable i18n.',
      },
      {
        docId: 'controls',
        badge: 'Mantine Layer',
        badgeColor: 'gray',
        title: 'Optional Admin Controls',
        desc: 'Six high-frequency admin form controls plus theme overrides for Mantine backends; other stacks simply bind tokens.',
      },
    ],
  },
  ja_JP: {
    siteTitle: 'LingGO · インタラクティブ展示',
    siteDescription:
      'フレームワーク非依存のビジュアルトークン、ドットマトリクス演出、ゼロUI Agent コア、マルチテナント本番サーバー＆拡張プラグイン。',
    hero: {
      eyebrowSuffix: 'デザイン・Agent コア・サーバー完全分離',
      titleLines: ['ひとつの基盤を保ち、', 'フロントもバックも自由に。'],
      formatSubtitleLines: (itemCount) => [
        `ドットマトリクス設計体系からマルチテナント AI Agent サーバーまで、${itemCount} 個のモジュールを分離。`,
        'Mantine、shadcn/ui、ヘッドレスホストのいずれでもソース配布でそのまま再利用できます。',
      ],
      formatSubtitle: (itemCount) =>
        `ドットマトリクス設計体系からマルチテナント AI Agent サーバーまで、${itemCount} 個のモジュールを分離。Mantine、shadcn/ui、ヘッドレスホストのいずれでもソース配布でそのまま再利用できます。`,
    },
    pillars: [
      {
        docId: 'tokens',
        badge: 'フレームワーク非依存',
        badgeColor: 'teal',
        title: 'トークンとドット演出',
        desc: 'CSS セマンティックトークン・3 テーマ・ドットインタラクションを独立管理。shadcn/ui / Mantine / Tailwind にそのまま導入可能。',
      },
      {
        docId: 'core',
        badge: '前後分離設計',
        badgeColor: 'teal',
        title: 'ゼロUI コア＆本番サーバー',
        desc: '純粋ランタイムコア、マルチテナントサーバー、ドロワーUI、プラグ可能な多言語を含む 11 個のアドオンを同梱。',
      },
      {
        docId: 'controls',
        badge: 'Mantine 層',
        badgeColor: 'gray',
        title: '管理画面向けフォーム部品',
        desc: 'Mantine 管理画面向けに 6 種の高頻度コントロールと上書き層を提供。他フレームワークはトークン連携のみで利用できます。',
      },
    ],
  },
  ko_KR: {
    siteTitle: 'LingGO · 인터랙티브 쇼케이스',
    siteDescription:
      '프레임워크 비의존 비주얼 토큰, 도트 매트릭스 모션, 제로-UI Agent 코어, 멀티테넌트 프로덕션 서버 및 플러그인 애드온.',
    hero: {
      eyebrowSuffix: '비주얼·Agent 코어·서버 완전 분리',
      titleLines: ['하나의 기반만 유지하고,', '프론트와 백엔드는 자유롭게.'],
      formatSubtitleLines: (itemCount) => [
        `도트 매트릭스 디자인 시스템부터 멀티테넌트 AI Agent 서버까지, ${itemCount}개 모듈을 분리했습니다.`,
        'Mantine, shadcn/ui, 헤드리스 호스트 어디서나 소스 배포로 바로 재사용할 수 있습니다.',
      ],
      formatSubtitle: (itemCount) =>
        `도트 매트릭스 디자인 시스템부터 멀티테넌트 AI Agent 서버까지, ${itemCount}개 모듈을 분리했습니다. Mantine, shadcn/ui, 헤드리스 호스트 어디서나 소스 배포로 바로 재사용할 수 있습니다.`,
    },
    pillars: [
      {
        docId: 'tokens',
        badge: '프레임워크 공통',
        badgeColor: 'teal',
        title: '비주얼 토큰 & 도트 모션',
        desc: 'CSS 시맨틱 토큰, 3가지 테마, 도트 인터랙션을 독립 관리하여 shadcn/ui·Mantine·Tailwind에 바로 적용합니다.',
      },
      {
        docId: 'core',
        badge: '프론트·백엔드 분리',
        badgeColor: 'teal',
        title: '제로-UI 코어 & 프로덕션 서버',
        desc: '순수 런타임 코어, 멀티테넌트 서버, 제로-Mantine 드로어, 플러그형 다국어를 포함한 11개 애드온을 제공합니다.',
      },
      {
        docId: 'controls',
        badge: 'Mantine 어댑터',
        badgeColor: 'gray',
        title: '선택형 관리자 폼 컨트롤',
        desc: 'Mantine 백오피스용 6개 핵심 폼 컨트롤과 테마 오버라이드를 제공하며, 타 스택은 토큰만 연결하면 됩니다.',
      },
    ],
  },
};

export function getLandingCopy(locale: SiteLocale): LandingCopyEntry {
  return LANDING_COPY_BY_LOCALE[locale] ?? LANDING_COPY;
}
