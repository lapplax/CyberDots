'use client';

import { useState } from 'react';
import {
  Accordion,
  Badge,
  Box,
  Button,
  Group,
  Menu,
  Modal,
  SegmentedControl,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  Tooltip,
} from '@mantine/core';
import { RefreshCw } from 'lucide-react';
import { DocPreview, DocSection } from '@/components/DocPreview';
import AdminDotArrowIcon from '@/components/admin/AdminDotArrowIcon';
import AdminDotButton from '@/components/admin/AdminDotButton';
import {
  DotMatrixInlineLoader,
  FloatingDotSyncPill,
  HexDotWaveCanvas,
  LingGoDotPerimeterOverlay,
  triggerDotWipe,
} from '@/components/linggo/effects';
import { useLingGoLocale } from '@/lib/linggo-i18n';
import { getWaveVariantsCopy } from '@/lib/showcase-copy/wave-variants';
import { CODE_SNIPPETS, type ShowcaseCopy } from './constants';
import { StatusCardsGrid } from './ShowcaseShared';

export function DocsComponentsAndEffects({
  activeDoc,
  copy,
  cardActionNotice,
  onActionNotice,
  onToggleSkeleton,
}: {
  activeDoc: 'buttons' | 'cards' | 'effects';
  copy: ShowcaseCopy;
  cardActionNotice: string | null;
  onActionNotice: (notice: string) => void;
  onToggleSkeleton: () => void;
}) {
  const [dotBtnLoading, setDotBtnLoading] = useState(false);
  const [switchChecked, setSwitchChecked] = useState(true);
  const [motionMode, setMotionMode] = useState('standard');
  const [versionPreset, setVersionPreset] = useState<string>('v20');
  const [modalOpen, setModalOpen] = useState(false);
  const [perimeterActive, setPerimeterActive] = useState(true);
  const { locale } = useLingGoLocale();
  const waveCopy = getWaveVariantsCopy(locale);

  if (activeDoc === 'buttons') {
    return (
      <>
        <DocSection
          id="dot-button"
          title={copy.docs.buttons.matrixTitle}
          description={copy.docs.buttons.matrixDesc}
        >
          <DocPreview code={CODE_SNIPPETS.dotButton} dotted>
            <Stack gap="md" align="center">
              <Group gap="sm" wrap="wrap" justify="center">
                <AdminDotButton direction="right">{copy.docs.buttons.enterAdmin}</AdminDotButton>
                <AdminDotButton direction="none" tone="subtle">{copy.docs.buttons.subtleAction}</AdminDotButton>
                <AdminDotButton direction="right" tone="fresh">{copy.docs.buttons.startBuild}</AdminDotButton>
                <AdminDotButton direction="right" tone="archived">{copy.docs.buttons.readOnlyWorkbench}</AdminDotButton>
              </Group>
              <Group gap="sm" wrap="wrap" justify="center">
                <AdminDotButton direction="left">{copy.docs.buttons.backToCenter}</AdminDotButton>
                <AdminDotButton direction="none">{copy.docs.buttons.plainConfirm}</AdminDotButton>
                <AdminDotButton
                  direction="right"
                  loading={dotBtnLoading}
                  onClick={() => {
                    setDotBtnLoading(true);
                    window.setTimeout(() => setDotBtnLoading(false), 1200);
                  }}
                >
                  {dotBtnLoading ? copy.docs.buttons.loadingText : copy.docs.buttons.triggerLoading}
                </AdminDotButton>
              </Group>
            </Stack>
          </DocPreview>
        </DocSection>

        <DocSection
          id="dot-arrow"
          title={copy.docs.buttons.arrowTitle}
          description={copy.docs.buttons.arrowDesc}
        >
          <DocPreview dotted>
            <Group gap="xl">
              <Group gap="xs">
                <AdminDotArrowIcon direction="left" />
                <Text size="xs" c="dimmed">left</Text>
              </Group>
              <Group gap="xs">
                <AdminDotArrowIcon direction="right" />
                <Text size="xs" c="dimmed">right</Text>
              </Group>
            </Group>
          </DocPreview>
        </DocSection>

        <DocSection
          id="overlays"
          title={copy.docs.buttons.overlaysTitle}
          description={copy.docs.buttons.overlaysDesc}
        >
          <DocPreview align="stretch">
            <Stack gap="md">
              <Group gap="md" wrap="wrap" align="center">
                <Switch
                  checked={switchChecked}
                  onChange={(e) => setSwitchChecked(e.currentTarget.checked)}
                  label={copy.docs.buttons.switchLabel}
                />
                <SegmentedControl
                  size="xs"
                  value={motionMode}
                  onChange={setMotionMode}
                  data={[...copy.docs.buttons.motionOptions]}
                />
                <Select
                  size="xs"
                  w={160}
                  value={versionPreset}
                  onChange={(val) => {
                    if (val) setVersionPreset(val);
                  }}
                  data={[...copy.docs.buttons.versionOptions]}
                />
              </Group>

              <Group gap="sm" wrap="wrap">
                <Menu shadow="md" width={180}>
                  <Menu.Target>
                    <Button variant="default" size="xs">{copy.docs.buttons.menuTrigger}</Button>
                  </Menu.Target>
                  <Menu.Dropdown>
                    <Menu.Item>{copy.docs.buttons.menuItems[0]}</Menu.Item>
                    <Menu.Item>{copy.docs.buttons.menuItems[1]}</Menu.Item>
                  </Menu.Dropdown>
                </Menu>
                <Tooltip label={copy.docs.buttons.modalTooltip}>
                  <Button variant="light" size="xs" onClick={() => setModalOpen(true)}>
                    {copy.docs.buttons.modalTrigger}
                  </Button>
                </Tooltip>
              </Group>

              <Accordion variant="separated">
                <Accordion.Item value="item-1">
                  <Accordion.Control>{copy.docs.buttons.accordionTitle}</Accordion.Control>
                  <Accordion.Panel>
                    {copy.docs.buttons.accordionBody}
                  </Accordion.Panel>
                </Accordion.Item>
              </Accordion>

              <Modal
                opened={modalOpen}
                onClose={() => setModalOpen(false)}
                title={copy.docs.buttons.modalTitle}
                centered
              >
                <Text c="dimmed" size="sm" mb="md">
                  {copy.docs.buttons.modalBody}
                </Text>
                <Group justify="flex-end">
                  <Button variant="default" size="xs" onClick={() => setModalOpen(false)}>
                    {copy.docs.buttons.modalClose}
                  </Button>
                </Group>
              </Modal>
            </Stack>
          </DocPreview>
        </DocSection>
      </>
    );
  }

  if (activeDoc === 'cards') {
    return (
      <>
        <DocSection
          id="status-cards-sheen"
          title={copy.docs.cards.sheenTitle}
          description={copy.docs.cards.sheenDesc}
        >
          <DocPreview code={CODE_SNIPPETS.statusCards} align="stretch">
            <StatusCardsGrid
              copy={copy}
              variant="sheen"
              cardActionNotice={cardActionNotice}
              onActionNotice={onActionNotice}
            />
          </DocPreview>
        </DocSection>

        <DocSection
          id="status-cards-perimeter"
          title={copy.docs.cards.perimeterTitle}
          description={copy.docs.cards.perimeterDesc}
        >
          <DocPreview code={CODE_SNIPPETS.statusCardsPerimeter} align="stretch">
            <StatusCardsGrid
              copy={copy}
              variant="perimeter"
              cardActionNotice={cardActionNotice}
              onActionNotice={onActionNotice}
            />
          </DocPreview>
        </DocSection>
      </>
    );
  }

  return (
    <>
      <DocSection
        id="dot-wipe"
        title={copy.docs.effects.dotWipeTitle}
        description={copy.docs.effects.dotWipeDesc}
      >
        <DocPreview code={CODE_SNIPPETS.dotWipe} dotted>
          <Group gap="sm" wrap="wrap" justify="center">
            <AdminDotButton
              direction="right"
              onClick={() => triggerDotWipe()}
            >
              {copy.docs.effects.dotWipeBtn900}
            </AdminDotButton>
            <Button
              variant="default"
              size="xs"
              onClick={() => triggerDotWipe()}
            >
              {copy.docs.effects.dotWipeBtn550}
            </Button>
          </Group>
        </DocPreview>
      </DocSection>

      <DocSection
        id="transition-shell"
        title={copy.docs.effects.transitionTitle}
        description={copy.docs.effects.transitionDesc}
      >
        <DocPreview align="stretch">
          <Group justify="space-between" align="center" wrap="wrap" gap="sm">
            <Text size="xs" c="dimmed">
              {copy.docs.effects.transitionHint}
            </Text>
            <Button
              size="xs"
              variant="default"
              leftSection={<RefreshCw size={13} />}
              onClick={onToggleSkeleton}
            >
              {copy.docs.effects.transitionReplayBtn}
            </Button>
          </Group>
        </DocPreview>
      </DocSection>

      <DocSection
        id="wave-variants"
        title={waveCopy.sectionTitle}
        description={waveCopy.sectionDesc}
      >
        <DocPreview code={CODE_SNIPPETS.waveVariants} align="stretch">
          <Stack gap="md">
            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
              <Stack gap="xs">
                <Group justify="space-between" align="center" gap="xs" wrap="nowrap">
                  <Text fw={600} size="xs" style={{ fontFamily: 'var(--cyberdots-font-mono)' }}>
                    {waveCopy.sweepTitle}
                  </Text>
                  <Badge size="xs" variant="light" color="blue">
                    {waveCopy.sweepBadge}
                  </Badge>
                </Group>
                <div
                  data-skeleton="wave"
                  className="linggo-wave-stage overflow-hidden rounded-lg"
                  style={{ height: 148 }}
                >
                  <div className="linggo-wave-gridlines" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                    <span />
                  </div>
                  <HexDotWaveCanvas height="100%" variant="sweep" className="relative" />
                </div>
                <Text size="xs" c="dimmed">
                  {waveCopy.sweepDesc}
                </Text>
              </Stack>

              <Stack gap="xs">
                <Group justify="space-between" align="center" gap="xs" wrap="nowrap">
                  <Text fw={600} size="xs" style={{ fontFamily: 'var(--cyberdots-font-mono)' }}>
                    {waveCopy.bloomTitle}
                  </Text>
                  <Badge size="xs" variant="light" color="gray">
                    {waveCopy.bloomBadge}
                  </Badge>
                </Group>
                <div
                  data-skeleton="wave"
                  data-skeleton-wave="bloom"
                  className="linggo-wave-stage overflow-hidden rounded-lg"
                  style={{ height: 148 }}
                >
                  <HexDotWaveCanvas height="100%" variant="bloom" className="relative" />
                </div>
                <Text size="xs" c="dimmed">
                  {waveCopy.bloomDesc}
                </Text>
              </Stack>
            </SimpleGrid>

            <Group justify="space-between" align="center" wrap="wrap" gap="sm">
              <Text size="xs" c="dimmed">
                {waveCopy.skeletonHint}
              </Text>
              <Button
                size="xs"
                variant="default"
                leftSection={<RefreshCw size={13} />}
                onClick={onToggleSkeleton}
              >
                {waveCopy.replaySkeletonBtn}
              </Button>
            </Group>
          </Stack>
        </DocPreview>
      </DocSection>

      <DocSection
        id="perimeter-loader"
        title={copy.docs.effects.perimeterTitle}
        description={copy.docs.effects.perimeterDesc}
      >
        <DocPreview align="stretch">
          <Stack gap="lg">
            <Box
              p="lg"
              style={{
                position: 'relative',
                borderRadius: 10,
                border: '1px solid var(--cyberdots-border)',
                overflow: 'visible',
              }}
            >
              <LingGoDotPerimeterOverlay radius={10} active={perimeterActive} hoverOnly={!perimeterActive} />
              <Group justify="space-between" align="center" wrap="wrap" gap="sm">
                <div>
                  <Text fw={600} size="sm">{copy.docs.effects.perimeterCardTitle}</Text>
                  <Text size="xs" c="dimmed">
                    {copy.docs.effects.perimeterCardDesc}
                  </Text>
                </div>
                <Switch
                  checked={perimeterActive}
                  onChange={(e) => setPerimeterActive(e.currentTarget.checked)}
                  label={perimeterActive ? copy.docs.effects.perimeterOn : copy.docs.effects.perimeterOff}
                />
              </Group>
            </Box>

            <Group gap="xl" wrap="wrap">
              <DotMatrixInlineLoader label={copy.docs.effects.inlineLoaderLabel} />
              <FloatingDotSyncPill label={copy.docs.effects.syncPillLabel} />
            </Group>
          </Stack>
        </DocPreview>
      </DocSection>
    </>
  );
}
