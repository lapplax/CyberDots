'use client';

import type React from 'react';
import { Quote } from 'lucide-react';
import { LgBadge as Badge, LgModal } from '../LingGoPrimitives';
import { useLingGoUiT } from '../i18n-bridge';
import type { AgentAttachment } from '../types';
import type { PreviewMediaItem } from './utils';

export function MediaPreviewModals({
  opened,
  selectionPopover,
  selectionPopoverRef,
  onApplyQuote,
  previewMedia,
  onCloseMedia,
  renderMediaPreview,
  previewDoc,
  onCloseDoc,
}: {
  opened: boolean;
  selectionPopover: { text: string; top: number; left: number } | null;
  selectionPopoverRef: React.RefObject<HTMLDivElement | null>;
  onApplyQuote: () => void;
  previewMedia: PreviewMediaItem | null;
  onCloseMedia: () => void;
  renderMediaPreview?: (
    media: PreviewMediaItem | null,
    onClose: () => void
  ) => React.ReactNode;
  previewDoc: AgentAttachment | null;
  onCloseDoc: () => void;
}) {
  const { t } = useLingGoUiT();

  return (
    <>
      {opened && selectionPopover && (
        <div
          ref={selectionPopoverRef}
          style={{ top: selectionPopover.top, left: selectionPopover.left }}
          className="fixed z-[600] -translate-x-1/2"
        >
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onApplyQuote}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-neutral-300/90 bg-white px-2.5 py-1 text-[11.5px] font-medium text-neutral-900 shadow-[0_6px_20px_rgba(0,0,0,0.16)] transition hover:bg-neutral-50 dark:border-[#3a3a36] dark:bg-[#1f1f1d] dark:text-neutral-100 dark:shadow-[0_6px_20px_rgba(0,0,0,0.5)] dark:hover:bg-[#2a2a27]"
          >
            <Quote className="h-3 w-3" />
            <span>{t('drawer.quoteReply', '引用提问')}</span>
          </button>
        </div>
      )}

      {renderMediaPreview ? (
        renderMediaPreview(previewMedia, onCloseMedia)
      ) : (
        <LgModal
          opened={Boolean(previewMedia)}
          onClose={onCloseMedia}
          maxWidth={960}
          zIndex={400}
          title={previewMedia?.filename || t('drawer.mediaPreview', '媒体预览')}
        >
          {previewMedia &&
            (previewMedia.isVideo ? (
              <video src={previewMedia.url} controls className="max-h-[75vh] w-full rounded-lg" />
            ) : (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={previewMedia.url}
                alt={previewMedia.filename}
                className="mx-auto max-h-[75vh] w-auto rounded-lg object-contain"
              />
            ))}
        </LgModal>
      )}

      <LgModal
        opened={Boolean(previewDoc)}
        onClose={onCloseDoc}
        maxWidth={960}
        zIndex={400}
        title={
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">
              {previewDoc?.filename || t('drawer.docPreview', '文档内容预览')}
            </span>
            {previewDoc?.summary && (
              <Badge size="xs" color="yellow" variant="light">
                {previewDoc.summary}
              </Badge>
            )}
            {previewDoc?.truncated && (
              <Badge size="xs" color="orange" variant="light">
                {t('drawer.truncatedBadge', '已截断')}
              </Badge>
            )}
          </div>
        }
      >
        {previewDoc && (
          <pre className="cyberdots-thin-scroll max-h-[70vh] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[#ece6d8] bg-[#fcfbf7] p-3 font-mono text-xs leading-relaxed text-neutral-800 dark:border-[#2e323d] dark:bg-[#141519] dark:text-neutral-200">
            {previewDoc.extractedText || t('drawer.noExtractedText', '（无提取文本）')}
          </pre>
        )}
      </LgModal>
    </>
  );
}
