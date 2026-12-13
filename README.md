---
license: apache-2.0
tags:
- music
- metadata
- webgpu
- wasm
- ngram
- quantized
- multilingual
---

# Tag-rep-0.2B

Repair music tags offline in a browser. Supply a path, parsed tags or raw tag bytes. Get a JSON-compatible record back. The runtime has no network calls, external dependencies or audio-file write access.

[Download the offline kit](https://github.com/Gitguy268/Tag-rep-0.2B/releases/download/v1.0.0/Tag-rep-0.2B.zip) · [Weights](https://huggingface.co/Lucasgitguy-co/Tag-rep-0.2B/resolve/main/tag-rep.tr4) · [Source](https://github.com/Gitguy268/Tag-rep-0.2B)

Unzip the kit, open `demo.html` and choose `tag-rep.tr4`. The demo checks the file hash. It starts with an embedded compact model and offers WebGPU with a WebAssembly fallback. The full weights and JavaScript together take **100,939,973 bytes**. Runtime memory is higher, especially while copying weights to a GPU.

## Browser API

Load `tag-rep.js` as a classic script. Read the weights from a file picker in a user gesture. The example uses an existing file input with the ID `weights`.

```html
<input id="weights" type="file" accept=".tr4">
<script src="tag-rep.js"></script>
<script>
document.querySelector('#weights').onchange = async event => {
  const file = event.target.files[0];
  if (!file) return;
  TagRep.load(await file.arrayBuffer());
  const record = TagRep.repair({
    path: "Bj”rk/Debut (1993)/01 Human_Behaviour.flac",
    genre: "hip hop"
  });
  console.log(JSON.stringify(record));
};
</script>
```

```json
{"artist":"Björk","album":"Debut","title":"Human Behaviour","albumArtist":"","track":1,"disc":null,"genre":"Hip-Hop","year":1993}
```

- `TagRep.repair("Artist/Album/01 Title.mp3")` runs synchronously in WASM. Missing text is empty and missing numbers are null. Explicit tags take priority over path guesses.
- `await TagRep.repairGPU(input)` uses WebGPU. Catch adapter or device errors and call `TagRep.repair(input)`, as the demo does. Use WASM for small imports where GPU setup can cost more than inference.
- `TagRep.load()` selects the embedded 192 KiB unigram and bigram model. `TagRep.full` reports which model is active.
- Use `Uint8Array` for raw artist, title or album bytes. When the source encoding is known, `TagRep.decode(bytes, "cp437")`, `"shift_jis"` or `"gbk"` avoids guessing. Keep the original file and check uncertain repairs.
- This is a tag processor. Pass the fields from your ID3, Vorbis, MP4 or other container reader, not the entire audio stream.

## Browser players

These links open the integration branches. Each ships the compact model, runs WASM on new local imports and supports **Alt+Shift+M** (Option+Shift+M on macOS) to choose the full weights for the current tab. The picker validates SHA-256. Existing cached entries are left alone. Some players display only part of the record.

- [8-bit-vinyl-player](https://github.com/Gitguy268/8-bit-vinyl-player/tree/feat/tag-rep-0.2b)
- [8bit-player](https://github.com/Gitguy268/8bit-player/tree/feat/tag-rep-0.2b)
- [Vinyl-Player](https://github.com/Gitguy268/Vinyl-Player/tree/feat/tag-rep-0.2b)
- [ipod](https://github.com/Gitguy268/ipod/tree/feat/tag-rep-0.2b)
- [realistic-vinyl-player](https://github.com/Gitguy268/realistic-vinyl-player/tree/feat/tag-rep-0.2b)
- [stem-player](https://github.com/Gitguy268/stem-player/tree/feat/tag-rep-0.2b)
- [ultra-realistic-cassette-deck](https://github.com/Gitguy268/ultra-realistic-cassette-deck/tree/feat/tag-rep-0.2b)
- [ultra-realistic-vinyl-player](https://github.com/Gitguy268/ultra-realistic-vinyl-player/tree/feat/tag-rep-0.2b)
- [vinyl-player-for-spotify](https://github.com/Gitguy268/vinyl-player-for-spotify/tree/feat/tag-rep-0.2b)
- [vinyl-shelf](https://github.com/Gitguy268/vinyl-shelf/tree/feat/tag-rep-0.2b)

Stem Player uses the title and filename when adding tracks. Its separate source-separation model has its own download. The Spotify integration covers local imports only. Streaming still needs a connection.

## Architecture and data

Tag-rep is a statistical character sequence model with a constrained JSON decoder. The 0.2B name counts **201,326,592 four-bit frequency slots** across three field-specific tables. Of those, 63,643,075 have nonzero weights after training. There is no neural transformer or free-form text generation.

Training counted one- through nine-character sequences in artist credits, release names and recording names. Each field has 65,536 unigram slots and a hashed table for longer contexts. Two log-frequency weights fit in a byte. Runtime candidates come from reversible byte mappings and plausible filename splits. WASM or WebGPU scores the candidates, then script and punctuation penalties, field precedence, path syntax and genre/year rules determine the final record. The compact model was trained over the same rows.

Training ran locally on an Apple M4 using the first six million records from the [3 December 2026 MusicBrainz canonical snapshot](https://data.metabrainz.org/pub/musicbrainz/canonical_data/musicbrainz-canonical-dump-20261203-080003/). Only names from [CC0 canonical data](https://musicbrainz.org/doc/Canonical_MusicBrainz_data) were used. No music files, user libraries or supplementary MusicBrainz tags were used. This release uses the beginning of the compressed snapshot. The complete remote archive was not needed or verified. The exact extracted input hashes are in `training.sha256`.

## Evaluation

Rows 6,000,001–6,100,000 were available for development. Rows 6,100,001–6,200,000 provided the final evaluation. For each codec, the first 1,000 distinct eligible non-ASCII recording titles were encoded, interpreted as Latin-1, and repaired. Each clean counterpart was also tested. Counts are exact string matches out of 1,000 per column.

| Source codec | Full repaired | Full clean preserved | Compact repaired | Compact clean preserved |
|---|---:|---:|---:|---:|
| CP437 | 935 | 999 | 919 | 998 |
| Shift-JIS | 942 | 1,000 | 941 | 999 |
| GBK | 968 | 1,000 | 963 | 999 |
| UTF-8 | 1,000 | 999 | 1,000 | 995 |

These are synthetic corruptions of real metadata. Names can recur across rows and codec groups. The sample is ordered by the source dump. The score does not measure complete folder parsing or performance on an arbitrary library. Short strings, overlapping legacy encodings, mixed encodings and unusual punctuation are ambiguous. A replacement character can mean the bytes have already been lost. The decoder scores up to 256 code points and skips automatic recoding for strings over 512 UTF-16 units. Genre aliases and numeric ID3 mappings are partial.

## Reproduce

Use Python 3, zstd, a native C compiler, Clang with wasm-ld and Node.js 22 or later. Run inside a fresh project directory with a writable sibling `data` directory. Get the named canonical tar.zst from the linked snapshot or a preserved copy. The publisher rotates old dumps. The stream reader stops after the first 6.2 million rows, so zstd may report a closed pipe.

```sh
mkdir -p ../data
zstd -dc ../data/music.tar.zst | python3 prepare.py
shasum -a 256 -c training.sha256
cc -O3 train.c -o ../data/train
../data/train < ../data/train.txt
python3 build.py
node test.cjs
python3 fixtures.py > ../data/cases.json
node evaluate.cjs
```

Set `WASM_CC` to the path to a WebAssembly-capable Clang if needed. The prebuilt runtime embeds the WASM kernel and compact weights. `player.js` is the optional local file-picker integration. The full model uses a custom binary format for this runtime.

## License

Copyright 2026 Lucas Van De Weerd. Code and trained tables are released under [Apache 2.0](https://github.com/Gitguy268/Tag-rep-0.2B/blob/main/LICENSE). The linked player repositories retain their own licenses.
