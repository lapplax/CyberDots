import type { AddonGroup, AddonId } from './catalog';

export interface AddonItemCopy {
  title: string;
  shortDesc: string;
  desc: string;
  aiLabel: string;
  aiPrompt: string;
}

export interface AddonsWbCopy {
  catalogTitle: string;
  catalogDesc: string;
  playgroundTitle: string;
  playgroundDesc: string;
  filterAll: string;
  filterLive: string;
  filterLocal: string;
  filterServer: string;
  groupBadges: Record<AddonGroup, string>;
  depsLabel: string;
  sampleCodeLabel: string;
  requestFailed: string;
  parseFailed: string;
  captionLeft: string;
  pickedPrefix: (x: number, y: number) => string;
  pickPrompt: string;
  sendToAi: string;
  execOk: string;
  execFail: string;
  runPromptHint: string;
  fileLabel: string;
  filePlaceholder: string;
  parseBtn: string;
  i18nCurrentPrefix: string;
  i18nHint: string;
  items: Record<AddonId, AddonItemCopy>;
}

export const LLMS_URL = 'https://cyberdots.lapplax.com/llms.txt';
