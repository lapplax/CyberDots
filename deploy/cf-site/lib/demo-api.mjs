import {
  normalizeDemoTheme,
  renderLiveViewportSvg,
} from '../../../demo/src/lib/demo-shared-frames.mjs';
import {
  DEMO_TOOLS,
  demoState,
  enforceDemoBounds,
  MAX_DEMO_MESSAGES_PER_CONV,
  MAX_PARSE_FILE_BYTES,
  sanitizeDemoAttachments,
} from './demo-state.mjs';
import { corsHeaders, noStoreJson } from './registry-proxy.mjs';

let cachedAddonData = null;

export async function handleApiRequest(request, env) {
  const url = new URL(request.url);
  const pathname = url.pathname;

  // 1. /api/demo/status
  if (pathname === '/api/demo/status') {
    if (request.method === 'GET') {
      return noStoreJson({
        ok: true,
        storage: 'Cloudflare Workers Edge Sandbox (Public Showcase)',
        conversationCount: demoState.conversations.length,
        notes: demoState.notes,
        tools: DEMO_TOOLS,
      });
    }
    if (request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const title = String(body.title || '').trim() || '展厅测试备忘';
      const content =
        String(body.content || '').trim() || `写入于 ${new Date().toISOString()}`;
      const note = {
        id: demoState.nextNoteId++,
        title,
        content,
        createdAt: new Date().toISOString(),
      };
      demoState.notes.unshift(note);
      if (demoState.notes.length > 20) demoState.notes.length = 20;
      return noStoreJson({ ok: true, note });
    }
    return noStoreJson({ ok: false, message: 'Method Not Allowed' }, 405);
  }

  // 2. /api/demo/addon-run (serves real build-time sharp/pixelmatch results)
  if (pathname === '/api/demo/addon-run') {
    if (!cachedAddonData) {
      const assetRes = await env.ASSETS.fetch(
        new Request(new URL('/uploads/demo-samples/addon-results.json', request.url))
      );
      if (!assetRes.ok) {
        return noStoreJson({ ok: false, message: '演示样本资源未就绪' }, 500);
      }
      cachedAddonData = await assetRes.json();
    }
    const addonData = cachedAddonData;
    if (request.method === 'GET') {
      return noStoreJson({ ok: true, samples: addonData.samples });
    }
    if (request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const action = String(body.action || '');
      const result = addonData.actions?.[action];
      if (!result) {
        return noStoreJson({ ok: false, message: `不支持的演练动作：${action}` }, 400);
      }
      return noStoreJson(result);
    }
    return noStoreJson({ ok: false, message: 'Method Not Allowed' }, 405);
  }

  // 3. /api/demo/live-snapshot & /api/demo/live-stream
  if (pathname === '/api/demo/live-snapshot' || pathname === '/api/demo/live-stream') {
    const frameIndex = Math.floor(Date.now() / 1000) % 10000;
    const theme = normalizeDemoTheme(url.searchParams.get('theme'));
    const svg = renderLiveViewportSvg({
      frameIndex,
      theme,
      runtimeLabel: 'Cloudflare Edge',
    });
    return new Response(svg, {
      status: 200,
      headers: corsHeaders({
        'content-type': 'image/svg+xml; charset=utf-8',
        'cache-control': 'no-store, no-cache, must-revalidate',
      }),
    });
  }

  // 4. /api/linggo/parse-file
  if (pathname === '/api/linggo/parse-file' && request.method === 'POST') {
    try {
      const formData = await request.formData();
      const file = formData.get('file');
      if (!file || typeof file === 'string' || typeof file.arrayBuffer !== 'function') {
        return noStoreJson({ ok: false, message: '请选择要上传解析的文档文件。' }, 400);
      }
      if (file.size > 10 * 1024 * 1024) {
        return noStoreJson({ ok: false, message: '单个文档上限为 10 MB。' }, 400);
      }
      const filename = file.name || 'document.txt';
      const ext = filename.includes('.') ? filename.split('.').pop().toLowerCase() : '';
      if (!['txt', 'md', 'csv', 'json'].includes(ext)) {
        return noStoreJson(
          {
            ok: false,
            message: `在线演示沙箱目前支持 .txt / .md / .csv / .json 文本解析（收到 .${ext || 'unknown'}）；完整项目按需安装 exceljs / mammoth / unpdf 后可解析表格、Word 与 PDF。`,
          },
          400
        );
      }
      const truncated = file.size > MAX_PARSE_FILE_BYTES;
      const headBlob = truncated ? file.slice(0, MAX_PARSE_FILE_BYTES) : file;
      const bytes = new Uint8Array(await headBlob.arrayBuffer());
      const rawText = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
      const maxChars = 16000;
      const charTruncated = truncated || rawText.length > maxChars;
      const extractedText = rawText.length > maxChars ? rawText.slice(0, maxChars) : rawText;
      const lines = rawText ? rawText.split('\n').length : 0;
      return noStoreJson({
        ok: true,
        attachment: {
          kind: 'document',
          filename,
          contentType: file.type || 'text/plain',
          size: file.size,
          extractedText,
          truncated: charTruncated,
          summary: `${ext.toUpperCase()} 文本 · ${lines} 行 · ${rawText.length} 字符${charTruncated ? '（已按 16KB / 64KB 上限截断）' : ''}`,
        },
      });
    } catch (err) {
      return noStoreJson(
        { ok: false, message: err instanceof Error ? err.message : '文档解析失败' },
        400
      );
    }
  }

  // 5. /api/linggo/conversations
  if (pathname === '/api/linggo/conversations') {
    if (request.method === 'GET') {
      return noStoreJson({
        ok: true,
        dbConfigured: true,
        config: {
          configured: true,
          model: 'linggo-showcase-sandbox',
          visionEnabled: true,
          source: 'showcase',
        },
        conversations: demoState.conversations,
      });
    }
    if (request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const id = demoState.nextConvId++;
      const now = new Date().toISOString();
      const conv = {
        id,
        scopeId: Number(body.siteId) || 1,
        title: typeof body.title === 'string' && body.title.trim() ? body.title.trim() : '新对话',
        lastPath: typeof body.lastPath === 'string' ? body.lastPath : '/',
        createdAt: now,
        updatedAt: now,
        isRunning: false,
      };
      demoState.conversations.unshift(conv);
      demoState.messagesByConv.set(id, []);
      enforceDemoBounds();
      return noStoreJson({ ok: true, conversation: conv }, 201);
    }
  }

  // 6. /api/linggo/conversations/:id (+ /stream, /stop, /rewind)
  const convMatch = pathname.match(/^\/api\/linggo\/conversations\/(\d+)(?:\/(stream|stop|rewind))?$/);
  if (convMatch) {
    const convId = Number(convMatch[1]);
    const subAction = convMatch[2] || null;
    const conv = demoState.conversations.find((c) => c.id === convId);
    if (!conv) {
      return noStoreJson({ ok: false, message: '对话不存在' }, 404);
    }

    if (!subAction && request.method === 'GET') {
      return noStoreJson({
        ok: true,
        conversation: conv,
        messages: demoState.messagesByConv.get(convId) || [],
        activeRun: null,
      });
    }
    if (!subAction && request.method === 'DELETE') {
      const idx = demoState.conversations.findIndex((c) => c.id === convId);
      if (idx >= 0) demoState.conversations.splice(idx, 1);
      demoState.messagesByConv.delete(convId);
      return noStoreJson({ ok: true });
    }
    if (subAction === 'stream' && request.method === 'GET') {
      return new Response(null, { status: 204, headers: corsHeaders({ 'cache-control': 'no-store' }) });
    }
    if (subAction === 'stop' && request.method === 'POST') {
      return noStoreJson({ ok: true, stopped: false });
    }
    if (subAction === 'rewind' && request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const messageId = Number(body.messageId);
      const msgs = demoState.messagesByConv.get(convId) || [];
      const targetIdx = msgs.findIndex((m) => m.id === messageId && m.role === 'user');
      if (targetIdx < 0) {
        return noStoreJson({ ok: false, message: '目标用户消息不存在' }, 404);
      }
      const target = msgs[targetIdx];
      const nextMsgs = msgs.slice(0, targetIdx);
      demoState.messagesByConv.set(convId, nextMsgs);
      return noStoreJson({
        ok: true,
        messages: nextMsgs,
        restored: { content: target.content, attachments: target.attachments || [] },
      });
    }
  }

  // 7. /api/linggo/config
  if (pathname === '/api/linggo/config') {
    if (request.method === 'GET') {
      return noStoreJson({
        ok: true,
        config: {
          configured: true,
          apiBaseUrl: 'https://cyberdots.lapplax.com/api/linggo (在线演示沙箱)',
          apiKeyMasked: 'sandbox-demo-mode',
          model: 'linggo-showcase-sandbox',
          visionEnabled: true,
        },
      });
    }
    if (request.method === 'PUT') {
      return noStoreJson(
        {
          ok: false,
          message: '公开演示站不开放持久化修改全局 API Key；克隆本地仓库后可在 demo/ 中配置您自己的网关密钥。',
        },
        403
      );
    }
    if (request.method === 'POST') {
      return noStoreJson({
        ok: true,
        message: '在线展厅沙箱连通正常（未暴露真实模型网关密钥）。',
      });
    }
  }

  // 8. /api/linggo/usage
  if (pathname === '/api/linggo/usage') {
    return noStoreJson({
      ok: true,
      summary: {
        totalRuns: 1,
        totalConversations: demoState.conversations.length,
        totalInputTokens: 180,
        totalOutputTokens: 120,
        totalTokens: 300,
        totalDurationMs: 420,
        avgDurationMs: 420,
        totalSteps: 1,
        totalToolCalls: 0,
        estimatedCostUsd: 0.0012,
        usdToCny: 7.25,
      },
      byModel: [
        {
          model: 'linggo-showcase-sandbox',
          runs: 1,
          inputTokens: 180,
          outputTokens: 120,
          totalTokens: 300,
          avgDurationMs: 420,
          estimatedCostUsd: 0.0012,
          inputPer1M: 2.5,
          outputPer1M: 10,
          isCustomRate: false,
          isDefaultFallback: true,
        },
      ],
      daily: [
        {
          date: new Date().toISOString().slice(0, 10),
          runs: 1,
          inputTokens: 180,
          outputTokens: 120,
          totalTokens: 300,
          estimatedCostUsd: 0.0012,
        },
      ],
      records: [],
    });
  }

  // 9. /api/linggo/chat (interactive NDJSON showcase stream)
  if (pathname === '/api/linggo/chat' && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const message = String(body.message || '').trim();
    if (!message) {
      return noStoreJson({ ok: false, message: '消息内容不能为空' }, 400);
    }
    let convId = body.conversationId ? Number(body.conversationId) : null;
    let conv = convId ? demoState.conversations.find((c) => c.id === convId) : null;
    if (convId && !conv) {
      return noStoreJson({ ok: false, message: '对话不存在' }, 404);
    }
    const now = new Date().toISOString();
    if (!conv) {
      convId = demoState.nextConvId++;
      conv = {
        id: convId,
        scopeId: Number(body.siteId) || 1,
        title: message.slice(0, 28) || '新对话',
        lastPath: '/',
        createdAt: now,
        updatedAt: now,
        isRunning: false,
      };
      demoState.conversations.unshift(conv);
      demoState.messagesByConv.set(convId, []);
      enforceDemoBounds();
    } else {
      const existingIdx = demoState.conversations.findIndex((c) => c.id === convId);
      if (existingIdx > 0) {
        demoState.conversations.splice(existingIdx, 1);
        demoState.conversations.unshift(conv);
      }
      conv.updatedAt = now;
    }

    const convMsgs = demoState.messagesByConv.get(convId) || [];
    const userMsg = {
      id: demoState.nextMsgId++,
      conversationId: convId,
      role: 'user',
      content: message,
      thinking: null,
      attachments: sanitizeDemoAttachments(body.attachments),
      toolEvents: [],
      pendingActions: [],
      createdAt: now,
    };
    convMsgs.push(userMsg);
    if (convMsgs.length > MAX_DEMO_MESSAGES_PER_CONV) {
      convMsgs.splice(0, convMsgs.length - MAX_DEMO_MESSAGES_PER_CONV);
    }

    const wantsClearDemo = /清空|删除备忘|高危|确认/i.test(message);
    const assistantId = demoState.nextMsgId++;
    const callId = `call_demo_${assistantId}`;

    let pendingAction = null;
    const toolEvents = [];
    let replyText = '';

    if (wantsClearDemo) {
      const actionId = demoState.nextActionId++;
      pendingAction = {
        id: actionId,
        conversationId: convId,
        messageId: assistantId,
        callId,
        operationId: `op_demo_${actionId}`,
        toolName: 'demo_clear_notes',
        toolTitle: '清空所有演示备忘（高危 · 需确认）',
        args: { confirm: true },
        preview: { summary: `将清空当前 ${demoState.notes.length} 条演示备忘录` },
        status: 'pending',
        expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
        createdAt: now,
        updatedAt: now,
      };
      demoState.pendingActions.set(actionId, pendingAction);
      toolEvents.push({
        callId,
        toolName: 'demo_clear_notes',
        title: '清空所有演示备忘（高危 · 需确认）',
        status: 'pending_confirmation',
        pendingActionId: actionId,
        summary: '等待管理员点击确认后执行',
      });
      replyText = '已为你生成高危操作待确认卡片（仅演示流程）。点击下方 **确认执行** 或 **取消** 可实时体验 LingGo 高危确认守卫与结果回环。';
    } else {
      toolEvents.push({
        callId,
        toolName: 'demo_list_notes',
        title: '查看演示备忘录',
        status: 'completed',
        ok: true,
        summary: `已读取 ${demoState.notes.length} 条展厅备忘`,
      });
      replyText = `收到你的消息：「${message.slice(0, 60)}」。\n\n当前运行在 **Cloudflare 线上演示沙箱**（已实时执行 \`demo_list_notes\`，当前共 ${demoState.notes.length} 条演示备忘）。\n\n- 发送包含「清空」或「高危」的消息，可立即触发高危操作待确认卡片。\n- 若需接入你自己的大模型（\`/v1/responses\`），在本地运行仓库中的 \`demo/\` 即可填入真实 Key 体验多步推理。`;
    }

    const assistantMsg = {
      id: assistantId,
      conversationId: convId,
      role: 'assistant',
      content: replyText,
      thinking: null,
      attachments: [],
      toolEvents,
      pendingActions: pendingAction ? [pendingAction] : [],
      createdAt: new Date().toISOString(),
      runStats: {
        model: 'linggo-showcase-sandbox',
        durationMs: 180,
        inputTokens: 96,
        outputTokens: 110,
        totalTokens: 206,
        steps: 1,
      },
    };
    convMsgs.push(assistantMsg);
    if (convMsgs.length > MAX_DEMO_MESSAGES_PER_CONV) {
      convMsgs.splice(0, convMsgs.length - MAX_DEMO_MESSAGES_PER_CONV);
    }
    enforceDemoBounds();
    demoState.messagesByConv.set(convId, convMsgs);

    const events = [
      { type: 'meta', conversationId: convId, title: conv.title, userMessageId: userMsg.id },
      { type: 'tool_start', callId, toolName: toolEvents[0].toolName, title: toolEvents[0].title },
      { type: 'tool_result', event: toolEvents[0] },
      ...(pendingAction ? [{ type: 'pending_action', action: pendingAction }] : []),
      { type: 'text_delta', delta: replyText },
      {
        type: 'done',
        assistantMessage: assistantMsg,
        messages: convMsgs,
        draftWritten: false,
        runStats: assistantMsg.runStats,
      },
    ];
    const ndjson = events.map((e, i) => JSON.stringify({ seq: i + 1, ...e })).join('\n') + '\n';
    return new Response(ndjson, {
      status: 200,
      headers: corsHeaders({
        'content-type': 'application/x-ndjson; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        'x-accel-buffering': 'no',
      }),
    });
  }

  // 10. /api/linggo/confirm
  if (pathname === '/api/linggo/confirm' && request.method === 'POST') {
    const body = await request.json().catch(() => ({}));
    const actionId = Number(body.actionId);
    const decision = body.decision ?? body.action;
    const pa = demoState.pendingActions.get(actionId);
    if (!pa) {
      return noStoreJson({ ok: false, message: '待确认操作不存在' }, 404);
    }
    if (pa.status !== 'pending') {
      return noStoreJson({ ok: false, message: '该操作已处理，不能重复提交' }, 409);
    }
    if (decision !== 'confirm' && decision !== 'cancel') {
      return noStoreJson({ ok: false, message: 'decision 必须是 confirm 或 cancel' }, 400);
    }
    if (decision === 'cancel') {
      pa.status = 'cancelled';
      pa.resultSummary = '已取消执行';
      pa.updatedAt = new Date().toISOString();
      return noStoreJson({ ok: true, action: pa, writtenToDraft: false });
    }
    const clearedCount = demoState.notes.length;
    demoState.notes = [];
    pa.status = 'confirmed';
    pa.resultSummary = `已在演示沙箱中清空 ${clearedCount} 条备忘记录`;
    pa.updatedAt = new Date().toISOString();
    return noStoreJson({ ok: true, action: pa, writtenToDraft: true });
  }

  return noStoreJson({ ok: false, error: 'API Not Found' }, 404);
}
