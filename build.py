import base64, json, os, subprocess
from pathlib import Path
data = Path('../data')
subprocess.run([os.environ.get('WASM_CC','clang'),'--target=wasm32','-Oz','-nostdlib','-Wl,--no-entry,--export=score,--export=__heap_base','score.c','-o',data/'score.wasm'],check=True)
def encode(name):
    return base64.b64encode((data/name).read_bytes()).decode()
source = Path('runtime.js').read_text()
for key, value in {'WASM':encode('score.wasm'), 'COMPACT':encode('compact.tr4'),
                   'CP437':bytes(range(128,256)).decode('cp437'),
                   'CP1252':''.join(bytes([b]).decode('cp1252',errors='replace') if b not in (129,141,143,144,157) else chr(b) for b in range(128,256))}.items():
    source = source.replace('@'+key+'@',json.dumps(value,ensure_ascii=False))
Path('tag-rep.js').write_text(source)
