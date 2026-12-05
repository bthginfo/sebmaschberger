import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {applyStarterRelease,protectedReason,starterReleases} from '../scripts/apply-starter-release.mjs';

const git=(cwd:string,...args:string[])=>execFileSync('git',['-c','user.name=Starter Test','-c','user.email=starter@example.invalid',...args],{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
const file=(dir:string,name:string)=>readFile(path.join(dir,name),'utf8');
async function put(dir:string,name:string,content:string|object){
  const destination=path.join(dir,name);
  await mkdir(path.dirname(destination),{recursive:true});
  await writeFile(destination,typeof content==='string'?content:JSON.stringify(content,null,2)+'\n');
}
function commit(dir:string,message='Fixture'){git(dir,'add','--all');git(dir,'commit','-qm',message);return git(dir,'rev-parse','HEAD');}
const lines=(first:string,last:string)=>[first,'// 1','// 2','// 3','// 4','// 5','// 6',last,''].join('\n');
const lock=(name:string,version:string,extra:Record<string,unknown>={})=>({name,version,lockfileVersion:3,packages:{'':{name,version,dependencies:{left:'1.0.0',...extra}}}});

/** A starter with releases 1.0.0 → 1.1.0 → 1.2.0 and a website created from 1.0.0 with its own design, content and identity. */
async function fixture(){
  const root=await mkdtemp(path.join(tmpdir(),'starter-release-test-'));
  const starter=path.join(root,'starter'),site=path.join(root,'kunde');
  for(const dir of [starter,site]){await mkdir(dir);git(dir,'init','-q','-b','main');await put(dir,'.gitignore','.env.local\n.data/\n');}
  const base={
    'template.manifest.json':{name:'website-starter',version:'1.0.0',modules:['cms']},
    'package.json':{name:'website-starter',version:'1.0.0',dependencies:{left:'1.0.0'}},
    'package-lock.json':lock('website-starter','1.0.0'),
    'src/app/view.ts':lines('const button = "old";','const theme = "starter";'),
    'src/lib/plain.ts':'export const plain = 1;\n',
    'src/lib/gone.ts':'export const gone = true;\n',
    'src/data/content.json':{title:'Starter'},
    'project/brief.example.json':{projectName:'Beispiel'},
    'public/media/placeholder.svg':'<svg/>\n',
    '.env.example':'AUTH_SECRET=\n',
  };
  for(const [name,content] of Object.entries(base)){await put(starter,name,content);await put(site,name,content);}
  commit(starter,'Release 1.0.0');
  // The website: own identity, own content and media, a design change next to the starter's button line.
  await put(site,'package.json',{name:'kunde',version:'0.4.0',dependencies:{left:'1.0.0'}});
  await put(site,'package-lock.json',lock('kunde','0.4.0'));
  await put(site,'src/app/view.ts',lines('const button = "old";','const theme = "customer";'));
  await put(site,'src/data/content.json',{title:'Kundentexte'});
  await put(site,'project/brief.json',{projectName:'Kunde'});
  await put(site,'public/media/placeholder.svg','<svg id="kunde"/>\n');
  await put(site,'.env.local','FIXTURE_ONLY=synthetic\n');
  await put(site,'.data/cms.json','{"fixture":true}\n');
  commit(site,'Website');
  // Release 1.1.0: a work commit, then the commit that bumps the version.
  await put(starter,'src/app/view.ts',lines('const button = "new";','const theme = "starter";'));
  await put(starter,'src/lib/added.ts','export const added = 1;\n');
  await put(starter,'src/data/content.json',{title:'Neuer Seed'});
  await put(starter,'project/brief.example.json',{projectName:'Beispiel 2'});
  await put(starter,'public/media/placeholder.svg','<svg id="starter"/>\n');
  await put(starter,'.env.local','STARTER=1\n');
  await put(starter,'.data/cms.json','{}\n');
  git(starter,'add','-f','.env.local','.data/cms.json');
  commit(starter,'Buttons');
  await put(starter,'template.manifest.json',{name:'website-starter',version:'1.1.0',modules:['cms']});
  await put(starter,'package.json',{name:'website-starter',version:'1.1.0',dependencies:{left:'1.0.0',right:'2.0.0'}});
  await put(starter,'package-lock.json',lock('website-starter','1.1.0',{right:'2.0.0'}));
  const first=commit(starter,'Release 1.1.0');
  // Release 1.2.0.
  await put(starter,'src/lib/plain.ts','export const plain = 2;\n');
  await rm(path.join(starter,'src/lib/gone.ts'));
  await put(starter,'.env.example','AUTH_SECRET=\nNEW_FLAG=\n');
  await put(starter,'template.manifest.json',{name:'website-starter',version:'1.2.0',modules:['cms','shop']});
  await put(starter,'package.json',{name:'website-starter',version:'1.2.0',dependencies:{left:'1.0.0',right:'2.0.0'}});
  await put(starter,'package-lock.json',lock('website-starter','1.2.0',{right:'2.0.0'}));
  const second=commit(starter,'Release 1.2.0');
  return {root,starter,site,first,second};
}
async function untouched(site:string){
  assert.equal(JSON.parse(await file(site,'src/data/content.json')).title,'Kundentexte');
  assert.equal(JSON.parse(await file(site,'project/brief.example.json')).projectName,'Beispiel');
  assert.equal(await file(site,'public/media/placeholder.svg'),'<svg id="kunde"/>\n');
  assert.equal(await file(site,'.env.local'),'FIXTURE_ONLY=synthetic\n');
  assert.equal(await file(site,'.data/cms.json'),'{"fixture":true}\n');
}

test('protected paths cover content, project notes, media, environment files and local data',()=>{
  for(const name of ['src/data/content.json','project/origin.json','project/design/notes.md','public/media/hero.webp','.env','.env.local','.env.production.local','apps/web/.env.local','.data/cms.json','.vercel/project.json','node_modules/x/index.js'])
    assert.ok(protectedReason(name),name);
  for(const name of ['.env.example','src/data/seed.ts','src/app/page.tsx','public/placeholders/a.webp','template.manifest.json','package.json','docs/setup.md'])
    assert.equal(protectedReason(name),null,name);
});

test('a release range is merged into the website; identity, content and local files stay',async()=>{
  const f=await fixture();
  try{
    assert.deepEqual(starterReleases(f.starter).map(r=>r.version),['1.0.0','1.1.0','1.2.0']);
    const before=git(f.site,'rev-parse','HEAD');
    const dry=await applyStarterRelease({starter:f.starter,project:f.site,dryRun:true});
    assert.equal(dry.to,'1.2.0');assert.equal(git(f.site,'status','--short'),'');
    const result=await applyStarterRelease({starter:f.starter,project:f.site});
    assert.equal(result.from,'1.0.0');assert.equal(result.to,'1.2.0');assert.deepEqual(result.conflicts,[]);assert.equal(result.complete,true);
    const step=result.steps[0];
    assert.deepEqual(step.skipped.map((s:{file:string})=>s.file).sort(),['.data/cms.json','.env.local','project/brief.example.json','public/media/placeholder.svg','src/data/content.json']);
    const view=await file(f.site,'src/app/view.ts');
    assert.match(view,/button = "new"/);assert.match(view,/theme = "customer"/);
    assert.equal(await file(f.site,'src/lib/plain.ts'),'export const plain = 2;\n');
    assert.equal(await file(f.site,'src/lib/added.ts'),'export const added = 1;\n');
    await assert.rejects(file(f.site,'src/lib/gone.ts'),{code:'ENOENT'});
    assert.match(await file(f.site,'.env.example'),/NEW_FLAG/);
    const pkg=JSON.parse(await file(f.site,'package.json'));
    assert.equal(pkg.name,'kunde');assert.equal(pkg.version,'0.4.0');assert.equal(pkg.dependencies.right,'2.0.0');
    const locked=JSON.parse(await file(f.site,'package-lock.json'));
    assert.equal(locked.name,'kunde');assert.equal(locked.version,'0.4.0');assert.equal(locked.packages[''].version,'0.4.0');assert.equal(locked.packages[''].dependencies.right,'2.0.0');
    const manifest=JSON.parse(await file(f.site,'template.manifest.json'));
    assert.equal(manifest.version,'1.2.0');assert.deepEqual(manifest.modules,['cms','shop']);assert.equal(result.manifestVersion,'1.2.0');
    await untouched(f.site);
    assert.equal(git(f.site,'rev-parse','HEAD'),before);
    assert.equal(git(f.site,'diff','--name-only'),'');
    assert.match(git(f.site,'diff','--cached','--name-only'),/src\/app\/view\.ts/);
    // A second run finds nothing to do.
    git(f.site,'commit','-qm','Starter 1.2.0');
    assert.equal((await applyStarterRelease({starter:f.starter,project:f.site})).upToDate,true);
  }finally{await rm(f.root,{recursive:true,force:true});}
});

test('conflicts are marked in the file and listed; commit mode stops at the first conflicting commit',async()=>{
  const f=await fixture();
  try{
    await put(f.site,'src/app/view.ts',lines('const button = "custom";','const theme = "customer";'));
    await put(f.site,'src/lib/gone.ts','export const gone = "kept by the website";\n');
    await put(f.site,'src/lib/added.ts','export const added = "website";\n');
    commit(f.site,'Eigener Button');
    await put(f.site,'src/lib/plain.ts','export const plain = 1; // offen\n');
    await assert.rejects(applyStarterRelease({starter:f.starter,project:f.site}),/ungespeicherte Änderungen/);
    git(f.site,'checkout','--','src/lib/plain.ts');
    const stepwise=await applyStarterRelease({starter:f.starter,project:f.site,mode:'commits',dryRun:true});
    assert.equal(stepwise.complete,false);assert.equal(stepwise.steps.length,1);assert.match(stepwise.steps[0].title,/Buttons/);
    assert.equal(stepwise.manifestVersion,'1.0.0');assert.ok(stepwise.resumeFrom);
    assert.equal(git(f.site,'status','--short'),'');
    const result=await applyStarterRelease({starter:f.starter,project:f.site,to:'1.2.0'});
    assert.deepEqual(result.conflicts.map((c:{file:string})=>c.file).sort(),['src/app/view.ts','src/lib/added.ts','src/lib/gone.ts']);
    const view=await file(f.site,'src/app/view.ts');
    assert.match(view,/<<<<<<< Website/);assert.match(view,/button = "custom"/);assert.match(view,/button = "new"/);
    assert.equal(await file(f.site,'src/lib/gone.ts'),'export const gone = "kept by the website";\n');
    assert.equal(await file(f.site,'src/lib/plain.ts'),'export const plain = 2;\n');
    assert.doesNotMatch(git(f.site,'diff','--cached','--name-only'),/view\.ts/);
    await untouched(f.site);
  }finally{await rm(f.root,{recursive:true,force:true});}
});

test('commit mode applies every starter commit and can commit each one; the command line reports files',async()=>{
  const f=await fixture();
  try{
    const result=await applyStarterRelease({starter:f.starter,project:f.site,mode:'commits',to:'1.1.0',commit:true});
    assert.equal(result.steps.length,2);assert.equal(result.complete,true);
    assert.match(git(f.site,'log','--format=%s','-2'),/Starter: \w+ Release 1\.1\.0\nStarter: \w+ Buttons/);
    assert.equal(JSON.parse(await file(f.site,'template.manifest.json')).version,'1.1.0');
    assert.equal(JSON.parse(await file(f.site,'package.json')).version,'0.4.0');
    const run=spawnSync(process.execPath,[path.resolve('scripts/apply-starter-release.mjs'),f.starter],{cwd:f.site,encoding:'utf8'});
    assert.equal(run.status,0,run.stderr);
    assert.match(run.stdout,/Website-Starter 1\.1\.0 → 1\.2\.0/);assert.match(run.stdout,/aktualisiert\s+src\/lib\/plain\.ts/);assert.match(run.stdout,/entfernt\s+src\/lib\/gone\.ts/);
    assert.match(run.stdout,/0 Konflikte/);
    assert.equal(JSON.parse(await file(f.site,'template.manifest.json')).version,'1.2.0');
    await untouched(f.site);
    await assert.rejects(applyStarterRelease({starter:f.starter,project:f.site,from:'1.2.0',to:'1.1.0',allowDirty:true}),/Rückwärts/);
    await assert.rejects(applyStarterRelease({starter:f.starter,project:f.site,from:'9.9.9',allowDirty:true}),/weder eine Version/);
  }finally{await rm(f.root,{recursive:true,force:true});}
});
