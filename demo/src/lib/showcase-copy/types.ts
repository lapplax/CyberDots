export type ViewMode = 'landing' | 'docs' | 'changelog';
export type LandingTab = 'cards' | 'theme' | 'effects' | 'agent';
export type DocId =
  | 'getting-started'
  | 'mcp'
  | 'tokens'
  | 'logo'
  | 'icons'
  | 'buttons'
  | 'cards'
  | 'effects'
  | 'charts'
  | 'controls'
  | 'core'
  | 'addons';

export type DocGroupId = 'start' | 'visual' | 'mantine' | 'agent';

export interface TocItem {
  readonly id: string;
  readonly label: string;
}

export interface DocGroupMeta {
  readonly id: DocGroupId;
  readonly title: string;
  readonly tag?: string;
}

export interface DocPageMeta {
  readonly id: DocId;
  readonly group: DocGroupId;
  readonly groupLabel: string;
  readonly title: string;
  readonly navLabel: string;
  readonly lead: string;
  readonly badge?: string;
  readonly framework: 'agnostic' | 'mantine';
  readonly moduleTag: string;
  readonly agentPrompt: string;
  readonly toc: readonly TocItem[];
}

export interface ShowcaseTabMeta {
  readonly id: LandingTab;
  readonly label: string;
}

export interface ThemeSwatchItem {
  readonly label: string;
  readonly token: string;
  readonly bg: string;
}

export interface StatusCardCopy {
  readonly title: string;
  readonly badge: string;
  readonly descSheen: string;
  readonly descPerimeter: string;
  readonly btn: string;
  readonly notice: string;
}

export interface ArchitectureRowCopy {
  readonly module: string;
  readonly items: readonly string[];
  readonly itemSuffix?: string;
  readonly badge: string;
  readonly badgeColor: 'teal' | 'gray';
  readonly capability: string;
}

export interface McpToolRowCopy {
  readonly name: string;
  readonly mode: string;
  readonly modeColor: 'teal' | 'yellow';
  readonly desc: string;
}

export interface LogoGridRowCopy {
  readonly n: string;
  readonly pad: string;
  readonly ratio: string;
  readonly use: string;
}

export interface LabeledOptionCopy {
  readonly value: string;
  readonly label: string;
}

