import {readFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const manifest=JSON.parse(readFileSync('dist/manifest.webmanifest'));
assert.equal(manifest.scope,'/focus3d/');
assert.equal(manifest.start_url,manifest.scope);
assert.equal(manifest.display,'standalone');
for(const i of manifest.icons){
 const data=readFileSync('dist/'+i.src.slice(manifest.scope.length));
 if(i.type==='image/png')assert.equal(data.readUInt32BE(16)+'x'+data.readUInt32BE(20),i.sizes);
}
const files=readdirSync('dist',{recursive:true});
for(const file of files){
 assert.match(file,/^(index\.html|manifest\.webmanifest|icon(\.svg|-(192|512)\.png)|assets(\/[\w.-]+\.(js|css))?)$/);
 if(file.endsWith('.js')){
  const js=readFileSync('dist/'+file,'utf8');
  assert.doesNotMatch(js,/BEGIN PRIVATE KEY|GOCSPX-|ya29\.|ghp_[A-Za-z0-9]{30}|@gmail\.com/i);
 }
}
const html=readFileSync('dist/index.html','utf8');
assert.match(html,/\/focus3d\/assets\//);
console.log('PASS production allowlist, PWA icons, scope and credential pattern checks',files);
