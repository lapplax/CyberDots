'use client';

import type React from 'react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LINGGO_THEMES } from '../LingGoTimelineBlocks';
import type { LingGoInlineQuoteInputHandle } from '../LingGoInlineQuoteInput';
import type { LingGoFontSizeKey, LingGoThemeKey } from '../types';
import {
  AGENT_DRAWER_OPEN_SESSION_KEY,
  AGENT_DRAWER_WIDTH_STORAGE_KEY,
  AGENT_FONT_SIZE_STORAGE_KEY,
  AGENT_SIDEBAR_OPEN_STORAGE_KEY,
  AGENT_THEME_STORAGE_KEY,
  DEFAULT_DRAWER_MIN_WIDTH,
  DRAG_DRAWER_MIN_WIDTH,
  clampDrawerWidth,
  getDefaultDrawerWidth,
} from './utils';

export function useDrawerLayout({
  openEventName,
  onOpenedChange,
  onThemeChange,
  textareaRef,
}: {
  openEventName?: string;
  onOpenedChange?: (opened: boolean) => void;
  onThemeChange?: (key: LingGoThemeKey) => void;
  textareaRef: React.RefObject<LingGoInlineQuoteInputHandle | null>;
}) {
  const [opened, setOpened] = useState(false);
  const [suppressDrawerTransition, setSuppressDrawerTransition] = useState(false);
  const [agentThemeKey, setAgentThemeKey] = useState<LingGoThemeKey>('mtai');
  const [agentFontSize, setAgentFontSize] = useState<LingGoFontSizeKey>('md');
  const theme = LINGGO_THEMES[agentThemeKey] ?? LINGGO_THEMES.mtai;
  const [drawerWidth, setDrawerWidth] = useState<number>(DEFAULT_DRAWER_MIN_WIDTH);
  const [isResizingDrawer, setIsResizingDrawer] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [selectionPopover, setSelectionPopover] = useState<{
    text: string;
    top: number;
    left: number;
  } | null>(null);

  const hasCustomWidthRef = useRef(false);
  const drawerWidthRef = useRef<number>(DEFAULT_DRAWER_MIN_WIDTH);
  const scrollViewportRef = useRef<HTMLDivElement | null>(null);
  const messageAreaRef = useRef<HTMLDivElement | null>(null);
  const selectionPopoverRef = useRef<HTMLDivElement | null>(null);
  const scrollBottomRef = useRef<HTMLDivElement | null>(null);
  const savedScrollTopRef = useRef<number | null>(null);
  const isNearBottomRef = useRef<boolean>(true);
  const prevOpenedRef = useRef<boolean>(false);
  const lastAutoScrolledConvIdRef = useRef<number | null>(null);
  const onRestoreOpenedSessionRef = useRef<() => void>(() => {});

  useEffect(() => {
    drawerWidthRef.current = drawerWidth;
  }, [drawerWidth]);

  const toggleSidebarOpen = useCallback(() => {
    setSidebarOpen((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(AGENT_SIDEBAR_OPEN_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const updateDrawerOpened = useCallback(
    (next: boolean) => {
      if (!next) {
        setSelectionPopover(null);
        const el = scrollViewportRef.current;
        if (el) {
          savedScrollTopRef.current = el.scrollTop;
          isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 48;
        }
      }
      setSuppressDrawerTransition(false);
      setOpened(next);
      onOpenedChange?.(next);
      try {
        window.sessionStorage.setItem(AGENT_DRAWER_OPEN_SESSION_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
    },
    [onOpenedChange]
  );

  useLayoutEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        if (window.sessionStorage.getItem(AGENT_DRAWER_OPEN_SESSION_KEY) === '1') {
          setSuppressDrawerTransition(true);
          onRestoreOpenedSessionRef.current();
          setOpened(true);
          onOpenedChange?.(true);
        }
        const savedSidebar = window.localStorage.getItem(AGENT_SIDEBAR_OPEN_STORAGE_KEY);
        if (savedSidebar === '0') {
          setSidebarOpen(false);
        }
        const saved = window.localStorage.getItem(AGENT_THEME_STORAGE_KEY);
        if (saved === 'mtai' || saved === 'blue' || saved === 'teal' || saved === 'gold') {
          setAgentThemeKey(saved);
        }
        const savedFont = window.localStorage.getItem(AGENT_FONT_SIZE_STORAGE_KEY);
        if (savedFont === 'sm' || savedFont === 'md' || savedFont === 'lg' || savedFont === 'xl') {
          setAgentFontSize(savedFont);
        }
        const savedWidth = Number(window.localStorage.getItem(AGENT_DRAWER_WIDTH_STORAGE_KEY));
        if (Number.isFinite(savedWidth) && savedWidth >= DRAG_DRAWER_MIN_WIDTH) {
          hasCustomWidthRef.current = true;
          setDrawerWidth(clampDrawerWidth(savedWidth));
        } else {
          setDrawerWidth(getDefaultDrawerWidth());
        }
      } catch {
        setDrawerWidth(getDefaultDrawerWidth());
      }
    });

    const onWindowResize = () => {
      if (!hasCustomWidthRef.current) {
        setDrawerWidth(getDefaultDrawerWidth());
      } else {
        setDrawerWidth((prev) => clampDrawerWidth(prev));
      }
    };
    window.addEventListener('resize', onWindowResize);
    return () => {
      cancelled = true;
      window.removeEventListener('resize', onWindowResize);
    };
  }, [onOpenedChange]);

  const handleResetDrawerWidth = useCallback(() => {
    hasCustomWidthRef.current = false;
    const defW = getDefaultDrawerWidth();
    setDrawerWidth(defW);
    try {
      window.localStorage.removeItem(AGENT_DRAWER_WIDTH_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const handleDrawerResizeStart = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      e.preventDefault();
      if (e.detail >= 2) {
        handleResetDrawerWidth();
        return;
      }
      const startX = e.clientX;
      let moved = false;
      const prevCursor = document.body.style.cursor;
      const prevUserSelect = document.body.style.userSelect;

      const onMouseMove = (moveEvt: MouseEvent) => {
        if (!moved) {
          if (Math.abs(moveEvt.clientX - startX) < 3) return;
          moved = true;
          setIsResizingDrawer(true);
          document.body.style.cursor = 'col-resize';
          document.body.style.userSelect = 'none';
        }
        const next = clampDrawerWidth(window.innerWidth - moveEvt.clientX);
        hasCustomWidthRef.current = true;
        setDrawerWidth(next);
      };

      const onMouseUp = () => {
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
        if (!moved) return;
        document.body.style.cursor = prevCursor;
        document.body.style.userSelect = prevUserSelect;
        setIsResizingDrawer(false);
        try {
          window.localStorage.setItem(
            AGENT_DRAWER_WIDTH_STORAGE_KEY,
            String(drawerWidthRef.current)
          );
        } catch {
          // ignore
        }
      };

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    },
    [handleResetDrawerWidth]
  );

  const handleChangeTheme = useCallback(
    (nextKey: LingGoThemeKey) => {
      setAgentThemeKey(nextKey);
      onThemeChange?.(nextKey);
      try {
        window.localStorage.setItem(AGENT_THEME_STORAGE_KEY, nextKey);
      } catch {
        // ignore
      }
    },
    [onThemeChange]
  );

  const handleChangeFontSize = useCallback((nextSize: LingGoFontSizeKey) => {
    setAgentFontSize(nextSize);
    try {
      window.localStorage.setItem(AGENT_FONT_SIZE_STORAGE_KEY, nextSize);
    } catch {
      // ignore
    }
  }, []);

  const syncTextSelection = useCallback(() => {
    if (typeof window === 'undefined') return;
    const container = messageAreaRef.current;
    if (!container) {
      setSelectionPopover(null);
      return;
    }
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      setSelectionPopover(null);
      return;
    }
    const anchorNode = sel.anchorNode;
    const focusNode = sel.focusNode;
    if (
      !anchorNode ||
      !focusNode ||
      !container.contains(anchorNode) ||
      !container.contains(focusNode)
    ) {
      setSelectionPopover(null);
      return;
    }
    const anchorEl =
      anchorNode.nodeType === Node.ELEMENT_NODE
        ? (anchorNode as Element)
        : anchorNode.parentElement;
    if (anchorEl?.closest('button, textarea, input')) {
      setSelectionPopover(null);
      return;
    }
    const raw = sel
      .toString()
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (raw.length < 2) {
      setSelectionPopover(null);
      return;
    }
    const capped = raw.length > 600 ? `${raw.slice(0, 600)}…` : raw;
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    const fallbackRect =
      rect.width === 0 && rect.height === 0 ? range.getClientRects()[0] : rect;
    if (!fallbackRect || (fallbackRect.width === 0 && fallbackRect.height === 0)) {
      setSelectionPopover(null);
      return;
    }
    const top = Math.max(12, fallbackRect.top - 38);
    const left = Math.min(
      window.innerWidth - 72,
      Math.max(72, fallbackRect.left + fallbackRect.width / 2)
    );
    setSelectionPopover({ text: capped, top, left });
  }, []);

  const handleApplyQuote = useCallback(() => {
    if (!selectionPopover) return;
    const selected = selectionPopover.text;
    setSelectionPopover(null);
    if (typeof window !== 'undefined') {
      window.getSelection()?.removeAllRanges();
    }
    window.setTimeout(() => {
      textareaRef.current?.insertQuote(selected);
    }, 0);
  }, [selectionPopover, textareaRef]);

  const clearSelectionPopover = useCallback(() => {
    setSelectionPopover(null);
  }, []);

  useEffect(() => {
    if (!opened) return;
    const handleSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.toString().trim()) {
        setSelectionPopover(null);
      }
    };
    const handleMouseDown = (e: MouseEvent) => {
      if (selectionPopoverRef.current?.contains(e.target as Node)) return;
      setSelectionPopover(null);
    };
    const handleScroll = () => {
      setSelectionPopover(null);
      const el = scrollViewportRef.current;
      if (!el) return;
      savedScrollTopRef.current = el.scrollTop;
      isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 48;
    };
    const viewport = scrollViewportRef.current;
    document.addEventListener('selectionchange', handleSelectionChange);
    document.addEventListener('mousedown', handleMouseDown);
    viewport?.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
      document.removeEventListener('mousedown', handleMouseDown);
      viewport?.removeEventListener('scroll', handleScroll);
    };
  }, [opened]);

  useEffect(() => {
    if (!openEventName) return;
    const handleOpenAgent = () => {
      updateDrawerOpened(true);
      window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 200);
    };
    window.addEventListener(openEventName, handleOpenAgent);
    return () => {
      window.removeEventListener(openEventName, handleOpenAgent);
    };
  }, [openEventName, updateDrawerOpened, textareaRef]);

  const jumpToBottom = useCallback(() => {
    const el = scrollViewportRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    } else {
      scrollBottomRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
    }
  }, []);

  const handleStreamingFrame = useCallback(() => {
    if (!isNearBottomRef.current) return;
    jumpToBottom();
    const el = scrollViewportRef.current;
    if (el) savedScrollTopRef.current = el.scrollTop;
  }, [jumpToBottom]);

  const showLeftSidebar = sidebarOpen && drawerWidth >= 520;

  return {
    opened,
    suppressDrawerTransition,
    agentThemeKey,
    agentFontSize,
    theme,
    drawerWidth,
    isResizingDrawer,
    showLeftSidebar,
    sidebarSearch,
    setSidebarSearch,
    selectionPopover: opened ? selectionPopover : null,
    clearSelectionPopover,
    scrollViewportRef,
    messageAreaRef,
    selectionPopoverRef,
    scrollBottomRef,
    savedScrollTopRef,
    isNearBottomRef,
    prevOpenedRef,
    lastAutoScrolledConvIdRef,
    onRestoreOpenedSessionRef,
    toggleSidebarOpen,
    updateDrawerOpened,
    handleResetDrawerWidth,
    handleDrawerResizeStart,
    handleChangeTheme,
    handleChangeFontSize,
    syncTextSelection,
    handleApplyQuote,
    jumpToBottom,
    handleStreamingFrame,
  };
}

