import assert from 'node:assert/strict';
import {createServer} from 'vite';
const server = await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}});
try {
  const {parseSceneJson,serializeSceneJson}=await server.ssrLoadModule('/src/lib/schemaAdapter.ts');
  const {SAMPLE_BOOTH_FIXTURE:base}=await server.ssrLoadModule('/src/fixtures/sampleBooth.ts');
  const assets=Array.from({length:3},(_,i)=>({assetId:'asset-'+i,name:'synthetic-'+i,mimeType:'image/png',sizeBytes:100+i,hashSha256:String(i).repeat(64)}));
  const objects=Array.from({length:1760},(_,i)=>({...base.objects[i%2],id:'part-'+i,partId:'P'+i,kind:['model','box','cylinder','plane'][i%4],
    position:{x:i%44,y:i/100,z:-Math.floor(i/44)||0},rotation:{x:i%90,y:i%360,z:-i%20||0},scale:{x:1+i/500,y:2,z:0.5},
    groupId:'g',visible:i%2===0,locked:i%3===0,material:'paper',finish:'matte',qty:2,productionNotes:'ทดสอบ',assetRef:assets[i%3].assetId,artworks:{body:{assetRef:'asset-1',rotationDeg:45}}}));
  const input={...base,workspace:'booth',assets,objects,groups:[{id:'g',name:'Test'}]};
  const raw=JSON.stringify(input);
  const times=[];
  for(let i=0;i<21;i++){
    const start=performance.now();
    const result=parseSceneJson(serializeSceneJson(parseSceneJson(raw)));
    if(i) times.push(performance.now()-start);
    assert.deepEqual(JSON.parse(JSON.stringify({...result,updatedAt:input.updatedAt})),input);
  }
  assert.throws(()=>parseSceneJson('{}'));
  const p95=times.sort((a,b)=>a-b)[18];
  console.log({objects:objects.length,assets:assets.length,iterations:20,p95,budgetMs:100});
  assert.ok(p95<=100);
  const {GoogleDriveStorageAdapter}=await server.ssrLoadModule('/src/storage/google/googleDriveAdapter.ts');
  const old=global.fetch;
  try {
    let requests=0;
    global.fetch=async()=>{requests++;return Response.json({error:{message:'Denied'}})};
    const denied=new GoogleDriveStorageAdapter({getAccessToken:()=>null});
    await assert.rejects(denied.loadProject('private'));assert.equal(requests,0);
    const client=new GoogleDriveStorageAdapter({getAccessToken:()=>'mock'});
    await assert.rejects(client.loadProject('private'),/Denied/);assert.equal(requests,1);
    global.fetch=async url=>String(url).includes('script.googleapis.com')?Response.json({response:{result:{driveFileId:'a',size:2,sha256:'0'.repeat(64)}}}):new Response('{}');
    await assert.rejects(client.loadProject('private'),/Drive/);
    console.log('PASS signed out, revoked, corrupted snapshot');
  } finally {global.fetch=old}
} finally {await server.close()}
