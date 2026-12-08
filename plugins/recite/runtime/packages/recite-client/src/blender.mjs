import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {createHash, randomBytes} from 'node:crypto';
import * as zlib from 'node:zlib';
import {constants, createReadStream} from 'node:fs';
import {copyFile, lstat, mkdir, readFile, writeFile} from 'node:fs/promises';
import {createValidator} from '../../graph-core/src/json-schema-lite.mjs';

const runner = fileURLToPath(new URL('../blender/runner.py', import.meta.url));
const schema = JSON.parse(await readFile(new URL('../../graph-core/schemas/recite-blender.schema.json', import.meta.url), 'utf8'));
const validator = createValidator(schema);
const scope = 'Development diagnostic: selected mesh geometry, material references, object transforms and hierarchy only; not complete scene semantics, architectural accuracy, or arbitrary Blender compatibility.';
const fail = (code, message) => Object.assign(new Error(message), {code});
const samePath = (a,b) => process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
const BLEND_LIMIT=512*1024*1024;
// Explicit data-only profile. Unknown structures fail closed, including library,
// simulation/cache, sequence-strip and external-resource structures. UI data is
// retained but never activated (load_ui=False). This is not an OS sandbox.
const STATIC_TYPES=new Set(`raw_data FileGlobal wmWindowManager wmWindow WorkSpaceInstanceHook Stereo3dFormat ScrVert ScrEdge ScrArea ScrGlobalAreaData ARegion SpaceTopBar SpaceStatusBar WorkSpace WorkSpaceLayout WorkSpaceDataRelation bScreen SpaceButs SpaceOops RegionAssetShelf AssetShelf AssetShelfSettings RegionView3D View3D SpaceAction SpaceNode uiList SpaceSpreadsheet SpreadsheetTable SpreadsheetTableIDGeometry IDViewerPathElem SpreadsheetColumn SpreadsheetColumnID SpaceImage SpaceInfo SpaceText ConsoleLine SpaceConsole bNodeTreePath SpaceFile FileSelectParams uiViewStateLink Scene IDProperty ToolSettings CurveMapping CurveMapPoint VPaint AssetWeakReference Sculpt GpPaint GpVertexPaint GpSculptPaint GpWeightPaint CurveProfile CurveProfilePoint SequencerToolSettings Editing SeqTimelineChannel SceneRenderView ViewLayer Base FreestyleLineSet LayerCollection Collection CollectionChild Palette PaletteColor CollectionObject Object Mesh Attribute AttributeArray World bNodeTree bNode bNodeSocket bNodeSocketValueRGBA bNodeSocketValueFloat bNodeLink PreviewImage FreestyleLineStyle LineStyleGeometryModifier_Sampling Material LibraryWeakReference bNodeSocketValueVector bNodePanelState Image ImageTile RenderSlot Text TextLine CustomDataLayer MVert MEdge MPoly MLoop MLoopUV MDeformVert MDeformWeight vec2f vec3f vec2i vec3i vec4f vec4i`.split(' '));
function staticRefusal(message){return fail('BLENDER_OPERATION_REFUSED',`Before opening Blender: ${message}`);}
function decodeBlend(source){
  if(source.length>BLEND_LIMIT)throw staticRefusal('Input exceeds the 512 MiB static-audit budget');
  if(source.subarray(0,2).equals(Buffer.from([0x1f,0x8b]))){
    try{return zlib.gunzipSync(source,{maxOutputLength:BLEND_LIMIT});}catch{throw staticRefusal('Invalid or oversized gzip container');}
  }
  if(source.length>=4&&source.readUInt32LE(0)===0xfd2fb528){
    if(typeof zlib.zstdDecompressSync!=='function')throw staticRefusal('This Node runtime cannot statically inspect Zstandard .blend files');
    const parts=[];let offset=0,total=0,frames=0;
    while(offset<source.length){
      if(++frames>100000||offset+4>source.length)throw staticRefusal('Invalid compressed frame table');
      const magic=source.readUInt32LE(offset);
      if(magic>=0x184d2a50&&magic<=0x184d2a5f){
        if(offset+8>source.length)throw staticRefusal('Truncated skippable frame');
        const length=source.readUInt32LE(offset+4);if(offset+8+length>source.length)throw staticRefusal('Invalid skippable frame length');offset+=8+length;continue;
      }
      if(magic!==0xfd2fb528)throw staticRefusal('Unknown compressed frame');
      let decoded;try{decoded=zlib.zstdDecompressSync(source.subarray(offset),{info:true,maxOutputLength:BLEND_LIMIT-total});}catch{throw staticRefusal('Invalid or oversized Zstandard frame');}
      const consumed=decoded.engine?.bytesWritten;
      if(!Number.isSafeInteger(consumed)||consumed<1||consumed>source.length-offset)throw staticRefusal('Cannot determine complete compressed frame boundaries');
      total+=decoded.buffer.length;if(total>BLEND_LIMIT)throw staticRefusal('Decompressed input exceeds the audit budget');
      parts.push(decoded.buffer);offset+=consumed;
    }
    return Buffer.concat(parts,total);
  }
  return source;
}
function auditBlendBytes(source){
  const data=decodeBlend(source);
  if(data.length<12||data.subarray(0,7).toString()!=='BLENDER')throw staticRefusal('Unknown .blend header');
  let pointer=8,little=true,header=17,modern=true;
  if(data.subarray(7,13).toString()!=='17-01v'){
    modern=false;header=12;pointer=data[7]===45?8:data[7]===95?4:0;little=data[8]===118;
    if(!pointer||![118,86].includes(data[8])||!/^\d{3}$/.test(data.subarray(9,12).toString()))throw staticRefusal('Unsupported .blend container version');
  }else if(!/^\d{4}$/.test(data.subarray(13,17).toString()))throw staticRefusal('Invalid Blender version');
  const u32=(buffer,offset)=>little?buffer.readUInt32LE(offset):buffer.readUInt32BE(offset);
  const u16=(buffer,offset)=>little?buffer.readUInt16LE(offset):buffer.readUInt16BE(offset);
  const headSize=modern?32:16+pointer,blocks=[];let position=header,ended=false;
  while(position<data.length){
    if(blocks.length>=1000000||position+headSize>data.length)throw staticRefusal('Truncated or excessive block table');
    const code=data.subarray(position,position+4).toString('ascii');
    const size=modern?Number(data.readBigUInt64LE(position+16)):u32(data,position+4);
    const sdna=u32(data,position+(modern?4:8+pointer));
    const count=modern?Number(data.readBigUInt64LE(position+24)):u32(data,position+12+pointer);
    if(!Number.isSafeInteger(size)||size<0||size>BLEND_LIMIT||!Number.isSafeInteger(count)||count>100000000||position+headSize+size>data.length)throw staticRefusal('Invalid block bounds');
    const block={code,size,sdna,count,bytes:data.subarray(position+headSize,position+headSize+size)};blocks.push(block);position+=headSize+size;
    if(code==='ENDB'){if(size!==0||position!==data.length)throw staticRefusal('Trailing or malformed data after ENDB');ended=true;break;}
  }
  if(!ended)throw staticRefusal('Missing ENDB');
  const dnaBlocks=blocks.filter(b=>b.code==='DNA1');if(dnaBlocks.length!==1)throw staticRefusal('Expected one complete DNA block');
  const dna=dnaBlocks[0].bytes;let at=0;
  const need=n=>{if(n<0||at+n>dna.length)throw staticRefusal('Truncated DNA');};
  const tag=value=>{need(4);if(dna.subarray(at,at+4).toString()!==value)throw staticRefusal('Invalid DNA section');at+=4;};
  const integer=()=>{need(4);const n=u32(dna,at);at+=4;if(n>1000000)throw staticRefusal('DNA count exceeds audit budget');return n;};
  const strings=()=>{const count=integer(),values=[];for(let i=0;i<count;i++){const end=dna.indexOf(0,at);if(end<at||end-at>4096)throw staticRefusal('Invalid DNA string');values.push(dna.subarray(at,end).toString('ascii'));at=end+1;}at=(at+3)&~3;return values;};
  tag('SDNA');tag('NAME');const names=strings();tag('TYPE');const types=strings();tag('TLEN');need(types.length*2);const lengths=types.map((_,i)=>u16(dna,at+i*2));at+=types.length*2;at=(at+3)&~3;tag('STRC');const count=integer(),structures=[];
  for(let i=0;i<count;i++){
    need(4);const typeIndex=u16(dna,at),fieldsCount=u16(dna,at+2);at+=4;
    if(typeIndex>=types.length)throw staticRefusal('Invalid DNA type index');
    const fields=[];let offset=0;
    for(let j=0;j<fieldsCount;j++){
      need(4);const t=u16(dna,at),n=u16(dna,at+2);at+=4;if(t>=types.length||n>=names.length)throw staticRefusal('Invalid DNA field index');
      const name=names[n],dimensions=[...name.matchAll(/\[(\d+)\]/g)].map(m=>Number(m[1]));
      const isPointer=name.includes('*'),size=(isPointer?pointer:lengths[t])*dimensions.reduce((a,b)=>a*b,1);
      if(!Number.isSafeInteger(size)||size>BLEND_LIMIT)throw staticRefusal('Invalid DNA field dimensions');
      fields.push({name:name.replace(/\[[^\]]*\]/g,'').replace(/[*(\)]/g,''),rawName:name,type:types[t],isPointer,offset,size});offset+=size;
    }
    structures.push({name:types[typeIndex],size:lengths[typeIndex],fields,packedSize:offset});
  }
  const readField=(block,structure,name,aliases=[])=>{
    const field=structure.fields.find(f=>f.name===name)||structure.fields.find(f=>aliases.includes(f.name));
    if(!field||structure.size!==structure.packedSize||block.count!==1||block.size<structure.size)throw staticRefusal(`Unsupported layout for ${structure.name}.${name}`);
    return block.bytes.subarray(field.offset,field.offset+field.size);
  };
  const idCodes={'WM':'wmWindowManager','WS':'WorkSpace','SN':'bScreen','SC':'Scene','PL':'Palette','GR':'Collection','OB':'Object','ME':'Mesh','WO':'World','LS':'FreestyleLineStyle','MA':'Material','IM':'Image','TX':'Text',GLOB:'FileGlobal',REND:'raw_data',TEST:'raw_data'};
  const idStruct=structures.find(s=>s.name==='ID'),libraryPointer=idStruct?.fields.find(f=>f.name==='lib');
  if(!idStruct||idStruct.packedSize!==idStruct.size||!libraryPointer?.isPointer)throw staticRefusal('Unsupported ID layout');
  for(const block of blocks){
    if(['DNA1','ENDB'].includes(block.code))continue;
    const structure=structures[block.sdna];
    if(!structure||!STATIC_TYPES.has(structure.name))throw staticRefusal(`Unsupported or externally referencing block: ${structure?.name||'unknown'}`);
    if(structure.name!=='raw_data'&&(block.count<1||structure.size<1||block.size!==block.count*structure.size))throw staticRefusal('Block count and size do not match the declared DNA structure');
    const code=block.code.replace(/\0+$/,'');
    if(code!=='DATA'&&idCodes[code]!==structure.name)throw staticRefusal('Block identity and DNA type do not match the supported profile');
    const idField=structure.fields.find(f=>f.type==='ID'&&!f.isPointer);
    if(idField){
      if(block.count!==1||block.size<structure.size||idField.offset!==0||structure.size!==structure.packedSize)throw staticRefusal('Unsupported ID-containing structure');
      if(block.bytes.subarray(libraryPointer.offset,libraryPointer.offset+libraryPointer.size).some(byte=>byte!==0))throw staticRefusal('A data block has an external library pointer');
    }
    // Deny external resources even if packed: the first profile only supports
    // generated/viewer images with no source pathname, not arbitrary asset loaders.
    // Blender's DNA rename table still writes the historical name member.
    if(structure.name==='Image'){
      if(readField(block,structure,'filepath',['name']).some(byte=>byte!==0))throw staticRefusal('Image refers to an external pathname');
      const value=readField(block,structure,'source');if(value.length!==2||![4,5].includes(u16(value,0)))throw staticRefusal('Only generated or viewer images are supported');
    }
    if(structure.name==='Text'&&readField(block,structure,'filepath',['name']).some(byte=>byte!==0))throw staticRefusal('Text refers to an external pathname');
    if(block.code.startsWith('LI'))throw staticRefusal('Linked libraries are not allowed');
  }
  return {blockCount:blocks.length,formatVersion:modern?1:0};
}
export async function preflightBlend({inputPath}) {
  await safePath(inputPath,{file:true});const stat=await lstat(inputPath);if(stat.size>BLEND_LIMIT)throw staticRefusal('Input exceeds the audit budget');
  const bytes=await readFile(inputPath);const result=auditBlendBytes(bytes);
  return contract('preflight',{...result,inputSha256:createHash('sha256').update(bytes).digest('hex')});
}
function contract(kind, value) {
  const result = validator.validate(kind, value);
  if (!result.ok) throw fail('INVALID_BLENDER_CONTRACT', `${kind}: ${result.errors.slice(0,3).map(e=>e.path+' '+e.message).join('; ')}`);
  return value;
}
async function safePath(value, {file = false, directory = false, missing = false} = {}) {
  if (typeof value !== 'string' || !path.isAbsolute(value) || /[\0\r\n]/.test(value)) throw fail('UNSAFE_BLENDER_PATH', 'Provide an explicit absolute path');
  const full = path.resolve(value), root = path.parse(full).root;
  // Reject network shares and alternate NTFS streams.
  if (process.platform === 'win32' && (full.startsWith('\\\\') || full.slice(root.length).includes(':'))) throw fail('UNSAFE_BLENDER_PATH', 'Network shares and alternate streams are unsupported');
  let current = root, info;
  for (const part of full.slice(root.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    try { info = await lstat(current); }
    catch (error) { if (missing && error.code === 'ENOENT') return {full, exists:false}; throw error; }
    if (info.isSymbolicLink()) throw fail('UNSAFE_BLENDER_PATH', 'Linked paths are unsupported');
    if (current !== full && !info.isDirectory()) throw fail('UNSAFE_BLENDER_PATH', 'A parent path is not a directory');
  }
  if (file && (!info?.isFile() || info.nlink !== 1)) throw fail('UNSAFE_BLENDER_PATH', 'Expected a regular file with one link');
  if (directory && !info?.isDirectory()) throw fail('UNSAFE_BLENDER_PATH', 'Expected a directory');
  return {full, exists:true};
}
async function digest(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
async function run(executable, args, {timeoutMs = 60000, cwd} = {}) {
  await safePath(executable,{file:true});
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 600000) throw fail('INVALID_BLENDER_TIMEOUT','timeoutMs must be between 100 and 600000');
  return await new Promise((resolve,reject) => {
    const child=spawn(executable,args,{shell:false,windowsHide:true,cwd,stdio:['ignore','pipe','pipe']});
    let size=0,stdout='',stderr='',failure;
    const stop = error => { failure ||= error; child.kill('SIGKILL'); };
    const timer=setTimeout(()=>stop(fail('BLENDER_TIMEOUT','Blender exceeded the bounded execution time')),timeoutMs);
    for (const [stream,key] of [[child.stdout,'stdout'],[child.stderr,'stderr']]) stream.on('data',chunk=>{
      size+=chunk.length;
      if(size>2*1024*1024) return stop(fail('BLENDER_OUTPUT_LIMIT','Blender output exceeded 2 MiB'));
      if(key==='stdout')stdout+=chunk.toString('utf8');else stderr+=chunk.toString('utf8');
    });
    child.once('error',error=>{clearTimeout(timer);reject(fail('BLENDER_LAUNCH_FAILED',error.message));});
    child.once('close',code=>{clearTimeout(timer);if(failure)reject(failure);else resolve({code,stdout,stderr});});
  });
}
export async function blenderEnvironment({blenderPath}) {
  await safePath(blenderPath,{file:true});await safePath(runner,{file:true});
  const executableDigest=await digest(blenderPath),runnerDigest=await digest(runner);
  const result=await run(blenderPath,['--version']);
  const match=/^Blender\s+(\d+\.\d+(?:\.\d+)?[^\r\n]*)/m.exec(result.stdout);
  if(result.code!==0||!match)throw fail('BLENDER_UNAVAILABLE','The selected executable did not report a Blender version');
  if(await digest(blenderPath)!==executableDigest||await digest(runner)!==runnerDigest)throw fail('BLENDER_ENVIRONMENT_CHANGED','Blender or the reviewed runner changed during the environment check');
  return contract('environment',{blenderVersion:match[1].trim(),executableDigest,runnerDigest});
}
async function prepare({blenderPath,inputPath,workDir}) {
  await safePath(blenderPath,{file:true});
  const input=await safePath(inputPath,{file:true});
  if(path.extname(input.full).toLowerCase()!=='.blend')throw fail('INVALID_BLEND_FILE','The input must be a .blend file');
  const working=await safePath(workDir,{directory:true,missing:true});
  if(!working.exists){await mkdir(working.full,{recursive:true});await safePath(working.full,{directory:true});}
  // Blender's Windows file API can still encounter MAX_PATH despite Node's support.
  const runDir=path.join(working.full,`b${randomBytes(6).toString('hex')}`);
  if(process.platform==='win32'&&(runDir.length>220||input.full.length>240))throw fail('BLENDER_PATH_TOO_LONG','Use a shorter explicit workspace path for Blender');
  await mkdir(runDir);
  return {input:input.full,runDir};
}
async function invoke(blenderPath, runDir, request, timeoutMs) {
  const id=randomBytes(4).toString('hex'),requestPath=path.join(runDir,`${id}.q`),reportPath=path.join(runDir,`${id}.r`);
  await safePath(request.inputPath,{file:true});if((await lstat(request.inputPath)).size>BLEND_LIMIT)throw staticRefusal('Input exceeds the audit budget');
  const bytes=await readFile(request.inputPath);auditBlendBytes(bytes);
  // Open the exact audited bytes, never a mutable path that can change between
  // preflight and Blender's native loader. No external source is opened by audit.
  const snapshot=path.join(runDir,`${id}.blend`);await writeFile(snapshot,bytes,{flag:'wx'});
  await writeFile(requestPath,JSON.stringify({...request,inputPath:snapshot,reportPath}),{encoding:'utf8',flag:'wx'});
  const result=await run(blenderPath,['--background','--factory-startup','--disable-autoexec','--python-exit-code','1','--python',runner,'--',requestPath],{timeoutMs,cwd:runDir});
  let report;
  try {await safePath(reportPath,{file:true});const stat=await lstat(reportPath);if(stat.size>16*1024*1024)throw fail('BLENDER_REPORT_LIMIT','Blender report exceeded 16 MiB');report=JSON.parse(await readFile(reportPath,'utf8'));}
  catch(error){if(error.code==='BLENDER_REPORT_LIMIT')throw error;throw fail('BLENDER_FAILED',`Blender returned no valid report (exit ${result.code})`);}
  if(!report.ok||result.code!==0)throw fail(report.code||'BLENDER_FAILED',report.message||'The bounded Blender operation failed');
  return report.value;
}
export async function inspectBlend({blenderPath,inputPath,workDir,timeoutMs=60000}) {
  const {input,runDir}=await prepare({blenderPath,inputPath,workDir});
  const beforeHash=await digest(input);
  const value=contract('inspection',await invoke(blenderPath,runDir,{action:'inspect',inputPath:input},timeoutMs));
  if(await digest(input)!==beforeHash)throw fail('BLENDER_INPUT_CHANGED','The input changed during inspection');
  return value;
}
export async function transformBlend({blenderPath,inputPath,outputPath,workDir,operation,timeoutMs=60000}) {
  contract('operation',operation);
  if(operation.location.some(value=>Math.abs(value)>1e6))throw fail('INVALID_BLENDER_OPERATION','Location coordinates exceed the supported bound');
  const {input,runDir}=await prepare({blenderPath,inputPath,workDir});
  const output=await safePath(outputPath,{missing:true});
  if(output.exists||samePath(input,output.full))throw fail('BLENDER_OUTPUT_EXISTS','Output must be a new file; existing files are never replaced');
  if(path.extname(output.full).toLowerCase()!=='.blend')throw fail('INVALID_BLEND_FILE','The output must be a .blend file');
  await safePath(path.dirname(output.full),{directory:true});
  const inputHash=await digest(input),stage=path.join(runDir,'result.blend');
  const changed=await invoke(blenderPath,runDir,{action:'transform',inputPath:input,outputPath:stage,operation},timeoutMs);
  const before=contract('inspection',changed.before);
  await safePath(stage,{file:true});
  const stageHash=await digest(stage);
  // A second factory-startup process actually reopens the saved result.
  const after=contract('inspection',await invoke(blenderPath,runDir,{action:'inspect',inputPath:stage},timeoutMs));
  const oldTarget=before.objects.find(o=>o.name===operation.objectName),target=after.objects.find(o=>o.name===operation.objectName);
  const close=(a,b)=>Math.abs(a-b)<=Math.max(1e-6,Math.abs(b)*1e-6);
  const resultChecks={
    targetLocation:!!target&&target.location.every((v,i)=>close(v,operation.location[i])),
    otherObjectsUnchanged:before.objects.length===after.objects.length&&before.objects.filter(o=>o.name!==operation.objectName).every(o=>after.objects.find(n=>n.name===o.name)?.fingerprint===o.fingerprint),
    targetContentUnchanged:!!target&&target.contentFingerprint===oldTarget?.contentFingerprint,
    reopened:true,
  };
  if(!Object.values(resultChecks).every(Boolean)||JSON.stringify(before.units)!==JSON.stringify(after.units)||JSON.stringify(before.dependencies)!==JSON.stringify(after.dependencies))throw fail('BLENDER_VERIFICATION_FAILED','The reopened output failed the bounded preservation checks; no requested output was committed');
  if(await digest(input)!==inputHash)throw fail('BLENDER_INPUT_CHANGED','The input changed during transformation');
  await safePath(stage,{file:true});await safePath(path.dirname(output.full),{directory:true});
  if(await digest(stage)!==stageHash)throw fail('BLENDER_OUTPUT_CHANGED','The staged output changed after verification');
  await copyFile(stage,output.full,constants.COPYFILE_EXCL);
  await safePath(output.full,{file:true});
  const outputSha256=await digest(output.full);
  if(outputSha256!==stageHash)throw fail('BLENDER_OUTPUT_CHANGED','The committed output differs from the verified result');
  return contract('transformResult',{before,after,resultChecks,outputSha256,verificationScope:scope});
}
