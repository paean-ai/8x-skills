import assert from 'node:assert/strict'
import test from 'node:test'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { main, submitSession, prepareJSONL } from '../codex/paean-sessions/scripts/sessions.mjs'
import { inspectGit } from '../codex/paean-sessions/scripts/git-history.mjs'

function fixture(t) {
  const temp=mkdtempSync(path.join(tmpdir(),'8x-git-test-')), repo=path.join(temp,'repo'), game=path.join(repo,'game')
  t.after(()=>rmSync(temp,{recursive:true,force:true}))
  mkdirSync(game,{recursive:true})
  const git=(dir,...args)=>execFileSync('git',['-C',dir,'-c','user.name=Creator','-c','user.email=test@example.org','-c','commit.gpgsign=false',...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim()
  git(repo,'init','-b','main')
  assert.equal(inspectGit(repo).status,'no-commits')
  writeFileSync(path.join(game,'model.bin'),Buffer.from([0,255,1]))
  writeFileSync(path.join(repo,'sibling.txt'),'other project')
  git(repo,'add','.'); git(repo,'commit','-m','round one')
  writeFileSync(path.join(game,'model.bin'),Buffer.from([0,128,2]))
  git(repo,'commit','-am','round two')
  writeFileSync(path.join(game,'model.bin'),'dirty changes')
  writeFileSync(path.join(game,'untracked'),'outside committed history')
  writeFileSync(path.join(temp,'log.jsonl'),'{"round":2}\n')
  writeFileSync(path.join(temp,'inputs.json'),JSON.stringify({streams:[{id:'main',file:'log.jsonl'}],scripts:[]}))
  return {temp,repo,game,git}
}

test('full project bundle restores original commits and subtree restore excludes sibling data and messages',async t=>{
  const {temp,repo,game,git}=fixture(t)
  for (const [project,scope] of [[repo,'full'],[game,'nested']]) {
    const dir=path.join(temp,scope), out=dir+'.bundle', clone=dir+'-clone'
    const args=['bundle','--manifest',path.join(temp,'inputs.json'),'--project',project,'--out',dir]
    await main(args)
    const manifest=JSON.parse(readFileSync(path.join(dir,'manifest.json')))
    const attachment=manifest.files.find(f=>f.kind==='git')
    assert.equal(attachment.path,'git/history.bundle')
    const result=await main(['restore-git','--dir',dir,'--out',out])
    git(temp,'clone',out,clone)
    assert.equal(git(clone,'rev-parse','HEAD'),result.head)
    assert.equal(git(clone,'rev-list','--count','HEAD'),'2')
    if (project===repo) assert.equal(result.head,git(repo,'rev-parse','HEAD'))
    else {
      assert.equal(git(clone,'ls-tree','-r','--name-only','HEAD'),'model.bin')
      assert.ok(!git(clone,'log','--format=%B').includes('round two'))
      const sibling=git(repo,'rev-parse','HEAD:sibling.txt')
      assert.throws(()=>git(clone,'cat-file','-e',sibling))
    }
    assert.deepEqual(readFileSync(path.join(clone,project===repo?'game/model.bin':'model.bin')),Buffer.from([0,128,2]))
    assert.deepEqual(execFileSync('git',['-C',clone,'show',project===repo?'HEAD~:game/model.bin':'HEAD~:model.bin']),Buffer.from([0,255,1]))
    await assert.rejects(main(['restore-git','--dir',dir,'--out',out]),/EEXIST/)
  }
})

test('submit with Git negotiates before POST, sends native parts privately and binds the ready asset',async t=>{
  const {temp,repo,git}=fixture(t), prepared=prepareJSONL(readFileSync(path.join(temp,'log.jsonl')))
  let capability=false, writes=0, manifest
  const received=new Map()
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    const endpoint=new URL(url).pathname, data=value=>Response.json({data:value})
    if (!endpoint.startsWith('/session-evidence')) assert.equal(options.headers.Authorization,'Bearer test')
    if (endpoint==='/sessions/config') return data({enabled:true,maxBytes:64*1024*1024,creationBundleVersions:[2],portableCreationManifest:true,gitBundleAttachments:capability})
    writes++
    if (endpoint==='/sessions/bundle-uploads') {
      manifest=JSON.parse(options.body).manifest
      return data({asset:{id:'asset'},files:manifest.files.map(f=>({id:f.id,uploadUrl:'https://test.r2.cloudflarestorage.com/'+f.id,headers:{'Content-Type':f.kind==='git'?'application/octet-stream':'application/x-ndjson'}}))})
    }
    if (/\/files\/.+\/complete$/.test(endpoint)) return data({state:'ready'})
    if (endpoint==='/sessions/bundle-uploads/asset/complete') return data({id:'asset',state:'ready'})
    if (endpoint==='/sessions/assets/asset/app-evidence') return data({assurance:'linked',release_id:'v2'})
    if (endpoint==='/session-evidence/game') return data({assurance:'linked',releaseId:'v2'})
    throw Error('unexpected '+endpoint)
  })
  const args={project:repo,prepared,apiBase:'https://example.org',token:'test',appHash:'game',put:async(url,{headers,body})=>{
    assert.ok(!headers.Authorization); received.set(url.pathname,body); return {ok:true}
  }}
  const pending=await submitSession(args)
  assert.equal(pending.reason,'server_git_bundles_unsupported');assert.equal(writes,0)
  capability=true
  const result=await submitSession(args)
  assert.equal(result.status,'linked',JSON.stringify(result))
  assert.equal(result.gitHistory.head,git(repo,'rev-parse','HEAD'))
  assert.deepEqual(received.get('/log-1'),prepared.bytes)
  const out=path.join(temp,'uploaded.bundle');writeFileSync(out,received.get('/git-0'))
  assert.match(git(repo,'bundle','list-heads',out,'HEAD'),new RegExp(result.gitHistory.head))
})

