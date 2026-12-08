import path from 'node:path';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { lstat, readFile, writeFile, mkdtemp, rename, rm, readdir } from 'node:fs/promises';
import { createValidator } from '../../graph-core/src/json-schema-lite.mjs';
import { checkedPath, checkedProjectRoot, ensureDirectory, failure } from './store.mjs';
import { bundledCards } from './catalog.mjs';
import { motionHTML } from './orbit.mjs';

const validator = createValidator(JSON.parse(readFileSync(new URL('../../graph-core/schemas/creative-assets.schema.json', import.meta.url))));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const bytes = readFileSync(new URL('../public/motion/orbit.json', import.meta.url));
const demo = { assetId:'orbital-echo', title:'Orbital Echo · 星环回响', kind:'motion-preset', creator:'DIGBUILD', licence:'CC0-1.0', sha256:sha(bytes),
  keywords:['游戏','动效','粒子','传送门','解锁','成功反馈','组件','配色','按钮','particle','portal','orbit','unlock','game','motion','effect','palette','button','success','animation'] };
const parent='recite-outputs';
const valid = (type, value) => {
  if (!validator.validate(type,value).ok) throw failure('INVALID_'+type.toUpperCase());
  return value;
};
export const validateDeclaration = value => valid('declaration',value);
async function localBytes(root, name, limit) {
  const full=await checkedPath(root,name,{source:true,file:true});
  if ((await lstat(full)).size>limit) throw failure('FILE_SIZE_LIMIT');
  const contents=await readFile(full);
  if(contents.length>limit) throw failure('FILE_SIZE_LIMIT');
  return contents;
}
async function declarations(root, catalogFile) {
  const rows=[{...demo, key:'demo:orbital-echo'}];
  if(!catalogFile) return rows;
  if(!root) throw failure('PROJECT_NOT_CONFIGURED');
  if(!catalogFile.toLowerCase().endsWith('.json')) throw failure('EXPECTED_CATALOG_JSON');
  const local=valid('catalog',JSON.parse(await localBytes(await checkedProjectRoot(root),catalogFile,2*1024*1024)));
  const ids=new Set();
  for(const card of local){
    if(ids.has(card.assetId)) throw failure('DUPLICATE_ASSET_ID');
    ids.add(card.assetId);rows.push({...card,key:'shared:'+card.assetId});
  }
  return rows;
}
function relevance(task, terms){
  const q=task.normalize('NFKC').toLowerCase();
  const words=new Set(q.match(/[a-z0-9]+/g)||[]);
  let score=0;
  for(const term of new Set(terms)){
    const k=term.normalize('NFKC').toLowerCase().trim();
    if(!k) continue;
    if(q.includes(k)){score+=2+k.length;continue;}
    for(const word of k.match(/[a-z0-9]{3,}/g)||[]) if(words.has(word)) score++;
  }
  return score;
}
export async function findForTask(root,{task,catalogFile}){
  const assets=await declarations(root,catalogFile);
  for(const card of bundledCards()) assets.push({key:'building:'+card.assetId,assetId:card.assetId,title:card.displayTitle,kind:'building',creator:card.attribution?.map(a=>a.authorName).join(', '),licence:card.licence,sha256:card.selectedAsset.sha256,keywords:[card.assetId,...(card.aliases||[]),...(card.fit?.intended||[]),'建筑','building']});
  const matches=assets.map(card=>({card,score:relevance(task,[card.title,card.assetId,...card.keywords])})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.card.key.localeCompare(b.card.key)).slice(0,12);
  return {scope:catalogFile?'bundled-and-selected-catalog':'bundled',sourceBytesTransferred:0,matches:matches.map(({card})=>({...card,state:'candidate',next:card.kind==='building'?'recite_get_handoff':card.kind==='motion-preset'?'recite_use_motion':'contact_holder'}))};
}
async function checkedReceipt(root,dir) {
  const rec=valid('receipt',JSON.parse(await localBytes(root,dir+'/receipt.json',8192)));
  const html=await localBytes(root,dir+'/index.html',1024*1024);
  if(sha(html)!==rec.outputSHA256 || sha(JSON.stringify(rec))!==path.basename(dir)) throw failure('OUTPUT_CHANGED');
  return rec;
}
export async function useMotion(project,{key,sha256,target,catalogFile,file}){
  if(!project) throw failure('PROJECT_NOT_CONFIGURED');
  const root=await checkedProjectRoot(project);
  const card=(await declarations(root,catalogFile)).find(c=>c.key===key);
  if(!card||card.kind!=='motion-preset'||card.sha256!==sha256) throw failure('SOURCE_DECLARATION_MISMATCH');
  if(!file && key!=='demo:orbital-echo') throw failure('SELECT_AUTHORISED_LOCAL_PRESET');
  if(file&&!file.toLowerCase().endsWith('.json')) throw failure('EXPECTED_PRESET_JSON');
  const raw=file?await localBytes(root,file,8192):bytes;
  if(sha(raw)!==sha256) throw failure('SOURCE_FILE_MISMATCH');
  const preset=valid('preset',JSON.parse(raw));
  const html=motionHTML(preset,target);
  const receipt=valid('receipt',{format:'recite-motion-use/v1',assetId:key,sourceSHA256:sha256,outputSHA256:sha(html),creator:card.creator,licence:card.licence,target,status:'generated',review:'pending'});
  const id=sha(JSON.stringify(receipt)),relative=parent+'/'+id;
  const dir=await ensureDirectory(root,parent), staging=await mkdtemp(path.join(dir,'.pending-'));
  try {
    await writeFile(path.join(staging,'index.html'),html,{flag:'wx'});
    await writeFile(path.join(staging,'receipt.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});
    try {await rename(staging,path.join(dir,id));}
    catch(error){if(!['ENOTEMPTY','EEXIST','EPERM','EACCES'].includes(error.code)) throw error;
      await checkedReceipt(root,relative);}
  } finally {await rm(staging,{recursive:true,force:true});}
  return {receipt:await checkedReceipt(root,relative),output:relative+'/index.html',record:relative+'/receipt.json'};
}
export async function projectActivity(project) {
  if(!project) throw failure('PROJECT_NOT_CONFIGURED');
  const root=await checkedProjectRoot(project);
  const dir=await checkedPath(root,parent,{allowMissing:true});
  let entries;
  try {entries=await readdir(dir,{withFileTypes:true});} catch(e){if(e.code==='ENOENT') entries=[];else throw e;}
  const records=[];
  for(const item of entries.filter(x=>/^[a-f0-9]{64}$/.test(x.name)).sort((a,b)=>a.name.localeCompare(b.name))){
    const folder=parent+'/'+item.name;
    try {const receipt=await checkedReceipt(root,folder);records.push({record:folder+'/receipt.json',...receipt});}
    catch {records.push({record:folder+'/receipt.json',status:'needs_check'});}
  }
  return {scope:'current-project-motion-outputs',records};
}
