# glad

Hilsenen bak QR-koden på et glass hjemmelaget macadamiasmør. Dra i sløyfen, så skriver silkebåndet «glad i deg».

- `index.html`, `app.js`, `*.woff2` og `deling.jpg` er det som vises på nettsiden.
- Kildekoden ligger i `src/`. Endre den, og kjør `npm install && npm run build` for å lage ny `app.js`.
- Tidslinjen står øverst i `src/main.js`, og håndskriften i `src/letters.js`.
- Musikken følger tidslinjen. Den og lydeffektene ligger i `lyd/`, med kreditering i `lyd/LISENS.txt` og kilde i `lyd/kilde/`.
- Brukstipsene står som vanlig tekst i `index.html`.
- Rister man telefonen til slutt, blir smøret til hele nøtter som skrangler i glasset (`src/rattle.js`).
- Rister man i over fem sekunder, sprekker glasset og går i knas, og alle nøttene knuses (`src/smash.js`). Tidene står ved `CRACKS` og `SMASH` i `src/main.js`.