test('a history exceeding one file limit restores in order and damaged parts fail before output',async t=>{
  const {temp,repo,git}=fixture(t)
  const {randomBytes}=await import('node:crypto')
  const {existsSync}=await import('node:fs')
  const large=randomBytes(32*1024*1024)
  writeFileSync(path.join(repo,'model.pack'),large)
  git(repo,'add','model.pack');git(repo,'commit','-m','large asset')
  const dir=path.join(temp,'bundle'), out=path.join(temp,'restored.bundle')
  await main(['bundle','--manifest',path.join(temp,'inputs.json'),'--project',repo,'--out',dir])
  const manifest=JSON.parse(readFileSync(path.join(dir,'manifest.json')))
  assert.deepEqual(manifest.files.filter(f=>f.kind==='git').map(f=>f.path),['git/history.bundle.part-0000','git/history.bundle.part-0001'])
  const restored=await main(['restore-git','--dir',dir,'--out',out])
  assert.equal(restored.parts,2)
  assert.equal(restored.head,git(repo,'rev-parse','HEAD'))
  writeFileSync(path.join(dir,'git/history.bundle.part-0001'),'damaged')
  const bad=path.join(temp,'bad.bundle')
  await assert.rejects(main(['restore-git','--dir',dir,'--out',bad]),/changed/)
  assert.ok(!existsSync(bad))
})

test('scoped bundles retain both sides of a project merge and omit sibling-only commits',async t=>{
  const {temp,repo,game,git}=fixture(t)
  git(repo,'switch','-c','side')
  writeFileSync(path.join(game,'feature'),'feature')
  git(repo,'add','game/feature');git(repo,'commit','-m','feature')
  git(repo,'switch','main')
  writeFileSync(path.join(repo,'sibling.txt'),'unrelated update')
  git(repo,'add','sibling.txt');git(repo,'commit','-m','sibling only')
  const unrelated=git(repo,'rev-parse','HEAD')
  writeFileSync(path.join(game,'level'),'level')
  git(repo,'add','game/level');git(repo,'commit','-m','level')
  git(repo,'merge','--no-ff','side','-m','merge')
  const dir=path.join(temp,'history'), clone=path.join(temp,'restored')
  await main(['bundle','--manifest',path.join(temp,'inputs.json'),'--project',game,'--out',dir])
  git(temp,'clone',path.join(dir,'git/history.bundle'),clone)
  assert.equal(git(clone,'rev-list','--count','HEAD'),'5')
  assert.equal(git(clone,'rev-list','--parents','-1','HEAD').split(' ').length,3)
  assert.ok(!git(clone,'log','--format=%s').includes(unrelated))
  assert.equal(git(clone,'ls-tree','--name-only','HEAD'),'feature\nlevel\nmodel.bin')
})