export function useDrawerScrollSync({
  opened,
  activeConvId,
  showChatSkeleton,
  messagesLength,
  streaming,
  jumpToBottom,
  scrollViewportRef,
  savedScrollTopRef,
  isNearBottomRef,
  prevOpenedRef,
  lastAutoScrolledConvIdRef,
}: {
  opened: boolean;
  activeConvId: number | null;
  showChatSkeleton: boolean;
  messagesLength: number;
  streaming: boolean;
  jumpToBottom: () => void;
  scrollViewportRef: React.RefObject<HTMLDivElement | null>;
  savedScrollTopRef: React.MutableRefObject<number | null>;
  isNearBottomRef: React.MutableRefObject<boolean>;
  prevOpenedRef: React.MutableRefObject<boolean>;
  lastAutoScrolledConvIdRef: React.MutableRefObject<number | null>;
}) {
  useLayoutEffect(() => {
    const justOpened = opened && !prevOpenedRef.current;
    prevOpenedRef.current = opened;
    if (!opened || showChatSkeleton) return;

    const isSameLoadedConv =
      activeConvId !== null && lastAutoScrolledConvIdRef.current === activeConvId;

    if (justOpened && isSameLoadedConv && savedScrollTopRef.current !== null) {
      const targetScrollTop = savedScrollTopRef.current;
      const restore = () => {
        const el = scrollViewportRef.current;
        if (el) el.scrollTop = targetScrollTop;
      };
      restore();
      const rafId = window.requestAnimationFrame(restore);
      const timerId = window.setTimeout(restore, 200);
      return () => {
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(timerId);
      };
    }

    if (!isSameLoadedConv) {
      lastAutoScrolledConvIdRef.current = activeConvId;
      isNearBottomRef.current = true;
      jumpToBottom();
      const rafId = window.requestAnimationFrame(() => {
        jumpToBottom();
        const el = scrollViewportRef.current;
        if (el) savedScrollTopRef.current = el.scrollTop;
      });
      return () => window.cancelAnimationFrame(rafId);
    }

    if (isNearBottomRef.current) {
      jumpToBottom();
      const rafId = window.requestAnimationFrame(() => {
        jumpToBottom();
        const el = scrollViewportRef.current;
        if (el) savedScrollTopRef.current = el.scrollTop;
      });
      return () => window.cancelAnimationFrame(rafId);
    }
  }, [
    opened,
    activeConvId,
    showChatSkeleton,
    messagesLength,
    streaming,
    jumpToBottom,
    scrollViewportRef,
    savedScrollTopRef,
    isNearBottomRef,
    prevOpenedRef,
    lastAutoScrolledConvIdRef,
  ]);
}
