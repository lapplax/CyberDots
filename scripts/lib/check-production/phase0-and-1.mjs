import assert from 'node:assert/strict';
import { sleep } from './infra.mjs';

export async function runPhase0SqlChecks(prisma) {
  const verRows = await prisma.$queryRawUnsafe('SELECT VERSION() AS v');
  console.log(`[mysql] 实测数据库版本: ${verRows[0].v}`);

  const cols = await prisma.$queryRawUnsafe(`
    SELECT TABLE_NAME, COLUMN_NAME, COLLATION_NAME, EXTRA
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME IN ('LingGoConversation','LingGoMessage','LingGoPendingAction','LingGoKvSetting','LingGoRun','LingGoToolExecution','HostMemo')
  `);
  const colMap = new Map(cols.map((c) => [`${c.TABLE_NAME}.${c.COLUMN_NAME}`, c]));

  for (const key of [
    'LingGoConversation.scopeId',
    'LingGoConversation.ownerSub',
    'LingGoKvSetting.scopeId',
    'LingGoKvSetting.settingKey',
    'LingGoRun.clientRequestId',
    'LingGoToolExecution.operationId',
    'LingGoToolExecution.toolName',
    'LingGoToolExecution.bizOpKey',
    'LingGoToolExecution.activeBizOpKey',
  ]) {
    const meta = colMap.get(key);
    assert.ok(meta, `缺少列 ${key}`);
    assert.equal(meta.COLLATION_NAME, 'utf8mb4_bin', `${key} 排序规则应为 utf8mb4_bin，实际为 ${meta.COLLATION_NAME}`);
  }
  assert.match(
    String(colMap.get('LingGoToolExecution.activeBizOpKey').EXTRA || ''),
    /STORED GENERATED/i,
    'activeBizOpKey 必须是 STORED GENERATED 列'
  );

  const fks = await prisma.$queryRawUnsafe(`
    SELECT TABLE_NAME, CONSTRAINT_NAME
    FROM information_schema.KEY_COLUMN_USAGE
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME IN ('LingGoRun', 'LingGoToolExecution')
      AND REFERENCED_TABLE_NAME IS NOT NULL
  `);
  assert.equal(fks.length, 0, `LingGoRun/LingGoToolExecution 不应有外键: ${JSON.stringify(fks)}`);

  await prisma.lingGoToolExecution.create({
    data: {
      operationId: 'op_1',
      ownerSub: 't1:alice',
      scopeId: 't1:tg',
      conversationId: 999,
      toolName: 'memo_delete',
      bizOpKey: 'memo:100:delete',
      status: 'running',
      requestId: 'req_1',
    },
  });

  await assert.rejects(
    () =>
      prisma.lingGoToolExecution.create({
        data: {
          operationId: 'op_2',
          ownerSub: 't1:bob',
          scopeId: 't1:tg',
          conversationId: 1000,
          toolName: 'memo_delete',
          bizOpKey: 'memo:100:delete',
          status: 'running',
          requestId: 'req_2',
        },
      }),
    /Unique constraint|Duplicate entry/i,
    '跨会话同业务键在 running 状态必须被 MySQL 唯一索引拦截'
  );

  await prisma.lingGoToolExecution.update({
    where: { operationId: 'op_1' },
    data: { status: 'failed', sanitizedError: '业务校验拒绝' },
  });

  await prisma.lingGoToolExecution.create({
    data: {
      operationId: 'op_3',
      ownerSub: 't1:alice',
      scopeId: 't1:tg',
      conversationId: 999,
      toolName: 'memo_delete',
      bizOpKey: 'memo:100:delete',
      status: 'succeeded',
      receiptId: 'rcpt_100',
      requestId: 'req_3',
    },
  });

  await assert.rejects(
    () =>
      prisma.lingGoToolExecution.create({
        data: {
          operationId: 'op_4',
          ownerSub: 't1:alice',
          scopeId: 't1:tg',
          conversationId: 999,
          toolName: 'memo_delete',
          bizOpKey: 'memo:100:delete',
          status: 'running',
          requestId: 'req_4',
        },
      }),
    /Unique constraint|Duplicate entry/i,
    'succeeded 后同一业务键必须继续被拦截'
  );

  await prisma.lingGoToolExecution.create({
    data: {
      operationId: 'op_upper',
      ownerSub: 't1:alice',
      scopeId: 't1:TG',
      conversationId: 999,
      toolName: 'memo_delete',
      bizOpKey: 'memo:100:delete',
      status: 'succeeded',
      requestId: 'req_upper',
    },
  });
  console.log('[mysql] Phase 0 真库排序规则、非外键审计与生成列防重全部通过');
}

