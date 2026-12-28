'use client';

import type React from 'react';
import { useRef } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Film,
  Plus,
  Send,
  Square,
  X,
} from 'lucide-react';
import {
  LgButton as Button,
  LgIconButton as ActionIcon,
} from '../LingGoPrimitives';
import LingGoDotPerimeterOverlay from '../LingGoDotPerimeterOverlay';
import LingGoInlineQuoteInput, {
  type LingGoInlineQuoteInputHandle,
} from '../LingGoInlineQuoteInput';
import { useLingGoUiT } from '../i18n-bridge';
import type { AgentAttachment } from '../types';
import {
  isDocumentAttachment,
  isSpreadsheetFilename,
  isVideoAttachment,
  type LingGoThemeConfig,
  type PreviewMediaItem,
} from './utils';

export function DrawerComposer({
  textareaRef,
  attachments,
  onRemoveAttachment,
  onPreviewMedia,
  onPreviewDoc,
  supportedFileAccept,
  onUploadFile,
  selectionPill,
  isConfigured,
  streaming,
  stopping,
  uploadingImage,
  inputPlaceholder,
  inputValue,
  onInputChange,
  onSend,
  onStopStreaming,
  toolbarLeftExtra,
  theme,
}: {
  textareaRef: React.RefObject<LingGoInlineQuoteInputHandle | null>;
  attachments: AgentAttachment[];
  onRemoveAttachment: (index: number) => void;
  onPreviewMedia: (media: PreviewMediaItem) => void;
  onPreviewDoc: (att: AgentAttachment) => void;
  supportedFileAccept: string;
  onUploadFile: (file: File) => void;
  selectionPill?: { label: string; onClear: () => void } | null;
  isConfigured: boolean;
  streaming: boolean;
  stopping: boolean;
  uploadingImage: boolean;
  inputPlaceholder?: string;
  inputValue: string;
  onInputChange: (val: string) => void;
  onSend: () => void;
  onStopStreaming: () => void;
  toolbarLeftExtra?: React.ReactNode;
  theme: LingGoThemeConfig;
}) {
  const { t } = useLingGoUiT();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="mt-2 border-t border-neutral-200 pt-2.5 dark:border-[#2a2a28]">
      {attachments.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {attachments.map((att, idx) => (
            <div
              key={`${att.url || att.filename}-${idx}`}
              className="relative flex items-center gap-1.5 rounded-lg border border-[#e6dfd0] bg-[#fcfbf7] p-1.5 pr-6 text-[11px] dark:border-[#323642] dark:bg-[#1f2128]"
            >
              {att.kind === 'font' ? (
                <>
                  <FileText className="h-4 w-4 shrink-0" />
                  <span className="max-w-[160px] truncate" title={att.filename}>
                    {att.filename}
                  </span>
                </>
              ) : isDocumentAttachment(att) ? (
                <button
                  type="button"
                  onClick={() => onPreviewDoc(att)}
                  className="flex cursor-pointer items-center gap-1.5 text-left hover:opacity-85"
                >
                  {isSpreadsheetFilename(att.filename) ? (
                    <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <FileText className="h-4 w-4 shrink-0 text-amber-600 dark:text-[#ffd31a]" />
                  )}
                  <div className="max-w-[160px]">
                    <div className="truncate font-medium">{att.filename}</div>
                    {att.summary && (
                      <div className="truncate text-[10px] text-neutral-500 dark:text-neutral-400">
                        {att.summary}
                      </div>
                    )}
                  </div>
                </button>
              ) : isVideoAttachment(att) ? (
                <button
                  type="button"
                  onClick={() =>
                    att.url &&
                    onPreviewMedia({
                      url: att.url,
                      filename: att.filename,
                      isVideo: true,
                    })
                  }
                  className="flex cursor-pointer items-center gap-1.5 text-left hover:opacity-85"
                >
                  <Film className="h-4 w-4 shrink-0 text-amber-600 dark:text-[#ffd31a]" />
                  <span className="max-w-[140px] truncate">{att.filename}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    att.url &&
                    onPreviewMedia({ url: att.url, filename: att.filename })
                  }
                  className="flex cursor-pointer items-center gap-1.5 text-left hover:opacity-85"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={att.url}
                    alt={att.filename}
                    className="h-8 w-8 rounded object-cover"
                  />
                  <span className="max-w-[120px] truncate">{att.filename}</span>
                </button>
              )}
              <button
                type="button"
                aria-label={t('drawer.removeAttachment', '移除附件')}
                onClick={() => onRemoveAttachment(idx)}
                className="absolute right-1 top-1 rounded p-0.5 text-neutral-400 hover:text-neutral-700"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={supportedFileAccept}
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          for (const f of files) {
            onUploadFile(f);
          }
        }}
      />

      {selectionPill && (
        <div className={theme.selectionPillClass}>
          <span className="truncate">
            {t('drawer.currentSelection', '当前选中：')}
            <span className="font-semibold">{selectionPill.label}</span>
          </span>
          <button
            type="button"
            aria-label={t('drawer.clearSelection', '取消关联当前选中')}
            onClick={selectionPill.onClear}
            className="shrink-0 cursor-pointer rounded p-0.5 opacity-70 hover:opacity-100"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      <LingGoInlineQuoteInput
        ref={textareaRef}
        isStreaming={streaming}
        placeholder={
          isConfigured
            ? inputPlaceholder ||
              t(
                'drawer.inputPlaceholder',
                '输入指令（Enter 发送，Shift+Enter 换行，支持粘贴截图或上传 Excel / Word / PDF / Markdown）...'
              )
            : t('drawer.inputUnconfigured', '请先点击左下角「设置」填写 AI 参数')
        }
        value={inputValue}
        onChange={onInputChange}
        disabled={!isConfigured || streaming}
        onPasteImages={(files) => {
          for (const imgFile of files) {
            onUploadFile(imgFile);
          }
        }}
        onSubmit={onSend}
      />

      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ActionIcon
            title={t('drawer.uploadFile', '上传文件')}
            size="md"
            variant="default"
            loading={uploadingImage}
            disabled={!isConfigured || streaming}
            onClick={() => fileInputRef.current?.click()}
            aria-label={t('drawer.uploadFile', '上传文件')}
          >
            <Plus className="h-4 w-4" />
          </ActionIcon>
          {toolbarLeftExtra}
        </div>

        {streaming ? (
          <span key="linggo-stop-btn" className="relative inline-flex">
            <Button
              size="xs"
              color="red"
              variant="light"
              loading={stopping}
              leftSection={<Square className="h-3.5 w-3.5" />}
              onClick={onStopStreaming}
            >
              {stopping ? t('drawer.stopping', '正在停止') : t('drawer.stop', '停止生成')}
            </Button>
            {!stopping && (
              <LingGoDotPerimeterOverlay radius={6} active tone="red" />
            )}
          </span>
        ) : (
          <span key="linggo-send-btn" className="relative inline-flex">
            <Button
              size="xs"
              color={theme.mantineColor}
              disabled={!isConfigured || !inputValue.trim()}
              leftSection={<Send className="h-3.5 w-3.5" />}
              onClick={onSend}
            >
              {t('drawer.send', '发送')}
            </Button>
          </span>
        )}
      </div>
    </div>
  );
}
