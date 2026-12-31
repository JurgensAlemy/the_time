import test from 'node:test';
import assert from 'node:assert/strict';
import {compareVersions,parseRelease,parseWebVersion,REPOSITORY} from '../src/services/updateService.js';
const version='1.0.2';
const name='TheTime-'+version+'.apk';
const asset={name,state:'uploaded',size:1000,browser_download_url:REPOSITORY+'/releases/download/v'+version+'/'+name};
const release={draft:false,prerelease:false,tag_name:'v'+version,assets:[asset]};
test('numeric versions',()=>{assert.equal(compareVersions('1.10.0','1.2.0'),1);assert.equal(compareVersions('1.0.2','1.0.2'),0);assert.throws(()=>compareVersions('1.0','1.0.1'));});
test('Android valid newer release, equal version, malicious or missing asset',()=>{
 assert.equal(parseRelease(release,'1.0.1').kind,'android');
 assert.equal(parseRelease(release,'1.0.2').kind,'current');
 assert.throws(()=>parseRelease({...release,prerelease:true},'1.0.1'));
 assert.throws(()=>parseRelease({...release,assets:[]},'1.0.1'));
 assert.throws(()=>parseRelease({...release,assets:[{...asset,browser_download_url:'https://example.com/a.apk'}]},'1.0.1'));
});
test('web compares semantic version and deployment ID; no downgrade',()=>{
 const a='aaaaaaaaaaaaaaaa',b='bbbbbbbbbbbbbbbb';
 assert.equal(parseWebVersion({version:'1.0.2',build:a},'1.0.2',a).kind,'current');
 assert.equal(parseWebVersion({version:'1.0.2',build:b},'1.0.2',a).kind,'web');
 assert.equal(parseWebVersion({version:'1.0.3',build:a},'1.0.2',a).kind,'web');
 assert.equal(parseWebVersion({version:'1.0.1',build:b},'1.0.2',a).kind,'current');
 assert.throws(()=>parseWebVersion({version:'1.0.3',build:'bad'},'1.0.2',a));
});