export interface ShowcaseCopy {
  readonly header: {
    readonly mainNavAria: string;
    readonly navHome: string;
    readonly navDocs: string;
    readonly navComponents: string;
    readonly navAgent: string;
    readonly navChangelog: string;
    readonly githubTooltip: string;
    readonly githubAria: string;
    readonly aiAssistantBtn: string;
  };
  readonly hero: {
    readonly primaryCta: string;
    readonly secondaryCta: string;
    readonly aiCta: string;
    readonly cliLabel: string;
    readonly cliPrompt: string;
  };
  readonly canvas: {
    readonly sectionAria: string;
    readonly tabs: readonly ShowcaseTabMeta[];
    readonly viewFullDoc: string;
    readonly livePreviewBadge: string;
    readonly topDescriptions: Record<LandingTab, string>;
    readonly topTags: Record<LandingTab, string>;
    readonly themeTitle: string;
    readonly themeDesc: string;
    readonly themePresetAria: string;
    readonly themePresetMtai: string;
    readonly themePresetBlue: string;
    readonly themeSwatches: readonly ThemeSwatchItem[];
    readonly effectsTriggerBtn: string;
    readonly effectsViewAllBtn: string;
    readonly effectsLoaderLabel: string;
    readonly effectsSyncLabel: string;
    readonly agentZeroMantineBadge: string;
    readonly formatAgentStatsBadge: (conversationCount: number, toolCount: number) => string;
    readonly agentTitle: string;
    readonly agentDesc: string;
    readonly agentOpenDrawerBtn: string;
    readonly agentDebugAddonsBtn: string;
    readonly pillarsAria: string;
  };
  readonly statusCards: {
    readonly active: StatusCardCopy;
    readonly fresh: StatusCardCopy;
    readonly archived: StatusCardCopy;
  };
  readonly docsChrome: {
    readonly sidebarAria: string;
    readonly breadcrumbRoot: string;
    readonly badgeAgnostic: string;
    readonly badgeMantine: string;
    readonly cliLabel: string;
    readonly transitionSyncLabel: string;
    readonly pagerAria: string;
    readonly prevLabel: string;
    readonly nextLabel: string;
    readonly tocAria: string;
    readonly tocTitle: string;
    readonly scopeName: string;
  };
  readonly docGroups: readonly DocGroupMeta[];
  readonly docPages: readonly DocPageMeta[];
  readonly docs: {
    readonly gettingStarted: {
      readonly archTitle: string;
      readonly archDesc: string;
      readonly archHeaders: readonly [string, string, string, string];
      readonly archRows: readonly ArchitectureRowCopy[];
      readonly installTitle: string;
      readonly installDesc: string;
      readonly installTrackAgnostic: string;
      readonly installTrackMantine: string;
      readonly installLabelAgnostic: string;
      readonly installPromptAgnostic: string;
      readonly installLabelMantine: string;
      readonly installPromptMantine: string;
      readonly workflowTitle: string;
      readonly workflowDesc: string;
      readonly upgradeLabel: string;
      readonly upgradePrompt: string;
      readonly diffLabel: string;
      readonly diffPrompt: string;
    };
    readonly mcp: {
      readonly configTitle: string;
      readonly configDesc: string;
      readonly flowTitle: string;
      readonly flowBadge: string;
      readonly flowSteps: readonly [string, string, string];
      readonly manualAccordionLabel: string;
      readonly manualTextPrefix: string;
      readonly manualTextMiddle: string;
      readonly manualTextSuffix: string;
      readonly toolsTitle: string;
      readonly toolsDesc: string;
      readonly toolsHeaders: readonly [string, string, string];
      readonly toolsRows: readonly McpToolRowCopy[];
      readonly promptsTitle: string;
      readonly promptsDesc: string;
      readonly promptsCliLabel: string;
      readonly prompts: readonly string[];
    };
    readonly tokens: {
      readonly themeSwitchTitle: string;
      readonly themeSwitchDesc: string;
      readonly themeSwitchHint: string;
      readonly semanticTitle: string;
      readonly semanticDesc: string;
      readonly swatches: readonly ThemeSwatchItem[];
      readonly hierarchyTitle: string;
      readonly hierarchyDesc: string;
      readonly displayHeading: string;
      readonly sectionTitle: string;
      readonly bodyText: string;
      readonly captionText: string;
    };
    readonly logo: {
      readonly workbenchTitle: string;
      readonly workbenchDesc: string;
      readonly variantsTitle: string;
      readonly variantsDesc: string;
      readonly variantLabels: readonly [string, string, string, string];
      readonly sizesTitle: string;
      readonly sizesDesc: string;
      readonly staticPathLabel: string;
      readonly workflowTitle: string;
      readonly workflowDesc: string;
      readonly workflowCliLabel: string;
      readonly workflowCliPrompt: string;
      readonly gridHeaders: readonly [string, string, string, string];
      readonly gridRows: readonly LogoGridRowCopy[];
    };
    readonly icons: {
      readonly galleryTitle: string;
      readonly galleryDesc: string;
      readonly searchPlaceholder: string;
      readonly catAll: string;
      readonly catBrand: string;
      readonly catNavigation: string;
      readonly catAction: string;
      readonly catStatus: string;
      readonly catSystem: string;
      readonly sizeLabel: string;
      readonly densityLabel: string;
      readonly densityFine: string;
      readonly densityRegular: string;
      readonly densityBold: string;
      readonly copyTsx: string;
      readonly copySvg: string;
      readonly copied: string;
      readonly emptySearch: string;
      readonly dotsSuffix: string;
      readonly usageTitle: string;
      readonly usageDesc: string;
      readonly specTitle: string;
      readonly specDesc: string;
      readonly specRows: readonly { readonly rule: string; readonly value: string; readonly note: string }[];
    };
    readonly buttons: {
      readonly matrixTitle: string;
      readonly matrixDesc: string;
      readonly enterAdmin: string;
      readonly subtleAction: string;
      readonly startBuild: string;
      readonly readOnlyWorkbench: string;
      readonly backToCenter: string;
      readonly plainConfirm: string;
      readonly loadingText: string;
      readonly triggerLoading: string;
      readonly arrowTitle: string;
      readonly arrowDesc: string;
      readonly overlaysTitle: string;
      readonly overlaysDesc: string;
      readonly switchLabel: string;
      readonly motionOptions: readonly LabeledOptionCopy[];
      readonly versionOptions: readonly LabeledOptionCopy[];
      readonly menuTrigger: string;
      readonly menuItems: readonly [string, string];
      readonly modalTooltip: string;
      readonly modalTrigger: string;
      readonly accordionTitle: string;
      readonly accordionBody: string;
      readonly modalTitle: string;
      readonly modalBody: string;
      readonly modalClose: string;
    };
    readonly cards: {
      readonly sheenTitle: string;
      readonly sheenDesc: string;
      readonly perimeterTitle: string;
      readonly perimeterDesc: string;
    };
    readonly effects: {
      readonly dotWipeTitle: string;
      readonly dotWipeDesc: string;
      readonly dotWipeBtn900: string;
      readonly dotWipeBtn550: string;
      readonly transitionTitle: string;
      readonly transitionDesc: string;
      readonly transitionHint: string;
      readonly transitionReplayBtn: string;
      readonly perimeterTitle: string;
      readonly perimeterDesc: string;
      readonly perimeterCardTitle: string;
      readonly perimeterCardDesc: string;
      readonly perimeterOn: string;
      readonly perimeterOff: string;
      readonly inlineLoaderLabel: string;
      readonly syncPillLabel: string;
    };
    readonly charts: {
      readonly barTitle: string;
      readonly barDesc: string;
      readonly dataset24h: string;
      readonly dataset30d: string;
      readonly datasetEmpty: string;
      readonly valPeak: string;
      readonly valHover: string;
      readonly valNonzero: string;
      readonly valAll: string;
      readonly valNone: string;
      readonly toggleAvg: string;
      readonly toggleGrid: string;
      readonly toggleYAxis: string;
      readonly toggleThreshold: string;
      readonly toggleWave: string;
      readonly avgLabel: string;
      readonly statusLoading: string;
      readonly rangeCountSuffix: string;
      readonly barReadoutIdle: string;
      readonly barCardTitle: string;
      readonly variantsTitle: string;
      readonly variantsDesc: string;
      readonly hbarCardTitle: string;
      readonly hbarReadout: string;
      readonly stackedCardTitle: string;
      readonly stackedReadout: string;
    };
    readonly controls: {
      readonly title: string;
      readonly desc: string;
    };
    readonly core: {
      readonly liveTitle: string;
      readonly liveDesc: string;
      readonly storagePrefix: string;
      readonly storageLoading: string;
      readonly openDrawerBtn: string;
      readonly addNoteBtn: string;
      readonly refreshBtn: string;
      readonly formatStatsSummary: (conversationCount: number, noteCount: number) => string;
      readonly toolsTitle: string;
      readonly toolsDesc: string;
      readonly formatRegisteredToolsHeading: (count: number) => string;
      readonly formatDemoNotesHeading: (count: number) => string;
      readonly emptyNotes: string;
      readonly mountTitle: string;
      readonly mountDesc: string;
      readonly mountTriggerBtn: string;
      readonly formatNoteTitle: (index: number) => string;
      readonly formatNoteContent: (time: string) => string;
    };
    readonly addons: {
      readonly title: string;
      readonly desc: string;
    };
  };
}
