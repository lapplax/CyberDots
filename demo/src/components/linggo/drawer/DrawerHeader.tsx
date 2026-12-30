'use client';

import { AlertTriangle, MessageSquarePlus, PanelLeft, PanelLeftClose, Settings } from 'lucide-react';
import {
  LgAlert as Alert,
  LgButton as Button,
  LgIconButton as ActionIcon,
} from '../LingGoPrimitives';
import LingGoDotPerimeterOverlay from '../LingGoDotPerimeterOverlay';
import LingGoMark from '../LingGoMark';
import { useLingGoUiT } from '../i18n-bridge';
import type { LingGoSettingsTab } from '../types';
import type { LingGoThemeConfig } from './utils';

export function DrawerWakeTab({
  hasRunningTask,
  resolvedBrandTitle,
  resolvedWakeLabel,
  theme,
  onOpen,
}: {
  hasRunningTask: boolean;
  resolvedBrandTitle: string;
  resolvedWakeLabel: string;
  theme: LingGoThemeConfig;
  onOpen: () => void;
}) {
  const { t } = useLingGoUiT();
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={
        hasRunningTask
          ? t('drawer.openRunning', '打开 {brand}（后台任务执行中）', { brand: resolvedBrandTitle })
          : t('drawer.open', '打开 {brand}', { brand: resolvedBrandTitle })
      }
      title={
        hasRunningTask
          ? t('drawer.openRunningTitle', '后台任务执行中，点击查看')
          : t('drawer.openTitle', '打开{wake}', { wake: resolvedWakeLabel })
      }
      className={theme.wakeTabClass}
    >
      <LingGoMark
        framed
        className={`h-5 w-5 shrink-0 ${hasRunningTask ? 'cyberdots-linggo-breathe' : ''}`}
      />
      <span className="text-xs font-bold tracking-wider [writing-mode:vertical-rl]">
        {resolvedWakeLabel}
      </span>
    </button>
  );
}

export function DrawerHeader({
  showLeftSidebar,
  onToggleSidebar,
  theme,
  streaming,
  resolvedBrandTitle,
  headerSubtitle,
  scopeName,
}: {
  showLeftSidebar: boolean;
  onToggleSidebar: () => void;
  theme: LingGoThemeConfig;
  streaming: boolean;
  resolvedBrandTitle: string;
  headerSubtitle?: string;
  scopeName?: string;
}) {
  const { t } = useLingGoUiT();
  return (
    <div className="flex flex-nowrap items-center gap-2">
      <ActionIcon
        size="sm"
        variant="subtle"
        title={showLeftSidebar ? t('drawer.collapseSidebar', '收起对话列表') : t('drawer.expandSidebar', '展开对话列表')}
        onClick={onToggleSidebar}
        aria-label={showLeftSidebar ? t('drawer.collapseSidebar', '收起对话列表') : t('drawer.expandSidebar', '展开对话列表')}
      >
        {showLeftSidebar ? (
          <PanelLeftClose className="h-4 w-4" />
        ) : (
          <PanelLeft className="h-4 w-4" />
        )}
      </ActionIcon>
      <LingGoMark
        framed
        className={`h-7 w-7 shrink-0 ${theme.iconClass} ${streaming ? 'cyberdots-linggo-breathe' : ''}`}
      />
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold leading-tight tracking-tight text-neutral-950 dark:text-[#ececea]">
            {resolvedBrandTitle}
          </span>
        </div>
        <div className="truncate text-[11px] text-neutral-500 dark:text-[#9b9b98]">
          {headerSubtitle ??
            (scopeName
              ? t('drawer.subtitleScoped', '{scope} · 智能助手', { scope: scopeName })
              : t('drawer.subtitleDefault', '智能对话助手'))}
        </div>
      </div>
    </div>
  );
}

export function DrawerCompactBar({
  theme,
  dbConfigured,
  isConfigured,
  onCreateConversation,
  onOpenSettings,
}: {
  theme: LingGoThemeConfig;
  dbConfigured: boolean;
  isConfigured: boolean;
  onCreateConversation: () => void;
  onOpenSettings: (tab: LingGoSettingsTab) => void;
}) {
  const { t } = useLingGoUiT();
  return (
    <div className="mb-2 flex flex-nowrap items-center justify-between gap-2">
      <span className="relative inline-flex">
        <Button
          size="compact-xs"
          variant="light"
          color={theme.mantineColor}
          leftSection={<MessageSquarePlus className="h-3.5 w-3.5" />}
          onClick={onCreateConversation}
          disabled={!dbConfigured}
        >
          {t('drawer.newChat', '新建对话')}
        </Button>
        <LingGoDotPerimeterOverlay radius={6} hoverOnly disabled={!dbConfigured} />
      </span>
      <ActionIcon
        title={t('drawer.settingsTitle', '设置（模型 · 费用 · 记录）')}
        size="sm"
        variant="subtle"
        onClick={() => onOpenSettings(isConfigured ? 'billing' : 'model')}
        aria-label={t('drawer.settingsAria', '设置')}
      >
        <Settings className="h-3.5 w-3.5" />
      </ActionIcon>
    </div>
  );
}

export function DrawerUnconfiguredAlert({
  missing,
  onConfigureModel,
}: {
  missing: string[];
  onConfigureModel: () => void;
}) {
  const { t } = useLingGoUiT();
  return (
    <Alert
      color="yellow"
      className="mb-2"
      icon={<AlertTriangle className="h-4 w-4" />}
    >
      <div className="space-y-1.5">
        <div className="text-xs font-semibold">
          {t('drawer.unconfiguredTitle', '尚未完成 AI 平台配置，暂不可发送消息')}
        </div>
        <div className="text-xs">
          {t('drawer.unconfiguredMissing', '缺失项：{items}。可直接点击下方按钮配置并保存到数据库。', {
            items: missing.join('、'),
          })}
        </div>
        <Button
          size="compact-xs"
          color="yellow"
          leftSection={<Settings className="h-3 w-3" />}
          onClick={onConfigureModel}
        >
          {t('drawer.configureNow', '立即配置模型')}
        </Button>
      </div>
    </Alert>
  );
}
