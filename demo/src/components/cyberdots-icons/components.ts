import { createElement, type ComponentType } from 'react';
import { createCyberDotsIcon, serializeCyberDotsIconSvg } from './createCyberDotsIcon';
import { CORE_ICON_DEFINITIONS } from './definitions-core';
import { UI_ICON_DEFINITIONS } from './definitions-ui';
import type { CyberDotsIconMeta, CyberDotsIconName, CyberDotsIconProps } from './types';

export const CYBERDOTS_ICON_LIST: readonly CyberDotsIconMeta[] = [
  ...CORE_ICON_DEFINITIONS,
  ...UI_ICON_DEFINITIONS,
];

const byName = (name: CyberDotsIconName): CyberDotsIconMeta => {
  const found = CYBERDOTS_ICON_LIST.find((item) => item.name === name);
  if (!found) {
    throw new Error(`Unknown CyberDots icon: ${name}`);
  }
  return found;
};

export const CYBERDOTS_ICON_MAP: Readonly<Record<CyberDotsIconName, CyberDotsIconMeta>> =
  CYBERDOTS_ICON_LIST.reduce(
    (acc, meta) => {
      acc[meta.name] = meta;
      return acc;
    },
    {} as Record<CyberDotsIconName, CyberDotsIconMeta>
  );

export const CyberDotsGlobeIcon = createCyberDotsIcon(byName('globe'));
export const CyberDotsSunIcon = createCyberDotsIcon(byName('sun'));
export const CyberDotsMoonIcon = createCyberDotsIcon(byName('moon'));
export const CyberDotsGitHubIcon = createCyberDotsIcon(byName('github'));
export const CyberDotsArrowLeftIcon = createCyberDotsIcon(byName('arrow-left'));
export const CyberDotsArrowRightIcon = createCyberDotsIcon(byName('arrow-right'));
export const CyberDotsArrowUpIcon = createCyberDotsIcon(byName('arrow-up'));
export const CyberDotsArrowDownIcon = createCyberDotsIcon(byName('arrow-down'));
export const CyberDotsChevronRightIcon = createCyberDotsIcon(byName('chevron-right'));
export const CyberDotsChevronDownIcon = createCyberDotsIcon(byName('chevron-down'));
export const CyberDotsMenuIcon = createCyberDotsIcon(byName('menu'));
export const CyberDotsExternalLinkIcon = createCyberDotsIcon(byName('external-link'));
export const CyberDotsHomeIcon = createCyberDotsIcon(byName('home'));
export const CyberDotsCompassIcon = createCyberDotsIcon(byName('compass'));
export const CyberDotsSearchIcon = createCyberDotsIcon(byName('search'));
export const CyberDotsPlusIcon = createCyberDotsIcon(byName('plus'));
export const CyberDotsCloseIcon = createCyberDotsIcon(byName('close'));
export const CyberDotsCopyIcon = createCyberDotsIcon(byName('copy'));
export const CyberDotsRefreshIcon = createCyberDotsIcon(byName('refresh'));
export const CyberDotsFilterIcon = createCyberDotsIcon(byName('filter'));
export const CyberDotsCheckIcon = createCyberDotsIcon(byName('check'));
export const CyberDotsAlertIcon = createCyberDotsIcon(byName('alert'));
export const CyberDotsInfoIcon = createCyberDotsIcon(byName('info'));
export const CyberDotsSparklesIcon = createCyberDotsIcon(byName('sparkles'));
export const CyberDotsSettingsIcon = createCyberDotsIcon(byName('settings'));
export const CyberDotsTerminalIcon = createCyberDotsIcon(byName('terminal'));
export const CyberDotsLockIcon = createCyberDotsIcon(byName('lock'));
export const CyberDotsBellIcon = createCyberDotsIcon(byName('bell'));

export const CYBERDOTS_ICON_COMPONENTS: Readonly<
  Record<CyberDotsIconName, ComponentType<CyberDotsIconProps>>
> = {
  globe: CyberDotsGlobeIcon,
  sun: CyberDotsSunIcon,
  moon: CyberDotsMoonIcon,
  github: CyberDotsGitHubIcon,
  'arrow-left': CyberDotsArrowLeftIcon,
  'arrow-right': CyberDotsArrowRightIcon,
  'arrow-up': CyberDotsArrowUpIcon,
  'arrow-down': CyberDotsArrowDownIcon,
  'chevron-right': CyberDotsChevronRightIcon,
  'chevron-down': CyberDotsChevronDownIcon,
  menu: CyberDotsMenuIcon,
  'external-link': CyberDotsExternalLinkIcon,
  home: CyberDotsHomeIcon,
  compass: CyberDotsCompassIcon,
  search: CyberDotsSearchIcon,
  plus: CyberDotsPlusIcon,
  close: CyberDotsCloseIcon,
  copy: CyberDotsCopyIcon,
  refresh: CyberDotsRefreshIcon,
  filter: CyberDotsFilterIcon,
  check: CyberDotsCheckIcon,
  alert: CyberDotsAlertIcon,
  info: CyberDotsInfoIcon,
  sparkles: CyberDotsSparklesIcon,
  settings: CyberDotsSettingsIcon,
  terminal: CyberDotsTerminalIcon,
  lock: CyberDotsLockIcon,
  bell: CyberDotsBellIcon,
};

export function CyberDotsIcon({
  name,
  ...props
}: CyberDotsIconProps & { name: CyberDotsIconName }) {
  const Icon = CYBERDOTS_ICON_COMPONENTS[name];
  return createElement(Icon, props);
}

export function renderCyberDotsIconSvg(
  name: CyberDotsIconName,
  options?: { size?: number; dotScale?: number; color?: string }
): string {
  return serializeCyberDotsIconSvg(CYBERDOTS_ICON_MAP[name], options);
}
