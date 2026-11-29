(function () {
  'use strict';
  const capabilities = new Map();
  function merge(target, delta) {
    for (const [key, value] of Object.entries(delta || {})) {
      if (['__proto__','constructor','prototype'].includes(key)) continue;
      if (value && typeof value === 'object' && !Array.isArray(value)) merge(target[key] ||= {}, value);
      else target[key] = value;
    }
    return target;
  }
  async function decode(response, signal, note) {
    if (!response.headers.get('content-type')?.includes('text/event-stream')) return response.json();
    if (!response.body) throw Error('The provider returned an empty response stream.');
    const reader = response.body.getReader(), decoder = new TextDecoder(), message = {role: 'assistant', content: ''}, calls = new Map();
    let buffer = '', usage, finish, bytes = 0;
    function event(block) {
      const data = block.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trimStart()).join('\n');
      if (!data || data === '[DONE]') return;
      let item; try { item = JSON.parse(data); } catch { throw Error('The provider returned malformed stream data.'); }
      if (item.error) throw Error(item.error.message || 'Provider stream failed.');
      if (item.usage) usage = item.usage;
      const choice = item.choices?.[0], delta = choice?.delta || {};
      if (choice?.finish_reason) finish = choice.finish_reason;
      if (typeof delta.content === 'string') { message.content += delta.content; note?.('delta', delta.content); }
      if (delta.extra_content) merge(message.extra_content ||= {}, delta.extra_content);
      for (const t of delta.tool_calls || []) {
        const index = t.index ?? 0, c = calls.get(index) || {id: '', type: 'function', function: {name: '', arguments: ''}};
        if (t.id) c.id = t.id;
        if (t.function?.name) c.function.name += t.function.name;
        if (t.function?.arguments) c.function.arguments += t.function.arguments;
        if (t.extra_content) merge(c.extra_content ||= {}, t.extra_content);
        calls.set(index, c);
      }
    }
    try {
      for (;;) {
        signal.throwIfAborted(); const {done, value} = await reader.read();
        if (done) break;
        bytes += value.byteLength; if (bytes > 4 * 1024 * 1024) throw Error('Provider response exceeded 4 MB. Use smaller source edits.');
        buffer += decoder.decode(value, {stream: true}); buffer = buffer.replace(/\r\n/g, '\n');
        let at; while ((at = buffer.indexOf('\n\n')) >= 0) { event(buffer.slice(0, at)); buffer = buffer.slice(at + 2); }
      }
      buffer += decoder.decode(); if (buffer.trim()) event(buffer);
    } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
    if (!finish) throw Error('Provider stream ended before a finish reason. No partial tool calls were executed.');
    if (calls.size) message.tool_calls = [...calls.entries()].sort((a, b) => a[0] - b[0]).map(([, c]) => c);
    return {choices: [{message, finish_reason: finish}], usage};
  }
  async function request({url, key, model, messages, tools, jsonProtocol, plain, note, signal, stream = true, effort = 'high'}) {
    if (!/^https?:\/\//i.test(url)) throw Error('The API endpoint must be an http:// or https:// URL.');
    const endpoint = new URL(url); if (endpoint.username || endpoint.password) throw Error('Put API credentials in the key field, not the endpoint URL.');
    const cacheKey = url + '|' + model, caps = capabilities.get(cacheKey) || {reasoning: true, tools: !jsonProtocol, stream: stream && !jsonProtocol};
    for (let attempt = 0; attempt < 7; attempt++) {
      signal?.throwIfAborted();
      const ctl = new AbortController(), abort = () => ctl.abort(signal?.reason); signal?.addEventListener('abort', abort, {once: true});
      const timer = setTimeout(() => ctl.abort(new DOMException('Provider request timed out.', 'TimeoutError')), 120000);
      let delay;
      try {
        const body = {model, messages: caps.tools ? messages : plain(messages), max_tokens: 16384};
        if (caps.tools) { body.tools = tools; body.tool_choice = 'auto'; }
        if (caps.reasoning && !jsonProtocol) body.reasoning_effort = effort;
        if (caps.stream) body.stream = true;
        const headers = {'Content-Type': 'application/json'}; if (key) headers.Authorization = 'Bearer ' + key;
        const response = await fetch(url, {method: 'POST', headers, body: JSON.stringify(body), signal: ctl.signal});
        if (!response.ok) {
          const raw = (await response.text()).slice(0, 3000); let error; try { error = JSON.parse(raw).error?.message; } catch {}
          if (response.status === 400) {
            if (caps.reasoning) { caps.reasoning = false; continue; }
            if (caps.stream && /stream/i.test(raw)) { caps.stream = false; continue; }
            if (caps.tools && /tool|function|signature/i.test(raw)) { caps.tools = false; continue; }
          }
          if ([429, 502, 503, 504].includes(response.status) && attempt < 6) {
            const retry = response.headers.get('retry-after'), seconds = Number(retry), when = Date.parse(retry);
            delay = Math.min(60000, Math.max(1000, Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : Number.isFinite(when) ? when - Date.now() : 2000 * 2 ** Math.min(attempt, 4)));
            note?.('wait', Math.ceil(delay / 1000));
          } else throw Error('AI service error ' + response.status + (error ? ': ' + String(error).slice(0, 240) : '. Check the endpoint, key and model in Settings.'));
        } else {
          const data = await decode(response, ctl.signal, note), choice = data?.choices?.[0], message = choice?.message;
          if (data?.error) throw Error(data.error.message || 'The API returned an error.');
          if (!message) throw Error('The endpoint did not return a chat completion. Use an OpenAI-compatible chat/completions URL.');
          const calls = []; let invalid = false;
          for (const c of message.tool_calls || []) {
            let args; try { args = typeof c.function?.arguments === 'string' ? JSON.parse(c.function.arguments) : c.function?.arguments; } catch { invalid = true; continue; }
            if (!c.id || !c.function?.name || !args || typeof args !== 'object' || Array.isArray(args)) { invalid = true; continue; }
            calls.push({id: c.id, name: c.function.name, args, raw: c});
          }
          capabilities.set(cacheKey, caps);
          return {text: typeof message.content === 'string' ? message.content : '', tcs: calls, message, usage: data.usage, finishReason: choice.finish_reason, invalidCalls: invalid || /MALFORMED_FUNCTION_CALL/i.test(choice.finish_reason || '')};
        }
      } catch (e) {
        if (signal?.aborted) throw new DOMException('Stopped', 'AbortError');
        if (ctl.signal.aborted) throw Error('Provider request timed out. Progress is saved.');
        throw e;
      } finally { clearTimeout(timer); signal?.removeEventListener('abort', abort); }
      if (delay) await WTAgent.sleep(delay, signal);
    }
    throw Error('The provider retry limit was reached. Progress is saved; resume when the API is available.');
  }
  window.WTProvider = {request};
})();
