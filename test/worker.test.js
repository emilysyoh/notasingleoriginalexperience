// Runs the real server code against real SQLite, with the AI and vector search faked.
import { test } from 'node:test'; import assert from 'node:assert'; import { readFileSync } from 'node:fs'; import { DatabaseSync } from 'node:sqlite';
import worker from '../src/worker.js';
import { bare, spot, cleanCore, OUTFITS, publicText, settle, EXTRA, verdict, clean, draw, randomMe, HAIR, BODIES, ARMS, MOVES, TRAVEL, THINGS, AT, PLACES, COSTUMES, HATS, FACES, FX } from '../public/scene.js';
const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
function world() {
  const db = new DatabaseSync(':memory:'); db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const stmt = (sql, args = []) => ({ bind: (...a) => stmt(sql, a), first: async () => db.prepare(sql).get(...args) ?? null, all: async () => ({ results: db.prepare(sql).all(...args) }), run: async () => db.prepare(sql).run(...args) });
  const w = { db, vectors: [], reply: t => ({ ok: true, why: '', core: t }), same: 0, limited: false, down: false };
  w.env = {
    DB: { prepare: s => stmt(s), batch: async l => { const o = []; for (const s of l) o.push(await s.all()); return o; } },
    DEEDS: { query: async () => ({ matches: w.vectors.map(v => ({ id: v.id, score: .9 })) }), upsert: async v => w.vectors.push(...v) },
    LIMIT: { limit: async () => ({ success: !w.limited }) },
    AI: { run: async (m, o) => { if (w.down) throw new Error('out of neurons'); if (m.includes('bge')) return { data: [[1]] }; const sys = o.messages[0].content; return { response: sys.startsWith('Decide whether') ? { same: w.same } : w.reply(o.messages[1].content) }; } },
  };
  w.play = async (text, n = 1) => { const res = await worker.fetch(new Request('https://x/api/play', { method: 'POST', body: JSON.stringify({ text, visitor: uid(n), me: { h: n, s: 99 } }) }), w.env); return { status: res.status, ...(await res.json()) }; };
  return w;
}
test('first, second, repeat visitor', async () => {
  const w = world();
  assert.deepEqual((({ before, again, others }) => ({ before, again, others }))(await w.play('Hug a cactus')), { before: 0, again: false, others: 0 });
  assert.equal((await w.play('hug a cactus', 2)).before, 1); assert.equal((await w.play('hug a cactus', 3)).before, 2);
  const a = await w.play('hug a cactus'); assert.equal(a.before, 0); assert.equal(a.again, true); assert.equal(a.others, 2); assert.equal(a.people.length, 2);
});
test('different words, same deed', async () => {
  const w = world(); await w.play('hug a cactus'); w.same = 1; assert.equal((await w.play('embrace a cactus', 2)).before, 1);
  w.same = 0; assert.equal((await w.play('hug a dog', 3)).before, 0); w.same = 999; assert.equal((await w.play('hug a cat', 4)).before, 0);
});
test('refusals store nothing', async () => {
  const w = world(); w.reply = () => ({ ok: false, why: 'violence', core: 'x y z' });
  const res = await w.play('something'); assert.equal(res.status, 422); assert.match(res.error, /because it has violence/); assert.equal(w.db.prepare('SELECT count(*) n FROM deeds').get().n, 0);
});
test('limits and outages', async () => {
  const w = world(); assert.equal((await w.play('a')).status, 400); assert.equal((await w.play('a'.repeat(141))).status, 400);
  w.down = true; assert.equal((await w.play('hug a cactus')).status, 503); w.limited = true; assert.equal((await w.play('hug a cactus')).status, 429);
});
test('the crowd is the other people, with their looks and sentences', async () => {
  const w = world(); await w.play('hug a cactus', 1); w.same = 1; const d = await w.play('Embrace <b>a cactus', 2);
  assert.deepEqual(d.people, [{ me: { h: 1, hc: 0, s: 0, f: 0, o: 0, c: 0 }, text: 'hug a cactus' }]);
  const all = await (await worker.fetch(new Request('https://x/api/deed?id=1'), w.env)).json(); assert.equal(all.people.length, 2); assert.doesNotMatch(draw(all.scene, null, all.people), /<b>/);
  w.db.exec("UPDATE plays SET hidden = 1 WHERE text LIKE 'Embrace%'"); assert.equal((await w.play('hug a cactus', 3)).people.length, 1);
});
test('other people never see an ordinary name', async () => {
  assert.equal(publicText('fight with Minji at lunch', 'fight with someone at lunch'), 'fight with someone at lunch'); assert.equal(publicText('eat soup', 'buy my crypto'), 'eat soup');
  const w = world(); w.reply = () => ({ ok: true, why: '', core: 'fight with someone', shown: 'fight with someone' }); await w.play('fight with Minji', 1); assert.equal((await w.play('fight with Minji', 2)).people[0].text, 'fight with someone');
});
test('wording and shortest firsts', async () => {
  assert.equal(verdict({ before: 0 }, 'hug a cactus'), "you're the first!! in only 10 letters"); assert.equal(verdict({ before: 0 }, 'hug a very big cactus today ok'), "you're the first!! nobody has ever done this"); assert.match(verdict({ before: 2 }, 'x'), /^2 people/);
  const w = world(); await w.play('hug a big cactus'); await w.play('eat soup'); const d = await (await worker.fetch(new Request('https://x/api/list'), w.env)).json(); assert.deepEqual(d.short.map(x => [x.text, x.letters]), [['eat soup', 7], ['hug a big cactus', 13]]);
  await w.play('eat soup', 2); const e = await (await worker.fetch(new Request('https://x/api/list'), w.env)).json(); assert.deepEqual([e.short, e.top, e.others].map(l => l.map(x => x.core)), [['hug a big cactus'], ['eat soup'], []]);
  for (let i = 0; i < 30; i++) { w.reply = () => ({ ok: true, core: 'do number ' + i }); await w.play('do some number ' + i); } const f = await (await worker.fetch(new Request('https://x/api/list'), w.env)).json(); assert.ok(f.others.length > 5); assert.ok(f.others.every(x => ![...f.top, ...f.short].some(y => y.id === x.id)));
});
test('the list hides hidden deeds', async () => {
  const w = world(); await w.play('hug a cactus'); await w.play('eat soup'); w.db.exec("UPDATE deeds SET hidden = 1 WHERE core = 'eat soup'");
  const d = await (await worker.fetch(new Request('https://x/api/list'), w.env)).json(); assert.deepEqual([...d.short, ...d.others].map(x => x.core), ['hug a cactus']);
  assert.equal((await worker.fetch(new Request('https://x/api/deed?id=2'), w.env)).status, 404);
});
test('scenes are safe and complete', () => {
  const s = clean({ color: 'red;', place: '"><img>', things: [{ what: '<script>' }, { what: 'bird', at: 'x', color: 'url(#a)' }, { what: 'bird' }, { what: '🦆' }, { what: 'constructor' }] }); assert.deepEqual(s.things, [{ what: 'bird', at: 'ground', color: '', flip: false, size: 'm', count: 1, top: '' }]);
  assert.equal(clean({ body: 'sit' }).things[0].what, 'chair'); assert.equal(clean({ things: [{ what: 'unicycle', at: 'under' }] }).body, 'sit'); assert.equal(clean({ things: [{ what: 'parachute' }] }).air, true);
  const crowd = [{ me: randomMe(), text: 'x' }], ok = o => assert.doesNotMatch(draw(o, randomMe(), crowd), /undefined|NaN/, JSON.stringify(o));
  for (const [k, l] of Object.entries({ body: BODIES, left: ARMS, right: ARMS, move: MOVES, travel: TRAVEL, place: PLACES, costume: COSTUMES, hat: HATS, face: FACES, fx: FX })) for (const v of l) ok({ [k]: v });
  for (const what of THINGS) for (const at of AT) ok({ things: [{ what, at, color: '#ff0000', flip: true, size: 'l', top: 'mold' }] });
  const d = clean({ backdrop: ['e 1 2 3 4 #ffffff', 'e 1 2 3 4 url(#x)', 'p #ffffff M0 0L1 1Z"/><script>', 'l #ffffff 3 M0 0L9 9', 7], sketches: [{ name: 'Tractor', seat: 400, shapes: ['r 0 -9 9 9 1 #ffffff'] }, { name: '<b>', shapes: ['r 0 -9 9 9 1 #ffffff'] }], things: [{ what: 'tractor', at: 'under' }] });
  assert.deepEqual(d.backdrop, ['e 1 2 3 4 #ffffff', 'l #ffffff 3 M0 0L9 9']); assert.equal(d.sketches.length, 1); assert.equal(d.things[0].what, 'tractor'); assert.deepEqual(clean(d), d); ok(d);
  const c = clean({ thought: 'broken_heart', cast: [{ who: '<b>ex', side: 'left', far: 'touching', left: 'around', things: [{ what: 'suitcase', at: 'left_hand' }, { what: 'dog', at: 'ground' }], cast: [{}] }, { body: 'sit', far: 'far' }, 4, {}], things: [{ what: 'card_table', at: 'in_front' }] });
  assert.equal(c.cast.length, 3); assert.equal(c.cast[0].things.length, 1); assert.deepEqual(clean(c), c); ok(c);
  HAIR.forEach((_, h) => assert.doesNotMatch(draw({}, { h, o: h % 5, f: h % EXTRA.length }), /undefined|NaN/));
  OUTFITS.forEach((_, o) => BODIES.forEach(body => assert.doesNotMatch(draw({ body }, { o, f: o }), /undefined|NaN/)));
  assert.equal((draw({ things: [{ what: 'cat', at: 'ground', count: 5 }] }, {}).match(/M-15-30L-13-46/g) || []).length, 5);
});
test('animals are never people, and ready places keep their colors', () => {
  const s = clean({ cast: [{ who: 'pigeon' }, { who: 'my cat' }, { who: 'mom' }] }); assert.deepEqual(s.cast.map(c => c.who), ['mom']); assert.deepEqual(s.things.map(t => t.what), ['bird', 'cat']);
  assert.equal(settle(clean({ place: 'park', wall: '#C9E4CA' }), 'hug an ex').wall, ''); assert.equal(settle(clean({ place: 'park', wall: '#C9E4CA' }), 'hug an ex at sunset').wall, '#C9E4CA');
});
test('school and office are the same place, an airport is not', () => {
  for (const c of ['cry in the school bathroom', 'cry in my office bathroom']) assert.equal(cleanCore(c), 'cry in the bathroom at work');
  assert.equal(cleanCore('cry in the bathroom at school'), 'cry in the bathroom at work'); assert.equal(cleanCore('cry in an airport bathroom'), 'cry in an airport bathroom');
});
test('new year has fireworks, and the wording stays plain', () => {
  assert.match(draw(clean({ fx: 'fireworks' }), {}), /boom/); assert.equal(cleanCore('hug ex while loving in a park'), 'hug ex in a park');
});
test('small things get a table, props stand out, old deeds are drawn again', async () => {
  const d = clean({ things: [{ what: 'books', at: 'in_front' }] }); assert.equal(d.things[0].what, 'table'); assert.equal(d.things[0].top, 'books'); assert.deepEqual(clean(d), d);
  const c = clean({ place: 'park', sketches: [{ name: 'coaster car', shapes: ['r 0 -9 9 9 1 #ffffff'] }], things: [{ what: 'coaster car', at: 'under' }] }); assert.equal(c.things[0].what, 'coaster_car'); assert.equal(c.place, 'amusement_park'); assert.match(draw(c, {}), /ties/); assert.deepEqual(clean(c), c);
  const w = world(); await w.play('eat soup'); w.db.exec("UPDATE deeds SET scene = '{}', words = 2"); const l = await (await worker.fetch(new Request('https://x/api/list'), w.env)).json(); assert.equal(l.short[0].letters, 7);
  await w.play('eat soup', 2); assert.match(w.db.prepare('SELECT scene FROM deeds').get().scene, /"v":11/);
});
test('everyone has done the basics', async () => {
  const w = world(); w.reply = () => ({ ok: true, core: 'fall asleep' }); const d = await w.play('sleep'); assert.equal(d.everyone, true); assert.match(verdict(d, 'sleep'), /literally everyone/);
  w.reply = () => ({ ok: true, core: 'eat snow' }); assert.equal((await w.play('eat snow')).everyone, false); const l = await (await worker.fetch(new Request('https://x/api/list'), w.env)).json(); assert.deepEqual(l.short.map(x => x.core), ['eat snow']);
  const c = clean({ body: 'lie', cast: [{ who: 'my baby' }], things: [{ what: 'couch', at: 'in_front' }] }); assert.deepEqual([c.cast.length, c.things.map(t => t.what + t.at)], [0, ['sofaunder', 'babyon_lap']]); assert.deepEqual(clean(c), c); assert.equal(clean({ things: [{ what: 'dog', at: 'in_mouth' }] }).face, 'open');
});
test('only the owner can delete, and can undo it', async () => {
  const w = world(), call = async (body, key = 'correct horse battery') => { const res = await worker.fetch(new Request('https://x/api/admin', { method: 'POST', headers: { 'x-admin-key': key }, body: JSON.stringify(body) }), w.env); return { status: res.status, ...(await res.json()) }; };
  const list = async () => { const l = await (await worker.fetch(new Request('https://x/api/list'), w.env)).json(); return [...l.short, ...l.top, ...l.others].map(x => x.core).sort(); };
  await w.play('eat snow'); await w.play('eat snow', 2); await w.play('hug a cactus', 2); await w.play('lick a lamp', 3);
  assert.equal((await call({ do: 'list' })).status, 503); w.env.ADMIN_KEY = 'correct horse battery'; assert.equal((await call({ do: 'list' }, 'nope')).status, 401); assert.equal((await call({ do: 'one', id: 1 }, '')).status, 401);
  const { rows } = await call({ do: 'list' }); assert.equal(rows.length, 4); assert.equal(rows[0].text, 'lick a lamp'); assert.ok(!('visitor' in rows[0])); assert.equal((await call({ do: 'list', q: 'cact' })).rows.length, 1); assert.equal((await call({ do: 'list', q: '%' })).rows.length, 0);
  await call({ do: 'one', id: rows[0].id }); assert.deepEqual(await list(), ['eat snow', 'hug a cactus']); assert.equal((await call({ do: 'list', gone: true })).rows.length, 1);
  await call({ do: 'undo', id: rows[0].id }); assert.deepEqual(await list(), ['eat snow', 'hug a cactus', 'lick a lamp']);
  await call({ do: 'person', id: rows[1].id }); assert.deepEqual(await list(), ['eat snow', 'lick a lamp']);
  await call({ do: 'all', id: 1 }); assert.deepEqual(await list(), ['lick a lamp']);
});
test('a ball comes with a partner', () => {
  const d = c => settle(clean({ move: 'sway' }), c).cast.length;
  assert.deepEqual(['dance at a ball', 'dance at the prom', 'slow dance', 'dance alone at a ball', 'slow dance with a vacuum', 'dance in a ball pit', 'dance'].map(d), [1, 1, 1, 0, 0, 0, 0]);
  const s = settle(clean({ move: 'sway' }), 'dance at a ball'); assert.deepEqual(clean(s), s); assert.equal(settle(clean({ move: 'dougie' }), 'dougie at a ball').cast.length, 0);
});
test('a named place is always drawn, and problems can be reported', async () => {
  assert.equal(bare({ where: 'a museum', place: 'nowhere', backdrop: [] }), true); assert.equal(bare({ where: '', place: 'nowhere' }), false); assert.equal(bare({ where: 'a ball', place: 'ballroom' }), false);
  assert.deepEqual(['a ball', 'ball pit', 'amusement park', 'a park', 'moon base'].map(x => spot(x)), ['ballroom', '', 'amusement_park', 'park', '']);
  const w = world(); w.reply = () => ({ ok: true, core: 'cry at a wedding', where: 'a wedding', place: 'nowhere', backdrop: [] }); assert.equal((await w.play('cry at a wedding')).scene.place, 'wedding');
  const post = (path, b, h = {}) => worker.fetch(new Request('https://x/api/' + path, { method: 'POST', headers: h, body: JSON.stringify(b) }), w.env), key = { 'x-admin-key': 'correct horse battery' }; w.env.ADMIN_KEY = 'correct horse battery';
  assert.equal((await post('report', { text: 'hug a yeti', note: 'no yeti', scene: { place: 'park', junk: 1 }, me: { o: 1 } })).status, 200); assert.equal((await post('report', { text: 'x'.repeat(50000) })).status, 413); assert.equal((await post('admin', { do: 'reports' })).status, 401);
  const { rows } = await (await post('admin', { do: 'reports' }, key)).json(); assert.deepEqual([rows.length, rows[0].text, rows[0].note, rows[0].scene.place, 'junk' in rows[0].scene], [1, 'hug a yeti', 'no yeti', 'park', false]);
  await post('admin', { do: 'done', id: rows[0].id }, key); assert.equal((await (await post('admin', { do: 'reports' }, key)).json()).rows.length, 0); assert.equal((await (await post('admin', { do: 'reports', gone: true }, key)).json()).rows.length, 1);
});
test('uses Claude when there is a key', async () => {
  const w = world(), real = globalThis.fetch; let sent; w.env.ANTHROPIC_API_KEY = 'test';
  globalThis.fetch = async (u, o) => { sent = { u, h: o.headers, b: JSON.parse(o.body) }; return Response.json({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify({ ok: true, core: 'hug a cactus' }) }] }); };
  try { assert.equal((await w.play('hug a cactus')).core, 'hug a cactus'); } finally { globalThis.fetch = real; }
  assert.equal(sent.u, 'https://api.anthropic.com/v1/messages'); assert.equal(sent.b.model, 'claude-haiku-5-5'); assert.equal(sent.b.output_config.format.schema.properties.things.items.additionalProperties, false);
});
