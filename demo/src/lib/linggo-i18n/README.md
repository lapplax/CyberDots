# addon-i18n（可插拔 5 语种国际化插件）

对齐 5 语种规范（`zh_CN` / `zh_HK` / `en_US` / `ja_JP` / `ko_KR`），零 `@mantine/*` 依赖，通过轻量全局桥接协议 `globalThis.__LINGGO_I18N__` 驱动全部 CyberDots UI 组件与灵构（LingGo）AI 助手抽屉。

## 安装

```bash
node scripts/cyberdots.mjs add addon-i18n --target <目标项目>
```

依赖：`lucide-react`（无 UI 框架依赖）。

## 快速接入

```tsx
import { LingGoLocaleProvider, LingGoLocaleSwitcher } from '@/lib/linggo-i18n';

export function AppRoot({ children }: { children: React.ReactNode }) {
  return (
    <LingGoLocaleProvider>
      <header>
        <LingGoLocaleSwitcher />
      </header>
      {children}
    </LingGoLocaleProvider>
  );
}
```

## 特性

- **不装插件零影响**：`ui/*`、`src/components/linggo/*` 与 `addons/live-viewport/*` 仅读取 `globalThis.__LINGGO_I18N__`，未挂载 `LingGoLocaleProvider` 时默认显示简体中文。
- **5 语种完整覆盖**：内置 `ui`、`controls`、`viewport`、`drawer` 四大命名空间词典，并支持通过 `<LingGoLocaleProvider messages={...}>` 合并业务词典。
- **持久化对齐**：同时写入 `cyberdots_locale` Cookie、`localStorage` 与 `<html lang data-cyberdots-locale>`，并派发 `linggo:locale-change` 事件。
- **品牌名规则**：`getBrandName(locale)` 返回 `灵构`（`zh_CN`）、`靈構`（`zh_HK`）、`LingGO`（`en_US` / `ja_JP` / `ko_KR`）。
