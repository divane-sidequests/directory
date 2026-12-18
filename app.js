'use strict';
(() => {
const STATUSES = ['Idea', 'To check', 'Shortlisted', 'Bought', 'Not suitable', 'Reference only'];
const STATUS_HELP = {
  'Idea': 'Saved for inspiration, not actively pursued',
  'To check': 'Worth checking price, size and availability',
  'Shortlisted': 'Strong candidate',
  'Bought': 'Purchased',
  'Not suitable': 'Checked and ruled out',
  'Reference only': 'Design benchmark, not a realistic buy',
};
const SECTIONS = {
  room:   { name: 'Room',        sub: 'Bedroom leads, grouped by wall and area', groupWord: 'Area' },
  future: { name: 'Future home', sub: 'Pieces for a future home',                 groupWord: 'Type' },
  shops:  { name: 'Shops',       sub: 'Your saved shops, by category',            groupWord: 'Category' },
};
const KEY = 'shopshelf.items.v1';
const UI_KEY = 'shopshelf.ui.v1';

// ---------- storage ----------
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { console.warn(e); }
  const seed = Array.isArray(window.SEED) ? window.SEED : [];
  const now = Date.now();
  return seed.map((it, i) => ({ ...it, added: it.added || now - i }));
}
let items = load();
function save() { localStorage.setItem(KEY, JSON.stringify(items)); }
save();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

const ui = Object.assign({ view: 'room', status: null, closed: {}, lastSection: 'room', lastGroup: {} },
  JSON.parse(localStorage.getItem(UI_KEY) || '{}'));
function saveUI() { localStorage.setItem(UI_KEY, JSON.stringify(ui)); }

// ---------- helpers ----------
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : '';
const ICON_LINK = '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" fill="none" stroke-width="2" stroke-linecap="round"/></svg>';
const ICON_IG = '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="5" fill="none" stroke-width="2"/><circle cx="12" cy="12" r="3.6" fill="none" stroke-width="2"/><circle cx="16.8" cy="7.2" r="1.1"/></svg>';
const ICON_X = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke-width="2.2" stroke-linecap="round"/></svg>';
const CHEV = '<svg class="chev" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function normUrl(u) {
  u = (u || '').trim();
  const m = u.match(/https?:\/\/\S+/i);
  if (m) return m[0];
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(u)) return 'https://' + u;
  return u;
}
function guessFromUrl(u) {
  try {
    const url = new URL(u);
    const host = url.hostname.replace(/^www\.|^m\.|^shop\./, '');
    if (/instagram\.com$/.test(host)) {
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length === 1) return { title: '@' + parts[0], label: 'Instagram' };
      return { title: '', label: 'Instagram post' };
    }
    if (/tiktok\.com$/.test(host)) return { title: '', label: 'TikTok' };
    const base = host.split('.').slice(0, host.split('.').length > 2 && /^(com|co)$/.test(host.split('.').slice(-2)[0]) ? -2 : -1).join(' ');
    const title = base.split(/[-\s.]/).filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
    return { title, label: url.pathname.length > 1 ? 'Product' : 'Website' };
  } catch { return { title: '', label: 'Link' }; }
}
function linkLabel(l) {
  if (l.label) return l.label;
  return guessFromUrl(l.url).label;
}
function groupsFor(section) {
  const seen = [];
  for (const it of items) if (it.section === section && it.group && !seen.includes(it.group)) seen.push(it.group);
  return seen;
}
function matches(it, q) {
  if (!q) return true;
  const hay = [it.title, it.subtitle, it.details, it.notes, it.price, it.group, it.source,
    ...(it.links || []).flatMap(l => [l.label, l.url])].join(' ').toLowerCase();
  return q.split(/\s+/).every(w => hay.includes(w));
}

// ---------- rendering ----------
const listEl = $('#list'), chipsEl = $('#chips'), searchEl = $('#search');