export async function runPhase1Checks({ baseUrl }) {
  assert.equal((await fetch(`${baseUrl}/api/linggo/conversations`)).status, 401);
  assert.equal(
    (await fetch(`${baseUrl}/api/linggo/conversations`, { headers: { 'x-linggo-test-session': 'sess-expired' } })).status,
    401
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/linggo/conversations`, { headers: { 'x-linggo-test-session': 'sess-no-access' } })).status,
    403
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/linggo/conversations?siteId=1&scopeId=2`, { headers: { 'x-linggo-test-session': 'sess-alice' } })).status,
    400
  );

  const create0 = await fetch(`${baseUrl}/api/linggo/conversations`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({ siteId: 0, title: '零号空间对话' }),
  });
  assert.equal(create0.status, 201);
  const body0 = await create0.json();
  assert.equal(body0.scopeId, 't1:0');

  const list0 = await (
    await fetch(`${baseUrl}/api/linggo/conversations?scopeId=0`, {
      headers: { 'x-linggo-test-session': 'sess-alice' },
    })
  ).json();
  assert.equal(list0.conversations.length, 1);

  const list1 = await (
    await fetch(`${baseUrl}/api/linggo/conversations`, {
      headers: { 'x-linggo-test-session': 'sess-alice' },
    })
  ).json();
  assert.equal(list1.scopeId, 't1:1');
  assert.equal(list1.conversations.length, 0, '工作区 1 不应看到工作区 0 的对话');

  const chatRes = await fetch(`${baseUrl}/api/linggo/chat`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({ scopeId: 'tg', message: '你好，这是真 MySQL 持久对话' }),
  });
  assert.equal(chatRes.status, 200);
  const events = (await chatRes.text()).trim().split('\n').map((l) => JSON.parse(l));
  const meta = events.find((e) => e.type === 'meta');
  const done = events.find((e) => e.type === 'done');
  assert.ok(meta && done);
  const aliceTgConvId = meta.conversationId;

  assert.equal(
    (await fetch(`${baseUrl}/api/linggo/conversations/${aliceTgConvId}?scopeId=tg`, {
      headers: { 'x-linggo-test-session': 'sess-bob' },
    })).status,
    404
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/linggo/conversations/${aliceTgConvId}?scopeId=tg`, {
      headers: { 'x-linggo-test-session': 'sess-t2-alice' },
    })).status,
    404
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/linggo/chat`, {
      method: 'POST',
      headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
      body: JSON.stringify({ scopeId: 'sg', message: '只读空间禁止聊天' }),
    })).status,
    403
  );

  return { aliceTgConvId, zeroScopeConvId: body0.conversation.id };
}

