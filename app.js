'use strict';
/* Halo Focus: vanilla JS PWA. All state lives in localStorage on the device. */

const KEY = 'halo.state.v1';
const DAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DEFAULT_APPS = [
  ['Instagram', '📸', 'instagram.com'], ['TikTok', '🎵', 'tiktok.com'], ['YouTube', '▶️', 'youtube.com'],
  ['X', '✖️', 'x.com'], ['Snapchat', '👻', null], ['Reddit', '👽', 'reddit.com'],
  ['Facebook', '📘', 'facebook.com'], ['Netflix', '🎬', 'netflix.com'], ['Discord', '💬', null],
];

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Math.random().toString(36).slice(2, 9);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function defaultState() {
  return {
    apps: DEFAULT_APPS.map(([name, emoji], i) => ({ id: uid(), name, emoji, blocked: i < 3 })),
    sites: ['instagram.com', 'tiktok.com', 'youtube.com'],
    schedules: [],
    session: null,        // { start, end, hard }
    history: [],          // { start, end, planned, completed }
    duration: 25,
    hard: false,
  };
}
function load() {
  try { return Object.assign(defaultState(), JSON.parse(localStorage.getItem(KEY)) || {}); }
  catch { return defaultState(); }
}
let state = load();
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} }

/* ---------- time helpers ---------- */
const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const fmtClock = (min) => {
  const h = Math.floor(min / 60) % 24, m = min % 60;
  const ap = h >= 12 ? 'PM' : 'AM', hh = ((h + 11) % 12) + 1;
  return `${hh}:${String(m).padStart(2, '0')} ${ap}`;
};
const fmtDur = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
};
const fmtMins = (min) => (min >= 60 ? `${Math.floor(min / 60)}h ${Math.round(min % 60)}m` : `${Math.round(min)}m`);

/** Returns ms remaining if schedule covers `now`, else 0. Handles overnight windows (e.g. 22:00–07:00). */
function scheduleRemaining(s, now = new Date()) {
  if (!s.enabled) return 0;
  const start = toMin(s.start), end = toMin(s.end);
  const cur = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const today = now.getDay(), yesterday = (today + 6) % 7;
  let remainingMin = 0;
  if (start < end) {
    if (s.days.includes(today) && cur >= start && cur < end) remainingMin = end - cur;
  } else if (start > end) {
    if (s.days.includes(today) && cur >= start) remainingMin = 24 * 60 - cur + end;
    else if (s.days.includes(yesterday) && cur < end) remainingMin = end - cur;
  }
  return remainingMin * 60000;
}

/** Current blocking status, merging the manual session and any running schedules. */
function status(now = Date.now()) {
  const sess = state.session && state.session.end > now ? state.session : null;
  let until = sess ? sess.end : 0, hard = !!(sess && sess.hard), source = sess ? 'session' : null, name = null;
  for (const s of state.schedules) {
    const rem = scheduleRemaining(s, new Date(now));
    if (rem > 0) {
      if (s.hard) hard = true;
      if (now + rem > until) { until = now + rem; source = source || 'schedule'; name = s.name; }
    }
  }
  return { active: until > now, until, hard, source, name, sess };
}
const isLocked = () => status().hard;

