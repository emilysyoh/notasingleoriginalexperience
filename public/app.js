import { draw, person, page, clean, verdict, tidy, cleanMe, randomMe, MAX, HAIR, HAIRC, SKIN, EXTRA, OUTFITS, COLORS } from './scene.js';
const $ = id => document.getElementById(id);
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const visitor = store.get('visitor') || crypto.randomUUID(); store.set('visitor', visitor);
let me; try { me = JSON.parse(store.get('me4')); } catch {} me = me ? cleanMe(me) : { h: 0, hc: 1, s: 1, f: 0, o: 4, c: 3 };

async function call(url, opt) {
  const res = await fetch(url, opt), data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'that didn\'t work. try again');
  return data;
}
const api = window.previewApi || {
  play: (text, me) => call('/api/play', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, visitor, me }) }),
  report: b => call('/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }),
  list: () => call('/api/list'), look: id => call('/api/deed?id=' + id),
};

// Everyone is there when it is something everyone does.
const all = d => d.everyone ? { ...d, people: [...d.people, ...Array.from({ length: Math.max(0, 40 - d.people.length) }, () => ({ me: randomMe(), text: 'everyone' }))] } : d;
let now = { scene: {}, people: [], mine: true, text: '' };
function show() { hush(); $('stage').innerHTML = draw(now.scene, now.mine ? me : null, now.people, { label: now.text, H: now.people.length > 45 ? 430 : 330 }); }

/* what they wrote */
const say = $('say'); $('stage').after(say);
function hush() { say.hidden = true; }
function speak(g) {
  const i = +g.dataset.i, t = i < 0 ? now.text || 'hi' : now.people[i].text, r = g.getBoundingClientRect(), b = document.body.getBoundingClientRect();
  say.textContent = t; say.hidden = false;
  const half = say.offsetWidth / 2, x = Math.min(b.width - half - 4, Math.max(half + 4, r.left - b.left + r.width / 2));
  say.style.left = x + 'px'; say.style.top = Math.max(say.offsetHeight, r.top - b.top - 4) + 'px';
}
$('stage').onclick = e => { const g = e.target.closest('.who'); g ? speak(g) : hush(); };
$('stage').onkeydown = e => { const g = e.target.closest('.who'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); speak(g); } if (e.key === 'Escape') hush(); };

/* this one is wrong */
let bad = null;
function can(b) { bad = b = api.report ? b : null; $('wrong').hidden = !b; $('tell').hidden = true; $('why').value = ''; $('bad').disabled = false; $('bad').textContent = 'report a problem'; }
$('bad').onclick = () => { $('tell').hidden = false; $('bad').disabled = true; $('why').focus(); };
$('tell').onsubmit = async e => {
  e.preventDefault(); const b = $('tell').querySelector('button'); if (b.disabled) return; b.disabled = true;
  try { await api.report({ ...bad, note: $('why').value, me }); $('tell').hidden = true; $('bad').textContent = 'reported. thank you'; } catch (err) { $('msg').textContent = err.message; }
  b.disabled = false;
};

/* do it */
const count = () => { const n = MAX - $('deed').value.length; $('left').textContent = n < 40 ? `${n} left` : ''; };
$('form').onsubmit = async e => {
  e.preventDefault(); const text = tidy($('deed').value), go = $('go');
  if (go.disabled) return;
  if (text.length < 2) { $('msg').textContent = 'type something first'; $('deed').focus(); return; }
  go.disabled = true; go.textContent = 'doing it...'; $('msg').textContent = '';
  try {
    const d = await api.play(text, me);
    now = { ...all(d), text, mine: true, line: verdict(d, text) }; show(); $('line').textContent = now.line; $('more').hidden = false; can({ text, core: d.core, scene: d.scene, said: now.line });
    $('stage').scrollIntoView({ block: 'nearest' }); list();
  } catch (err) { $('msg').textContent = err.message; can({ text, said: err.message }); }
  go.disabled = false; go.textContent = 'do it';
};
$('deed').oninput = () => { count(); store.set('draft', $('deed').value); };
$('deed').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('form').requestSubmit(); } };

