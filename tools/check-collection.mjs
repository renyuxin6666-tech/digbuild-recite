import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
const repo = new URL('../', import.meta.url);
const file = name => readFile(new URL(name,repo));
const json = async name => JSON.parse(await file(name));
const {works} = await json('docs/api/discover.json');
const studies = await json('docs/studies/index.json');
const {profiles} = await json('docs/creator-profiles.json');
assert.equal(new Set(profiles.map(p=>p.id)).size,profiles.length);
assert.deepEqual(profiles.flatMap(p=>p.works).sort(),works.map(w=>w.assetId).sort());
await file('docs/community.js');

assert.deepEqual(works.map(w=>w.assetId).sort(),Object.keys(studies).sort());
for (const {assetId, card} of works) {
  const study=studies[assetId];
  for(const [name,expected] of [[study.surface,study.surfaceSha256],[study.file,study.sha256]]){
    const bytes=await file('docs/studies/'+name);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),expected,name);
  }
  const handoff=await json('docs/api/works/'+assetId+'/handoff.json');
  assert.equal(handoff.selectedAsset.sha256,card.selectedAsset.sha256);
  for (const target of ['claude-code', 'claude-desktop', 'workbuddy', 'grok-bot']) {
    assert.deepEqual(await json('docs/api/works/'+assetId+'/handoff-'+target+'.json'), {...handoff, target});
  }
  await file('docs/work/'+assetId+'/index.html');
}
for(const name of ['handoff.json','adoption.json','provenance.json','credit.txt']){
  const relative='examples/first-reuse/evidence/'+name;
  assert.deepEqual(await file(relative),await file('docs/'+relative),name);
}
for(const page of ['install','research','creators']) await file('docs/'+page+'/index.html');
console.log('Verified both 3D layers and handoffs for '+works.length+' works, plus the creator example and public entry points.');

for (const name of ['measurements.json', 'return.json', 'author.json']) {
  assert.deepEqual(await file('examples/huayan-handoff/evidence/' + name), await file('docs/cases/huayan/evidence/' + name));
}
for (const name of ['index.html', 'en.html', 'case.css']) await file('docs/cases/huayan/' + name);
await import('../examples/huayan-handoff/verify.mjs');

const motionRecords = await json('docs/studio/records.json');
assert.equal(motionRecords.outputs.length,2);
assert.deepEqual(motionRecords.outputs.map(r=>r.target).sort(),['game','web']);
for (const r of motionRecords.outputs) {
  assert.equal(createHash('sha256').update(await file('docs/studio/'+r.target+'.html')).digest('hex'), r.outputSHA256);
  assert.equal(r.sourceSHA256,motionRecords.candidate.sha256);
}
for (const name of ['index.html','en.html','the-next-maker.mp4','poster.jpg','film-en.vtt','film-zh.vtt']) await file('docs/studio/'+name);

const {replyTools} = await import('../docs/creator-reply.mjs');
const {createValidator} = await import('../docs/board-validator.mjs');
const defs = Object.fromEntries(await Promise.all(['reply','creative','handoff','takeover'].map(async name=>
  [name,createValidator(await json('docs/board-'+name+'.json'))])));
const replies = replyTools((name,type,value)=>value && defs[name].validate(type,value).ok);
const {record: receiptPath, ...motionReceipt} = motionRecords.outputs[0];
const work = await replies.fromRecords([motionReceipt]);
const pair = await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
const signed = await replies.sign({format:'recite-creator-reply/v1',createdAt:new Date().toISOString(),
  by:'Test borrower',outcome:'Acceptance fixture',message:'Test feedback',work},pair);
assert.equal((await replies.verify(signed)).note.body.work.source,motionReceipt.sourceSHA256);
signed.body.message='Changed';
await assert.rejects(replies.verify(signed));
