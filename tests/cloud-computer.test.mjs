import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {client,credentials,requestCredential,operation,REGIONS,parse} from '../claude-code/paean-cloud-computer/scripts/cloud-computer.mjs';
const ws='ws-'+ 'a'.repeat(32), cr='cr-'+ 'b'.repeat(32);
test('personal lifecycle is regional, validated, and deletion must be authorized',()=>{
 assert.equal(operation('personal','list',{region:'hongkong'}).origin,REGIONS.hongkong);
 assert.equal(operation('personal','pause',{id:ws,region:'singapore'}).path,`/v1/workspaces/${ws}/pause`);
 assert.throws(()=>operation('personal','delete',{id:ws}),/confirm/);
 assert.equal(operation('personal','delete',{id:ws,confirm:true}).method,'DELETE');
 assert.throws(()=>operation('personal','get',{id:'../admin'}),/Invalid/);
 assert.throws(()=>operation('personal','create',{backup:'../file'}),/Invalid/);
 assert.throws(()=>operation('personal','list',{region:'https://attacker.test'}),/Region/);
 assert.throws(()=>parse(['tasks','submit','--request-key']),/incomplete/);
});
test('cloud task idempotency and region cannot drift silently',()=>{
 const input={prompt:'Make a project',requestKey:'stable-task',timeout:60};
 assert.deepEqual(operation('tasks','submit',input),operation('tasks','submit',input));
 assert.equal(operation('tasks','submit',input).body.request_key,'stable-task');
 assert.throws(()=>operation('tasks','submit',{prompt:'Make a project'}),/request-key/);
 assert.throws(()=>operation('tasks','submit',{...input,region:'hongkong'}),/Beijing/);
 assert.throws(()=>operation('tasks','get',{id:ws}),/Invalid/);
 assert.equal(operation('tasks','cancel',{id:cr}).method,'POST');
});
test('credentials never fall back from an explicit empty identity',()=>{
 assert.throws(()=>credentials({PAEAN_AUTH_TOKEN:''},'/does-not-exist'),/refusing/);
 assert.equal(credentials({PAEAN_AUTH_TOKEN:'private-user-token'},'/does-not-exist'),'private-user-token');
});
test('client sends auth only to fixed endpoints, blocks redirects, and never replays uncertain mutation',async()=>{
 const calls=[];const api=client({token:'private-user-token',fetchImpl:async(url,options)=>{calls.push({url,options});throw new Error('network interrupted');}});
 await assert.rejects(()=>api.call({origin:'https://attacker.test',path:'/v1/workspaces',method:'GET'}),/unsupported/);
 assert.equal(calls.length,0);
 await assert.rejects(()=>api.call(operation('tasks','submit',{prompt:'Create',requestKey:'once'})),/interrupted/);
 assert.equal(calls.length,1);assert.equal(calls[0].options.redirect,'error');
 assert.equal(calls[0].options.headers.Authorization,'Bearer private-user-token');
});
test('private results are returned intact and upstream errors do not disclose secrets',async()=>{
 const result={download_url:'https://private.example.test/file?signature=private',sha256:'a'.repeat(64)};
 const api=client({token:'secret',fetchImpl:async()=>new Response(JSON.stringify(result),{status:200})});
 assert.deepEqual(await api.call(operation('tasks','artifacts',{id:cr})),result);
 const failed=client({token:'secret',fetchImpl:async()=>new Response('upstream debug secret',{status:503})});
 await assert.rejects(()=>failed.call(operation('tasks','list')),e=>!e.message.includes('secret')&&e.message.includes('503'));
});
function homeFixture(t) {
 const home = mkdtempSync(join(tmpdir(), 'cloud-account-'));
 t.after(() => rmSync(home, {recursive:true,force:true}));
 const file = join(home, '.paean/credentials.json');
 const write = (target, value) => { mkdirSync(dirname(target), {recursive:true}); writeFileSync(target, JSON.stringify(value)); };
 return {home, file, write};
}
function jwt(id, seconds) {
 return [Buffer.from('{"alg":"HS256"}').toString('base64url'), Buffer.from(JSON.stringify({id, exp:Math.floor(Date.now()/1000)+seconds})).toString('base64url'), 'test'].join('.');
}
test('near-expiry file JWTs refresh through the installed manager by ID; the same file supplies the result',async t=>{
 const {home,file,write} = homeFixture(t);
 const old = jwt(7,120), next = jwt(7,3600);
 const hash = createHash('sha256').update(old).digest('hex').slice(0,12);
 write(file,{token:old}); write(join(home,'.zero/credentials.json'),{token:jwt(9,3600)});
 const calls = [];
 const refresh = async selector => { calls.push(selector); write(file,{token:next}); };
 assert.equal(await requestCredential({},home,refresh), next);
 assert.deepEqual(calls,[hash]);
 assert.equal(await requestCredential({},home,refresh), next);
 assert.deepEqual(calls,[hash]);
});
test('an unavailable renewal keeps a valid bearer; account changes during renewal abort the operation',async t=>{
 const {home,file,write} = homeFixture(t);
 const old = jwt(7,120);
 write(file,{token:old});
 assert.equal(await requestCredential({},home,async()=>{throw Error('missing CLI');}),old);
 await assert.rejects(()=>requestCredential({},home,async()=>write(file,{token:jwt(9,3600)})),/account changed/i);
 write(file,{token:jwt(7,-60)});
 let attempts=0;
 await assert.rejects(()=>requestCredential({},home,async()=>{attempts++;}),/paean login/);
 assert.equal(attempts,0);
});
test('explicit identities skip CLI renewal; custom files and legacy Zero remain selectable',async t=>{
 const {home,file,write} = homeFixture(t);
 const old = jwt(7,120);
 const legacy = join(home,'.zero/credentials.json');
 const custom = join(home,'custom.json');
 write(legacy,{token:'legacy'});write(custom,{paean_token:'custom'});
 assert.equal(credentials({},home),'legacy');
 write(file,{token:'selected'});
 let attempts=0;
 for (const key of ['PAEAN_AUTH_TOKEN','PAEAN_API_KEY']) {
   assert.equal(await requestCredential({[key]:old},home,async()=>{attempts++;}),old);
 }
 assert.equal(attempts,0);
 assert.equal(credentials({PAEAN_CREDENTIALS_FILE:custom},home),'custom');
 assert.throws(()=>credentials({PAEAN_CREDENTIALS_FILE:join(home,'missing')},home),/not found/);
 assert.deepEqual(JSON.parse(readFileSync(legacy)),{token:'legacy'});
});
test('401 stops a near-expiry task submission without replay or portal renewal',async()=>{
 const old=jwt(7,120), calls=[];
 const api=client({token:old,fetchImpl:async(url,options)=>{calls.push([url,options]);return new Response('ignored',{status:401});}});
 const op=operation('tasks','submit',{prompt:'Create',requestKey:'once'});
 await assert.rejects(()=>api.call(op),err=>err.message.includes('401') && err.message.includes('paean login') && !err.message.includes(old));
 assert.equal(calls.length,1);assert.equal(calls[0][0],op.origin+op.path);assert.equal(calls[0][1].headers.Authorization,'Bearer '+old);
});
