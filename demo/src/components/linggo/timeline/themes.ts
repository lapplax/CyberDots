import { translateLingGoUi } from '../i18n-bridge';
import type {
  AgentPendingActionView,
  AgentToolEvent,
  LingGoThemeKey,
} from '../types';

export interface LingGoThemeTokens {
  label: string;
  mantineColor: 'blue' | 'teal' | 'yellow';
  iconClass: string;
  railClass: string;
  userBubbleClass: string;
  wakeTabClass: string;
  headerBadgeClass: string;
  selectionPillClass: string;
}

export const LINGGO_THEMES: Record<LingGoThemeKey, LingGoThemeTokens> = {
  mtai: {
    label: '极简黑白（默认）',
    mantineColor: 'blue',
    iconClass: 'text-neutral-900 dark:text-[#f5f5f3]',
    railClass: 'border-neutral-200 dark:border-[#2e2e2b]',
    userBubbleClass:
      'relative max-w-[88%] rounded-2xl border border-neutral-200/90 bg-neutral-100/90 px-3.5 py-2.5 text-neutral-900 dark:border-[#2e2e2b] dark:bg-[#232321] dark:text-neutral-100',
    wakeTabClass:
      'fixed right-0 top-1/2 z-40 flex -translate-y-1/2 cursor-pointer flex-col items-center gap-1.5 rounded-l-xl border border-r-0 border-neutral-300 bg-white px-2.5 py-3.5 text-neutral-900 shadow-[0_8px_24px_rgba(0,0,0,0.12)] transition-all hover:bg-neutral-50 hover:pr-3.5 dark:border-[#2e2e2b] dark:bg-[#1a1a19] dark:text-[#f5f5f3] dark:shadow-[0_8px_24px_rgba(0,0,0,0.45)] dark:hover:bg-[#232321]',
    headerBadgeClass:
      'flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-100 text-neutral-900 dark:border-[#2e2e2b] dark:bg-[#141413] dark:text-[#f5f5f3]',
    selectionPillClass:
      'mb-1.5 inline-flex max-w-full items-center gap-1.5 rounded-lg border border-neutral-200/90 bg-neutral-100/80 px-2.5 py-1 text-[11px] text-neutral-800 dark:border-[#2e2e2b] dark:bg-[#232321] dark:text-neutral-200',
  },
  blue: {
    label: '极简蓝',
    mantineColor: 'blue',
    iconClass: 'text-blue-600/85 dark:text-blue-400/90',
    railClass: 'border-neutral-200 dark:border-[#2e2e34]',
    userBubbleClass:
      'relative max-w-[88%] rounded-2xl border border-blue-200/90 bg-blue-50/90 px-3.5 py-2.5 text-neutral-900 dark:border-[#253654] dark:bg-[#162033] dark:text-neutral-100',
    wakeTabClass:
      'fixed right-0 top-1/2 z-40 flex -translate-y-1/2 cursor-pointer flex-col items-center gap-1.5 rounded-l-xl border border-r-0 border-blue-300 bg-white px-2.5 py-3.5 text-blue-600 shadow-[0_8px_24px_rgba(0,0,0,0.12)] transition-all hover:bg-blue-50 hover:pr-3.5 dark:border-[#2b3f66] dark:bg-[#141a26] dark:text-blue-400 dark:shadow-[0_8px_24px_rgba(0,0,0,0.45)] dark:hover:bg-[#1a2436]',
    headerBadgeClass:
      'flex h-8 w-8 items-center justify-center rounded-lg border border-blue-200/80 bg-blue-50/70 text-blue-600 dark:border-[#253654] dark:bg-[#141d2e] dark:text-blue-400',
    selectionPillClass:
      'mb-1.5 inline-flex max-w-full items-center gap-1.5 rounded-lg border border-blue-200/80 bg-blue-50/70 px-2.5 py-1 text-[11px] text-blue-900 dark:border-[#253654] dark:bg-[#162033] dark:text-blue-200',
  },
  teal: {
    label: '墨玉绿（护眼）',
    mantineColor: 'teal',
    iconClass: 'text-teal-600/85 dark:text-teal-400/90',
    railClass: 'border-neutral-200 dark:border-[#2b3636]',
    userBubbleClass:
      'relative max-w-[88%] rounded-2xl border border-teal-200/90 bg-teal-50/85 px-3.5 py-2.5 text-neutral-900 dark:border-[#1f3d3b] dark:bg-[#122626] dark:text-neutral-100',
    wakeTabClass:
      'fixed right-0 top-1/2 z-40 flex -translate-y-1/2 cursor-pointer flex-col items-center gap-1.5 rounded-l-xl border border-r-0 border-teal-300 bg-white px-2.5 py-3.5 text-teal-700 shadow-[0_8px_24px_rgba(0,0,0,0.12)] transition-all hover:bg-teal-50 hover:pr-3.5 dark:border-[#224745] dark:bg-[#122021] dark:text-teal-400 dark:shadow-[0_8px_24px_rgba(0,0,0,0.45)] dark:hover:bg-[#182d2e]',
    headerBadgeClass:
      'flex h-8 w-8 items-center justify-center rounded-lg border border-teal-200/80 bg-teal-50/70 text-teal-700 dark:border-[#1f3d3b] dark:bg-[#112222] dark:text-teal-400',
    selectionPillClass:
      'mb-1.5 inline-flex max-w-full items-center gap-1.5 rounded-lg border border-teal-200/80 bg-teal-50/70 px-2.5 py-1 text-[11px] text-teal-900 dark:border-[#1f3d3b] dark:bg-[#122626] dark:text-teal-200',
  },
  gold: {
    label: '官网鎏金（品牌）',
    mantineColor: 'yellow',
    iconClass: 'text-amber-600/85 dark:text-[#ffd31a]/85',
    railClass: 'border-[#e3dccb] dark:border-[#323642]',
    userBubbleClass:
      'relative max-w-[88%] rounded-2xl border border-[#e6cf7a] bg-[#fff4c2] px-3.5 py-2.5 text-[#1f1b10] dark:border-[#6e581c] dark:bg-[#332a12] dark:text-[#f8f3e3]',
    wakeTabClass:
      'fixed right-0 top-1/2 z-40 flex -translate-y-1/2 cursor-pointer flex-col items-center gap-1.5 rounded-l-xl border border-r-0 border-[#e6cf7a] bg-[#fff4c2] px-2.5 py-3.5 text-[#7a5600] shadow-[0_8px_24px_rgba(0,0,0,0.14)] transition-all hover:bg-[#ffec99] hover:pr-3.5 dark:border-[#6e581c] dark:bg-[#2b2311] dark:text-[#ffd31a] dark:shadow-[0_8px_24px_rgba(0,0,0,0.45)] dark:hover:bg-[#3a2f15]',
    headerBadgeClass:
      'flex h-8 w-8 items-center justify-center rounded-lg border border-[#e6cf7a]/80 bg-[#fff8dc] text-[#7a5600] dark:border-[#5c4918] dark:bg-[#261f0e] dark:text-[#ffd31a]',
    selectionPillClass:
      'mb-1.5 inline-flex max-w-full items-center gap-1.5 rounded-lg border border-amber-300/60 bg-amber-50/70 px-2.5 py-1 text-[11px] text-amber-900 dark:border-[#6e581c] dark:bg-[#2a2112] dark:text-[#f6d978]',
  },
};

