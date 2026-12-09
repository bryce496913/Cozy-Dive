# Area music

`tracks.py` renders each area's loop (and the discovery chime) offline with numpy/scipy into
`out/*.wav`. Each loop wraps its reverb tail onto its start, so it repeats seamlessly.

To publish, loudness-match every file to -20 LUFS (the chime to -22) and encode it as Ogg Vorbis
into `public/assets/audio/`, for example:

```bash
ffmpeg -i out/tank.wav -af "volume=<gain>dB,alimiter=limit=0.95:level=false" -c:a libvorbis -q:a 3 public/assets/audio/tank.ogg
```

Measure `<gain>` with `ffmpeg -i out/tank.wav -af ebur128 -f null -`. Vorbis keeps the exact sample count, so
the loop stays gapless.