/* ---------- navigation ---------- */
function go(view) {
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${view}`));
  $$('.tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.go === view));
  window.scrollTo(0, 0);
  render();
}
document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-go]');
  if (t) { e.preventDefault(); go(t.dataset.go); }
});

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2200);
}
function guard() {
  if (isLocked()) { toast('🔒 Locked by Hard Mode'); navigator.vibrate?.(60); return false; }
  return true;
}

/* ---------- Focus ---------- */
$('#durChips').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  state.duration = Number(b.dataset.min); save(); render();
});
$('#hardToggle').addEventListener('change', (e) => { state.hard = e.target.checked; save(); });

$('#startBtn').addEventListener('click', () => {
  const now = Date.now();
  state.session = { start: now, end: now + state.duration * 60000, hard: state.hard };
  save(); navigator.vibrate?.(30);
  toast(state.hard ? '🔒 Hard Mode session started' : 'Session started');
  render();
});

let quitTimer;
$('#endBtn').addEventListener('click', () => {
  const st = status();
  if (st.hard) return guard();
  if (!state.session) return;
  const { start, end } = state.session;
  $('#quitPct').textContent = Math.round(((Date.now() - start) / (end - start)) * 100) + '%';
  const btn = $('#quitConfirm'); let n = 10;
  btn.disabled = true; btn.textContent = `Wait ${n}s…`;
  clearInterval(quitTimer);
  quitTimer = setInterval(() => {
    n--; if (n > 0) { btn.textContent = `Wait ${n}s…`; return; }
    clearInterval(quitTimer); btn.disabled = false; btn.textContent = 'End session';
  }, 1000);
  $('#quitSheet').classList.remove('hidden');
});
$('#quitCancel').addEventListener('click', () => { clearInterval(quitTimer); $('#quitSheet').classList.add('hidden'); });
$('#quitConfirm').addEventListener('click', () => {
  if (isLocked()) return guard();
  finishSession(false);
  $('#quitSheet').classList.add('hidden');
  toast('Session ended early');
});

function finishSession(completed) {
  const s = state.session; if (!s) return;
  state.history.unshift({ start: s.start, end: completed ? s.end : Date.now(), planned: s.end - s.start, completed });
  state.history = state.history.slice(0, 200);
  state.session = null; save(); render();
}

/* ---------- Block lists ---------- */
$('#appList').addEventListener('change', (e) => {
  const id = e.target.dataset.id; if (!id) return;
  if (!guard()) { e.target.checked = !e.target.checked; return; }
  const a = state.apps.find((x) => x.id === id); a.blocked = e.target.checked; save(); render();
});
$('#appList').addEventListener('click', (e) => {
  const id = e.target.closest('.x')?.dataset.id; if (!id || !guard()) return;
  state.apps = state.apps.filter((a) => a.id !== id); save(); render();
});
$('#addAppForm').addEventListener('submit', (e) => {
  e.preventDefault(); if (!guard()) return;
  const name = $('#addAppInput').value.trim(); if (!name) return;
  state.apps.push({ id: uid(), name: name.slice(0, 30), emoji: '📱', blocked: true });
  $('#addAppInput').value = ''; save(); render();
});
$('#siteList').addEventListener('click', (e) => {
  const site = e.target.closest('.x')?.dataset.site; if (!site || !guard()) return;
  state.sites = state.sites.filter((s) => s !== site); save(); render();
});
$('#addSiteForm').addEventListener('submit', (e) => {
  e.preventDefault(); if (!guard()) return;
  let v = $('#addSiteInput').value.trim().toLowerCase()
    .replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(v)) return toast('Enter a domain like example.com');
  if (!state.sites.includes(v)) state.sites.push(v);
  $('#addSiteInput').value = ''; save(); render();
});

/* ---------- Schedules ---------- */
let editingId = null, sheetDays = [];
function openSched(s) {
  editingId = s ? s.id : null;
  $('#schedSheetTitle').textContent = s ? 'Edit schedule' : 'New schedule';
  $('#sName').value = s ? s.name : 'Deep Work';
  $('#sStart').value = s ? s.start : '09:00';
  $('#sEnd').value = s ? s.end : '17:00';
  $('#sHard').checked = s ? s.hard : false;
  sheetDays = s ? [...s.days] : [1, 2, 3, 4, 5];
  renderDays();
  $('#schedSheet').classList.remove('hidden');
}
function renderDays() {
  $('#sDays').innerHTML = DAY.map((d, i) => `<button type="button" data-d="${i}" class="${sheetDays.includes(i) ? 'on' : ''}">${d}</button>`).join('');
}
$('#sDays').addEventListener('click', (e) => {
  const d = e.target.dataset.d; if (d == null) return;
  const n = Number(d); sheetDays = sheetDays.includes(n) ? sheetDays.filter((x) => x !== n) : [...sheetDays, n];
  renderDays();
});
$('#newSchedBtn').addEventListener('click', () => { if (guard()) openSched(null); });
$('#schedCancel').addEventListener('click', () => $('#schedSheet').classList.add('hidden'));
$('#schedSheet').addEventListener('click', (e) => { if (e.target.id === 'schedSheet') $('#schedSheet').classList.add('hidden'); });
$('#schedForm').addEventListener('submit', (e) => {
  e.preventDefault(); if (!guard()) return;
  if (!sheetDays.length) return toast('Pick at least one day');
  if ($('#sStart').value === $('#sEnd').value) return toast('Start and end must differ');
  const data = { name: $('#sName').value.trim() || 'Focus', start: $('#sStart').value, end: $('#sEnd').value, days: sheetDays.sort(), hard: $('#sHard').checked };
  if (editingId) Object.assign(state.schedules.find((s) => s.id === editingId), data);
  else state.schedules.push({ id: uid(), enabled: true, ...data });
  save(); $('#schedSheet').classList.add('hidden'); render(); toast('Schedule saved');
});
$('#schedList').addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  if (!guard()) return;
  const s = state.schedules.find((x) => x.id === b.dataset.id);
  if (b.dataset.act === 'edit') openSched(s);
  if (b.dataset.act === 'del' && confirm(`Delete "${s.name}"?`)) { state.schedules = state.schedules.filter((x) => x !== s); save(); render(); }
});
$('#schedList').addEventListener('change', (e) => {
  const id = e.target.dataset.id; if (!id) return;
  if (!guard()) { e.target.checked = !e.target.checked; return; }
  state.schedules.find((x) => x.id === id).enabled = e.target.checked; save(); render();
});

/* ---------- Setup ---------- */
// Schedules are packed into each shield link so the Safari page can decide on its own,
// because a Home Screen web app and Safari keep separate storage on iOS.
function packSchedules() {
  const packed = state.schedules.filter((s) => s.enabled)
    .map((s) => [s.days.reduce((m, d) => m | (1 << d), 0), toMin(s.start), toMin(s.end), s.hard ? 1 : 0]);
  return btoa(JSON.stringify(packed)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unpackSchedules(str) {
  try {
    const json = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(json).map(([mask, st, en, hard]) => ({
      enabled: true, hard: !!hard, name: 'Scheduled block',
      days: [0, 1, 2, 3, 4, 5, 6].filter((d) => mask & (1 << d)),
      start: `${String(Math.floor(st / 60)).padStart(2, '0')}:${String(st % 60).padStart(2, '0')}`,
      end: `${String(Math.floor(en / 60)).padStart(2, '0')}:${String(en % 60).padStart(2, '0')}`,
    }));
  } catch { return []; }
}
function shieldLink(app) {
  const base = location.origin + location.pathname.replace(/[^/]*$/, '');
  return `${base}?shield=${encodeURIComponent(app)}&s=${packSchedules()}`;
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Copied'); }
  catch { prompt('Copy this:', text); }
}
$('#shortcutLinks').addEventListener('click', (e) => { const b = e.target.closest('[data-copy]'); if (b) copy(b.dataset.copy); });
$('#copySites').addEventListener('click', () => copy(state.sites.join('\n')));
$('#resetBtn').addEventListener('click', () => {
  if (!guard()) return;
  if (confirm('Erase all Halo data on this device?')) { state = defaultState(); save(); render(); toast('Reset'); }
});

/* ---------- Render ---------- */
function render() {
  const st = status(), now = Date.now(), locked = st.hard;
  document.body.classList.toggle('locked', locked);

  // auto-complete finished sessions
  if (state.session && state.session.end <= now) { finishSession(true); toast('🎉 Session complete'); return; }

  const h = new Date().getHours();
  $('#greeting').textContent = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  $('#streak').textContent = streak();

  // Focus view
  $$('#durChips button').forEach((b) => b.classList.toggle('on', Number(b.dataset.min) === state.duration));
  $('#hardToggle').checked = state.hard;
  const orb = $('#orb'), ring = $('#ringFg');
  orb.classList.toggle('running', st.active);
  orb.classList.toggle('locked', locked);
  $('#lockBanner').classList.toggle('hidden', !locked);
  $('#setupCard').classList.toggle('hidden', st.active);
  $('#startBtn').classList.toggle('hidden', st.active);
  $('#endBtn').classList.toggle('hidden', !st.sess || st.hard);
  if (st.active) {
    $('#timer').textContent = fmtDur(st.until - now);
    $('#timerSub').textContent = st.source === 'schedule' ? `${st.name} · until ${new Date(st.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : (st.hard ? 'Hard Mode · stay strong' : 'Focusing');
    const total = st.sess ? st.sess.end - st.sess.start : st.until - now;
    ring.style.strokeDashoffset = String(578 * ((st.until - now) / Math.max(total, 1)));
  } else {
    $('#timer').textContent = fmtDur(state.duration * 60000);
    $('#timerSub').textContent = 'Ready when you are';
    ring.style.strokeDashoffset = '578';
  }
  const blockedApps = state.apps.filter((a) => a.blocked);
  $('#blockSummary').innerHTML = [...blockedApps.map((a) => `<span>${a.emoji} ${esc(a.name)}</span>`), ...state.sites.map((s) => `<span>🌐 ${esc(s)}</span>`)].join('') || '<span class="muted">Nothing selected</span>';

  // Lock notes
  $$('.lock-note').forEach((n) => n.classList.toggle('hidden', !locked));

  // Block lists
  $('#appList').innerHTML = state.apps.map((a) => `
    <div class="item"><div class="ico">${a.emoji}</div><div class="grow">${esc(a.name)}</div>
      <label class="switch"><input type="checkbox" data-id="${a.id}" ${a.blocked ? 'checked' : ''} ${locked ? 'disabled' : ''}><span></span></label>
      ${locked ? '' : `<button class="x" data-id="${a.id}" aria-label="Remove">×</button>`}
    </div>`).join('');
  $('#siteList').innerHTML = state.sites.map((s) => `
    <div class="item"><div class="ico">🌐</div><div class="grow">${esc(s)}</div>
      ${locked ? '' : `<button class="x" data-site="${esc(s)}" aria-label="Remove">×</button>`}</div>`).join('') || '<p class="muted small">No websites yet.</p>';
  $('#addAppForm').classList.toggle('hidden', locked);
  $('#addSiteForm').classList.toggle('hidden', locked);

  // Schedules
  $('#schedEmpty').classList.toggle('hidden', state.schedules.length > 0);
  $('#newSchedBtn').disabled = locked;
  $('#schedList').innerHTML = state.schedules.map((s) => {
    const live = scheduleRemaining(s) > 0;
    return `<div class="card sched ${live ? 'active-now' : ''}">
      <div class="row between"><h3>${esc(s.name)}${s.hard ? '<span class="pill hot">HARD</span>' : ''}${live ? '<span class="pill live">ACTIVE</span>' : ''}</h3>
        <label class="switch"><input type="checkbox" data-id="${s.id}" ${s.enabled ? 'checked' : ''} ${locked ? 'disabled' : ''}><span></span></label></div>
      <div class="time">${fmtClock(toMin(s.start))} – ${fmtClock(toMin(s.end))}</div>
      <div class="muted small">${DAY.map((d, i) => (s.days.includes(i) ? `<b style="color:var(--text)">${d}</b>` : d)).join(' ')}</div>
      ${locked ? '' : `<div class="sched-actions"><button class="btn small-btn" data-act="edit" data-id="${s.id}">Edit</button><button class="btn small-btn danger" data-act="del" data-id="${s.id}">Delete</button></div>`}
    </div>`;
  }).join('');

  // Insights
  renderInsights();

  // Setup
  $('#shortcutLinks').innerHTML = blockedApps.map((a) => {
    const link = shieldLink(a.name);
    return `<div class="item"><div class="ico">${a.emoji}</div><div class="grow small">${esc(a.name)}<br><span class="muted">${esc(link.slice(0, 48))}…</span></div>
      <button class="btn small-btn" data-copy="${esc(link)}">Copy</button></div>`;
  }).join('') || '<p class="muted small">Turn on some apps in the Block list first.</p>';
  $('#siteCopy').textContent = state.sites.join('\n') || '(no websites)';
  $('#resetBtn').disabled = locked;
}

function sessionMinutes(h) { return (h.end - h.start) / 60000; }
function renderInsights() {
  const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); };
  const today = startOfDay(Date.now());
  const sumSince = (t) => state.history.filter((h) => h.start >= t).reduce((a, h) => a + sessionMinutes(h), 0);
  $('#stToday').textContent = fmtMins(sumSince(today));
  $('#stWeek').textContent = fmtMins(sumSince(today - 6 * 864e5));
  $('#stCount').textContent = state.history.length;
  $('#stRate').textContent = state.history.length ? Math.round((state.history.filter((h) => h.completed).length / state.history.length) * 100) + '%' : '–';
  const days = [...Array(7)].map((_, i) => {
    const t = today - (6 - i) * 864e5;
    return { label: DAY[new Date(t).getDay()], min: state.history.filter((h) => h.start >= t && h.start < t + 864e5).reduce((a, h) => a + sessionMinutes(h), 0) };
  });
  const max = Math.max(30, ...days.map((d) => d.min));
  $('#bars').innerHTML = days.map((d) => `<div class="bar"><i style="height:${(d.min / max) * 100}%"></i><span>${d.label}</span></div>`).join('');
  $('#historyList').innerHTML = state.history.slice(0, 15).map((h) => `
    <div class="item"><div class="ico">${h.completed ? '✅' : '⏹'}</div>
      <div class="grow small">${fmtMins(sessionMinutes(h))} focus<br><span class="muted">${new Date(h.start).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</span></div></div>`).join('') || '<p class="muted small">Your sessions will show up here.</p>';
}
function streak() {
  const days = new Set(state.history.filter((h) => h.completed).map((h) => new Date(h.start).toDateString()));
  let n = 0; const d = new Date();
  if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1);
  while (days.has(d.toDateString())) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/* ---------- Shield mode (?shield=AppName&s=...) ---------- */
