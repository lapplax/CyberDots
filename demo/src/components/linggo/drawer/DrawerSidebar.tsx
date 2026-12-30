'use client';

import type React from 'react';
import { MessageSquarePlus, Search, Settings, Trash2 } from 'lucide-react';
import { LgButton as Button } from '../LingGoPrimitives';
import LingGoDotPerimeterOverlay from '../LingGoDotPerimeterOverlay';
import { useLingGoUiT } from '../i18n-bridge';
import type { AgentConversationSummary, LingGoSettingsTab } from '../types';
import { DefaultConvListSkeleton } from './skeletons';
import { HISTORY_LIST_ROW_STYLE, type LingGoThemeConfig } from './utils';

export function DrawerSidebar({
  conversations,
  filteredConversations,
  activeConvId,
  streaming,
  dbConfigured,
  isConfigured,
  sidebarSearch,
  onSidebarSearchChange,
  showConvListSkeleton,
  renderConvListSkeleton,
  theme,
  onCreateConversation,
  onSelectConversation,
  onDeleteConversation,
  onOpenSettings,
}: {
  conversations: AgentConversationSummary[];
  filteredConversations: AgentConversationSummary[];
  activeConvId: number | null;
  streaming: boolean;
  dbConfigured: boolean;
  isConfigured: boolean;
  sidebarSearch: string;
  onSidebarSearchChange: (val: string) => void;
  showConvListSkeleton: boolean;
  renderConvListSkeleton?: () => React.ReactNode;
  theme: LingGoThemeConfig;
  onCreateConversation: () => void;
  onSelectConversation: (id: number) => void;
  onDeleteConversation: (id: number) => void;
  onOpenSettings: (tab: LingGoSettingsTab) => void;
}) {
  const { t } = useLingGoUiT();

  return (
    <div
      aria-label={t('drawer.sidebarAria', '对话历史')}
      className="flex w-[212px] shrink-0 flex-col border-r border-neutral-200 bg-[#f7f6f2] dark:border-[#2a2a28] dark:bg-[#111110]"
    >
      <div className="p-2.5 pb-2">
        <div className="relative w-full">
          <Button
            fullWidth
            size="xs"
            variant="light"
            color={theme.mantineColor}
            leftSection={<MessageSquarePlus className="h-3.5 w-3.5" />}
            onClick={onCreateConversation}
            disabled={!dbConfigured}
          >
            {t('drawer.newChat', '新建对话')}
          </Button>
          <LingGoDotPerimeterOverlay radius={6} hoverOnly disabled={!dbConfigured} />
        </div>
        {conversations.length > 5 && (
          <div className="relative mt-2">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={sidebarSearch}
              onChange={(e) => onSidebarSearchChange(e.target.value)}
              placeholder={t('drawer.searchChats', '搜索对话…')}
              className="w-full rounded-md border border-neutral-200/90 bg-white/90 py-1 pl-6 pr-2 text-[11px] text-neutral-800 outline-none transition placeholder:text-neutral-400 focus:border-neutral-400 dark:border-[#2e2e2b] dark:bg-[#1e1e1c] dark:text-neutral-100 dark:focus:border-neutral-500"
            />
          </div>
        )}
      </div>

      <div className="flex items-center justify-between px-2.5 pb-1 text-[10px] font-medium text-neutral-400 dark:text-neutral-500">
        <span>{t('drawer.historyHeading', '历史对话')}</span>
        {conversations.length > 0 && (
          <span className="font-mono tabular-nums opacity-80">
            [{String(conversations.length).padStart(2, '0')}]
          </span>
        )}
      </div>

      <div className="cyberdots-thin-scroll flex-1 space-y-0.5 overflow-y-auto px-2 pb-2">
        {showConvListSkeleton ? (
          renderConvListSkeleton ? (
            renderConvListSkeleton()
          ) : (
            <DefaultConvListSkeleton />
          )
        ) : filteredConversations.length === 0 ? (
          <div className="px-2 py-6 text-center text-[11px] text-neutral-400 dark:text-neutral-500">
            {sidebarSearch.trim() ? t('drawer.noMatchingChats', '无匹配对话') : t('drawer.noChats', '暂无历史对话')}
          </div>
        ) : (
          filteredConversations.map((c) => {
            const isActive = c.id === activeConvId;
            const isConvRunning = Boolean(c.isRunning || (isActive && streaming));
            return (
              <div
                key={c.id}
                style={HISTORY_LIST_ROW_STYLE}
                onClick={() => onSelectConversation(c.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectConversation(c.id);
                  }
                }}
                title={c.title}
                className={`group relative flex cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-xs transition-colors ${
                  isActive
                    ? 'border-neutral-300 bg-white font-medium text-neutral-950 dark:border-[#3d3d3b] dark:bg-[#161615] dark:text-[#ececea]'
                    : 'border-transparent text-neutral-600 hover:bg-neutral-200/50 hover:text-neutral-900 dark:text-[#9b9b98] dark:hover:bg-[#1a1a19] dark:hover:text-[#ececea]'
                }`}
              >
                <LingGoDotPerimeterOverlay radius={8} hoverOnly />
                {isConvRunning ? (
                  <span
                    className="cyberdots-tj-led is-on is-blink"
                    title={t('drawer.bgRunning', '后台运行中')}
                  />
                ) : c.hasPendingAction ? (
                  <span
                    className="cyberdots-tj-led is-off"
                    title={t('drawer.pendingBadge', '待确认操作')}
                  />
                ) : isActive ? (
                  <span
                    aria-hidden="true"
                    className="cyberdots-tj-led is-on"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="cyberdots-tj-led opacity-45"
                  />
                )}
                <span className="min-w-0 flex-1 truncate text-[12px] leading-snug">
                  {c.title}
                </span>
                {!isConvRunning && (
                  <button
                    type="button"
                    aria-label={t('drawer.deleteChatAria', '删除对话 {title}', { title: c.title })}
                    title={t('drawer.deleteChat', '删除对话')}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteConversation(c.id);
                    }}
                    className="shrink-0 cursor-pointer rounded p-0.5 text-neutral-400 opacity-0 transition hover:bg-red-500/10 hover:text-red-500 group-hover:opacity-100 focus:opacity-100"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="border-t border-neutral-200 p-2 dark:border-[#2a2a28]">
        <button
          type="button"
          onClick={() => onOpenSettings(isConfigured ? 'billing' : 'model')}
          className="relative flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-neutral-600 transition hover:bg-neutral-200/50 hover:text-neutral-900 dark:text-[#9b9b98] dark:hover:bg-[#1a1a19] dark:hover:text-[#ececea]"
        >
          <LingGoDotPerimeterOverlay radius={8} hoverOnly />
          <Settings className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{t('drawer.settingsSidebar', '设置 · 模型与费用')}</span>
        </button>
      </div>
    </div>
  );
}
