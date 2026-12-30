'use client';

import { useMemo } from 'react';
import LingGoDotPerimeterOverlay from '../LingGoDotPerimeterOverlay';
import LingGoMark from '../LingGoMark';
import { useLingGoUiT } from '../i18n-bridge';
import type { LingGoWelcomeCardConfig } from '../types';
import type { LingGoThemeConfig } from './utils';

export function DrawerWelcome({
  welcomeCard,
  isConfigured,
  streaming,
  theme,
  onSelectPrompt,
}: {
  welcomeCard?: LingGoWelcomeCardConfig;
  isConfigured: boolean;
  streaming: boolean;
  theme: LingGoThemeConfig;
  onSelectPrompt: (prompt: string) => void;
}) {
  const { t } = useLingGoUiT();
  const card = useMemo<LingGoWelcomeCardConfig>(
    () =>
      welcomeCard ?? {
        codeLabel: 'NO.01 // AGENT',
        studioLabel: 'LINGGO STUDIO',
        title: t('drawer.welcomeTitle', '智能协作与工作流助手'),
        items: [
          [
            t('drawer.welcomeFeature.chatLabel', '对话'),
            t('drawer.welcomeFeature.chatDesc', '多轮上下文记忆与流式深度推理'),
          ],
          [
            t('drawer.welcomeFeature.fileLabel', '文件'),
            t('drawer.welcomeFeature.fileDesc', '支持图片、视频及表格/文档解析'),
          ],
          [
            t('drawer.welcomeFeature.toolLabel', '工具'),
            t('drawer.welcomeFeature.toolDesc', '自动调用工作区工具与多步执行'),
          ],
          [
            t('drawer.welcomeFeature.guardLabel', '保护'),
            t('drawer.welcomeFeature.guardDesc', '敏感删改经高危弹窗确认后再执行'),
          ],
        ],
        quickPrompts: [
          t('drawer.quickPrompt.overview', '查看当前工作区概览'),
          t('drawer.quickPrompt.analyze', '分析我上传的文档或截图'),
        ],
      },
    [welcomeCard, t]
  );

  return (
    <div className="flex flex-col gap-3 px-1 py-4">
      <div className="relative rounded-2xl bg-white shadow-[0_12px_28px_-14px_rgba(0,0,0,0.08)] transition-transform duration-500 hover:-translate-y-0.5 dark:bg-[#161615] dark:shadow-[0_24px_48px_-20px_rgba(0,0,0,0.75)]">
        <LingGoDotPerimeterOverlay radius={16} barSelector="[data-dot-bar]" />
        <div data-dot-bar className="relative z-[1] flex h-10 items-center justify-between px-4">
          <span className="font-mono text-[11px] font-light tracking-[0.08em] text-neutral-500 dark:text-[#9b9b98]">
            {card.codeLabel || 'NO.01 // AGENT'}
          </span>
          <span className="flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-neutral-500 dark:text-[#9b9b98]">
            {isConfigured ? 'ONLINE' : 'OFFLINE'}
            <span
              aria-hidden="true"
              className={`cyberdots-tj-led ${isConfigured ? 'is-on' : 'is-off'}`}
            />
          </span>
        </div>

        <div className="cyberdots-tj-empty-slot relative z-[1] mx-3 mt-3.5 flex h-[92px] items-center justify-center rounded-[10px]">
          <LingGoMark className={`h-10 w-10 opacity-75 ${theme.iconClass}`} />
          <span className="absolute bottom-2 left-2.5 rounded bg-white/90 px-1.5 py-0.5 font-mono text-[10px] font-light uppercase tracking-[0.08em] text-neutral-600 dark:bg-[#161615] dark:text-[#9b9b98]">
            {card.studioLabel || 'LINGGO STUDIO'}
          </span>
        </div>

        <div className="relative z-[1] p-4 pt-3">
          <div className="text-[15px] font-semibold tracking-tight text-neutral-950 dark:text-[#ececea]">
            {card.title}
          </div>
          <div className="cyberdots-tj-ruler my-3" aria-hidden="true" />
          <dl className="space-y-0.5 text-xs">
            {card.items.map(([k, v]) => (
              <div
                key={k}
                className="flex items-baseline gap-2 border-b border-dashed border-neutral-200/80 py-1.5 last:border-b-0 dark:border-[#2a2a28]"
              >
                <dt className="shrink-0 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-neutral-500 dark:text-[#9b9b98]">
                  {k}
                </dt>
                <span className="cyberdots-tj-leader" aria-hidden="true" />
                <dd className="m-0 truncate text-right font-mono text-[11.5px] font-light text-neutral-800 dark:text-[#ececea]">
                  {v}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {card.quickPrompts.length > 0 && (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {card.quickPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={!isConfigured || streaming}
              onClick={() => onSelectPrompt(prompt)}
              className="group relative flex cursor-pointer items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-left text-[12px] font-medium text-neutral-800 transition-transform duration-300 hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#161615] dark:text-[#ececea]"
            >
              <LingGoDotPerimeterOverlay radius={8} />
              <span className="cyberdots-tj-scan-btn pointer-events-none absolute inset-0 rounded-lg" aria-hidden="true" />
              <span className="relative z-[1] truncate">{prompt}</span>
              <span className="relative z-[1] flex shrink-0 items-center gap-1.5">
                <span aria-hidden="true" className="cyberdots-tj-led is-on" />
                <span className="font-mono text-xs font-light transition-transform duration-300 group-hover:translate-x-1">
                  →
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
