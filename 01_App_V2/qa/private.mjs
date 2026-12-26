import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const owner='owner@example.invalid';
let actor=owner, shared=false, fileShared=false, failed=false, locked=false;
const tables=[[],[],[],[],[]];
const api={
 Session:{getActiveUser:()=>({getEmail:()=>actor}),getEffectiveUser:()=>({getEmail:()=>actor})},
 LockService:{getScriptLock:()=>({waitLock(){assert.equal(locked,false);locked=true},releaseLock(){locked=false}})},
 PropertiesService:{getUserProperties:()=>({getProperty:()=>'index'})},
 Drive:{Files:{get:id=>({ownedByMe:true,shared:id==='index'?shared:fileShared,trashed:false,sha256Checksum:'a'.repeat(64),size:10,mimeType:'application/json'})}},
 Sheets:{Spreadsheets:{Values:{get:(_,range)=>({values:tables[range.startsWith('Projects')?0:2]})},
 batchUpdate({requests}){
   assert.ok(locked);
   if(failed)throw Error('write failed');
   for(const {appendCells:a,updateCells:u} of requests){
     const row=(a??u).rows[0].values.map(v=>Object.values(v.userEnteredValue)[0]);
     if(a)tables[a.sheetId].push(row);else tables[u.start.sheetId][u.start.rowIndex-1]=row;
   }
 }}}};
vm.runInNewContext(readFileSync('backend/Code.gs','utf8'),api);
const call=req=>api.workspace(req);
const req={action:'commitRevision',projectId:'qa',projectName:'QA',expectedRevision:0,sha256:'a'.repeat(64),size:10,driveFileId:'snapshot-001',requestId:crypto.randomUUID()};
const list=()=>call({action:'listProjects'}).projects;
assert.equal(call(req).revision,1);
assert.equal(call(req).revision,1);
assert.equal(tables[2].length,1);
for(const role of ['viewer','editor','outsider','revoked']){
 actor=role+'@example.invalid';
 assert.equal(list().length,0);
 for(const action of ['getProject','commitRevision','rename','archive','restore']){
   assert.throws(()=>call({...req,action,role:'owner',ownerEmail:owner}),/Unauthorized/);
 }
}
actor='';assert.throws(list,/Unauthorized/);
actor=owner;shared=true;assert.throws(list,/Private index/);shared=false;
const next={...req,expectedRevision:1,requestId:crypto.randomUUID(),driveFileId:'snapshot-002'};
fileShared=true;assert.throws(()=>call(next),/private snapshot/);fileShared=false;
assert.throws(()=>call({...next,size:11}),/private snapshot/);
failed=true;assert.throws(()=>call(next),/write failed/);failed=false;
assert.equal(list()[0].driveFileId,req.driveFileId);
assert.equal(call(next).revision,2);
assert.ok(call({...next,requestId:crypto.randomUUID(),driveFileId:'snapshot-003'}).conflict);
assert.equal(list()[0].driveFileId,next.driveFileId);
for(const action of ['rename','archive','restore']){
 const before=list()[0];
 call({projectId:'qa',action,projectName:'renamed',expectedRevision:before.revision});
 assert.equal(list()[0].projectName,'renamed');
 assert.equal(list()[0].archived,action==='archive');
}
assert.equal(locked,false);
console.log('PASS private owner only, spoofed roles denied, ACL checks, checksum size, atomic failure, replay, stale revision, rename, archive, restore');
