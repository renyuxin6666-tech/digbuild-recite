// Make a shareable metadata card. The selected file stays in the owner's project.
import {parseArgs} from 'node:util';
import {checkedProjectRoot,hashFile,loadRuntime,writeShareFolder} from './local-files.mjs';
const {validateDeclaration}=await loadRuntime('recite-client/src/creative.mjs');
const {values}=parseArgs({options:{
  project:{type:'string'},file:{type:'string'},id:{type:'string'},title:{type:'string'},kind:{type:'string'},
  creator:{type:'string'},licence:{type:'string'},keyword:{type:'string',multiple:true},help:{type:'boolean'}
}});
if(values.help) console.log('node tools/creator/declare-creative.mjs --project <absolute-dir> --file <relative-file> --id <stable-id> --title <title> --kind motion-preset|web-component|game-script|other --creator <credit> --licence <terms> --keyword <term> [--keyword <term>]');
else {
  const project=await checkedProjectRoot(values.project);
  const local=await hashFile(project,values.file,{source:true});
  const card=validateDeclaration({assetId:values.id,title:values.title,kind:values.kind,creator:values.creator,licence:values.licence,keywords:values.keyword,sha256:local.digest.slice(7)});
  console.log('Review catalog.json before sharing:',await writeShareFolder(project,'catalog',{'catalog.json':[card]}));
}
