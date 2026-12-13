// Long-term memory on this device (IndexedDB). Stores: memory, chat, tasks, files.
const STORES = ['memory', 'chat', 'tasks', 'files'];
let dbp;
const db = () => dbp ||= new Promise((ok, no) => {
  const r = indexedDB.open('hassan', 1);
  r.onupgradeneeded = () => STORES.forEach(s => r.result.createObjectStore(s, { keyPath: 'id', autoIncrement: true }));
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});

async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((ok, no) => {
    const t = d.transaction(store, mode), req = fn(t.objectStore(store));
    t.oncomplete = () => ok(req?.result);
    t.onerror = t.onabort = () => no(t.error);
  });
}

export const all = s => tx(s, 'readonly', o => o.getAll());
export const add = (s, v) => tx(s, 'readwrite', o => o.add({ ...v, time: v.time || Date.now() }));
export const put = (s, v) => tx(s, 'readwrite', o => o.put(v));
export const del = (s, id) => tx(s, 'readwrite', o => o.delete(id));
export const clear = s => tx(s, 'readwrite', o => o.clear());

export async function exportAll() {
  const out = { app: 'HASSAN@', version: 1 };
  for (const s of STORES) out[s] = await all(s);
  return out;
}

export async function importAll(data) {
  if (data?.app !== 'HASSAN@') throw new Error('Ye HASSAN@ ki backup file nahi hai');
  for (const s of STORES) {
    if (!Array.isArray(data[s])) continue;
    await clear(s);
    for (const v of data[s]) await put(s, v);
  }
}
