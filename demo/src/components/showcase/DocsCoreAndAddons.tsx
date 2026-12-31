'use client';

import AddonsWorkbench from '@/components/AddonsWorkbench';
import AdminControlsPlayground from '@/components/AdminControlsPlayground';
import { DocSection } from '@/components/DocPreview';
import type { DemoStatusResponse, ShowcaseCopy } from './constants';
import { DocsCoreSection } from './DocsCoreSection';

export function DocsCoreAndAddons({
  activeDoc,
  copy,
  status,
  savingNote,
  onOpenDrawer,
  onAddSampleNote,
  onRefreshStatus,
}: {
  activeDoc: 'controls' | 'core' | 'addons';
  copy: ShowcaseCopy;
  status: DemoStatusResponse | null;
  savingNote: boolean;
  onOpenDrawer: () => void;
  onAddSampleNote: () => void;
  onRefreshStatus: () => void;
}) {
  if (activeDoc === 'controls') {
    return (
      <DocSection
        id="controls-playground"
        title={copy.docs.controls.title}
        description={copy.docs.controls.desc}
      >
        <AdminControlsPlayground />
      </DocSection>
    );
  }

  if (activeDoc === 'addons') {
    return <AddonsWorkbench />;
  }

  return (
    <DocsCoreSection
      copy={copy}
      status={status}
      savingNote={savingNote}
      onOpenDrawer={onOpenDrawer}
      onAddSampleNote={onAddSampleNote}
      onRefreshStatus={onRefreshStatus}
    />
  );
}