function render() {
  const view = ui.view;
  const q = searchEl.value.trim().toLowerCase();
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  $('#viewTitle').textContent = view === 'all' ? 'Everything' : SECTIONS[view].name;

  const inView = items.filter(it => view === 'all' || it.section === view);
  const searched = inView.filter(it => matches(it, q));
  const shown = searched.filter(it => !ui.status || it.status === ui.status);

  const total = inView.length;
  const short = inView.filter(i => i.status === 'Shortlisted').length;
  $('#viewSub').textContent = view === 'all'
    ? `${total} finds across room, future home and shops`
    : `${SECTIONS[view].sub} · ${total} saved${short ? `, ${short} shortlisted` : ''}`;

  // chips
  const counts = Object.fromEntries(STATUSES.map(s => [s, searched.filter(i => i.status === s).length]));
  chipsEl.innerHTML = `<button class="chip all ${!ui.status ? 'on' : ''}" data-chip="">All <span class="n">${searched.length}</span></button>` +
    STATUSES.filter(s => counts[s] || ui.status === s).map(s =>
      `<button class="chip ${ui.status === s ? 'on' : ''}" data-s="${s}" data-chip="${s}"><span class="dot"></span>${s} <span class="n">${counts[s]}</span></button>`).join('');

  if (!shown.length) {
    listEl.innerHTML = total
      ? `<div class="empty"><b>Nothing matches</b>Try another search or status.</div>`
      : items.length
        ? `<div class="empty"><b>Nothing saved here yet</b>Tap + to add your first find.</div>`
        : `<div class="empty"><b>Welcome to Shop Shelf</b>Tap + to add your first find, or load your saved finds from a backup file.<br><button class="txt-btn primary" style="margin-top:14px" data-first-restore>Load a backup file</button></div>`;
    return;
  }

  // group
  const order = view === 'all' ? ['room', 'future', 'shops'] : [view];
  let html = '';
  for (const sec of order) {
    const secItems = shown.filter(i => i.section === sec);
    const groups = groupsFor(sec).filter(g => secItems.some(i => i.group === g));
    for (const g of groups) {
      const gi = secItems.filter(i => i.group === g);
      const allInGroup = inView.filter(i => i.section === sec && i.group === g);
      const key = sec + '|' + g;
      const closed = ui.closed[key] && !q && !ui.status;
      const bar = STATUSES.map(s => {
        const n = allInGroup.filter(i => i.status === s).length;
        return n ? `<i data-s="${s}" style="flex:${n}"></i>` : '';
      }).join('');
      html += `<section class="group ${closed ? 'closed' : ''}" data-key="${esc(key)}">
        <button class="group-h" data-toggle="${esc(key)}">
          <span class="name">${view === 'all' ? `<span class="sec">${SECTIONS[sec].name}</span>` : ''}${esc(g)}</span>
          <span class="count">${gi.length}</span>${CHEV}
        </button>
        <div class="bar">${bar}</div>
        <div class="cards">${gi.map(cardHTML).join('')}</div>
      </section>`;
    }
  }
  listEl.innerHTML = html;
}

function cardHTML(it) {
  const links = (it.links || []).filter(l => safeUrl(l.url));
  const linkBtns = links.slice(0, 3).map(l =>
    `<a class="linkbtn" href="${esc(l.url)}" target="_blank" rel="noopener">${/instagram\.com/.test(l.url) ? ICON_IG : ICON_LINK}<span>${esc(linkLabel(l))}</span></a>`).join('') +
    (links.length > 3 ? `<span class="price">+${links.length - 3} more</span>` : '');
  return `<div class="card" data-s="${esc(it.status)}" data-id="${esc(it.id)}" role="button" tabindex="0">
    <div class="card-top">
      <div class="card-t">
        <div class="title">${esc(it.title || '(untitled)')}</div>
        ${it.subtitle ? `<div class="subtitle">${esc(it.subtitle)}</div>` : ''}
      </div>
      <button class="pill" data-s="${esc(it.status)}" data-status-for="${esc(it.id)}" aria-label="Change status">${esc(it.status)}</button>
    </div>
    ${it.details || it.notes ? `<div class="details">${esc(it.details || it.notes)}</div>` : ''}
    ${linkBtns || it.price ? `<div class="meta">${linkBtns}${it.price ? `<span class="price">${esc(it.price)}</span>` : ''}</div>` : ''}
  </div>`;
}

