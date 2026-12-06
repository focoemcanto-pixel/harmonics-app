// Wrap the signed Nara bridge without changing its response or its authorization checks.
export function withMcpEvents(bridge) {
  return {
    async fetch(request, env, ctx) {
      if (new URL(request.url).pathname !== '/nara/v1/test-next' || request.method !== 'POST' || !env.MCP_EVENTS) {
        return bridge.fetch(request, env, ctx);
      }
      const testCase = request.clone();
      const response = await bridge.fetch(request, env, ctx);
      if (!response.ok) return response;
      ctx.waitUntil(notifyIfPending(testCase, response.clone(), env.MCP_EVENTS).catch(() => {
        console.warn('nara_mcp_enqueue_failed');
      }));
      return response;
    },
  };
}

async function notifyIfPending(request, response, events) {
  const outcome = await response.json();
  if (outcome.ok !== true || outcome.status !== 'pending') return;
  const { message_ref, conversation_ref } = await request.json();
  await events.notify(message_ref, conversation_ref);
}
