# glad

Hilsenen bak QR-koden på et glass hjemmelaget macadamiasmør. Dra i sløyfen, så skriver silkebåndet «glad i deg».

- `index.html`, `app.js`, `*.woff2` og `deling.jpg` er det som vises på nettsiden.
- Kildekoden ligger i `src/`. Endre den, og kjør `npm install && npm run build` for å lage ny `app.js`.
- Tidslinjen står øverst i `src/main.js`, og håndskriften i `src/letters.js`.
- Musikken følger tidslinjen. Den og lydeffektene ligger i `lyd/`, med kreditering i `lyd/LISENS.txt` og kilde i `lyd/kilde/`.
- Brukstipsene står som vanlig tekst i `index.html`.
- Rister man telefonen til slutt, blir smøret til hele nøtter som skrangler i glasset (`src/rattle.js`).
- Rister man lenge, knuses nøttene i glasset, og til slutt ryker glasset også (`src/smash.js`). Tidene står ved `CRUSH`, `TELL`, `CRACKS` og `SMASH` i `src/main.js`.
- Når det blir stille, går glasset tilbake til bordet først, og så lokket (`setJar`, `moveLid` og `setLid` i `src/main.js`). Begge kan snu når som helst uten rykk.
- Når siden venter på noen, viser en liten hånd hva man kan gjøre: dra i sløyfen i starten, og trykke på nøttene og glasset til slutt (`src/hand.js`). Ventetidene står øverst i filen.
- De myke skyggene der noe står på bordet, regnes ut i `src/contact.js`.
- Trykk på bakgrunnen gir flere nøtter. De som har falt til ro, går over i en haug som ikke regnes ut lenger (`src/heap.js`).
