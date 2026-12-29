export type ChangelogReleaseKind = 'major-minor' | 'patch' | 'prerelease';

export interface ChangelogBullet {
  readonly lead?: string;
  readonly text: string;
  readonly children?: readonly ChangelogBullet[];
}

export interface ChangelogSection {
  readonly heading?: string;
  readonly bullets: readonly ChangelogBullet[];
}

export interface ChangelogRelease {
  readonly id: string;
  readonly version: string;
  readonly date: string | null;
  readonly kind: ChangelogReleaseKind;
  readonly isLatest: boolean;
  readonly summary: readonly string[];
  readonly sections: readonly ChangelogSection[];
  readonly isCompact?: boolean;
  readonly fallbackLocale?: boolean;
}

export interface ChangelogReleaseTranslation {
  readonly summary?: readonly string[];
  readonly sections?: readonly ChangelogSection[];
}

export interface ChangelogUiCopy {
  readonly pageTitle: string;
  readonly pageDescription: string;
  readonly eyebrow: string;
  readonly formatReleaseCount: (count: number) => string;
  readonly heading: string;
  readonly lead: string;
  readonly viewRawLabel: string;
  readonly backToDocsLabel: string;
  readonly filterAria: string;
  readonly filters: {
    readonly all: string;
    readonly 'major-minor': string;
    readonly patch: string;
    readonly prerelease: string;
  };
  readonly searchPlaceholder: string;
  readonly searchAria: string;
  readonly clearSearchAria: string;
  readonly latestBadge: string;
  readonly kindLabels: Record<ChangelogReleaseKind, string>;
  readonly fallbackBadge: string;
  readonly copyLinkTooltip: string;
  readonly copiedTooltip: string;
  readonly tocTitle: string;
  readonly tocAria: string;
  readonly mobileJumpAria: string;
  readonly emptyTitle: string;
  readonly emptyDesc: string;
  readonly resetFiltersLabel: string;
  readonly formatResultCount: (shown: number, total: number) => string;
  readonly backToTopLabel: string;
  readonly viewTechDetailsLabel: string;
  readonly footerNote: string;
}
