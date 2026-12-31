// Puts the site online, or updates it. Safe to run again: anything that exists is reused.
import { spawnSync } from 'node:child_process'; import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const W = process.env.FAKE_WRANGLER || 'npx wrangler', DB = 'original-experience', INDEX = 'original-deeds';
const say = t => console.log(`\n=== ${t}`);
const run = (cmd, quiet) => { const r = spawnSync(cmd, { shell: true, encoding: 'utf8', stdio: quiet ? ['inherit', 'pipe', 'pipe'] : 'inherit' }); return { ok: r.status === 0, out: (r.stdout || '') + (r.stderr || ''), json: r.stdout || '' }; };
const stop = (t, more = '') => { console.log(`\n!!! ${t}\n${more}\n이 화면을 캡처해서 Claude한테 보내줘.`); process.exit(1); };
const database = () => { const r = run(`${W} d1 list --json`, true); try { return JSON.parse(r.json.slice(r.json.indexOf('['))).find(d => d.name === DB)?.uuid; } catch { stop('데이터베이스 목록을 못 읽었어.', r.out); } };

say('1/5 필요한 도구 설치 (처음엔 1~2분)');
if (!process.env.FAKE_WRANGLER && !existsSync('node_modules/wrangler') && !run('npm install --no-fund --no-audit').ok) stop('설치가 안 됐어.');
say('2/5 Cloudflare 로그인');
const who = run(`${W} whoami`, true);
if (!who.ok || /not authenticated/i.test(who.out)) { console.log('브라우저가 열리면 내용을 확인하고 허용을 눌러줘.'); if (!run(`${W} login`).ok) stop('로그인이 안 됐어.'); }
say('3/5 데이터베이스');
let id = database();
if (!id) { const r = run(`${W} d1 create ${DB} --update-config=false`, true); id = database(); if (!id) stop('데이터베이스를 못 만들었어. 이메일 인증을 했는지 먼저 확인해줘.', r.out); }
const conf = readFileSync('wrangler.jsonc', 'utf8'); writeFileSync('wrangler.jsonc', conf.replace(/"database_id": "[^"]*"/, `"database_id": "${id}"`));
const t = run(`${W} d1 execute ${DB} --remote --file=schema.sql --yes`, true); if (!t.ok) stop('데이터베이스 표를 못 만들었어.', t.out);
say('4/5 비슷한 문장 찾기용 저장소');
const v = run(`${W} vectorize create ${INDEX} --dimensions=384 --metric=cosine --update-config=false`, true);
if (!v.ok && !/already exists|duplicate|3002/i.test(v.out)) stop('저장소를 못 만들었어.', v.out);
say('5/5 인터넷에 올리기');
console.log('workers.dev 주소를 만들지 물어보면 y를 누르고, 원하는 이름을 적어줘.');
if (!run(`${W} deploy`).ok) stop('올리기가 안 됐어.');
say('끝! 바로 위에 있는 https://...workers.dev 주소가 네 사이트야.');
