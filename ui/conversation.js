(function () {
  'use strict';
  let database, selected = 'main';
  try { selected = localStorage.getItem('webtool-active-conversation') || 'main'; } catch {}
  const db = () => database ||= new Promise((resolve, reject) => {
    const q = indexedDB.open('webtool-conversations', 2);
    q.onupgradeneeded = () => { if (!q.result.objectStoreNames.contains('chats')) q.result.createObjectStore('chats'); if (!q.result.objectStoreNames.contains('threads')) q.result.createObjectStore('threads', {keyPath: 'id'}); };
    q.onsuccess = () => resolve(q.result); q.onerror = () => reject(q.error);
  });
  function merge(a, b) {
    const rows = new Map();
    for (const m of [...a, ...b]) { const key = m.id || m.r + '|' + m.ts + '|' + m.x; rows.set(key, {...rows.get(key), ...m}); }
    return [...rows.values()].sort((a, b) => (a.ts || 0) - (b.ts || 0));
  }
  async function load(id = selected) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(['chats', 'threads']), q = tx.objectStore('threads').get(id);
      q.onsuccess = () => {
        if (q.result) resolve(q.result.messages || []);
        else if (id === 'main') { const old = tx.objectStore('chats').get('main'); old.onsuccess = () => resolve(old.result || []); old.onerror = () => reject(old.error); }
        else resolve([]);
      };
      q.onerror = () => reject(q.error);
    });
  }
  async function save(messages, clear = false, id = selected) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(['chats', 'threads'], 'readwrite'), store = tx.objectStore('threads'), q = store.get(id);
      q.onsuccess = () => {
        const row = q.result || {id, title: 'New conversation', created: Date.now()};
        row.messages = clear ? [] : merge(row.messages || [], messages);
        if (!row.named) row.title = row.messages.find(m => m.r === 'u')?.x.slice(0, 70) || 'New conversation';
        row.updated = Date.now(); store.put(row);
        if (id === 'main') tx.objectStore('chats').put(row.messages, 'main');
      };
      tx.oncomplete = () => { dispatchEvent(new Event('wt:conversations')); resolve(); }; tx.onerror = () => reject(tx.error);
    });
  }
  async function list() {
    const d = await db(); return new Promise((resolve, reject) => { const q = d.transaction('threads').objectStore('threads').getAll(); q.onsuccess = () => resolve(q.result.map(({messages, ...meta}) => ({...meta, count: messages?.length || 0})).sort((a, b) => b.updated - a.updated)); q.onerror = () => reject(q.error); });
  }
  async function create() { const id = crypto.randomUUID(); await save([], false, id); activate(id); return id; }
  function activate(id) { selected = id; try { localStorage.setItem('webtool-active-conversation', id); } catch {} }
  async function rename(id, title) { const d = await db(); await new Promise((resolve, reject) => { const tx = d.transaction('threads', 'readwrite'), store = tx.objectStore('threads'), q = store.get(id); q.onsuccess = () => { if (q.result) store.put({...q.result, title: String(title).slice(0, 120), named: true}); }; tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); }); dispatchEvent(new Event('wt:conversations')); }
  window.WTConversation = {load, save, merge, list, create, activate, rename, active: () => selected};
})();