// ---------- sheet ----------
const sheet = $('#sheet'), scrim = $('#scrim');
let sheetDirty = null;
function openSheet(html, onMount) {
  sheet.innerHTML = '<div class="grab"></div>' + html;
  sheet.hidden = false; scrim.hidden = false;
  sheet.scrollTop = 0;
  document.body.style.overflow = 'hidden';
  onMount && onMount(sheet);
}
function closeSheet() {
  sheet.hidden = true; scrim.hidden = true; sheet.innerHTML = ''; sheetDirty = null;
  document.body.style.overflow = '';
}
scrim.addEventListener('click', () => { if (sheetDirty && sheetDirty()) return; closeSheet(); });

// status quick-picker
function openStatusPicker(id) {
  const it = items.find(i => i.id === id); if (!it) return;
  openSheet(`<div class="sheet-h"><h2>${esc(it.title)}</h2></div>
    <div class="picker">${STATUSES.map(s => `<button data-s="${s}" data-pick="${s}" class="${it.status === s ? 'cur' : ''}">${s}</button>`).join('')}</div>`,
    el => el.querySelectorAll('[data-pick]').forEach(b => b.addEventListener('click', () => {
      it.status = b.dataset.pick; it.updated = Date.now(); save(); closeSheet(); render();
    })));
}

