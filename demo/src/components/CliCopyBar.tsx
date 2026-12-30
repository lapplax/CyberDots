'use client';

import { useEffect, useState } from 'react';
import { Badge, Box, Button, Group, Text, Tooltip } from '@mantine/core';
import { Check, Copy, Sparkles } from 'lucide-react';
import { useLingGoLocale } from '@/lib/linggo-i18n';

export interface CliCopyBarProps {
  prompt?: string;
  command?: string;
  label?: string;
  compact?: boolean;
}

const UI_COPY = {
  zh_CN: {
    defaultLabel: '发给 AI',
    copiedTip: '已复制提示词',
    copyTip: '复制发给 AI 的提示词',
    copiedAria: '已复制提示词',
    copyAria: '复制提示词',
    copied: '已复制',
    copyCompact: '复制',
    copyFull: '复制提示词',
  },
  zh_HK: {
    defaultLabel: '傳給 AI',
    copiedTip: '已複製提示詞',
    copyTip: '複製傳給 AI 的提示詞',
    copiedAria: '已複製提示詞',
    copyAria: '複製提示詞',
    copied: '已複製',
    copyCompact: '複製',
    copyFull: '複製提示詞',
  },
  en_US: {
    defaultLabel: 'Send to AI',
    copiedTip: 'Prompt copied',
    copyTip: 'Copy prompt for your AI agent',
    copiedAria: 'Prompt copied',
    copyAria: 'Copy prompt',
    copied: 'Copied',
    copyCompact: 'Copy',
    copyFull: 'Copy Prompt',
  },
  ja_JP: {
    defaultLabel: 'AI へ送信',
    copiedTip: 'プロンプトをコピーしました',
    copyTip: 'AI に送るプロンプトをコピー',
    copiedAria: 'プロンプトをコピーしました',
    copyAria: 'プロンプトをコピー',
    copied: 'コピー済み',
    copyCompact: 'コピー',
    copyFull: 'プロンプトをコピー',
  },
  ko_KR: {
    defaultLabel: 'AI에게 전달',
    copiedTip: '프롬프트 복사됨',
    copyTip: 'AI에게 보낼 프롬프트 복사',
    copiedAria: '프롬프트 복사됨',
    copyAria: '프롬프트 복사',
    copied: '복사됨',
    copyCompact: '복사',
    copyFull: '프롬프트 복사',
  },
} as const;

export default function CliCopyBar({
  prompt,
  command,
  label,
  compact = false,
}: CliCopyBarProps) {
  const { locale } = useLingGoLocale();
  const c = UI_COPY[locale] ?? UI_COPY.zh_CN;
  const resolvedLabel = label ?? c.defaultLabel;
  const [copied, setCopied] = useState(false);
  const textToCopy = prompt ?? command ?? '';

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(t);
  }, [copied]);

  const handleCopy = async () => {
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
    } catch {
      const el = document.createElement('textarea');
      el.value = textToCopy;
      el.setAttribute('readonly', '');
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
    }
  };

  return (
    <Box
      className="demo-cli-bar"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: compact ? 6 : 8,
        padding: compact ? '10px 12px' : '12px 16px',
        borderRadius: 10,
        border: '1px solid var(--cyberdots-border, rgba(23, 23, 22, 0.12))',
        background: 'var(--cyberdots-surface-subtle, rgba(23, 23, 22, 0.03))',
        minWidth: 0,
        maxWidth: '100%',
      }}
    >
      <Group justify="space-between" align="center" gap={8} wrap="nowrap">
        <Group gap={compact ? 6 : 8} align="center" wrap="nowrap" style={{ minWidth: 0 }}>
          <Sparkles
            size={compact ? 13 : 14}
            style={{
              flexShrink: 0,
              color: 'var(--cyberdots-mtai-primary-bg, #2563eb)',
            }}
          />
          {resolvedLabel && (
            <Badge size="xs" variant="light" color="blue" style={{ flexShrink: 0 }}>
              {resolvedLabel}
            </Badge>
          )}
        </Group>

        <Tooltip label={copied ? c.copiedTip : c.copyTip} position="left">
          <Button
            size="compact-xs"
            variant={copied ? 'light' : compact ? 'subtle' : 'default'}
            color={copied ? 'teal' : compact ? 'gray' : undefined}
            leftSection={copied ? <Check size={12} /> : <Copy size={12} />}
            aria-label={copied ? c.copiedAria : c.copyAria}
            onClick={() => void handleCopy()}
            style={{ flexShrink: 0 }}
          >
            {copied ? c.copied : compact ? c.copyCompact : c.copyFull}
          </Button>
        </Tooltip>
      </Group>

      <Text
        style={{
          fontSize: compact ? 12.5 : 14,
          lineHeight: 1.6,
          color: 'var(--cyberdots-text, #171716)',
          textWrap: 'pretty',
          overflowWrap: 'break-word',
          minWidth: 0,
          width: '100%',
        }}
      >
        {textToCopy}
      </Text>
    </Box>
  );
}
