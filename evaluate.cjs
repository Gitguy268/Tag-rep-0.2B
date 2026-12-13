const fs = require('node:fs');
const vm = require('node:vm');
const model = vm.runInThisContext(fs.readFileSync('tag-rep.js','utf8')+';TagRep');
const cases = require('../data/cases.json');
for (const mode of ['full','compact']) {
  model.load(mode==='full'?fs.readFileSync('tag-rep.tr4').buffer:null);
  for (const [codec,group] of Object.entries(cases)) {
    let ok=0,keep=0,count=0;
    for(const [title,bad] of Object.entries(group)){
      const out=model.repair({title:bad}).title;
      const clean=model.repair({title}).title;
      if(process.argv.includes('--errors') && (out!==title||clean!==title) && count-ok<8)
        console.log(codec,JSON.stringify([title,bad,out,clean]));
      ok+=out===title;keep+=clean===title;count++;
    }
    console.log(mode,codec,{ok,keep,count});
  }
}
