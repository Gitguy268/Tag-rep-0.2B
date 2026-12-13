"""Read the uncompressed canonical MusicBrainz tar stream. Only names leave the CSV reader."""
import csv, io, json, sys, tarfile, unicodedata
from pathlib import Path

def clean(text):
    return ' '.join(unicodedata.normalize('NFC', text).replace('\0','').split())[:256]

out = Path('../data')
with tarfile.open(fileobj=sys.stdin.buffer, mode='r|') as tar, (out/'train.txt').open('w') as train, (out/'eval.jsonl').open('w') as test:
    entry = next(m for m in tar if m.name.endswith('/canonical_musicbrainz_data.csv'))
    rows = csv.reader(line.decode('utf8') for line in tar.extractfile(entry))
    header = next(rows)
    assert header[3:8:2] == ['artist_credit_name', 'release_name', 'recording_name']
    for i, row in enumerate(rows, 1):
        a,b,t = map(clean,row[3:8:2])
        if i <= 6_000_000:
            print(a,b,t,sep='\t',file=train)
        else:
            print(json.dumps([a,b,t],ensure_ascii=False),file=test)
        if i % 500000 == 0: print(i, flush=True)
        if i == 6_200_000: break
    assert i == 6_200_000
