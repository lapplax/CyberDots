import type { getLandingCopy } from '@/lib/landing-copy';
import type { getShowcaseCopy } from '@/lib/showcase-copy';

export type LandingCopy = ReturnType<typeof getLandingCopy>;
export type ShowcaseCopy = ReturnType<typeof getShowcaseCopy>;

export interface DemoNote {
  id: number;
  title: string;
  content: string;
  createdAt: string;
}

export interface DemoToolInfo {
  name: string;
  title: string;
  risk: 'read' | 'write' | 'destructive';
  description: string;
}

export interface DemoStatusResponse {
  ok: boolean;
  storage: string;
  conversationCount: number;
  notes: DemoNote[];
  tools: DemoToolInfo[];
}

export const OPEN_LINGGO_EVENT = 'linggo-showcase:open';
export const GITHUB_REPO_URL = 'https://github.com/lapplax/CyberDots';

export function CyberDotGitHubIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      style={{ display: 'block', flexShrink: 0 }}
    >
      {/* 双耳与头顶 5 点 */}
      <circle cx="6.6" cy="4.2" r="1.05" />
      <circle cx="9.3" cy="5.7" r="0.98" />
      <circle cx="12.0" cy="5.7" r="0.98" />
      <circle cx="14.7" cy="5.7" r="0.98" />
      <circle cx="17.4" cy="4.2" r="1.05" />
      {/* 左侧头部轮廓 4 点 */}
      <circle cx="5.0" cy="7.2" r="1.02" />
      <circle cx="4.3" cy="10.3" r="1.05" />
      <circle cx="5.5" cy="13.3" r="1.02" />
      <circle cx="8.4" cy="14.9" r="1.0" />
      {/* 右侧头部轮廓 4 点 */}
      <circle cx="19.0" cy="7.2" r="1.02" />
      <circle cx="19.7" cy="10.3" r="1.05" />
      <circle cx="18.5" cy="13.3" r="1.02" />
      <circle cx="15.6" cy="14.9" r="1.0" />
      {/* 躯干两侧 4 点 */}
      <circle cx="8.8" cy="17.6" r="1.0" />
      <circle cx="8.8" cy="20.2" r="0.98" />
      <circle cx="15.2" cy="17.6" r="1.0" />
      <circle cx="15.2" cy="20.2" r="0.98" />
      {/* 左侧弧尾 2 点 */}
      <circle cx="6.1" cy="17.8" r="0.96" />
      <circle cx="3.9" cy="16.1" r="0.92" />
    </svg>
  );
}

export const CODE_SNIPPETS = {
  theme: `/* 任意框架只需引入框架无关令牌层，并同步 html 属性 */
import '@/app/tokens.css';

// 切换亮 / 暗模式
document.documentElement.setAttribute('data-cyberdots-scheme', 'dark');

// 切换黑灰 / 极简蓝主题
document.documentElement.setAttribute('data-cyberdots-theme', 'blue');`,

  brandDotLogo: `import CyberDotsMark from '@/components/common/CyberDotsMark';
import BrandDotLogo from '@/components/common/BrandDotLogo';

export function BrandHeader() {
  return (
    <div className="flex items-center gap-4">
      <CyberDotsMark className="h-9 w-9" />
      <BrandDotLogo className="h-10 w-10" />
      <BrandDotLogo className="h-10 w-10" accent="gold" />
      <BrandDotLogo className="h-10 w-10" framed={false} />
    </div>
  );
}`,

  dotButton: `import AdminDotButton from '@/components/admin/AdminDotButton';

export function Example() {
  return (
    <div className="flex flex-wrap gap-2">
      <AdminDotButton direction="right">进入管理</AdminDotButton>
      <AdminDotButton direction="right" tone="fresh">开始搭建</AdminDotButton>
      <AdminDotButton direction="right" tone="archived">只读工作台</AdminDotButton>
      <AdminDotButton direction="left">返回列表</AdminDotButton>
    </div>
  );
}`,

  statusCards: `<div className="grid gap-4 md:grid-cols-3">
  {/* 标准运行态 + 斜向玻璃扫光 */}
  <Card withBorder radius="md" p="lg" className="demo-hub-card cyberdots-card-sheen">
    <Group justify="space-between" mb={6}>
      <Text fw={600}>已初始化应用</Text>
      <Badge color="teal" variant="light">运行中</Badge>
    </Group>
    <AdminDotButton direction="right">进入管理</AdminDotButton>
  </Card>

  {/* 待初始化琥珀高亮态 + 暖琥珀斜向扫光 */}
  <Card withBorder radius="md" p="lg" className="demo-hub-card cyberdots-hub-card-fresh cyberdots-card-sheen">
    <Group justify="space-between" mb={6}>
      <Text fw={600}>待初始化应用</Text>
      <Badge color="yellow" variant="light">待初始化</Badge>
    </Group>
    <AdminDotButton direction="right" tone="fresh">开始搭建</AdminDotButton>
  </Card>

  {/* 已归档只读态：全虚线 + 下沉斜纹 + 锁徽章 */}
  <Card withBorder radius="md" p="lg" className="demo-hub-card cyberdots-hub-card-archived cyberdots-card-sheen">
    <Group justify="space-between" mb={6}>
      <Text fw={600} c="dimmed">已归档应用</Text>
      <Badge color="gray" variant="outline" leftSection={<Lock size={11} />}>只读</Badge>
    </Group>
    <AdminDotButton direction="right" tone="archived">进入只读工作台</AdminDotButton>
  </Card>
</div>`,

  statusCardsPerimeter: `{/* 平时显示原边框，hover 时自动隐藏原实线边框，只保留点阵围边流光 */}
<Card
  withBorder
  radius="md"
  p="lg"
  className="demo-hub-card"
  style={{ position: 'relative', overflow: 'visible' }}
>
  <LingGoDotPerimeterOverlay radius={8} hoverOnly />
  <Group justify="space-between" mb={6}>
    <Text fw={600}>已初始化应用</Text>
    <Badge color="teal" variant="light">运行中</Badge>
  </Group>
  <AdminDotButton direction="right">进入管理</AdminDotButton>
</Card>`,

  dotWipe: `import { triggerDotWipe } from '@/components/common/DotWipeOverlay';

// 在路由跳转或主题切换时触发全屏六边形点阵扫屏
triggerDotWipe();`,

  coreMount: `import LingGoDrawer from '@/components/linggo/LingGoDrawer';

// 零 Mantine 依赖，可直接挂载在 shadcn / Next.js / Vite 任意 React 宿主中
<LingGoDrawer
  apiBasePath="/api/linggo"
  scopeId={1}
  scopeName="我的业务后台"
  openEventName="linggo-showcase:open"
/>`,

  charts: `import {
  CyberDotsChartCard,
  CyberDotsBarChart,
  CyberDotsHorizontalBarChart,
  CyberDotsStackedBarChart,
} from '@/components/cyberdots-charts';

<CyberDotsChartCard code="METRICS // 01" led="on" title="请求脉冲分布">
  <CyberDotsBarChart
    data={hourlyData}
    showAverageLine
    rangeSelectable
    gridLines={3}
    showYAxis
    thresholdTone={{ above: 750, tone: 'success' }}
  />
</CyberDotsChartCard>`,
};
