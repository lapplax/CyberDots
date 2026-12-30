'use client';

import { useEffect, useLayoutEffect, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { LingGoDotTransitionShell } from '@/components/linggo/effects';
import { DEFAULT_SURFACE_SELECTORS } from '@/components/linggo/dynamic-skeleton/dom-scanner';
import { useLingGoLocale } from '@/lib/linggo-i18n';
import { getShowcaseCopy } from '@/lib/showcase-copy';

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

const SITE_SURFACE_SELECTORS = [
  ...DEFAULT_SURFACE_SELECTORS,
  '.landing-canvas',
  '.landing-pillar',
  '.demo-cli-bar',
  '.docs-preview-shell',
  '.docs-pager-btn',
  '.changelog-entry-card',
  '.changelog-empty',
];

export default function SiteDotTransitionShell({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();
  const { locale } = useLingGoLocale();
  const syncLabel = getShowcaseCopy(locale).docsChrome.transitionSyncLabel;

  useIsomorphicLayoutEffect(() => {
    document.documentElement.removeAttribute('data-cyberdots-boot-hide');
  }, []);

  return (
    <LingGoDotTransitionShell
      transitionKey={pathname || '/'}
      durationMs={700}
      animateOnMount
      syncLabel={syncLabel}
      showSyncPill
      enableWipe
      excludeTopSelector=".docs-header"
      surfaceSelectors={SITE_SURFACE_SELECTORS}
    >
      {children}
    </LingGoDotTransitionShell>
  );
}
