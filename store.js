// Lagring: alt skrives først lokalt, og sendes til databasen når det er nett.
(function () {
  const cfg = window.GOLF_CONFIG;
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const testDb = local ? new URLSearchParams(location.search).get('db') : null;
  const dbUrl = (testDb || cfg.dbUrl || '').replace(/\/$/, '');
  const url = dbUrl ? `${dbUrl}/${cfg.trip}.json` : '';
  const KEY = 'golf:' + cfg.trip + (testDb ? ':test' : '');

  // Engangs nullstilling av lokalt lagrede data når reset-merket i config.js er endret.
  if (cfg.reset && localStorage.getItem('golf:reset:' + cfg.trip) !== cfg.reset) {
    Object.keys(localStorage).filter(k => k.startsWith('golf:' + cfg.trip) || k === 'golf:me:' + cfg.trip).forEach(k => localStorage.removeItem(k));
    localStorage.setItem('golf:reset:' + cfg.trip, cfg.reset);
  }

  const load = k => { try { return JSON.parse(localStorage.getItem(KEY + k)) || {}; } catch { return {}; } };
  let data = load(':data');
  let pending = load(':pending');
  let online = false, sending = false, source = null;
  const listeners = [];

  function setAt(obj, path, val) {
    const keys = path.split('/').filter(Boolean);
    if (!keys.length) return val && typeof val === 'object' ? val : {};
    let o = obj;
    for (const k of keys.slice(0, -1)) {
      if (!o[k] || typeof o[k] !== 'object') o[k] = {};
      o = o[k];
    }
    const last = keys[keys.length - 1];
    if (val === null || val === undefined) delete o[last];
    else o[last] = val;
    return obj;
  }
  const applyPending = () => { for (const [p, v] of Object.entries(pending)) data = setAt(data, p, structuredClone(v)); };
  function persist() {
    try {
      localStorage.setItem(KEY + ':data', JSON.stringify(data));
      localStorage.setItem(KEY + ':pending', JSON.stringify(pending));
    } catch (e) { console.warn('Kunne ikke lagre lokalt', e); }
  }
  const emit = () => listeners.forEach(f => f());

  async function flush() {
    if (!url || sending || !Object.keys(pending).length) return;
    sending = true;
    const batch = Object.assign({}, pending);
    let ok = false;
    try {
      const r = await fetch(url, { method: 'PATCH', body: JSON.stringify(batch) });
      ok = r.ok;
      if (ok) for (const k of Object.keys(batch)) if (pending[k] === batch[k]) delete pending[k];
    } catch { ok = false; }
    sending = false;
    online = ok;
    persist(); emit();
    if (ok && Object.keys(pending).length) flush();
  }

  function connect() {
    if (!url) return;
    if (source) source.close();
    source = new EventSource(url);
    const handle = patch => e => {
      const msg = JSON.parse(e.data);
      if (!msg) return;
      if (patch) for (const [k, v] of Object.entries(msg.data || {})) data = setAt(data, msg.path + '/' + k, v);
      else data = setAt(data, msg.path, msg.data);
      applyPending();
      online = true;
      persist(); emit(); flush();
    };
    source.addEventListener('put', handle(false));
    source.addEventListener('patch', handle(true));
    source.onerror = () => { online = false; emit(); };
  }

  window.Store = {
    get data() { return data; },
    get live() { return !!url; },
    get online() { return online; },
    get unsent() { return url ? Object.keys(pending).length : 0; },
    on(f) { listeners.push(f); },
    set(path, val) {
      // Fjerner ventende endringer under samme gren, ellers avviser databasen sendingen.
      for (const k of Object.keys(pending)) if (k.startsWith(path + '/')) delete pending[k];
      data = setAt(data, path, structuredClone(val));
      // Prøvescorer (uten database) skal aldri dukke opp i den ekte turen senere.
      if (url) pending[path] = val;
      persist(); emit(); flush();
    },
    start() { applyPending(); connect(); flush(); }
  };

  window.addEventListener('online', () => { connect(); flush(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { connect(); flush(); } });
  window.addEventListener('storage', e => { if (e.key === KEY + ':data') { data = load(':data'); emit(); } });
  setInterval(flush, 8000);
})();
