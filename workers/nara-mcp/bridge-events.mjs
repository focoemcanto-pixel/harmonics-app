const phases = new Map([
  ['/nara/v1/status', 'heartbeat'],
  ['/nara/v1/test-next', 'ingress'],
  ['/nara/v1/test-draft', 'draft'],
  ['/nara/v1/test-receipt', 'receipt'],
  ['/nara/v1/test-cancel', 'cancel'],
]);

const outcomes = new Set([
  'pending', 'drafted', 'closed', 'expired', 'paused', 'test_not_authorized',
  'another_turn_pending', 'not_found', 'invalid', 'size', 'unauthorized', 'replay', 'internal',
]);

export function withMcpEvents(bridge) {
  return {
    async fetch(request, env, ctx) {
      const phase = phases.get(new URL(request.url).pathname);
      if (!phase || request.method !== 'POST') return bridge.fetch(request, env, ctx);

      const started = Date.now();
      const originalTurn = phase === 'ingress' && env.MCP_EVENTS ? request.clone() : null;
      const response = await bridge.fetch(request, env, ctx);
      const elapsed_ms = Date.now() - started;

      ctx.waitUntil(observeResponse(phase, response.clone(), elapsed_ms, originalTurn, env.MCP_EVENTS));
      return response;
    },
  };
}

async function observeResponse(phase, response, elapsed_ms, originalTurn, events) {
  const body = await response.json().catch(() => null);
  const detail = body?.error ?? body?.status;
  const outcome = outcomes.has(detail) ? detail : body?.ok === true ? 'ok' : 'unknown';
  console.info('nara_bridge_request', { phase, http_status: response.status, outcome, elapsed_ms });

  if (!originalTurn || !response.ok || body?.ok !== true || body.status !== 'pending') return;

  try {
    const { message_ref, conversation_ref } = await originalTurn.json();
    await events.notify(message_ref, conversation_ref);
    console.info('nara_bridge_mcp_notified', { phase });
  } catch {
    console.warn('nara_mcp_enqueue_failed', { phase });
  }
}