// edit / add form
function openEditor(id, preset = {}) {
  const existing = id ? items.find(i => i.id === id) : null;
  const it = existing ? structuredClone(existing) : {
    id: uid(), section: ui.view === 'all' ? ui.lastSection : ui.view, status: 'Idea', links: [], ...preset,
  };
  if (!existing && !it.group) it.group = ui.lastGroup[it.section] || groupsFor(it.section)[0] || '';
  if (!it.links.length) it.links.push({ label: '', url: '' });
  const isNew = !existing;

  const html = `
    <div class="sheet-h">
      <button class="txt-btn" data-act="cancel">Cancel</button>
      <h2>${isNew ? 'New find' : 'Edit find'}</h2>
      <button class="txt-btn primary" data-act="save">Save</button>
    </div>
    <div class="field">
      <label for="f-url">Link</label>
      <div class="row">
        <input class="input" id="f-url" type="url" inputmode="url" placeholder="Paste a shop or product link" autocomplete="off" autocapitalize="off" value="${esc(it.links[0].url)}">
        ${navigator.clipboard && navigator.clipboard.readText ? '<button class="paste" data-act="paste">Paste</button>' : ''}
      </div>
    </div>
    <div class="field">
      <label for="f-title">Shop or item name</label>
      <input class="input" id="f-title" placeholder="e.g. IKEA BOAXEL" value="${esc(it.title)}">
    </div>
    <div class="field">
      <span class="lbl">Status</span>
      <div class="status-pick" id="f-status">${STATUSES.map(s => `<button type="button" data-s="${s}" class="${it.status === s ? 'on' : ''}">${s}</button>`).join('')}</div>
    </div>
    <div class="field">
      <span class="lbl">Where it goes</span>
      <div class="seg" id="f-section">${Object.entries(SECTIONS).map(([k, v]) => `<button type="button" data-sec="${k}" class="${it.section === k ? 'on' : ''}">${v.name}</button>`).join('')}</div>
    </div>
    <div class="field">
      <label for="f-group" id="f-group-l">${SECTIONS[it.section].groupWord}</label>
      <select id="f-group"></select>
      <input class="input" id="f-newgroup" placeholder="Name the new group" style="margin-top:8px" hidden>
    </div>
    <div class="field">
      <label for="f-details">Notes</label>
      <textarea id="f-details" placeholder="What caught your eye, size, colour, anything to remember">${esc(it.details || '')}</textarea>
    </div>
    <div class="field">
      <label for="f-sub">What it's for <span style="font-weight:400">(optional)</span></label>
      <input class="input" id="f-sub" placeholder="e.g. Wall-hung modular rails, or the seller" value="${esc(it.subtitle || '')}">
    </div>
    <div class="field">
      <label for="f-price">Price <span style="font-weight:400">(optional)</span></label>
      <input class="input" id="f-price" placeholder="e.g. S$118" value="${esc(it.price || '')}">
    </div>
    <div class="field">
      <label for="f-notes">More notes <span style="font-weight:400">(optional)</span></label>
      <textarea id="f-notes" placeholder="Follow-ups, questions to ask the seller">${esc(it.notes || '')}</textarea>
    </div>
    <div class="field">
      <span class="lbl">All links</span>
      <div class="links-edit" id="f-links"></div>
      <p class="hint">The first link is the one above. Add more for other products from the same shop.</p>
    </div>
    ${it.source ? `<p class="hint">Found in: ${esc(it.source)}</p>` : ''}
    ${isNew ? '' : '<button class="danger" data-act="delete">Delete this find</button>'}
  `;

  openSheet(html, el => {
    const urlEl = $('#f-url', el), titleEl = $('#f-title', el), groupEl = $('#f-group', el), newGroupEl = $('#f-newgroup', el);
    const linksEl = $('#f-links', el);
    let titleTouched = !!it.title;
    const startJSON = JSON.stringify(existing || null);

    function fillGroups() {
      const gs = groupsFor(it.section);
      if (it.group && !gs.includes(it.group)) gs.push(it.group);
      groupEl.innerHTML = gs.map(g => `<option ${g === it.group ? 'selected' : ''}>${esc(g)}</option>`).join('') +
        `<option value="__new">+ New ${SECTIONS[it.section].groupWord.toLowerCase()}…</option>`;
      if (!gs.length) { groupEl.value = '__new'; }
      newGroupEl.hidden = groupEl.value !== '__new';
      $('#f-group-l', el).textContent = SECTIONS[it.section].groupWord;
    }
    function renderLinks() {
      linksEl.innerHTML = it.links.map((l, i) => i === 0 ? '' : `
        <div class="link-row">
          <input class="input l-label" data-li="${i}" data-f="label" placeholder="Label" value="${esc(l.label)}">
          <input class="input" data-li="${i}" data-f="url" type="url" inputmode="url" autocapitalize="off" placeholder="https://" value="${esc(l.url)}">
          <button class="x" data-rm="${i}" aria-label="Remove link">${ICON_X}</button>
        </div>`).join('') + '<button class="add-link" data-act="addlink">+ Add another link</button>';
    }
    fillGroups(); renderLinks();

    function onUrl() {
      const u = normUrl(urlEl.value);
      it.links[0].url = u;
      if (!titleTouched && u) {
        const g = guessFromUrl(u);
        titleEl.value = g.title;
      }
    }
    urlEl.addEventListener('input', onUrl);
    urlEl.addEventListener('blur', () => { urlEl.value = normUrl(urlEl.value); onUrl(); });
    titleEl.addEventListener('input', () => { titleTouched = !!titleEl.value; });
    groupEl.addEventListener('change', () => { newGroupEl.hidden = groupEl.value !== '__new'; if (!newGroupEl.hidden) newGroupEl.focus(); });
    linksEl.addEventListener('input', e => { const i = e.target.dataset.li; if (i) it.links[i][e.target.dataset.f] = e.target.value; });

    $('#f-status', el).addEventListener('click', e => {
      const b = e.target.closest('button[data-s]'); if (!b) return;
      it.status = b.dataset.s;
      el.querySelectorAll('#f-status button').forEach(x => x.classList.toggle('on', x === b));
    });
    $('#f-section', el).addEventListener('click', e => {
      const b = e.target.closest('button[data-sec]'); if (!b || b.dataset.sec === it.section) return;
      it.section = b.dataset.sec;
      it.group = (it.section === existing?.section && existing?.group) || ui.lastGroup[it.section] || groupsFor(it.section)[0] || '';
      el.querySelectorAll('#f-section button').forEach(x => x.classList.toggle('on', x === b));
      fillGroups();
    });

    function collect() {
      it.title = titleEl.value.trim();
      it.details = $('#f-details', el).value.trim();
      it.subtitle = $('#f-sub', el).value.trim();
      it.price = $('#f-price', el).value.trim();
      it.notes = $('#f-notes', el).value.trim();
      it.links[0].url = normUrl(urlEl.value);
      if (!it.links[0].label && it.links[0].url) it.links[0].label = guessFromUrl(it.links[0].url).label;
      it.group = groupEl.value === '__new' ? newGroupEl.value.trim() : groupEl.value;
      const out = { ...it, links: it.links.map(l => ({ label: (l.label || '').trim(), url: normUrl(l.url) })).filter(l => l.url) };
      for (const k of ['details', 'subtitle', 'price', 'notes']) if (!out[k]) delete out[k];
      return out;
    }
    sheetDirty = () => {
      if (isNew) return !!(urlEl.value || titleEl.value) && !confirmLeave();
      return JSON.stringify(collect()) !== startJSON && !confirmLeave();
    };
    let leaveArmed = false;
    function confirmLeave() {
      if (leaveArmed) return true;
      leaveArmed = true; toast('Unsaved changes. Tap outside again to discard.');
      setTimeout(() => { leaveArmed = false; }, 2500);
      return false;
    }

    el.addEventListener('click', async e => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      const rm = e.target.closest('[data-rm]')?.dataset.rm;
      if (rm) { collect(); it.links.splice(+rm, 1); renderLinks(); return; }
      if (act === 'cancel') { sheetDirty = null; closeSheet(); }
      if (act === 'addlink') { collect(); it.links.push({ label: '', url: '' }); renderLinks(); linksEl.querySelector(`[data-li="${it.links.length - 1}"][data-f="url"]`)?.focus(); }
      if (act === 'paste') {
        try {
          const t = await navigator.clipboard.readText();
          if (t) { urlEl.value = normUrl(t); onUrl(); if (!titleEl.value) titleEl.focus(); }
        } catch { urlEl.focus(); toast('Long-press the link box and choose Paste'); }
      }
      if (act === 'save') {
        const out = collect();
        if (!out.title && !out.links.length) { toast('Add a link or a name first'); titleEl.focus(); return; }
        if (!out.title) out.title = guessFromUrl(out.links[0].url).title || out.links[0].label || 'Untitled find';
        if (!out.group) out.group = 'Unsorted';
        out.updated = Date.now();
        if (isNew) { out.added = Date.now(); items.unshift(out); }
        else items[items.findIndex(i => i.id === out.id)] = out;
        ui.lastSection = out.section; ui.lastGroup[out.section] = out.group;
        ui.closed[out.section + '|' + out.group] = false;
        if (isNew && ui.view !== 'all' && ui.view !== out.section) ui.view = out.section;
        if (ui.status && ui.status !== out.status) ui.status = null;
        save(); saveUI(); sheetDirty = null; closeSheet(); render();
        toast(isNew ? `Saved to ${out.group}` : 'Saved');
      }
      if (act === 'delete') {
        const b = e.target.closest('.danger');
        if (!b.classList.contains('armed')) { b.classList.add('armed'); b.textContent = 'Tap again to delete'; return; }
        const idx = items.findIndex(i => i.id === it.id);
        const [removed] = items.splice(idx, 1);
        save(); sheetDirty = null; closeSheet(); render();
        toast('Deleted', 'Undo', () => { items.splice(idx, 0, removed); save(); render(); });
      }
    });

    if (isNew && !it.links[0].url) setTimeout(() => urlEl.focus(), 50);
  });
}

