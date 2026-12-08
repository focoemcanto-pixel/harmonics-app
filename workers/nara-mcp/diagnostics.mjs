const methods = new Set([
  'initialize', 'server/discover', 'events/list', 'events/subscribe',
  'events/unsubscribe', 'tools/list', 'tools/call',
]);
const eventNames = new Set(['nara.probe.created', 'nara.whatsapp.message.created']);
const versions = new Set(['2026-07-28', '2025-11-25', '2025-06-18', '2025-03-26']);
const reasons = new Set(['destination_not_allowed', 'challenge_failed', 'timeout']);
const requestTraces = new WeakMap();

export function traceMcp(request) {
  const existing = requestTraces.get(request);
  if (existing) return existing;
  const trace = { trace: crypto.randomUUID(), started: Date.now() };
  requestTraces.set(request, trace);
  return trace;
}

export function traceIngress(request, trace) {
  const method = request.headers.get('Mcp-Method');
  console.info('nara_mcp_ingress', {
    trace: trace.trace,
    http_method: request.method === 'POST' ? 'POST' : 'other',
    method_header: method === null ? 'absent' : methods.has(method) ? method : 'other',
    authorization_present: request.headers.has('Authorization'),
  });
}

export function traceRequest(request, trace, method, params) {
  const version = request.headers.get('MCP-Protocol-Version');
  const declaredMethod = request.headers.get('Mcp-Method');
  const declaredName = request.headers.get('Mcp-Name');
  console.info('nara_mcp_authenticated', {
    trace: trace.trace,
    method: methods.has(method) ? method : 'other',
    event: eventNames.has(params?.name) ? params.name : undefined,
    protocol_header: version === null ? 'absent' : versions.has(version) ? version : 'other',
    method_header: declaredMethod === null ? 'absent' : declaredMethod === method ? 'match' : 'mismatch',
    name_header: declaredName === null ? 'absent' : declaredName === params?.name ? 'match' : 'mismatch',
    has_arguments: Object.hasOwn(params ?? {}, 'arguments'),
  });
}

export function traceRpc(trace, method, response) {
  console.info('nara_mcp_rpc_result', {
    trace: trace.trace,
    method: methods.has(method) ? method : 'other',
    rpc_code: response.error?.code ?? 0,
    reason: reasons.has(response.error?.data?.reason) ? response.error.data.reason : undefined,
    tool_error: response.result?.isError === true,
    elapsed_ms: Date.now() - trace.started,
  });
  return response;
}

export function traceResponse(trace, response) {
  console.info('nara_mcp_http_result', {
    trace: trace.trace,
    status: response.status,
    elapsed_ms: Date.now() - trace.started,
  });
  return response;
}

export function traceTransport(stage, trace, transport = fetch) {
  return async (url, init) => {
    const started = Date.now();
    try {
      const response = await transport(url, { ...init, redirect: 'manual' });
      console.info('nara_mcp_callback', {
        trace: trace?.trace,
        stage,
        status: response.status,
        elapsed_ms: Date.now() - started,
      });
      return response;
    } catch (error) {
      const message = String(error?.message ?? '');
      const transport_detail = /illegal invocation/i.test(message) ? 'illegal_invocation'
        : /redirect/i.test(message) ? 'redirect'
        : /dns|resolv/i.test(message) ? 'dns'
        : /tls|certificate|ssl/i.test(message) ? 'tls'
        : /network|connection|socket/i.test(message) ? 'network'
        : /aborted|timeout/i.test(message) ? 'timeout_or_abort'
        : 'unclassified';
      console.warn('nara_mcp_callback', {
        transport_detail,
        trace: trace?.trace,
        stage,
        outcome: error?.name === 'TimeoutError' ? 'timeout' : 'transport_error',
        elapsed_ms: Date.now() - started,
      });
      throw error;
    }
  };
}
