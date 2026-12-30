import { Tabs, type TabsProps } from '@mantine/core';
import type { ReactNode } from 'react';
import { translateControls, useControlsT } from './i18n-bridge';

export interface LangItem {
  code: string;
  label: string;
}

export const DEFAULT_MULTI_LANG_LIST: LangItem[] = [
  { code: 'CN', label: '简体中文' },
  { code: 'TW', label: '繁体中文' },
  { code: 'EN', label: '英文' },
  { code: 'JP', label: '日文' },
  { code: 'KR', label: '韩文' },
];

export type MultiLangValue = Record<string, string>;

export function validateMultiLangValues(
  values: MultiLangValue,
  langs: LangItem[] = DEFAULT_MULTI_LANG_LIST,
  fieldLabel?: string,
): string | null {
  const isDefault = langs === DEFAULT_MULTI_LANG_LIST;
  for (const lang of langs) {
    if (!values[lang.code]?.trim()) {
      const resolvedLabel = isDefault ? translateControls(`multiLang.${lang.code}`, lang.label) : lang.label;
      return fieldLabel
        ? translateControls('multiLang.requiredWithField', '{lang} - {field} 不能为空', {
            lang: resolvedLabel,
            field: fieldLabel,
          })
        : translateControls('multiLang.required', '{lang}内容不能为空', {
            lang: resolvedLabel,
          });
    }
  }
  return null;
}

export interface MultiLangTabsProps extends Omit<TabsProps, 'children' | 'value' | 'onChange'> {
  value: MultiLangValue;
  onChange: (next: MultiLangValue) => void;
  langs?: LangItem[];
  renderField: (lang: LangItem, fieldValue: string, onFieldChange: (nextVal: string) => void) => ReactNode;
}

export function MultiLangTabs({
  value,
  onChange,
  langs = DEFAULT_MULTI_LANG_LIST,
  renderField,
  ...rest
}: MultiLangTabsProps) {
  const { t } = useControlsT();
  const resolvedLangs =
    langs === DEFAULT_MULTI_LANG_LIST
      ? langs.map((lang) => ({ ...lang, label: t(`multiLang.${lang.code}`, lang.label) }))
      : langs;

  return (
    <Tabs defaultValue={resolvedLangs[0]?.code ?? 'CN'} variant="default" {...rest}>
      <Tabs.List>
        {resolvedLangs.map((lang) => {
          const filled = Boolean(value[lang.code]?.trim());
          return (
            <Tabs.Tab key={lang.code} value={lang.code}>
              <span className="flex items-center gap-1.5 text-xs">
                <span>{lang.label}</span>
                {filled && <span className="h-1.5 w-1.5 rounded-full bg-[var(--cyberdots-mtai-filled-bg)]" />}
              </span>
            </Tabs.Tab>
          );
        })}
      </Tabs.List>
      {resolvedLangs.map((lang) => (
        <Tabs.Panel key={lang.code} value={lang.code} pt="xs">
          {renderField(lang, value[lang.code] ?? '', (nextVal) =>
            onChange({ ...value, [lang.code]: nextVal }),
          )}
        </Tabs.Panel>
      ))}
    </Tabs>
  );
}
