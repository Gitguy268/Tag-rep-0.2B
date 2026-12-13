const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const model = vm.runInThisContext(fs.readFileSync('tag-rep.js','utf8')+';TagRep');
assert.throws(()=>model.load(new ArrayBuffer(16)),RangeError);
assert.ok(fs.statSync('tag-rep.tr4').size + fs.statSync('tag-rep.js').size < 150000000);
for (const full of [false,true]) {
  model.load(full ? fs.readFileSync('tag-rep.tr4') : null);
  assert.equal(model.full,full);
  const fix=model.repair;
  assert.deepEqual(fix('Artist/Album/01 Title.mp3'),{
    artist:'Artist',album:'Album',title:'Title',albumArtist:'',track:1,disc:null,genre:'',year:null
  });
  assert.deepEqual(fix({path:'Music\\Bj”rk\\Debut (1993)\\CD 2\\01 - Human_Behaviour.flac', genre:'hip hop'}),{
    artist:'Björk',album:'Debut',title:'Human Behaviour',albumArtist:'',track:1,disc:2,genre:'Hip-Hop',year:1993
  });
  assert.equal(fix({title:'Caf├⌐'}).title,'Café');
  assert.equal(fix({artist:'BeyoncÃ©'}).artist,'Beyoncé');
  assert.equal(fix({title:Uint8Array.of(0x93,0x8c,0x8b,0x9e)}).title,'東京');
  assert.equal(fix({title:'\xc4\xe3\xba\xc3\xca\xc0\xbd\xe7'}).title,'你好世界');
  assert.equal(fix({title:'浣犲ソ'}).title,'你好');
  assert.equal(fix({title:'Björk — 東京'}).title,'Björk — 東京');
  assert.equal(fix({path:'Artist - Title.wav',title:'Real title'}).title,'Real title');
  assert.equal(fix({trackNumber:7,genres:['(17)']}).genre,'Rock');
  assert.equal(fix({date:'2005-04-04'}).year,2005);
  assert.equal(fix({genre:'R & B'}).genre,'R&B');
  assert.equal(fix('99 Luftballons.mp3').title,'99 Luftballons');
  assert.equal(fix('1999.mp3').track,null);
  assert.equal(fix({year:'bad'}).year,null);
  assert.equal(fix({title:'�'}).title,'�');
  assert.equal(fix({title:'x'.repeat(10000)}).title.length,10000);
  console.log(full?'full passed':'compact passed');
}