function runShield(app, packed) {
  const shield = $('#shield');
  shield.classList.remove('hidden');
  $('#app').classList.add('hidden'); $('.tabbar').classList.add('hidden');
  $('#shieldApp').textContent = app;
  const urlScheds = packed ? unpackSchedules(packed) : [];
  const blockedLocally = state.apps.some((a) => a.blocked && a.name.toLowerCase() === app.toLowerCase());

  const tick = () => {
    const now = Date.now();
    const local = blockedLocally ? status(now) : { active: false };
    let until = local.active ? local.until : 0, hard = local.active && local.hard;
    for (const s of urlScheds) {
      const rem = scheduleRemaining(s, new Date(now));
      if (rem > 0) { until = Math.max(until, now + rem); hard = hard || s.hard; }
    }
    const blocked = until > now;
    shield.classList.toggle('free', !blocked);
    if (blocked) {
      $('#shieldTitle').textContent = 'is blocked';
      $('#shieldMsg').textContent = hard ? 'Hard Mode is on. This can\'t be unlocked until the timer ends.' : 'You set this time aside to focus.';
      $('#shieldTimer').textContent = fmtDur(until - now);
      $('#shieldBreath').classList.add('hidden');
    } else {
      $('#shieldTitle').textContent = 'Pause for a moment';
      $('#shieldMsg').textContent = 'No block is running right now. Take a breath and decide if you really want to open it.';
      $('#shieldTimer').textContent = '';
      $('#shieldBreath').classList.remove('hidden');
    }
  };
  tick(); setInterval(tick, 1000);
  $('#shieldClose').addEventListener('click', () => { location.href = location.pathname; });
}

/* ---------- boot ---------- */
const params = new URLSearchParams(location.search);
if (params.has('shield')) {
  runShield(params.get('shield').slice(0, 40) || 'This app', params.get('s'));
} else {
  render();
  // Full redraw only when lock state changes or a minute ticks over; otherwise just the clock.
  let sig = '';
  setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    const st = status(), next = `${st.active}|${st.hard}|${Math.floor(Date.now() / 60000)}|${!!state.session}`;
    if (next !== sig || (state.session && state.session.end <= Date.now())) { sig = next; render(); return; }
    if (st.active) {
      $('#timer').textContent = fmtDur(st.until - Date.now());
      const total = st.sess ? st.sess.end - st.sess.start : st.until - Date.now();
      $('#ringFg').style.strokeDashoffset = String(578 * ((st.until - Date.now()) / Math.max(total, 1)));
    }
  }, 1000);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && render());
}
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
