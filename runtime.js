/*! Tag-rep-0.2B | Lucas Van De Weerd | Apache-2.0 | https://github.com/Gitguy268/Tag-rep-0.2B */
const TagRep = (() => {
  const cp437 = @CP437@, win = @CP1252@;
  const unpack = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const compact = () => unpack(@COMPACT@);
  const bytes = 100663296, stride = 260;
  let wasm, base, width, offset, gpu;
  function load(data) {
    if (data && data.byteLength !== bytes) throw new RangeError('Choose the 100663296-byte tag-rep.tr4');
    if(data && !(data instanceof ArrayBuffer || data instanceof Uint8Array)) throw new TypeError('Expected an ArrayBuffer or Uint8Array');
    const arr = data instanceof Uint8Array ? data : data ? new Uint8Array(data) : compact();
    wasm ??= new WebAssembly.Instance(new WebAssembly.Module(unpack(@WASM@))).exports;
    base = Number(wasm.__heap_base);
    const next = base + arr.length;
    const pages = Math.ceil((next + stride*4 - wasm.memory.buffer.byteLength)/65536);
    if (pages > 0) wasm.memory.grow(pages);
    new Uint8Array(wasm.memory.buffer, base, arr.length).set(arr);
    offset = next;
    width = arr.length / 1.5;
    gpu = undefined;
  }
  function cpu(rows) {
    const input = new Uint32Array(wasm.memory.buffer, offset, stride);
    return rows.map(row => {
      input.set(row);
      return wasm.score(base, width, offset);
    });
  }

  async function createGPU() {
    const adapter = await navigator.gpu?.requestAdapter();
    if (!adapter) throw new Error('WebGPU unavailable');
    const device = await adapter.requestDevice();
    const weights = device.createBuffer({size:width*1.5, usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
    device.queue.writeBuffer(weights, 0, wasm.memory.buffer, base, weights.size);
    const shader = device.createShaderModule({code:`
      @group(0) @binding(0) var<storage,read> weights:array<u32>;
      @group(0) @binding(1) var<storage,read> rows:array<u32>;
      @group(0) @binding(2) var<storage,read_write> scores:array<f32>;
      fn w(k:u32)->u32 { return (weights[k/8u] >> ((k%8u)*4u)) & 15u; }
      @compute @workgroup_size(1)
      fn main(@builtin(global_invocation_id) id:vec3<u32>) {
        let start = id.x * 260u;
        let width = arrayLength(&weights)*8u/3u;
        let field = rows[start]*width;
        let n = rows[start+1u];
        var total = 0u;
        for(var i=1u; i<=n+1u; i++) {
          let pos = start+2u+i;
          let c = rows[pos];
          var h = (2166136261u^c)*16777619u;
          if(i<=n){total += 4u*w(field+(c&65535u));}
          for(var j=1u;j<=i && j<select(9u,2u,width==131072u);j++){
            h = (h^rows[pos-j])*16777619u;
            total += w(field+65536u+(h^(h>>16u))%(width-65536u));
          }
        }
        scores[id.x] = f32(total)/f32(n);
      }`});
    const pipeline = await device.createComputePipelineAsync({layout:'auto',compute:{module:shader,entryPoint:'main'}});
    return async rows => {
      const buf = (size,usage) => device.createBuffer({size,usage});
      const len = rows.length*4;
      const input = buf(len*stride,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST);
      const output = buf(len,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC);
      const read = buf(len,GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ);
      try {
        const batch = new Uint32Array(rows.length*stride);
        rows.forEach((r,i) => batch.set(r,i*stride));
        device.queue.writeBuffer(input,0,batch);
        const encoder = device.createCommandEncoder(), pass = encoder.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(0,device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
          entries:[weights,input,output].map((buffer,binding)=>({binding,resource:{buffer}}))}));
        pass.dispatchWorkgroups(rows.length);
        pass.end();
        encoder.copyBufferToBuffer(output,0,read,0,len);
        device.queue.submit([encoder.finish()]);
        await read.mapAsync(GPUMapMode.READ);
        return Array.from(new Float32Array(read.getMappedRange()));
      } finally { read.destroy(); input.destroy(); output.destroy(); }
    };
  }

  const clean = x => String(x ?? '').replace(/\0/g,'').trim().normalize('NFC');
  const decoders = new Map();
  function decode(raw, codec) {
    if (codec === 'cp437') return Array.from(raw,b=>b<128?String.fromCharCode(b):cp437[b-128]).join('');
    if (!decoders.has(codec)) decoders.set(codec,new TextDecoder(codec,{fatal:true}));
    return decoders.get(codec).decode(raw);
  }
  function reverse(s, table) {
    const b = [];
    for (const c of s) {
      let x = c.codePointAt(0);
      if (x>=128 && !(table===win && x<=255)) {
        const k = table.indexOf(c);
        if (k<0) return;
        x = k+128;
      }
      b.push(x);
    }
    return Uint8Array.from(b);
  }
  const inverse = new Map();
  function undoMultibyte(s,codec) {
    if (!inverse.has(codec)) {
      const map = new Map(), dec = new TextDecoder(codec);
      for (let a=128;a<256;a++) {
        const one=dec.decode(Uint8Array.of(a));
        if(one!=='�') map.set(one,[a]);
        else for(let b=64;b<=254;b++){
          const text=dec.decode(Uint8Array.of(a,b));
          if(text.length===1 && text!=='�' && !map.has(text)) map.set(text,[a,b]);
        }
      }
      inverse.set(codec,map);
    }
    const result=[];
    for (const c of s) {
      if(c.charCodeAt(0)<128) result.push(c.charCodeAt(0));
      else {
        const seq=inverse.get(codec).get(c);
        if(!seq) return;
        result.push(...seq);
      }
    }
    return Uint8Array.from(result);
  }
  function choices(value) {
    const raw = value instanceof Uint8Array;
    const s = raw ? Array.from(value,c=>String.fromCharCode(c)).join('') :
      String(value??'').replace(/\0/g,'').replace(/^[ \t\n\r]+|[ \t\n\r]+$/g,'').normalize('NFC');
    const list = new Map([[clean(s),0]]);
    if (!/[^\x00-\x7f]/.test(s) || s.length>512 || s.includes('\ufffd')) return list;
    const odd = /[a-zA-Z][“”•…‡†][a-zA-Z]/.test(s) || /[\x80-\x9f\u2500-\u259fƒŒŠŽšœžŸ‚„†‡‰‹›™]|[ÃÂâ][^\x00-\x7f]/.test(s);
    const dense = /[^\x00-\x7f]{2}/.test(s);
    const b = raw ? value : reverse(s,win);
    function add(buf,codec,bias) {
      if (!buf) return;
      try {
        let text = clean(decode(buf,codec));
        if(codec==='shift_jis') text=text.replaceAll('～','〜');
        if ((codec==='shift_jis'||codec==='gbk') && !/[一-鿿ぁ-ヿ]{2}/.test(text)) bias=-8;
        if (text && text!==s && !/[\x00-\x1f\x7f-\x9f\ufffd]/.test(text))
          list.set(text,Math.max(bias,list.get(text)??-Infinity));
      } catch { /* Invalid byte sequence for this codec. */ }
    }
    add(b,'utf-8',45);
    if (!raw) add(reverse(s,cp437),'utf-8',42);
    if (!b && /[一-鿿ｦ-ﾟ]{2}/.test(s) && !/[ぁ-ゟ]/.test(s)) {
      for (const codec of ['gbk','shift_jis']) add(undoMultibyte(s,codec),'utf-8',4);
    }
    if (raw || odd || dense || /[^\x00-\x7f\p{L}\p{N}\p{P}]/u.test(s)) {
      add(b,'cp437',raw||odd?4:-6);
      if (dense || odd || raw) {
        add(b,'shift_jis',(s.match(/[^\x00-\x7f]/g)||[]).length>1 ? (odd?10:1) : -8);
        add(b,'gbk',(s.match(/[^\x00-\x7f]/g)||[]).length>1 ? (odd?10:1) : -8);
      }
    }
    return list;
  }
  function quality(s) {
    return (s.match(/[a-zA-Z][“”•‡†…][a-zA-Z]/g)||[]).length * -12
         + (s.match(/[\x80-\x9f\u2500-\u259f]/g)||[]).length * -26
         + (s.match(/[™Œœƒ‚„Šš‰†‡‹›]|[¡-¿×÷]|[\uff61-\uff9f]/g)||[]).length * -6
         + (s.match(/[^\x00-\x7f]{3,}/g)||[]).filter(t=>/^[\u00a0-\u00ff]+$/.test(t)).length * -16;
  }
  const genres = new Map(Object.entries({
    hiphop:'Hip-Hop', rap:'Rap', rnb:'R&B', rb:'R&B', rhythmandblues:'R&B', rocknroll:'Rock & Roll',
    rockroll:'Rock & Roll', dnb:'Drum & Bass', drumbass:'Drum & Bass', drumandbass:'Drum & Bass',
    edm:'EDM', jpop:'J-Pop', kpop:'K-Pop', synthpop:'Synth-Pop', altrock:'Alternative Rock',
    alternativerock:'Alternative Rock', indiepop:'Indie Pop', indierock:'Indie Rock',
    heavymetal:'Heavy Metal', electronic:'Electronic', electronica:'Electronica', lofi:'Lo-Fi',
    ...Object.fromEntries('Blues Classic_Rock Country Dance Disco Funk Grunge Hip-Hop Jazz Metal New_Age Oldies Other Pop R&B Rap Reggae Rock Techno Industrial Alternative Ska Death_Metal Pranks Soundtrack Euro-Techno Ambient Trip-Hop Vocal Jazz+Funk Fusion Trance Classical Instrumental Acid House Game Sound_Clip Gospel Noise Alt._Rock Bass Soul Punk Space Meditative Instrumental_Pop Instrumental_Rock Ethnic Gothic Darkwave Techno-Industrial Electronic Pop-Folk Eurodance Dream Southern_Rock Comedy Cult Gangsta Top_40 Christian_Rap Pop/Funk Jungle Native_American Cabaret New_Wave Psychedelic Rave Showtunes Trailer Lo-Fi Tribal Acid_Punk Acid_Jazz Polka Retro Musical Rock_&_Roll Hard_Rock'.split(' ').map((s,i)=>[i,s.replaceAll('_',' ')]))
  }));
  function genre(v) {
    const text=clean(v).replace(/^\((\d+)\)\s*(.*)$/,(_,n,label)=>label||n);
    return genres.get(text.toLowerCase().replace(/[\s_&.-]/g,'')) ??
      (/^(rock|pop|jazz|blues|classical|folk|metal|disco|dance|funk|soul|ambient|punk|country|house|techno|reggae|trance|alternative|soundtrack|instrumental)$/i.test(text)
        ? text[0].toUpperCase()+text.slice(1).toLowerCase() : text);
  }
  const year = v => Number(clean(v).match(/(?:^|\D)((?:1\d{3}|20\d\d))(?!\d)/)?.[1]) || null;
  const track = v => Number(clean(v).match(/^0*(\d{1,3})(?:\s*\/\s*\d+)?$/)?.[1]) || null;
  function plan(input) {
    if (!width) load();
    const tags = typeof input==='string'?{path:input}:input;
    const parts = clean(tags.path).split(/[\\/]+/).filter(Boolean);
    let name = (parts.pop()||'').replace(/\.(mp3|flac|wav|m4[ab]|aac|ogg|opus|wma|aiff?|ape|alac|web[am]|wv|dsf|mp4)$/i,'').replaceAll('_',' ').trim();
    const disc = parts.at(-1)?.match(/^(?:cd|dis[ck])[\s._-]*0*(\d{1,2})$/i);
    if (disc) parts.pop();
    let album = (parts.pop()||'').replaceAll('_',' ').trim();
    let artist = (parts.pop()||'').replaceAll('_',' ').trim();
    if (/^(music|downloads?|library|audio)$/i.test(artist)) artist='';
    const dash = /\s+[-–—]\s+/;
    if (!artist && dash.test(album) && !/^\d{4}\s/.test(album)) {
      const [a,...rest] = album.split(dash); artist=a; album=rest.join(' - ');
    }
    let folderYear = null;
    album = album.replace(/^(?:[[(]((?:19|20)\d\d)[\])]\s*|((?:19|20)\d\d)\s*[-–—]\s*)|\s*[[(]((?:19|20)\d\d)[\])]$/g,
      (_,a,b,c)=>{folderYear=Number(a||b||c);return '';}).trim();
    const numbered = /^(?:(\d{1,2})[-.])?(\d{1,3})(?!\d)(?:\s*[-.)]\s*|\s+)(.+)$/;
    let num = name.match(numbered);
    if (num && !artist && !album && /^\d{2,3} [^–—-]+$/.test(name) && !name.startsWith('0')) num=null;
    if (num) name=num[3].trim();
    const chunks = name.split(dash);
    const genreValue=tags.genre??tags.genres;
    const fields = [tags.artist||tags.artists?.[0], tags.album, tags.title, Array.isArray(genreValue)?genreValue[0]:genreValue, tags.albumArtist??tags.albumartist];
    const rows = [];
    function rank(value,k) {
      const options = [];
      for (const [s,bias] of choices(value)) {
        if (!s) return ()=>({text:'',score:0});
        const codes=Array.from(s.slice(0,512),c=>c.codePointAt(0)).slice(0,256);
        const idx=rows.push([k,codes.length,0,...codes,0])-1;
        options.push({text:s,idx,bias:bias+quality(s)});
      }
      return scores=>options.map(o=>({text:o.text,score:scores[o.idx]+o.bias})).reduce((a,b)=>a.score>=b.score?a:b);
    }
    const splits=[];
    if(chunks.length>1 && (!artist || chunks[0].toLowerCase()===artist.toLowerCase() || chunks[0].toLowerCase()===clean(tags.artist).toLowerCase())){
      for(let i=1;i<Math.min(5,chunks.length);i++){
        const a=chunks.slice(0,i).join(' - '), t=chunks.slice(i).join(' - ');
        const m=!num && t.match(numbered);
        splits.push([rank(a,0),rank(m?m[3]:t,2),m]);
        if(artist || m) break;
      }
    }
    const ranks=fields.map((v,k)=>rank((v instanceof Uint8Array ? v.length : clean(v)) ? v : [artist,album,name,'',''][k],[0,1,2,2,0][k]));
    return {rows,finish(scores){
      let [a,b,t,g,aa]=ranks.map(r=>r(scores).text);
      let best=-Infinity;
      for(const [ar,tr,m] of splits){
        const x=ar(scores),y=tr(scores);
        if(x.score+y.score>best){
          best=x.score+y.score;
          if(!clean(fields[0])) a=x.text;
          if(!clean(fields[2])) t=y.text;
          if(m) num=m;
        }
      }
      return {artist:a,album:b,title:t,albumArtist:aa,track:track(tags.track?.no??tags.trackNumber??tags.track) || track(num?.[2]),
        disc:track(tags.disc??tags.discNumber??tags.disk?.no) || track(disc?.[1]||num?.[1]),genre:genre(g),year:year(tags.year)||year(tags.date)||folderYear};
    }};
  }
  function repair(input) {
    const {rows,finish}=plan(input);
    return finish(cpu(rows));
  }
  async function repairGPU(input) {
    const {rows,finish}=plan(input);
    if(!rows.length) return finish([]);
    gpu ??= createGPU();
    return finish(await (await gpu)(rows));
  }
  return {load,repair,repairGPU,decode,get full(){return width===67108864;}};
})();