export async function runPhase2Checks({ baseUrl, zeroScopeConvId }) {
  console.log('[e2e] Phase 2: 20 并发 /chat 抢占锁 + clientRequestId 幂等去重...');
  const p2ConvRes = await fetch(`${baseUrl}/api/linggo/conversations`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({ scopeId: 'tg', title: '并发与去重测试' }),
  });
  assert.equal(p2ConvRes.status, 201);
  const p2ConvId = (await p2ConvRes.json()).conversation.id;

  const chatRace = await Promise.all(
    Array.from({ length: 20 }, (_, idx) =>
      fetch(`${baseUrl}/api/linggo/chat`, {
        method: 'POST',
        headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
        body: JSON.stringify({
          scopeId: 'tg',
          conversationId: p2ConvId,
          clientRequestId: `race-req-${idx}`,
          message: `[slow:450] 并发请求 #${idx}`,
        }),
      }).then(async (r) => ({ status: r.status, text: await r.text() }))
    )
  );
  const chat200 = chatRace.filter((r) => r.status === 200);
  const chat409 = chatRace.filter((r) => r.status === 409);
  assert.equal(chat200.length, 1, `20 并发 /chat 必须只有 1 个 200，实际 ${chat200.length}`);
  assert.equal(chat409.length, 19, `20 并发 /chat 必须有 19 个 409，实际 ${chat409.length}`);

  const idemReqId = 'idem-req-001';
  const idem1 = await fetch(`${baseUrl}/api/linggo/chat`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({
      scopeId: 'tg',
      conversationId: p2ConvId,
      clientRequestId: idemReqId,
      message: '幂等消息内容',
    }),
  });
  assert.equal(idem1.status, 200);
  const idem1Events = (await idem1.text()).trim().split('\n').map((l) => JSON.parse(l));
  const idem1Meta = idem1Events.find((e) => e.type === 'meta');
  assert.ok(idem1Meta?.runId);

  const idem2 = await fetch(`${baseUrl}/api/linggo/chat`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({
      scopeId: 'tg',
      conversationId: p2ConvId,
      clientRequestId: idemReqId,
      message: '幂等消息内容',
    }),
  });
  assert.equal(idem2.status, 200);
  const idem2Events = (await idem2.text()).trim().split('\n').map((l) => JSON.parse(l));
  const idem2Meta = idem2Events.find((e) => e.type === 'meta');
  assert.equal(idem2Meta?.runId, idem1Meta.runId, '相同 clientRequestId 应返回同一 runId');

  const idemConflict = await fetch(`${baseUrl}/api/linggo/chat`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({
      scopeId: 'tg',
      conversationId: p2ConvId,
      clientRequestId: idemReqId,
      message: '被篡改的不同内容',
    }),
  });
  assert.equal(idemConflict.status, 409, '同 clientRequestId 不同内容必须返回 409');

  console.log('[e2e] Phase 2: /stream 回放与 /stop 停止...');
  const slowPromise = fetch(`${baseUrl}/api/linggo/chat`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({
      scopeId: 'tg',
      conversationId: p2ConvId,
      clientRequestId: 'slow-stop-req',
      message: '[slow:2500] 长时间运行测试',
    }),
  });
  await sleep(180);
  const streamRes = await fetch(`${baseUrl}/api/linggo/conversations/${p2ConvId}/stream?scopeId=tg`, {
    headers: { 'x-linggo-test-session': 'sess-alice' },
  });
  assert.equal(streamRes.status, 200, '运行中重连 /stream 应返回 200 流');
  const stopRes = await fetch(`${baseUrl}/api/linggo/conversations/${p2ConvId}/stop?scopeId=tg`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice' },
  });
  assert.equal(stopRes.status, 200);
  await Promise.all([slowPromise.then((r) => r.text()), streamRes.text()]);
  await sleep(100);
  const detailAfterStop = await (
    await fetch(`${baseUrl}/api/linggo/conversations/${p2ConvId}?scopeId=tg`, {
      headers: { 'x-linggo-test-session': 'sess-alice' },
    })
  ).json();
  assert.equal(detailAfterStop.conversation.isRunning, false, '停止后会话活跃锁必须释放');
  const streamIdle = await fetch(`${baseUrl}/api/linggo/conversations/${zeroScopeConvId}/stream?scopeId=0`, {
    headers: { 'x-linggo-test-session': 'sess-alice' },
  });
  assert.equal(streamIdle.status, 204, '无运行任务的空闲会话连 /stream 应返回 204');

  return { p2ConvId };
}
