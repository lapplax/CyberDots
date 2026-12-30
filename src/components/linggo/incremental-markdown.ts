import {
  splitMarkdownBlocks,
  splitMarkdownBlocksWithSpans,
} from './markdown-blocks';
import { extractQuickActions } from './quick-actions';

const MAYBE_SPECIAL_RE = /(?:^|\n)[ \t]*(?:(?:```|~~~)[ \t]*)?actions\b|dsml/i;

/**
 * 流式 Markdown 增量切块器：
 * - 常规情况下只对未闭合尾部 `normalized.slice(tailStartOffset)` 做切块，已稳定前置块永久固化，
 *   将每帧 O(N) 全量扫描降至 O(1) 尾部解析；
 * - 若尾部出现 `actions` 围栏 / `actions` 头 / `DSML` 残留标记，仅对当前尾部调用 `extractQuickActions`，
 *   并暂不推进提交游标，保证跨块或未闭合 `actions` 的剥离结果与全量解析 100% 等价。
 */
export class IncrementalStreamingMarkdown {
  private normalized = '';
  private pendingCR = false;
  private committedBlocks: string[] = [];
  private tailStartOffset = 0;
  private tailBlocks: string[] = [];
  private snapshotBlocks: ReadonlyArray<string> = [];

  append(delta: string): void {
    if (!delta) return;

    let chunk = '';
    if (this.pendingCR) {
      this.pendingCR = false;
      if (delta.charCodeAt(0) === 10) {
        chunk += '\n';
        delta = delta.slice(1);
      } else {
        chunk += '\r';
      }
    }

    if (delta.length > 0 && delta.charCodeAt(delta.length - 1) === 13) {
      this.pendingCR = true;
      delta = delta.slice(0, -1);
    }

    if (delta.length > 0) {
      chunk += delta.indexOf('\r\n') !== -1 ? delta.replace(/\r\n/g, '\n') : delta;
    }

    if (chunk) {
      this.normalized += chunk;
    }

    const tail = this.pendingCR
      ? `${this.normalized.slice(this.tailStartOffset)}\r`
      : this.normalized.slice(this.tailStartOffset);

    if (MAYBE_SPECIAL_RE.test(tail)) {
      const qa = extractQuickActions(tail);
      this.tailBlocks = qa.displayContent ? splitMarkdownBlocks(qa.displayContent) : [];
    } else {
      const trimmedTail = tail.trimEnd();
      const spans = splitMarkdownBlocksWithSpans(trimmedTail);
      if (spans.length >= 2) {
        const tailClosedByNewline =
          tail.indexOf('\n', spans[spans.length - 1].endOffset) !== -1;
        const commitCount = tailClosedByNewline ? spans.length - 1 : Math.max(0, spans.length - 2);
        for (let i = 0; i < commitCount; i++) {
          this.committedBlocks.push(spans[i].text);
        }
        if (commitCount > 0) {
          this.tailStartOffset += spans[commitCount].startOffset;
          this.tailBlocks = spans.slice(commitCount).map((s) => s.text);
        } else {
          this.tailBlocks = spans.map((s) => s.text);
        }
      } else {
        this.tailBlocks = spans.map((s) => s.text);
      }
    }

    this.snapshotBlocks =
      this.committedBlocks.length === 0
        ? this.tailBlocks
        : [...this.committedBlocks, ...this.tailBlocks];
  }

  getBlocks(): ReadonlyArray<string> {
    return this.snapshotBlocks;
  }

  reset(): void {
    this.normalized = '';
    this.pendingCR = false;
    this.committedBlocks = [];
    this.tailStartOffset = 0;
    this.tailBlocks = [];
    this.snapshotBlocks = [];
  }
}
