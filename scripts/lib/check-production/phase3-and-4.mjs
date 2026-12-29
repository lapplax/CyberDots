import assert from 'node:assert/strict';

export async function runPhase3Checks({ baseUrl, prisma, p2ConvId }) {
  console.log('[e2e] Phase 3: 备忘创建 -> 删除确认卡 -> 取消 -> 再删 -> 20 并发确认 + 跨会话防重...');
  const memoChat1 = await fetch(`${baseUrl}/api/linggo/chat`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({
      scopeId: 'tg',
      clientRequestId: 'memo-create-1',
      message: '[memo:create:季度复盘|key=memo-q4-2026]',
    }),
  });
  assert.equal(memoChat1.status, 200);
  const memoChat1Events = (await memoChat1.text()).trim().split('\n').map((l) => JSON.parse(l));
  const memoConvId = memoChat1Events.find((e) => e.type === 'meta').conversationId;
  const memoDoneText = memoChat1Events.find((e) => e.type === 'done')?.assistantMessage?.content || '';
  const memoIdMatch = memoDoneText.match(/#(\d+)/);
  assert.ok(memoIdMatch, `应返回已创建的备忘 ID，实际文本: ${memoDoneText}`);
  const memoId = Number(memoIdMatch[1]);

  const memoDupChat = await fetch(`${baseUrl}/api/linggo/chat`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({
      scopeId: 'tg',
      conversationId: memoConvId,
      clientRequestId: 'memo-create-dup',
      message: '[memo:create:季度复盘|key=memo-q4-2026]',
    }),
  });
  assert.equal(memoDupChat.status, 200);
  const memoDupText = await memoDupChat.text();
  assert.match(memoDupText, /重复|失败|相同业务操作/);

  const delChat1 = await fetch(`${baseUrl}/api/linggo/chat`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({
      scopeId: 'tg',
      conversationId: memoConvId,
      clientRequestId: 'memo-del-1',
      message: `[memo:delete:${memoId}]`,
    }),
  });
  assert.equal(delChat1.status, 200);
  const delChat1Events = (await delChat1.text()).trim().split('\n').map((l) => JSON.parse(l));
  const pendingCard1 = delChat1Events.find((e) => e.type === 'pending_action')?.action;
  assert.ok(pendingCard1?.id, '删除破坏性工具必须先生成待确认卡');

  const cancelRes = await fetch(`${baseUrl}/api/linggo/confirm?scopeId=tg`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({ actionId: pendingCard1.id, action: 'cancel' }),
  });
  assert.equal(cancelRes.status, 200);
  assert.equal((await cancelRes.json()).action.status, 'cancelled');

  const delExpired = await fetch(`${baseUrl}/api/linggo/chat`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({
      scopeId: 'tg',
      conversationId: memoConvId,
      clientRequestId: 'memo-del-exp',
      message: `[memo:delete:${memoId}|expired=1]`,
    }),
  });
  const expCardId = (await delExpired.text()).trim().split('\n').map((l) => JSON.parse(l)).find((e) => e.type === 'pending_action')?.action?.id;
  assert.equal(
    (await fetch(`${baseUrl}/api/linggo/confirm?scopeId=tg`, {
      method: 'POST',
      headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
      body: JSON.stringify({ actionId: expCardId, action: 'confirm' }),
    })).status,
    409,
    '过期确认卡必须拒绝执行'
  );

  const delStaleVer = await fetch(`${baseUrl}/api/linggo/chat`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({
      scopeId: 'tg',
      conversationId: memoConvId,
      clientRequestId: 'memo-del-stale-ver',
      message: `[memo:delete:${memoId}|ver=999]`,
    }),
  });
  const staleCardId = (await delStaleVer.text()).trim().split('\n').map((l) => JSON.parse(l)).find((e) => e.type === 'pending_action')?.action?.id;
  assert.equal(
    (await fetch(`${baseUrl}/api/linggo/confirm?scopeId=tg`, {
      method: 'POST',
      headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
      body: JSON.stringify({ actionId: staleCardId, action: 'confirm' }),
    })).status,
    409,
    '目标版本不匹配的确认卡必须返回 409'
  );

  const delChat2 = await fetch(`${baseUrl}/api/linggo/chat`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({
      scopeId: 'tg',
      conversationId: memoConvId,
      clientRequestId: 'memo-del-2',
      message: `[memo:delete:${memoId}]`,
    }),
  });
  const pendingCard2 = (await delChat2.text()).trim().split('\n').map((l) => JSON.parse(l)).find((e) => e.type === 'pending_action')?.action;
  assert.ok(pendingCard2?.id);

  assert.equal(
    (await fetch(`${baseUrl}/api/linggo/confirm?scopeId=tg`, {
      method: 'POST',
      headers: { 'x-linggo-test-session': 'sess-bob', 'content-type': 'application/json' },
      body: JSON.stringify({ actionId: pendingCard2.id, action: 'confirm' }),
    })).status,
    404
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/linggo/confirm?scopeId=tg`, {
      method: 'POST',
      headers: { 'x-linggo-test-session': 'sess-t2-alice', 'content-type': 'application/json' },
      body: JSON.stringify({ actionId: pendingCard2.id, action: 'confirm' }),
    })).status,
    404
  );

  const confirmRace = await Promise.all(
    Array.from({ length: 20 }, () =>
      fetch(`${baseUrl}/api/linggo/confirm?scopeId=tg`, {
        method: 'POST',
        headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
        body: JSON.stringify({ actionId: pendingCard2.id, action: 'confirm' }),
      }).then(async (r) => ({ status: r.status, body: await r.json() }))
    )
  );
  const confirm200 = confirmRace.filter((r) => r.status === 200);
  const confirm409 = confirmRace.filter((r) => r.status === 409);
  assert.equal(confirm200.length, 1, `20 并发 /confirm 必须恰好 1 个 200，实际 ${confirm200.length}`);
  assert.equal(confirm409.length, 19, `20 并发 /confirm 必须恰好 19 个 409，实际 ${confirm409.length}`);
  assert.equal(confirm200[0].body.action.status, 'confirmed');

  console.log('[e2e] Phase 3: 验证 failed 可重试 vs interrupted 阻断重试...');
  const flaky1 = await fetch(`${baseUrl}/api/linggo/chat`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({ scopeId: 'tg', clientRequestId: 'flaky-1', message: '[tool:flaky:order-42]' }),
  });
  const flakyCard1 = (await flaky1.text()).trim().split('\n').map((l) => JSON.parse(l)).find((e) => e.type === 'pending_action').action.id;
  const flakyConfirm1 = await fetch(`${baseUrl}/api/linggo/confirm?scopeId=tg`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({ actionId: flakyCard1, action: 'confirm' }),
  });
  assert.equal(flakyConfirm1.status, 422);
  assert.equal((await flakyConfirm1.json()).action.status, 'failed');

  const flaky2 = await fetch(`${baseUrl}/api/linggo/chat`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({ scopeId: 'tg', clientRequestId: 'flaky-2', message: '[tool:flaky:order-42]' }),
  });
  const flakyCard2 = (await flaky2.text()).trim().split('\n').map((l) => JSON.parse(l)).find((e) => e.type === 'pending_action').action.id;
  const flakyConfirm2 = await fetch(`${baseUrl}/api/linggo/confirm?scopeId=tg`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({ actionId: flakyCard2, action: 'confirm' }),
  });
  assert.equal(flakyConfirm2.status, 200);
  assert.equal((await flakyConfirm2.json()).action.status, 'confirmed', 'failed 明确未生效后重试必须成功');

  const to1 = await fetch(`${baseUrl}/api/linggo/chat`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({ scopeId: 'tg', clientRequestId: 'timeout-1', message: '[tool:timeout:pay-99]' }),
  });
  const toCard1 = (await to1.text()).trim().split('\n').map((l) => JSON.parse(l)).find((e) => e.type === 'pending_action').action.id;
  const toConfirm1 = await fetch(`${baseUrl}/api/linggo/confirm?scopeId=tg`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({ actionId: toCard1, action: 'confirm' }),
  });
  assert.equal(toConfirm1.status, 502);
  assert.equal((await toConfirm1.json()).action.status, 'interrupted');

  const to2 = await fetch(`${baseUrl}/api/linggo/chat`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({ scopeId: 'tg', clientRequestId: 'timeout-2', message: '[tool:timeout:pay-99]' }),
  });
  const toCard2 = (await to2.text()).trim().split('\n').map((l) => JSON.parse(l)).find((e) => e.type === 'pending_action').action.id;
  const toConfirm2 = await fetch(`${baseUrl}/api/linggo/confirm?scopeId=tg`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({ actionId: toCard2, action: 'confirm' }),
  });
  assert.equal(toConfirm2.status, 409, 'interrupted 状态未知后再次执行相同 bizOpKey 必须被 409 阻断');

  console.log('[e2e] Phase 2/3: 验证撤回与删除会话保留 Run 与 ToolExecution 审计记录...');
  const detailBeforeRewind = await (
    await fetch(`${baseUrl}/api/linggo/conversations/${p2ConvId}?scopeId=tg`, {
      headers: { 'x-linggo-test-session': 'sess-alice' },
    })
  ).json();
  const firstUserMsg = detailBeforeRewind.messages.find((m) => m.role === 'user');
  assert.ok(firstUserMsg?.id);
  const rewindRes = await fetch(`${baseUrl}/api/linggo/conversations/${p2ConvId}/rewind?scopeId=tg`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-alice', 'content-type': 'application/json' },
    body: JSON.stringify({ messageId: firstUserMsg.id }),
  });
  assert.equal(rewindRes.status, 200);
  const orphanActionsAfterRewind = await prisma.lingGoPendingAction.count({
    where: { conversationId: p2ConvId },
  });
  assert.equal(orphanActionsAfterRewind, 0, 'relationMode="prisma" 下 /rewind 必须清理已撤回消息关联的 PendingAction 孤儿记录');

  const delConvRes = await fetch(`${baseUrl}/api/linggo/conversations/${p2ConvId}?scopeId=tg`, {
    method: 'DELETE',
    headers: { 'x-linggo-test-session': 'sess-alice' },
  });
  assert.equal(delConvRes.status, 200);

  return { memoId };
}

export async function runPhase4Checks({ baseUrl }) {
  console.log('[e2e] Phase 4: /config 权限/乐观锁/密钥不回显 + /usage 团队汇总脱敏...');
  assert.equal(
    (await fetch(`${baseUrl}/api/linggo/config?scopeId=tg`, {
      headers: { 'x-linggo-test-session': 'sess-alice' },
    })).status,
    403
  );

  const cfgGet1 = await fetch(`${baseUrl}/api/linggo/config?scopeId=tg`, {
    headers: { 'x-linggo-test-session': 'sess-admin' },
  });
  assert.equal(cfgGet1.status, 200);
  const cfgRawText = await cfgGet1.text();
  assert.ok(!cfgRawText.includes('server-managed-demo-key'), '配置接口严禁泄露服务端明文密钥');
  const cfgData1 = JSON.parse(cfgRawText);
  assert.equal(cfgData1.version, 0);

  assert.equal(
    (await fetch(`${baseUrl}/api/linggo/config?scopeId=tg`, {
      method: 'PUT',
      headers: { 'x-linggo-test-session': 'sess-admin', 'content-type': 'application/json' },
      body: JSON.stringify({
        connectionId: 'openai-prod',
        model: 'gpt-4o-mini',
        apiBaseUrl: ['http', '//169.254.169.254/latest'].join(':'),
        version: 0,
      }),
    })).status,
    400,
    '禁止前端直接传入任意 apiBaseUrl'
  );

  const cfgPut1 = await fetch(`${baseUrl}/api/linggo/config?scopeId=tg`, {
    method: 'PUT',
    headers: { 'x-linggo-test-session': 'sess-admin', 'content-type': 'application/json' },
    body: JSON.stringify({
      connectionId: 'openai-prod',
      model: 'gpt-4o-mini',
      version: 0,
    }),
  });
  assert.equal(cfgPut1.status, 200);
  assert.equal((await cfgPut1.json()).version, 1);

  assert.equal(
    (await fetch(`${baseUrl}/api/linggo/config?scopeId=tg`, {
      method: 'PUT',
      headers: { 'x-linggo-test-session': 'sess-admin', 'content-type': 'application/json' },
      body: JSON.stringify({
        connectionId: 'gemini-prod',
        model: 'gemini-2.5-flash',
        version: 0,
      }),
    })).status,
    409,
    '陈旧配置版本写入必须返回 409'
  );

  const cfgTest = await fetch(`${baseUrl}/api/linggo/config?scopeId=tg`, {
    method: 'POST',
    headers: { 'x-linggo-test-session': 'sess-admin', 'content-type': 'application/json' },
    body: JSON.stringify({ connectionId: 'openai-prod', model: 'gpt-4o-mini' }),
  });
  assert.equal(cfgTest.status, 200);
  assert.equal((await cfgTest.json()).ok, true);

  const usageSelf = await fetch(`${baseUrl}/api/linggo/usage?scopeId=tg`, {
    headers: { 'x-linggo-test-session': 'sess-alice' },
  });
  assert.equal(usageSelf.status, 200);
  const usageSelfJson = await usageSelf.json();
  assert.equal(usageSelfJson.view, 'self');
  assert.ok(usageSelfJson.items.length >= 3, '个人用量应保留已删除会话的历史 Run 记录');

  assert.equal(
    (await fetch(`${baseUrl}/api/linggo/usage?scopeId=tg&view=workspace`, {
      headers: { 'x-linggo-test-session': 'sess-alice' },
    })).status,
    403
  );
  assert.equal(
    (await fetch(`${baseUrl}/api/linggo/usage?scopeId=tg&view=all`, {
      headers: { 'x-linggo-test-session': 'sess-admin' },
    })).status,
    403,
    'scope=all 即使是管理员也必须禁止'
  );

  const usageWs = await fetch(`${baseUrl}/api/linggo/usage?scopeId=tg&view=workspace`, {
    headers: { 'x-linggo-test-session': 'sess-admin' },
  });
  assert.equal(usageWs.status, 200);
  const usageWsText = await usageWs.text();
  assert.ok(!usageWsText.includes('t1:user-alice'), '团队汇总不得泄露任何个人 ownerSub');
  assert.ok(!usageWsText.includes('conversationId'), '团队汇总不得泄露任何 conversationId');
  const usageWsJson = JSON.parse(usageWsText);
  assert.equal(usageWsJson.view, 'workspace');
  assert.ok(usageWsJson.summary.length >= 1 && usageWsJson.summary[0].runCount >= 3);

  const rates1 = await fetch(`${baseUrl}/api/linggo/usage?scopeId=tg`, {
    method: 'PUT',
    headers: { 'x-linggo-test-session': 'sess-admin', 'content-type': 'application/json' },
    body: JSON.stringify({ rates: { 'gpt-4o-mini': { inputPer1M: 0.15, outputPer1M: 0.6 } }, version: 0 }),
  });
  assert.equal(rates1.status, 200);
  assert.equal((await rates1.json()).version, 1);
  assert.equal(
    (await fetch(`${baseUrl}/api/linggo/usage?scopeId=tg`, {
      method: 'PUT',
      headers: { 'x-linggo-test-session': 'sess-admin', 'content-type': 'application/json' },
      body: JSON.stringify({ rates: { 'gpt-4o-mini': { inputPer1M: 0.2, outputPer1M: 0.8 } }, version: 0 }),
    })).status,
    409
  );
}

export async function runCrashRecoveryChecks({ baseUrl, prisma, restartServer, aliceTgConvId, memoId }) {
  console.log('[e2e] Phase 2/3: 注入崩溃遗留状态并重启服务验证自动恢复...');
  const staleAt = new Date(Date.now() - 10 * 60_000);
  await prisma.$transaction(async (tx) => {
    await tx.lingGoConversation.update({
      where: { id: aliceTgConvId },
      data: { activeRunId: 'crashed-run-001' },
    });
    await tx.lingGoRun.create({
      data: {
        runId: 'crashed-run-001',
        clientRequestId: 'crashed-req-001',
        ownerSub: 't1:user-alice',
        scopeId: 't1:tg',
        conversationId: aliceTgConvId,
        requestFingerprint: 'crashed-fp',
        status: 'running',
      },
    });
    await tx.lingGoToolExecution.create({
      data: {
        operationId: 'crashed-op-001',
        runId: 'crashed-run-001',
        ownerSub: 't1:user-alice',
        scopeId: 't1:tg',
        conversationId: aliceTgConvId,
        toolName: 'memo_create',
        bizOpKey: 'crashed-biz-key-001',
        status: 'running',
        requestId: 'crashed-req-id',
      },
    });
    await tx.$executeRaw`UPDATE LingGoConversation SET updatedAt = ${staleAt} WHERE id = ${aliceTgConvId}`;
    await tx.$executeRaw`UPDATE LingGoRun SET updatedAt = ${staleAt} WHERE runId = 'crashed-run-001'`;
    await tx.$executeRaw`UPDATE LingGoToolExecution SET updatedAt = ${staleAt} WHERE operationId = 'crashed-op-001'`;
  });

  console.log('[next] 重启服务进程验证历史恢复与崩溃状态自动收敛...');
  await restartServer();

  const detailAfter = await fetch(
    `${baseUrl}/api/linggo/conversations/${aliceTgConvId}?scopeId=tg`,
    { headers: { 'x-linggo-test-session': 'sess-alice' } }
  );
  assert.equal(detailAfter.status, 200);
  const detailJson = await detailAfter.json();
  assert.equal(detailJson.messages.length, 2);
  assert.equal(detailJson.messages[0].content, '你好，这是真 MySQL 持久对话');
  assert.match(detailJson.messages[1].content, /t1:tg\/t1:user-alice/);

  const recoveredConv = await prisma.lingGoConversation.findUnique({ where: { id: aliceTgConvId } });
  const recoveredRun = await prisma.lingGoRun.findUnique({ where: { runId: 'crashed-run-001' } });
  const recoveredExec = await prisma.lingGoToolExecution.findUnique({ where: { operationId: 'crashed-op-001' } });
  assert.equal(recoveredConv?.activeRunId, null, '重启后 activeRunId 必须释放');
  assert.equal(recoveredRun?.status, 'interrupted', '重启后遗留 running Run 必须转为 interrupted');
  assert.equal(recoveredExec?.status, 'interrupted', '重启后遗留 running ToolExecution 必须转为 interrupted');

  const memoRows = await prisma.hostMemo.findMany({ where: { scopeId: 't1:tg', ownerSub: 't1:user-alice' } });
  assert.equal(memoRows.length, 1, '防重后应仅存在 1 条备忘');
  assert.ok(memoRows[0].deletedAt !== null, '备忘应已被唯一一次确认软删除');
  const delExecRows = await prisma.lingGoToolExecution.findMany({
    where: {
      scopeId: 't1:tg',
      toolName: 'memo_delete',
      bizOpKey: `memo_delete:${memoId}`,
      status: 'succeeded',
    },
  });
  assert.equal(delExecRows.length, 1, 'memo_delete 审计记录应恰好 1 条 succeeded');
}
