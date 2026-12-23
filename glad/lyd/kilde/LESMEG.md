Slik lages `musikk.mp3`, `ventemusikk.mp3` og `effekter.mp3` (krever Node, Python med numpy og scipy, og ffmpeg):

    npm install --ignore-scripts spessasynth_core generaluser @jean-is/sounds @audio-samples/piano-velocity{3,5,7,9,11}
    mkdir -p out && python3 song.py && node stems.mjs jobs.json && python3 mix.py && python3 vente.py && python3 fx.py

Notene står i `song.py`. Klippelisten i `clips.json` må stemme med `CLIPS` i `../../src/sound.js`.