export type TimelineEntry =
  | { kind: 'thinking'; id: string; content: string }
  | { kind: 'tools'; id: string; events: AgentToolEvent[] };

export type ResolvedToolDisplayStatus =
  | AgentToolEvent['status']
  | 'cancelled'
  | 'expired';

export interface ResolvedToolEventDisplay extends Omit<AgentToolEvent, 'status'> {
  status: ResolvedToolDisplayStatus;
}

export function resolveToolEventsWithPending(
  events: AgentToolEvent[],
  pendingActions?: AgentPendingActionView[]
): ResolvedToolEventDisplay[] {
  if (!pendingActions || pendingActions.length === 0) {
    return events;
  }
  const byCallId = new Map(pendingActions.map((pa) => [pa.callId, pa]));
  return events.map((ev) => {
    const matched = byCallId.get(ev.callId);
    if (!matched) return ev;

    switch (matched.status) {
      case 'pending':
        return { ...ev, status: 'pending_confirmation' };
      case 'executing':
        return {
          ...ev,
          status: 'running',
          summary: translateLingGoUi('timeline.executingHighRisk', '正在执行高危操作...'),
        };
      case 'confirmed':
        return {
          ...ev,
          status: 'completed',
          ok: true,
          writtenToDraft: matched.writtenToDraft ?? true,
          summary: matched.resultSummary || ev.summary,
          errorMessage: undefined,
        };
      case 'cancelled':
        return {
          ...ev,
          status: 'cancelled',
          ok: false,
          writtenToDraft: false,
          summary: matched.resultSummary || translateLingGoUi('timeline.cancelled', '已取消'),
          errorMessage: undefined,
        };
      case 'expired':
        return {
          ...ev,
          status: 'expired',
          ok: false,
          writtenToDraft: false,
          summary:
            matched.resultSummary ||
            translateLingGoUi('timeline.expired', '已超过 30 分钟有效期并失效'),
          errorMessage: undefined,
        };
      case 'failed':
        return {
          ...ev,
          status: 'error',
          ok: false,
          writtenToDraft: false,
          summary: matched.resultSummary || translateLingGoUi('timeline.failed', '执行失败'),
          errorMessage: matched.errorMessage || ev.errorMessage,
        };
      case 'interrupted':
        return {
          ...ev,
          status: 'error',
          ok: false,
          writtenToDraft: false,
          summary:
            matched.resultSummary ||
            translateLingGoUi('timeline.interrupted', '执行中断（状态待核对）'),
          errorMessage:
            matched.errorMessage ||
            translateLingGoUi(
              'timeline.interruptedError',
              '执行结果尚未确认，请先核对业务状态'
            ),
        };
    }
  });
}
