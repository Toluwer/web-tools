(function () {
  'use strict';
  let controller = null, current = null, database;
  const READ_ONLY = /^(?:read_|list_|search_|office_api$|time_now$|app_info$|calculate$|workspace_(?:read|files|search|diff|list|select)$|command_status$|update_plan$)/;
  const REPLAYABLE = new Set(['workspace_write', 'workspace_patch', 'workspace_delete', 'workspace_restore']);
  const defaults = {maxSteps: 80, maxTokens: 160000, maxMinutes: 20, contextCharacters: 160000};
  function db() {
    return database ||= new Promise((resolve, reject) => {
      const q = indexedDB.open('webtool-agent', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('runs', {keyPath: 'id'});
      q.onsuccess = () => resolve(q.result); q.onerror = () => reject(q.error);
    });
  }
  async function save(r) {
    const d = await db(); r.updated = Date.now();
    await new Promise((resolve, reject) => { const tx = d.transaction('runs', 'readwrite'); tx.objectStore('runs').put(r); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
    dispatchEvent(new CustomEvent('wt:run', {detail: summary(r)}));
  }
  async function load(id) {
    const d = await db(); return new Promise((resolve, reject) => { const q = d.transaction('runs').objectStore('runs').get(id); q.onsuccess = () => resolve(q.result); q.onerror = () => reject(q.error); });
  }
  function summary(r) {
    return {id: r.id, prompt: r.prompt, state: r.state, calls: r.calls, created: r.created, updated: r.updated, error: r.error, plan: r.plan || [], workspaceId: r.workspaceId, usage: r.usage, answer: r.answer, conversationId: r.conversationId};
  }
  async function list() {
    const d = await db(); return new Promise((resolve, reject) => { const q = d.transaction('runs').objectStore('runs').getAll(); q.onsuccess = () => resolve(q.result.map(summary).sort((a, b) => (b.updated || b.created) - (a.updated || a.created))); q.onerror = () => reject(q.error); });
  }
  function parse(text) { try { return JSON.parse(String(text || '').trim().replace(/^```(?:json)?\s*/, '').replace(/\s*```$/, '')); } catch { return null; } }
  function serialize(result) {
    return JSON.stringify(result ?? null, (k, v) => ['_images', '_card', '_file', '_deck', '_doc'].includes(k) ? undefined : v);
  }
  function validate(value, schema, name = 'arguments') {
    if (!schema) return;
    const type = schema.type;
    if (type === 'object') {
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error(name + ' must be an object.');
      for (const k of schema.required || []) if (value[k] === undefined) throw Error(name + '.' + k + ' is required.');
      for (const [k, v] of Object.entries(value)) {
        if (['__proto__', 'prototype', 'constructor'].includes(k)) throw Error('Unsafe argument key.');
        if (schema.additionalProperties === false && !Object.hasOwn(schema.properties || {}, k)) throw Error('Unknown argument: ' + k);
        if (schema.properties?.[k]) validate(v, schema.properties[k], name + '.' + k);
      }
    } else if (type === 'array') {
      if (!Array.isArray(value) || value.length > (schema.maxItems || 1000)) throw Error(name + ' must be an array within the item limit.');
      value.forEach((v, i) => validate(v, schema.items, name + '[' + i + ']'));
    } else if (type === 'integer' ? !Number.isInteger(value) : type === 'number' ? typeof value !== 'number' || !Number.isFinite(value) : type && typeof value !== type) throw Error(name + ' must be ' + type + '.');
    if (schema.enum && !schema.enum.includes(value)) throw Error(name + ' must be one of ' + schema.enum.join(', '));
    if (typeof value === 'string' && value.length > (schema.maxLength || 1500000)) throw Error(name + ' exceeds the size limit.');
  }
  function context(r, limit) {
    const full = r.messages;
    if (JSON.stringify(full).length <= limit) return full;
    // Cut only between complete turns. Signed native call batches stay intact.
    const groups = []; let group = [];
    for (const m of full.slice(r.seedLength)) {
      if (m.role === 'assistant' && group.length) { groups.push(group); group = []; }
      group.push(m);
    }
    if (group.length) groups.push(group);
    const kept = []; let size = 0;
    for (let i = groups.length - 1; i >= 0; i--) {
      const n = JSON.stringify(groups[i]).length;
      if (kept.length && size + n > limit * .55) break;
      kept.unshift(...groups[i]); size += n;
    }
    const receipts = (r.events || []).slice(-30).map(e => ({name: e.name, status: e.status, result: e.receipt?.slice(0, 700)}));
    const memory = {goal: r.prompt, plan: r.plan, workspaceId: r.workspaceId, buildId: r.buildId, recentSteps: receipts, note: 'Earlier full turns are checkpointed locally. Retrieve exact source with read tools; never infer file contents from this summary.'};
    return [full[0], {role: 'user', content: 'SAVED RUN CONTEXT\n' + JSON.stringify(memory)}, ...kept];
  }
  function sleep(ms, signal) {
    return new Promise((resolve, reject) => { signal?.throwIfAborted(); const abort = () => { clearTimeout(timer); reject(new DOMException('Stopped', 'AbortError')); }; const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve(); }, ms); signal?.addEventListener('abort', abort, {once: true}); });
  }
  async function completionIssue(r) {
    if (r.needsOffice && !r.outputSeen) return 'Finalize the requested Office file first.';
    if (r.plan.some(step => step.status !== 'completed')) return 'Complete the plan, or use finish_task to record what is blocked.';
    if (window.WTLocalRuntime?.pending(r.id)) return 'Local commands are still running. Use command_status to collect their results.';
    for (const id of r.changedWorkspaces) {
      const project = await WTWorkspace.get(id);
      if (!project.verification?.ok || project.verification.revision !== project.revision) {
        const label = JSON.stringify(project.title) + ' (' + id + ')';
        return 'Verify the current revision of ' + label + ' with project tests or a project entry point. If verification is unavailable, use finish_task to record the blocker.';
      }
    }
    return '';
  }
  async function run(prompt, prior, note, deps, resumeId) {
    if (controller) throw Error('Another AI run is active. Stop it or wait for it to finish.');
    const ctl = new AbortController(); controller = ctl; const signal = ctl.signal;
    const perform = async () => {
      let r;
      try {
        r = resumeId ? await load(resumeId) : {id: crypto.randomUUID(), created: Date.now(), prompt, calls: 0, messages: [{role: 'system', content: deps.system()}, ...(prior || []), {role: 'user', content: prompt}], state: 'running', events: [], plan: [], usage: {input: 0, output: 0, requests: 0}};
        if (!r) throw Error('Saved run not found.');
        if (resumeId && r.conversationId && deps.conversationId && r.conversationId !== deps.conversationId) throw Error('Open the original conversation before resuming this run.');
        current = r; r.events ||= []; r.plan ||= []; r.usage ||= {input: 0, output: 0, requests: 0}; r.seedLength ||= r.messages.length;
        r.changedWorkspaces ||= r.workspaceMutated && r.workspaceId ? [r.workspaceId] : [];
        r.workspaceId ||= deps.workspaceId; r.conversationId ||= deps.conversationId;
        r.needsOffice = /(?:create|make|generate|build|revise)\b/i.test(r.prompt) && /\b(?:docx|pptx|presentation|document|deck)\b/i.test(r.prompt);
        if (resumeId) {
          if (r.state === 'complete') return {text: r.answer, calls: r.calls, runId: r.id};
          delete r.finished; r.incomplete = 0; r.failedSteps = 0; r.repeats = 0;
        }
        async function refreshSystem() {
          r.messages[0] = {role: 'system', content: deps.system()};
          if (r.workspaceId && window.WTWorkspace) r.messages[0].content += await WTWorkspace.context(r.workspaceId);
        }
        r.state = 'running'; delete r.error;
        const budget = {...defaults};
        for (const [key, value] of Object.entries(deps.budget || {})) if (Object.hasOwn(defaults, key) && Number.isFinite(Number(value)) && Number(value) > 0) budget[key] = Number(value);
        const started = Date.now(), startCalls = r.calls, startTokens = r.usage.input + r.usage.output;
        let malformed = 0, retries = 0;
        async function checkpoint() { await save(r); signal.throwIfAborted(); }
        async function executePending() {
          const pending = r.pending;
          if (!pending) return;
          pending.id ||= crypto.randomUUID();
          for (const c of pending.calls) {
            if (c.status === 'done') continue;
            signal.throwIfAborted();
            if (r.calls - startCalls >= budget.maxSteps || Date.now() - started > budget.maxMinutes * 60000) throw Error('Run budget reached. Resume to continue from the saved step.');
            const wasExecuting = c.status === 'executing'; c.status = 'executing'; r.calls++;
            await checkpoint(); note?.('tool', {id: c.id, name: c.name, args: c.args});
            let result;
            try {
              if (wasExecuting && !READ_ONLY.test(c.name) && !REPLAYABLE.has(c.name)) {
                result = {error: 'This step was interrupted before its receipt was saved. Its outcome is unknown. Inspect saved state before deciding whether to repeat it.', outcomeUnknown: true};
              } else {
                const definition = deps.definitions?.().find(t => t.function.name === c.name)?.function;
                if (deps.definitions && !definition) throw Error('Unknown tool: ' + c.name);
                if (definition) validate(c.args, definition.parameters);
                if (c.name === 'update_plan') {
                  if (c.args.steps.filter(s => s.status === 'in_progress').length > 1) throw Error('Only one plan step can be in progress.');
                  r.plan = structuredClone(c.args.steps); result = {saved: true, plan: r.plan}; note?.('plan', r.plan);
                } else {
                  if (c.name === 'send_file' && deps.approve) {
                    r.state = 'awaiting-approval'; await save(r);
                    if (!await deps.approve(c, signal)) throw Error('The user declined sharing this file.');
                    r.state = 'running';
                  }
                  const args = c.name === 'create_build' ? {...c.args, brief: r.prompt + '\n\nProject plan: ' + (c.args.brief || '')} : c.args;
                  result = await deps.tool(c.name, args, {signal, runId: r.id, operationId: r.id + ':' + pending.id + ':' + c.id, workspaceId: r.workspaceId});
                }
              }
            } catch (e) {
              if (signal.aborted) throw e;
              result = {error: e.message};
            }
            if (c.name === 'create_build' && result?.id) r.buildId = result.id;
            if (result?._office) r.outputSeen = true;
            if (result?._workspaceId) {
              r.workspaceId = result._workspaceId;
              deps.onWorkspace?.(r.workspaceId);
            }
            if (r.workspaceId && (result?.changed?.length || (!result?.error && c.name === 'workspace_restore'))) {
              if (!r.changedWorkspaces.includes(r.workspaceId)) r.changedWorkspaces.push(r.workspaceId);
              delete r.finished;
            }
            const receipt = serialize(result), failed = !!(result?.error || result?.ok === false);
            c.status = 'done'; c.receipt = receipt;
            r.events.push({id: c.id, name: c.name, args: c.args, status: failed ? 'failed' : 'done', receipt, at: Date.now()});
            r.messages.push(pending.native ? {role: 'tool', tool_call_id: c.id, content: 'TOOL RESULT ' + c.name + ': ' + receipt} : {role: 'user', content: 'TOOL RESULT ' + c.name + ': ' + receipt});
            if (result?._images?.length) pending.images = [...(pending.images || []), ...result._images.map(i => ({type: 'image_url', image_url: {url: i.url}}))];
            const fingerprint = c.name + JSON.stringify(c.args);
            r.repeats = fingerprint === r.lastCall ? (r.repeats || 0) + 1 : 0; r.lastCall = fingerprint;
            r.failedSteps = failed ? (r.failedSteps || 0) + 1 : 0;
            // Persist receipts before honoring Stop, so resume cannot repeat an acknowledged write.
            await save(r); note?.('result', {id: c.id, name: c.name, args: c.args, res: result}); signal.throwIfAborted();
            if (r.repeats >= 3) throw Error('The same step repeated without progress. Review the saved run before resuming.');
            if (r.failedSteps >= 4) throw Error('Several consecutive tools failed. Review the errors and resume after correcting the cause.');
          }
          if (pending.images?.length) r.messages.push({role: 'user', content: [{type: 'text', text: 'Inspect these actual rendered pages. Repair issues before finalizing.'}, ...pending.images]});
          r.pending = null; await checkpoint();
        }
        for (;;) {
          await executePending(); await checkpoint();
          if (r.usage.input + r.usage.output - startTokens >= budget.maxTokens || Date.now() - started > budget.maxMinutes * 60000) throw Error('Run budget reached. Resume to continue with a fresh budget.');
          let out;
          try { await refreshSystem(); out = await deps.ask(context(r, budget.contextCharacters), note, signal); retries = 0; }
          catch (e) {
            if (signal.aborted) throw e;
            if (++retries > 2 || !/network|fetch|timeout|timed out|502|503|504/i.test(e.message)) throw e;
            note?.('wait', retries * 2); await sleep(retries * 2000, signal); continue;
          }
          signal.throwIfAborted(); r.usage.requests++; r.usage.input += Number(out?.usage?.prompt_tokens) || 0; r.usage.output += Number(out?.usage?.completion_tokens) || 0;
          const raw = String(out?.text || ''), json = parse(raw);
          if (out?.finishReason === 'length' || out?.invalidCalls) {
            if (++malformed >= 3) throw Error('The provider repeatedly returned incomplete responses. Resume to retry the saved request.');
            r.messages.push({role: 'user', content: 'The previous response was incomplete. No partial call ran. Return one tool call with complete arguments, or a final reply when the task is finished.'}); continue;
          }
          let calls = out?.tcs?.length ? structuredClone(out.tcs) : json?.tool ? [{id: 'call_' + crypto.randomUUID(), name: json.tool, args: typeof json.args === 'string' ? parse(json.args) : json.args || {}}] : [];
          if (!calls.length && r.needsOffice && !r.outputSeen) {
            const code = /```(?:javascript|js)\s*\n([\s\S]*?)\n```/.exec(raw);
            if (code) {
              if (!r.buildId) {
                calls = [{id: 'build_' + crypto.randomUUID(), name: 'create_build', args: {title: 'Office project', type: /presentation|pptx|deck/i.test(r.prompt) ? 'pptx' : 'docx', brief: r.prompt}}];
                r.messages.push({role: 'user', content: 'Save the complete source from this response in small write_build_file calls after creating the project:\n' + code[1]});
              } else calls = [{id: 'write_' + crypto.randomUUID(), name: 'write_build_file', args: {id: r.buildId, path: 'main.js', content: code[1]}}];
            }
          }
          if (!calls.length) {
            const answer = typeof json?.reply === 'string' ? json.reply : raw;
            let issue = '';
            if (!answer.trim()) issue = 'An empty reply cannot complete the request.';
            else if (/(?:"tool"\s*:|"tool_calls"\s*:|"args"\s*:)/.test(raw) && !json?.reply) issue = 'Return a complete valid tool call; incomplete tool data is not a final answer.';
            else if (r.finished !== 'blocked') issue = await completionIssue(r);
            if (issue) {
              r.incomplete = (r.incomplete || 0) + 1; if (r.incomplete > 3) throw Error(issue);
              r.messages.push({role: 'user', content: issue}); continue;
            }
            r.state = r.finished === 'blocked' ? 'blocked' : 'complete'; r.answer = answer; await save(r);
            return {text: r.answer, calls: r.calls, runId: r.id, usage: r.usage};
          }
          malformed = 0;
          if (calls.length > 32 || calls.some(c => !c || typeof c.name !== 'string' || !c.args || typeof c.args !== 'object' || Array.isArray(c.args))) throw Error('Invalid tool call batch. No calls were executed.');
          const ids = new Set();
          for (const c of calls) { c.id ||= 'call_' + crypto.randomUUID(); if (ids.has(c.id)) throw Error('Duplicate call ids in a provider response.'); ids.add(c.id); c.status = 'queued'; }
          const native = !!out?.tcs?.length;
          r.messages.push(native ? (out.message ? structuredClone(out.message) : {role: 'assistant', content: raw || null, tool_calls: calls.map(c => c.raw || {id: c.id, type: 'function', function: {name: c.name, arguments: JSON.stringify(c.args)}})}) : {role: 'assistant', content: JSON.stringify({tool: calls[0].name, args: calls[0].args})});
          r.pending = {id: crypto.randomUUID(), native, calls}; await checkpoint();
        }
      } catch (e) {
        const resumable = r && r === current;
        if (resumable) { r.state = signal.aborted || /budget reached/i.test(e.message) ? 'paused' : 'needs-attention'; r.error = e.message; await save(r); }
        const error = Error((signal.aborted ? 'Stopped.' : e.message) + (resumable ? ' Progress is saved. Open Runs to review or resume.' : ''));
        if (resumable) error.runId = r.id;
        throw error;
      }
    };
    try {
      if (navigator.locks) return await navigator.locks.request('webtool-agent-run', {ifAvailable: true}, lock => { if (!lock) throw Error('Another browser tab has an active AI run.'); return perform(); });
      return await perform();
    } finally { if (controller === ctl) controller = null; dispatchEvent(new Event('wt:run-idle')); }
  }
  async function finish({status, summary: text}) {
    if (!current || !controller) throw Error('No active run.');
    if (!['completed','blocked'].includes(status) || !text?.trim()) throw Error('Describe the result and verification or the blocker.');
    if (status === 'completed') {
      const issue = await completionIssue(current);
      if (issue) throw Error(issue);
    }
    current.finished = status; return {status, summary: text};
  }
  window.WTAgent = {run, list, load, validate, context, defaults, finish, sleep, project: () => controller ? current?.buildId : null, isOffice: () => !!(controller && current?.needsOffice), effort: () => controller ? 'high' : 'low', tools: defs => controller && current?.needsOffice ? defs.filter(t => !['create_document', 'create_presentation', 'create_file'].includes(t.function.name)) : defs, cancel: () => controller?.abort(), signal: () => controller?.signal, current: () => current?.id, active: () => !!controller};
})();
