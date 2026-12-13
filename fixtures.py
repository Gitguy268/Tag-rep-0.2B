"""Corrupt held-out titles with known codecs. Each corresponding clean title is also tested."""
import json,re
from collections import defaultdict
groups=defaultdict(dict)
with open('../data/eval.jsonl') as f:
    for i,row in enumerate(f):
        if i<100000: continue
        title=json.loads(row)[2]
        if len(title)>100 or '\ufffd' in title: continue
        if title.isascii(): continue
        for enc in ['cp437','shift_jis','gbk','utf8']:
            group=groups[enc]
            if len(group)>=1000: continue
            if enc in ['shift_jis','gbk'] and not re.search('[ぁ-ヿ一-鿿]',title): continue
            if enc=='gbk' and re.search('[ぁ-ヿ]',title): continue
            try: bad=title.encode(enc).decode('latin1')
            except UnicodeError: continue
            if title!=bad: group[title]=bad
        if all(len(g)==1000 for g in groups.values()) and len(groups)==4:break
print(json.dumps(groups,ensure_ascii=False))
