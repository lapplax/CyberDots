export type DotSkeletonVariant =
  | 'default'
  | 'table'
  | 'canvas'
  | 'canvas-global'
  | 'form'
  | 'hub';

export type AdminSkeletonPreset =
  | 'default'
  | 'hub'
  | 'lottery'
  | 'prereg'
  | 'logs'
  | 'mcp'
  | 'canvas'
  | 'canvas-global'
  | 'canvas-settings'
  | 'overview'
  | 'news'
  | 'games'
  | 'jobs'
  | 'milestones'
  | 'media'
  | 'home'
  | 'about'
  | 'header'
  | 'footer'
  | 'content';

export interface SkeletonPresetConfig {
  variant: DotSkeletonVariant;
  title?: string;
  subtitle?: string;
  tabs?: string[];
  kpis?: string[];
  columns?: string[];
  badgeCols?: number[];
  formCards?: { title: string; fields: string[] }[];
}

export const PRESET_CONFIGS: Record<AdminSkeletonPreset, SkeletonPresetConfig> = {
  default: {
    variant: 'table',
    columns: ['名称', '类型', '状态', '更新时间', '操作'],
    badgeCols: [1, 2],
  },
  hub: {
    variant: 'hub',
    title: 'CyberDots 应用中心',
    subtitle: '选择官网、画布活动页或 S 级独立站进入独立管理工作台',
  },
  lottery: {
    variant: 'table',
    title: '抽奖奖池与 CDKey 码池',
    subtitle:
      '配置活动奖品权重与原子库存、批量导入 CDKey 兑换码、脱敏核验中奖流水及审计导出实物收件表',
    tabs: ['奖池与权重库存', 'CDKey 码池导入', '中奖流水与收件表'],
    columns: ['奖池 (poolKey)', '奖品名称', '类型', '权重 / 占比', '库存', '状态', '操作'],
    badgeCols: [2, 5],
  },
  prereg: {
    variant: 'table',
    title: '预约与计数管理',
    subtitle: '查看预约基数与里程碑进度、脱敏核验预约名单及审计导出 CSV',
    kpis: ['真实预约总数', '展示预约基数', '今日新增预约', '里程碑进度'],
    tabs: ['预约名单', '里程碑配置', '导出记录'],
    columns: ['ID', '玩家（脱敏）', '区号 / 地区', '渠道来源', '预约时间'],
    badgeCols: [3],
  },
  logs: {
    variant: 'table',
    title: '操作记录与审计日志',
    subtitle: '追踪后台手动配置、AI 助手与 MCP 协作的所有变更轨迹与预览状态',
    tabs: ['后台手动', 'AI 助手', 'MCP 协作', '全部记录'],
    columns: ['时间', '来源', '操作人', '模块 / 动作', '变更摘要'],
    badgeCols: [1],
  },
  mcp: {
    variant: 'table',
    title: 'AI 协作 (MCP)',
    subtitle: '管理 MCP 接入令牌、工具能力目录与外部 Agent 协作配置',
    kpis: ['服务状态', '可用工具数', '当前站点模式', '审计记录'],
    columns: ['工具名称', '所属分组', '权限级别', '说明'],
  },
  canvas: {
    variant: 'canvas',
    title: '画布编辑器',
  },
  'canvas-global': {
    variant: 'canvas-global',
    title: '画布编辑器',
  },
  'canvas-settings': {
    variant: 'form',
    title: 'SEO 与埋点配置',
    subtitle: '配置活动页标题、TDK 描述、社交分享卡片与统计埋点脚本',
    formCards: [
      { title: '基础 SEO 元信息', fields: ['页面标题 (Title)', '页面描述 (Description)', '关键词 / Canonical'] },
      { title: '分享卡片与统计埋点', fields: ['社交分享图 (OG Image)', 'GA / GTM / Pixel ID', '自定义头部脚本'] },
    ],
  },
  overview: {
    variant: 'table',
    title: '控制台概览',
    subtitle: '当前站点内容健康度、待发布草稿与最近运营变更总览',
    kpis: ['已配置模块', '待发布草稿', '最新动态', '游戏产品'],
    columns: ['模块', '当前状态', '最近更新', '操作'],
    badgeCols: [1],
  },
  news: {
    variant: 'table',
    title: '最新动态管理',
    subtitle: '管理官网新闻公告、多语言正文、封面图与发布状态',
    tabs: ['全部动态', '已发布', '草稿'],
    columns: ['标题', '分类', '语言', '发布日期', '状态', '操作'],
    badgeCols: [4],
  },
  games: {
    variant: 'table',
    title: '游戏产品管理',
    subtitle: '维护游戏矩阵、宣传素材、平台下载链接与展示排序',
    columns: ['游戏名称', '标签 / 类型', '排序', '状态', '操作'],
    badgeCols: [1, 3],
  },
  jobs: {
    variant: 'table',
    title: '加入我们 · 职位管理',
    subtitle: '管理招聘岗位分类、工作地点、岗位职责与投递配置',
    columns: ['职位名称', '所属类别', '工作地点', '状态', '操作'],
    badgeCols: [3],
  },
  milestones: {
    variant: 'table',
    title: '发展历程 · 大事记',
    subtitle: '按时间轴维护公司里程碑事件与多语言描述',
    columns: ['年份 / 时间', '里程碑标题', '多语言状态', '操作'],
    badgeCols: [2],
  },
  media: {
    variant: 'table',
    title: '媒体资源库',
    subtitle: '集中管理上传的图片、视频与静态素材资源',
    columns: ['预览', '文件名', '目录', '大小', '上传时间'],
  },
  home: {
    variant: 'form',
    title: '首页配置',
    subtitle: '编辑首屏主视觉、核心模块文案与多语言内容',
    formCards: [
      { title: '首屏主视觉', fields: ['主标题', '副标题', '背景素材与按钮'] },
      { title: '展示区块配置', fields: ['区块标题', '说明文案', '跳转链接'] },
    ],
  },
  about: {
    variant: 'form',
    title: '公司介绍配置',
    subtitle: '编辑企业愿景、团队介绍与品牌理念文案',
    formCards: [
      { title: '品牌概述', fields: ['板块标题', '核心简介', '展示配图'] },
      { title: '企业文化与优势', fields: ['文化标题', '正文描述', '补充信息'] },
    ],
  },
  header: {
    variant: 'form',
    title: '导航栏配置',
    subtitle: '维护顶部 Logo、导航菜单项与多语言切换入口',
    formCards: [
      { title: '品牌标识', fields: ['站点 Logo', '品牌名称', '跳转路径'] },
      { title: '导航菜单项', fields: ['菜单文案', '链接地址', '显示状态'] },
    ],
  },
  footer: {
    variant: 'form',
    title: '页脚配置',
    subtitle: '编辑版权声明、友情链接、联系方式与社媒入口',
    formCards: [
      { title: '版权与备案信息', fields: ['版权文案', '联系邮箱', '地址信息'] },
      { title: '快捷链接与社媒', fields: ['分组标题', '链接列表', '社媒图标'] },
    ],
  },
  content: {
    variant: 'form',
    title: '页面文案配置',
    subtitle: '按多语言统一管理公共文案与提示文本',
    formCards: [
      { title: '基础文案', fields: ['文案键名', '中文内容', '英文 / 繁体内容'] },
      { title: '扩展配置', fields: ['分组标识', '说明备注', '生效状态'] },
    ],
  },
};
