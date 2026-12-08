// Speak to the same installed stdio MCP entry point as the Codex plugin.
import {spawn} from 'node:child_process';
import {mkdir,mkdtemp} from 'node:fs/promises';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const repo=fileURLToPath(new URL('../../',import.meta.url));
const base=path.join(repo,'.recite-examples');
await mkdir(base,{recursive:true});
const root=await mkdtemp(path.join(base,'orbit-'));
const child=spawn(process.execPath,[path.join(repo,'plugins/recite/scripts/launch.mjs'),'--project-root',root],{stdio:['pipe','pipe','inherit'],windowsHide:true});
const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
let id=0;
async function rpc(method,params){
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:++id,method,params})+'\n');
  const next=await lines.next();
  if(next.done) throw Error('MCP server disconnected');
  const answer=JSON.parse(next.value);
  if(answer.id!==id||answer.error||answer.result.isError) throw Error(JSON.stringify(answer));
  return answer.result;
}
async function call(name,args){return (await rpc('tools/call',{name,arguments:args})).structuredContent;}
try {
  await rpc('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'ReCite public walkthrough',version:'1'}});
  const task='给游戏通关做一个粒子传送门，也用在网页配色导出时的成功反馈里';
  const found=await call('recite_find_for_task',{task});
  const preset=found.matches.find(x=>x.key==='demo:orbital-echo');
  if(!preset) throw Error('No matching demo preset');
  const uses=[];
  for(const target of ['game','web']) {
    const args={key:preset.key,sha256:preset.sha256,target};
    const use=await call('recite_use_motion',args);
    const repeat=await call('recite_use_motion',args);
    if(repeat.record!==use.record) throw Error('Retry changed the record');
    uses.push(use);
  }
  const activity=await call('recite_project_activity',{});
  if(activity.records.length!==2||activity.records.some(r=>r.status!=='generated')) throw Error('Unexpected project state');
  console.log(JSON.stringify({project:root,task,match:preset,uses,activity},null,2));
} finally {child.stdin.end();}
