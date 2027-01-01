// Stand-in for the server, used only by the Claude preview: Claude reads the deed, and deeds live in this browser.
import { PROMPT, NO, settle, clean, cleanCore, randomMe, letters, everyone } from './scene.js';
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const D = (core, n, scene, texts) => ({ core, scene, people: Array.from({ length: n }, (_, i) => ({ me: randomMe(rnd), text: texts[i % texts.length] })) });
const SEED = [
  D('cry in the bathroom at work', 212, { left: 'eyes', right: 'eyes', move: 'bounce', face: 'cry', place: 'bathroom' }, ['cry in the bathroom at work', 'sob in the office toilet because of an email', 'cry in the school bathroom after a test', '회사 화장실에서 울기', 'weep in the bathroom at work, long story', '학교 화장실에서 울기', 'cry in the work bathroom because my boss said "per my last email"']),
  D('eat cereal for dinner', 148, { right: 'mouth', move: 'bounce', place: 'kitchen', things: [{ what: 'bowl', at: 'right_hand' }] }, ['eat cereal for dinner', 'have cereal for dinner because i can\'t cook', '저녁으로 시리얼 먹기', 'cereal for dinner, i\'m an adult', 'eat cereal for dinner since payday is friday']),
  D('dance alone in the kitchen', 41, { left: 'up', right: 'up', move: 'sway', place: 'kitchen', fx: 'music' }, ['dance in my kitchen alone', 'dance alone in the kitchen because i quit my job', '부엌에서 혼자 춤추기', 'dance by myself in the kitchen']),
  D('win a card game while heartbroken', 23, { body: 'sit', left: 'front', right: 'up', face: 'cry', fx: 'confetti', thought: 'broken_heart', things: [{ what: 'cards', at: 'left_hand' }, { what: 'trophy', at: 'right_hand' }, { what: 'card_table', at: 'in_front' }] }, ['win a card game while going through a breakup', 'win at cards with a broken heart', 'win a card game heartbroken because my cat likes my roommate more', '실연당한 채로 카드게임 이기기']),
  D('nap in the library', 12, { body: 'lie', face: 'sleepy', place: 'library', things: [{ what: 'books', at: 'ground' }] }, ['fall asleep in the library', 'nap on my textbook and drool', '도서관에서 자기']),
  D('get married on top of a mountain', 6, { left: 'hip', right: 'up', place: 'mountain', costume: 'gown', color: '#ffffff', hat: 'veil', things: [{ what: 'bouquet', at: 'right_hand' }], fx: 'hearts' }, ['get married on a mountain', 'have a wedding at the summit', 'say i do at 3000 meters']),
  D('ride a horse on the beach in a cowboy hat', 3, { body: 'sit', left: 'wide', right: 'up', move: 'bounce', place: 'beach', hat: 'cowboy', things: [{ what: 'horse', at: 'under' }] }, ['ride a horse on the beach in a cowboy hat', 'be a beach cowboy', 'gallop by the sea in a big hat']),
  D('hug a cactus', 1, { left: 'front', right: 'front', face: 'shock', place: 'desert', things: [{ what: 'cactus', at: 'both_hands' }], sketches: [{ name: 'cactus', seat: 0, shapes: ['r -16 -92 32 92 16 #8DBB8A', 'l #8DBB8A 16 M-16 -40H-36V-62', 'l #8DBB8A 16 M16 -52H36V-74', 'e 0 -92 8 6 #F3B9B4', 'l #6F9E70 2 M-6 -76V-10M6 -76V-10'] }] }, ['hug a cactus']),
  D('play the trumpet for penguins', 1, { left: 'front', right: 'mouth', move: 'sway', place: 'snow', things: [{ what: 'trumpet', at: 'right_hand' }, { what: 'penguin', at: 'ground' }], fx: 'music' }, ['play the trumpet for penguins']),
];
let mine = []; try { mine = JSON.parse(localStorage.getItem('deeds7') || '[]'); } catch {}
const joined = new Set(mine.filter(d => d.seed != null).map(d => d.seed)), own = () => mine.filter(d => d.seed == null), all = () => [...SEED, ...own()];
const use = n => window.claude?.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null);
const count = (d, i) => d.people.length + (i >= SEED.length || joined.has(i) ? 1 : 0);
window.previewApi = {
  async play(text) {
    const sample = await use('sample'); if (!sample) throw new Error('this preview needs claude to read your sentence. open it signed in to claude.ai');
    const l = all(); let s;
    try {
      s = await sample.json(`${PROMPT}\nAlso add the key "same": the number of the deed below that is the same deed under the rules, or -1. Compare it with your core.\n${l.map((d, i) => `${i}: ${d.core}`).join('\n')}\n\nVisitor text: ${JSON.stringify(text)}\nAnswer with the JSON only.`, { cache: false });
    } catch (err) { throw new Error(err?.code === 'rate_limited' ? 'slow down. try again in a minute' : err?.code === 'not_granted' ? 'allow the page to ask claude, then press do it again' : 'that didn\'t work. try again'); }
    if (s?.ok !== true) throw new Error(NO[s?.why] || NO.nonsense);
    const i = Number.isInteger(s.same) && l[s.same] ? s.same : -1, scene = settle(clean(s), cleanCore(s.core)); let people = [], again = false, core = cleanCore(s.core);
    if (i < 0) mine.push({ core, scene, people: [], letters: letters(text) });
    else { people = l[i].people; core = l[i].core; again = i >= SEED.length || joined.has(i); if (i < SEED.length && !again) { joined.add(i); mine.push({ seed: i }); } }
    try { localStorage.setItem('deeds7', JSON.stringify(mine.slice(-60))); } catch {}
    return { scene, core, people, everyone: everyone(core), before: people.length, others: people.length, again };
  },
  async list() { return { top: all().map((d, id) => ({ id, core: d.core, count: count(d, id) })).filter(d => d.count > 1).sort((a, b) => b.count - a.count).slice(0, 5), others: all().map((d, id) => ({ id, core: d.core, count: count(d, id) })).sort(() => Math.random() - .5), short: all().map((d, id) => ({ id, core: d.core, count: count(d, id), text: d.people[0]?.text || d.core, letters: d.letters || letters(d.people[0]?.text) })).filter(d => d.count === 1 && !everyone(d.core)).sort((a, b) => a.letters - b.letters).slice(0, 10), sample: true }; },
  async look(id) { const d = all()[id]; let me = {}; try { me = JSON.parse(localStorage.getItem('me4')) || { o: 4, c: 3, hc: 1, s: 1 }; } catch {} return { scene: d.scene, people: count(d, id) > d.people.length ? [...d.people, { me, text: 'me' }] : d.people }; },
  async save(file) { const d = await use('downloads'); if (!d) throw new Error('no downloads'); try { await d.save({ filename: file.name, data: file }); } catch (err) { if (/declin|cancel|denied/i.test(err?.code || '')) return; throw err; } },
};
