export const MAX_DEMO_CONVERSATIONS = 50;
export const MAX_DEMO_MESSAGES_PER_CONV = 200;
export const MAX_DEMO_PENDING_ACTIONS = 50;
export const MAX_DEMO_ATTACHMENT_BYTES = 128 * 1024;
export const MAX_PARSE_FILE_BYTES = 64 * 1024;

export const DEMO_TOOLS = [
  {
    name: 'demo_list_notes',
    title: '查看演示备忘录',
    risk: 'read',
    description: '读取当前在线展厅内存会话里的演示备忘条目。',
  },
  {
    name: 'demo_add_note',
    title: '新增演示备忘',
    risk: 'write',
    description: '向展厅演练区写入一条演示备忘记录并回传摘要。',
  },
  {
    name: 'demo_clear_notes',
    title: '清空所有演示备忘（高危 · 需确认）',
    risk: 'destructive',
    description: '触发 LingGo 高危确认卡机制，管理员确认后才会执行。',
  },
];

// Isolate-local showcase memory (demo notes & conversations for interactive preview)
export const demoState = {
  nextNoteId: 3,
  nextConvId: 2,
  nextMsgId: 3,
  nextActionId: 1,
  notes: [
    {
      id: 1,
      title: '欢迎体验 CyberDots v2.0 线上展厅',
      content: '当前站点同时托管完整交互展厅与公开静态 Registry（/index.json），内置灵构（LingGo）AI 助手套件。',
      createdAt: '2026-12-30T02:00:00.000Z',
    },
    {
      id: 2,
      title: 'CLI 零克隆接入指令',
      content: 'node scripts/cyberdots.mjs init --registry https://cyberdots.lapplax.com',
      createdAt: '2026-12-30T02:05:00.000Z',
    },
  ],
  conversations: [
    {
      id: 1,
      scopeId: 1,
      title: 'CyberDots v2.0（含 LingGo）快速体验对话',
      lastPath: '/',
      createdAt: '2026-12-30T02:00:00.000Z',
      updatedAt: '2026-12-30T02:05:00.000Z',
      isRunning: false,
    },
  ],
  messagesByConv: new Map([
    [
      1,
      [
        {
          id: 1,
          conversationId: 1,
          role: 'user',
          content: '介绍一下 CyberDots 2.0 的受控升级和核心能力',
          thinking: null,
          attachments: [],
          toolEvents: [],
          pendingActions: [],
          createdAt: '2026-12-30T02:00:00.000Z',
        },
        {
          id: 2,
          conversationId: 1,
          role: 'assistant',
          content:
            '这是 CyberDots v2.0.0（含内置灵构 LingGo 套件）线上公开交互展厅。\n\n- 跨框架视觉令牌与点阵动效：`ui-tokens`、`dot-wipe`\n- 零依赖 AI 助手抽屉与生产后端：`core`、`server`、`addon-tool-loopback`、`starter-full`\n- 在线 AI 索引：`https://cyberdots.lapplax.com/llms.txt`（兼容旧域名 `https://linggo.lapplax.com`）\n\n> 在线上公开演示站中，为防止多访客互相覆盖或泄露密钥，模型对话接口默认运行在**演示沙箱模式**（不会持久化您的 API Key）。克隆项目到本地 `demo/` 后即可填写真实 `/v1/responses` Key 运行完整 Agent 工具流。',
          thinking: null,
          attachments: [],
          toolEvents: [],
          pendingActions: [],
          createdAt: '2026-12-25T02:00:05.000Z',
          runStats: {
            model: 'linggo-showcase-sandbox',
            durationMs: 420,
            inputTokens: 180,
            outputTokens: 120,
            totalTokens: 300,
            steps: 1,
          },
        },
      ],
    ],
  ]),
  pendingActions: new Map(),
};

export function enforceDemoBounds() {
  while (demoState.conversations.length > MAX_DEMO_CONVERSATIONS) {
    const removed = demoState.conversations.pop();
    if (removed) {
      demoState.messagesByConv.delete(removed.id);
    }
  }
  if (demoState.pendingActions.size > MAX_DEMO_PENDING_ACTIONS) {
    const excess = demoState.pendingActions.size - MAX_DEMO_PENDING_ACTIONS;
    let deleted = 0;
    for (const key of demoState.pendingActions.keys()) {
      demoState.pendingActions.delete(key);
      deleted += 1;
      if (deleted >= excess) break;
    }
  }
}

export function sanitizeDemoAttachments(rawAttachments) {
  if (!Array.isArray(rawAttachments)) return [];
  const safe = [];
  for (const item of rawAttachments.slice(0, 8)) {
    if (!item || typeof item !== 'object') continue;
    const jsonSize = JSON.stringify(item).length;
    if (jsonSize > MAX_DEMO_ATTACHMENT_BYTES) {
      safe.push({
        kind: item.kind,
        filename: String(item.filename || 'attachment').slice(0, 120),
        contentType: String(item.contentType || 'application/octet-stream').slice(0, 80),
        size: Number(item.size) || jsonSize,
        truncated: true,
        summary: '在线沙箱已省略超大附件正文',
      });
    } else {
      safe.push(item);
    }
  }
  return safe;
}
