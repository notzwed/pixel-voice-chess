# Third-party notices

Pixel Voice Chess include dipendenze open source elencate nel lockfile npm.

## Stockfish.js / Stockfish 18

Il client distribuisce `stockfish-18-lite-single.js` e il relativo WebAssembly
dal pacchetto npm `stockfish`.

- Stockfish.js: copyright 2026 Chess.com, LLC e contributori.
- Stockfish: copyright T. Romstad, M. Costalba, J. Kiiski, G. Linscott e altri
  contributori.
- Licenza: GNU General Public License v3.
- Sorgente e istruzioni di build: <https://github.com/nmrugg/stockfish.js>
- Motore originale: <https://github.com/official-stockfish/Stockfish>

Lo script `npm run prepare:stockfish` copia anche `COPYING.txt` nel bundle
pubblico affinché il testo della licenza accompagni il motore distribuito.
