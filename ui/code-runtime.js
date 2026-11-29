(function () {
  'use strict';
  function workerMain() {
    const send = self.postMessage.bind(self);
    const blocked = () => { throw Error('Network and external workers are disabled in this runtime.'); };
    self.fetch = async () => blocked(); self.XMLHttpRequest = self.WebSocket = self.EventSource = self.Worker = self.SharedWorker = blocked; self.importScripts = blocked;
    self.onmessage = async ({data}) => {
      const logs = [], tests = [], files = data.files, writes = {}, cache = Object.create(null);
      const text = v => { try { return typeof v === 'string' ? v : JSON.stringify(v); } catch { return String(v); } };
      let logSize = 0;
      const log = (...args) => { const line = args.map(text).join(' ').slice(0, 2000); if (logs.length < 200 && logSize < 32000) { logs.push(line); logSize += line.length; } };
      const console = {log, info: log, warn: log, error: log, debug: log};
      function normalize(name, from = '') {
        if (typeof name !== 'string' || name.startsWith('/') || /[\\:\x00-\x1f]/.test(name)) throw Error('Use a relative workspace path.');
        const parts = from ? from.split('/').slice(0, -1) : [];
        for (const part of name.split('/')) { if (part === '..') { if (!parts.length) throw Error('Path leaves workspace.'); parts.pop(); } else if (part && part !== '.') parts.push(part); }
        if (!parts.length || parts.some(p => ['__proto__', 'constructor', 'prototype'].includes(p))) throw Error('Invalid file path.'); return parts.join('/');
      }
      const fs = Object.freeze({
        readFile: name => { const key = normalize(name); if (!(key in files)) throw Error('File not found: ' + key); return files[key]; },
        writeFile: (name, content) => { const key = normalize(name); if (typeof content !== 'string' || content.length > 1024 * 1024) throw Error('Write a text file below 1 MB.'); files[key] = content; writes[key] = content; },
        exists: name => Object.hasOwn(files, normalize(name)), listFiles: () => Object.keys(files).sort()
      });
      const fail = message => { throw Error(message || 'Assertion failed'); };
      const assert = Object.assign((v, message) => { if (!v) fail(message); }, {
        ok: (v, message) => { if (!v) fail(message); },
        equal: (a, b, message) => { if (!Object.is(a, b)) fail(message || 'Expected ' + text(b) + ', received ' + text(a)); },
        deepEqual: (a, b, message) => {
          const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])])) : value;
          if (JSON.stringify(canonical(a)) !== JSON.stringify(canonical(b))) fail(message || 'Values are not deeply equal');
        },
        throws: (fn, pattern) => { let caught; try { fn(); } catch (e) { caught = e; } if (!caught || pattern && !pattern.test(String(caught.message))) fail('Expected a matching exception'); },
        rejects: async (fn, pattern) => { let caught; try { await fn(); } catch (e) { caught = e; } if (!caught || pattern && !pattern.test(String(caught.message))) fail('Expected a matching rejection'); }
      });
      const cases = [], test = (name, fn) => { if (typeof fn !== 'function' || cases.length >= 500) throw Error('Tests require a function; maximum 500 cases.'); cases.push({name: String(name), fn}); };
      function requireFile(request, from = '') {
        if (request === 'assert' || request === 'node:assert/strict') return assert;
        if (request === 'fs' || request === 'node:fs') return fs;
        if (request === 'test' || request === 'node:test') return test;
        const key = normalize(request, from), resolved = [key, key + '.js', key + '.json', key + '/index.js'].find(k => Object.hasOwn(files, k));
        if (!resolved) throw Error('Module not found: ' + request + '. Only workspace CommonJS/JSON modules and assert, fs, test are available.');
        if (cache[resolved]) return cache[resolved].exports;
        const module = {exports: {}}; cache[resolved] = module;
        if (resolved.endsWith('.json')) module.exports = JSON.parse(files[resolved]);
        else new Function('module', 'exports', 'require', 'console', 'fs', 'test', 'assert', files[resolved] + '\n//# sourceURL=workspace/' + encodeURI(resolved))(module, module.exports, n => requireFile(n, resolved), console, fs, test, assert);
        return module.exports;
      }
      try {
        let value;
        if (data.mode === 'tests') {
          const entries = data.paths?.length ? data.paths : Object.keys(files).filter(p => /(?:^|\/)[^/]+(?:\.test|\.spec)\.js$/.test(p));
          if (!entries.length) throw Error('No test files found. Add a .test.js or .spec.js file using test(name, fn) and assert.');
          for (const entry of entries) { try { requireFile(entry); } catch (e) { tests.push({name: entry + ' (load)', ok: false, error: e.message, stack: e.stack}); } }
        } else if (data.entry) value = await requireFile(data.entry);
        else value = await new (Object.getPrototypeOf(async function () {}).constructor)('require', 'console', 'fs', 'test', 'assert', data.code)(requireFile, console, fs, test, assert);
        for (const c of cases) {
          const started = performance.now();
          try { await c.fn(); tests.push({name: c.name, ok: true, milliseconds: performance.now() - started}); }
          catch (e) { tests.push({name: c.name, ok: false, error: e.message, stack: e.stack}); }
        }
        if (data.mode === 'tests' && !tests.length) throw Error('No tests registered. Use test(name, fn).');
        send({ok: tests.every(t => t.ok), exitCode: tests.every(t => t.ok) ? 0 : 1, logs, tests, value: text(value)?.slice(0, 16000) ?? null, writes: data.mode === 'tests' ? {} : writes});
      } catch (e) { send({ok: false, exitCode: 1, error: e.message, stack: String(e.stack || '').slice(0, 6000), logs, tests, writes: {}}); }
    };
  }
  async function execute({id, code, entry, paths, mode = 'execute', timeoutMs = 10000}, {signal, operationId} = {}) {
    const project = await WTWorkspace.get(id), snapshot = Object.fromEntries(Object.entries(project.files).map(([k, f]) => [k, f.content]));
    if (mode !== 'tests' && !entry && typeof code !== 'string') throw Error('Supply code or an entry path.');
    if (code?.length > 100000) throw Error('Save large scripts to a workspace file first.');
    const started = performance.now();
    const result = await new Promise((resolve, reject) => {
      const frame = document.createElement('iframe'), token = crypto.randomUUID(); frame.hidden = true; frame.sandbox = 'allow-scripts'; frame.setAttribute('aria-hidden', 'true');
      const bootstrap = `let worker;addEventListener('message',e=>{if(e.source!==parent||e.data.token!==${JSON.stringify(token)})return;if(e.data.stop){worker?.terminate();return;}if(worker)return;const url=URL.createObjectURL(new Blob([${JSON.stringify('(' + workerMain.toString() + ')();')}],{type:'text/javascript'}));worker=new Worker(url);URL.revokeObjectURL(url);worker.onmessage=e=>parent.postMessage({token:${JSON.stringify(token)},result:e.data},'*');worker.onerror=e=>parent.postMessage({token:${JSON.stringify(token)},result:{ok:false,exitCode:1,error:e.message}},'*');worker.postMessage(e.data.job);});parent.postMessage({token:${JSON.stringify(token)},ready:true},'*');`;
      frame.srcdoc = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' \'unsafe-eval\'; worker-src blob:; connect-src \'none\'"><script>' + bootstrap.replace(/<\/script/gi, '<\\/script') + '<\/script>';
      let timer;
      function cleanup() { clearTimeout(timer); removeEventListener('message', receive); signal?.removeEventListener('abort', abort); frame.contentWindow?.postMessage({token, stop: true}, '*'); frame.remove(); }
      function abort() { cleanup(); reject(new DOMException('Execution stopped.', 'AbortError')); }
      function receive(e) {
        if (e.source !== frame.contentWindow || e.data?.token !== token) return;
        if (e.data.ready) { frame.contentWindow.postMessage({token, job: {files: snapshot, code, entry, paths, mode}}, '*'); return; }
        if (!e.data.result || typeof e.data.result.ok !== 'boolean') return;
        cleanup(); resolve(e.data.result);
      }
      addEventListener('message', receive); signal?.addEventListener('abort', abort, {once: true});
      if (signal?.aborted) return abort();
      timer = setTimeout(() => { cleanup(); resolve({ok: false, exitCode: 124, error: 'Execution timed out. The worker was terminated.', tests: [], logs: [], writes: {}}); }, Math.max(100, Math.min(30000, Number(timeoutMs) || 10000)));
      document.body.append(frame);
    });
    signal?.throwIfAborted();
    let revision = project.revision;
    if (result.ok && Object.keys(result.writes || {}).length) {
      if ((await WTWorkspace.get(id)).revision !== revision) throw Error('Workspace changed during execution. Output was not applied.');
      const saved = await WTWorkspace.patch({id, expectedRevision: revision, edits: Object.entries(result.writes).map(([path, content]) => ({path, content, expectedVersion: project.files[path]?.version || 0}))}, operationId);
      revision = saved.revision; result.changed = saved.changed;
    }
    delete result.writes;
    result.revision = revision; result.milliseconds = Math.round(performance.now() - started);
    if (mode === 'tests' || ((entry || result.tests?.length) && !result.changed?.length)) {
      result.verification = await WTWorkspace.verify(id, revision, result);
    }
    return result;
  }
  window.WTCodeRuntime = {execute};
})();