/* you */
const bare = m => m.o === 4 ? { ...m, o: 0 } : m, head = (m, box = '-52 -154 104 112') => `<svg viewBox="${box}">${person(bare(m))}</svg>`;
const ROWS = [['h', HAIR, 'hair', i => head({ ...me, h: i, f: 0 })], ['hc', HAIRC, 'hair color'], ['s', SKIN, 'skin'], ['f', EXTRA, 'face', i => head({ ...me, f: i }, i > 7 ? '-48 -146 96 96' : '-36 -124 72 72')], ['o', OUTFITS, 'outfit', i => `<svg viewBox="-52 -152 104 156">${person({ ...me, f: 0, o: i })}</svg>`], ['c', COLORS, 'outfit color']];
function maker(focus) {
  const box = document.createElement('div');
  ROWS.forEach(([k, l, name, pic]) => {
    const f = document.createElement('fieldset'); f.setAttribute('aria-label', name); const g = document.createElement('legend'); g.textContent = name; f.append(g);
    l.forEach((v, i) => { const b = document.createElement('button'); b.type = 'button'; b.id = k + i; if (k === 'o') b.className = 'o'; b.setAttribute('aria-pressed', me[k] === i); b.setAttribute('aria-label', pic ? v : `${name} ${i + 1}`); if (pic) { b.innerHTML = pic(i); b.style.background = page(me, clean()); } else { b.className = 'c'; b.style.background = v; } b.onclick = () => set({ ...me, [k]: i }, b.id); f.append(b); });
    box.append(f);
  });
  const r = document.createElement('button'); r.type = 'button'; r.id = 'random'; r.textContent = 'randomize'; r.onclick = () => set(randomMe(), 'random'); box.prepend(r);
  $('maker').innerHTML = `<svg viewBox="-52 -164 104 170" role="img" aria-label="you" style="background:${page(me, clean())}">${person(me)}</svg>`; $('maker').append(box);
  if (focus) $(focus)?.focus({ preventScroll: true });
}
function set(m, focus) { me = m; store.set('me4', JSON.stringify(me)); maker(focus); if (now.mine) show(); }

/* things people have done */
async function list() {
  try {
    const { short = [], top = [], others = [], sample } = await api.list();
    $('note').textContent = sample ? '(these people are made up, just for this preview)' : short.length || top.length ? '' : 'nothing yet. everything is still free';
    $('two').hidden = !short.length && !top.length;
    const folks = d => d.everyone ? 'everyone' : `${d.count.toLocaleString('en-US')} ${d.count === 1 ? 'person' : 'people'}`;
    const item = tail => d => {
      const li = document.createElement('li'), a = document.createElement('a'); a.href = '#'; a.textContent = d.text || d.core; li.append(a, ` (${tail(d)})`);
      a.onclick = async e => { e.preventDefault(); try { const x = await api.look(d.id); now = { ...all({ ...x, everyone: d.everyone }), text: d.core, mine: false }; show(); $('line').textContent = `${d.core}: ${folks(d)}. click someone`; $('more').hidden = true; can({ text: d.text || d.core, core: d.core, scene: x.scene, said: 'seen in the list' }); $('stage').scrollIntoView({ block: 'center' }); } catch (err) { $('msg').textContent = err.message; } };
      return li;
    };
    $('list').replaceChildren(...others.map(item(folks))); $('top').replaceChildren(...top.map(item(folks))); $('short').replaceChildren(...short.map(item(d => `${d.letters} letters`)));
  } catch { $('note').textContent = 'the list didn\'t load. refresh'; }
}

/* vertical picture, 1080 x 1920 */
function wrap(g, text, width) {
  const out = []; let line = '';
  for (let w of text.split(' ')) {
    while (g.measureText(w).width > width) { let n = w.length; while (n > 1 && g.measureText(w.slice(0, n)).width > width) n--; if (line) out.push(line); line = ''; out.push(w.slice(0, n)); w = w.slice(n); }
    if (line && g.measureText(line + ' ' + w).width > width) { out.push(line); line = w; } else line = line ? line + ' ' + w : w;
  }
  return line ? [...out, line] : out;
}
export async function picture(d = now, look = me) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = 1080; cv.height = 1920;
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(draw(d.scene, look, d.people, { H: 560 }).replace('<svg ', '<svg width="1080" height="1008" ')); await img.decode();
  g.fillStyle = '#fff'; g.fillRect(0, 0, 1080, 1920); g.fillStyle = '#000'; g.textBaseline = 'top';
  g.font = 'bold 60px Arial'; g.fillText('be the first person to', 70, 200);
  let z = 72, l; do { z -= 4; g.font = `${z}px Arial`; l = wrap(g, d.text, 940); } while (l.length * z * 1.2 > 240 && z > 32);
  l.forEach((t, i) => g.fillText(t, 70, 280 + i * z * 1.2)); g.drawImage(img, 0, 560);
  g.font = '50px Arial'; wrap(g, d.line, 940).forEach((t, i) => g.fillText(t, 70, 1610 + i * 62));
  g.fillStyle = '#00e'; g.font = '36px Arial'; g.fillText(window.previewApi ? 'not a single original experience' : location.host, 70, 1770);
  return new Promise(ok => cv.toBlob(ok, 'image/png'));
}
$('card').onclick = async () => {
  try {
    const blob = await picture(), file = new File([blob], 'not-a-single-original-experience.png', { type: 'image/png' });
    if (api.save) await api.save(file);
    else if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer:coarse)').matches) await navigator.share({ files: [file] });
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
  } catch (err) { if (err.name !== 'AbortError') $('msg').textContent = 'the picture didn\'t save. take a screenshot'; }
};
$('copy').onclick = async e => {
  e.preventDefault(); let ok = true; try { await navigator.clipboard.writeText(`be the first person to ${now.text}\n${now.line}\n(not a single original experience)${window.previewApi ? '' : '\n' + location.origin}`); } catch { ok = false; }
  $('copy').textContent = ok ? 'copied' : 'couldn\'t copy'; setTimeout(() => $('copy').textContent = 'copy', 1500);
};
$('deed').value = store.get('draft') || ''; count(); maker(); show(); list();
