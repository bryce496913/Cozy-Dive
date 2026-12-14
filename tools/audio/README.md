# Area music

`tracks.py` renders each area's loop (and the discovery chime) offline with numpy/scipy into
`out/*.wav`. Each loop wraps its reverb tail onto its start, so it repeats seamlessly.

To publish, loudness-match every file to -20 LUFS (the chime to -22) and encode it as Ogg Vorbis
into `public/assets/audio/`, for example:

```bash
ffmpeg -i out/tank.wav -af "volume=<gain>dB,alimiter=limit=0.95:level=false" -c:a libvorbis -q:a 3 public/assets/audio/tank.ogg
ffmpeg -i public/assets/audio/tank.ogg -map_metadata -1 -c:a aac -b:a 96k -movflags +faststart public/assets/audio/tank.m4a
```

Measure `<gain>` with `ffmpeg -i out/tank.wav -af ebur128 -f null -`. Vorbis keeps the exact sample count, so
the loop stays gapless.

Every track also ships as AAC (`.m4a`, the second command above) for Safari and other browsers that cannot decode Ogg Vorbis; `musicFormats` in `src/audio/AreaMusic.ts` picks the format, and `tests/area-music.test.ts` checks both files exist. The encoder's edit list keeps the AAC loop sample-exact.