// menu: backup, legend
function openMenu() {
  const counts = STATUSES.map(s => [s, items.filter(i => i.status === s).length]);
  openSheet(`
    <div class="sheet-h"><h2>Shop Shelf</h2><button class="txt-btn" data-act="close">Done</button></div>
    <span class="lbl">What the colours mean</span>
    <div class="legend">${counts.map(([s, n]) => `<div><span class="pill" data-s="${s}">${s} · ${n}</span>${STATUS_HELP[s]}</div>`).join('')}</div>
    <span class="lbl" style="margin-top:18px">Your data</span>
    <p class="hint" style="margin:0 2px 10px">Everything is saved on this phone only. Save a backup now and then, for example to iCloud Drive.</p>
    <button class="menu-item" data-act="export">⬇︎<span>Save a backup<small>${items.length} finds as a .json file</small></span></button>
    <button class="menu-item" data-act="import">⬆︎<span>Restore from a backup<small>Replaces what's here with the file's finds</small></span></button>
    <input type="file" id="importFile" accept=".json,application/json" hidden>
  `, el => {
    el.addEventListener('click', async e => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'close') closeSheet();
      if (act === 'export') exportBackup();
      if (act === 'import') $('#importFile', el).click();
    });
    $('#importFile', el).addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        const arr = Array.isArray(data) ? data : data.items;
        if (!Array.isArray(arr)) throw new Error('No finds in that file');
        const clean = arr.filter(x => x && x.title !== undefined && SECTIONS[x.section]).map(x => ({
          ...x, id: x.id || uid(), status: STATUSES.includes(x.status) ? x.status : 'Idea',
          links: Array.isArray(x.links) ? x.links.filter(l => l && l.url) : [], group: x.group || 'Unsorted',
        }));
        if (!clean.length) throw new Error('No finds in that file');
        const prev = items;
        items = clean; save(); closeSheet(); render();
        toast(`Restored ${clean.length} finds`, 'Undo', () => { items = prev; save(); render(); });
      } catch (err) { toast('Could not read that file: ' + err.message); }
    });
  });
}
async function exportBackup() {
  const stamp = new Date().toISOString().slice(0, 10);
  const name = `shop-shelf-backup-${stamp}.json`;
  const blob = new Blob([JSON.stringify({ app: 'Shop Shelf', version: 1, exported: new Date().toISOString(), items }, null, 1)], { type: 'application/json' });
  const file = new File([blob], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// toast
let toastT;
function toast(msg, actLabel, act) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${actLabel ? `<button>${esc(actLabel)}</button>` : ''}`;
  t.hidden = false;
  if (actLabel) t.querySelector('button').onclick = () => { t.hidden = true; act(); };
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, actLabel ? 5000 : 2200);
}

// ---------- events ----------
$('#tabs').addEventListener('click', e => {
  const b = e.target.closest('button[data-view]'); if (!b) return;
  if (ui.view === b.dataset.view) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  ui.view = b.dataset.view; ui.status = null; saveUI(); render(); window.scrollTo(0, 0);
});
chipsEl.addEventListener('click', e => {
  const b = e.target.closest('[data-chip]'); if (!b) return;
  ui.status = b.dataset.chip || null;
  saveUI(); render();
});
searchEl.addEventListener('input', render);
listEl.addEventListener('click', e => {
  if (e.target.closest('a')) return;
  if (e.target.closest('[data-first-restore]')) { openMenu(); setTimeout(() => $('#importFile')?.click(), 0); return; }
  const st = e.target.closest('[data-status-for]');
  if (st) { openStatusPicker(st.dataset.statusFor); return; }
  const tg = e.target.closest('[data-toggle]');
  if (tg) { const k = tg.dataset.toggle; ui.closed[k] = !ui.closed[k]; saveUI(); render(); return; }
  const card = e.target.closest('.card');
  if (card) openEditor(card.dataset.id);
});
$('#addBtn').addEventListener('click', () => openEditor(null));
$('#menuBtn').addEventListener('click', openMenu);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) closeSheet(); });

// Shared or bookmarked add link: ?add=URL&title=...
const params = new URLSearchParams(location.search);
render();
if (params.get('add') || params.get('url') || params.get('text')) {
  const u = normUrl(params.get('add') || params.get('url') || params.get('text') || '');
  history.replaceState(null, '', location.pathname);
  const g = guessFromUrl(u);
  openEditor(null, { links: [{ label: g.label, url: u }], title: params.get('title') || g.title });
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
})();
