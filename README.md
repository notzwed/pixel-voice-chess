# Pixel Voice Chess

Gioco web completo di scacchi 2D in pixel art con input tramite click,
trascinamento, touch, testo e voce in italiano/inglese. Include Stockfish 18 in
WebAssembly e partite private online con server autorevole.

## Gioca dal telefono

La build pubblica GitHub Pages ? disponibile su:

**https://notzwed.github.io/pixel-voice-chess/**

GitHub Pages ospita il client HTTPS, il parser vocale e Stockfish nel browser.
La modalit? bot ? quindi utilizzabile direttamente dal telefono. GitHub non
esegue processi Node/WebSocket: nello snapshot Pages le stanze online restano
disattivate. Per abilitarle serve distribuire il server su un host Node pubblico
e ricostruire il client con `VITE_SERVER_URL` impostato sul relativo URL HTTPS.
Lo snapshot pubblicato ? riproducibile con `npm run build:pages` e viene servito
dal branch `gh-pages`.

## Funzionalità

- regole complete tramite `chess.js`: arrocco, en passant, promozione, scacco,
  matto, stallo, triplice ripetizione, cinquanta mosse e materiale insufficiente;
- scacchiera originale SVG pixel art, coordinate, orientamento automatico,
  evidenziazione mosse legali/ultima mossa/scacco e vista storica non distruttiva;
- input click origine-destinazione, drag pointer, touch, SAN, UCI e frasi
  naturali;
- parser vocale contestuale italiano/inglese con coordinate fonetiche,
  promozione, arrocco e dialogo per mosse ambigue;
- interfaccia italiana/inglese persistente, inclusi configurazioni, partita,
  accessibilità, voce e messaggi di errore realtime localizzati per codice;
- Web Speech API isolata dietro `SpeechRecognitionAdapter`; nessun audio o
  transcript completo viene salvato;
- Stockfish 18 lite single-thread in Web Worker, otto livelli, MultiPV e stop
  delle analisi precedenti;
- spiegazioni locali deterministiche basate su valutazione, profondità, variante,
  materiale, sviluppo, centro e sicurezza del re;
- stanze Socket.IO private, token di riconnessione separato dal link, massimo due
  giocatori, mosse e clock validati dal server;
- patta, abbandono, reazioni predefinite, refresh/riconnessione e timeout;
- suoni originali sintetizzati con Web Audio, volume persistente e mute;
- alto contrasto, tastiera, focus visibile, annunci ARIA e riduzione movimenti;
- export/copia PGN e FEN;
- test Vitest e Playwright, health check e immagini Docker.

## Stack

| Area | Tecnologia |
| --- | --- |
| Client | React 19, TypeScript strict, Vite 8, CSS Modules, router History API |
| Regole | chess.js |
| Motore | Stockfish 18 lite single-thread, WebAssembly + Web Worker |
| Realtime | Node.js, Express 5, Socket.IO 4 |
| Contratti | workspace `shared`, Zod e tipi Socket.IO |
| Test | Vitest 4, Testing Library, Playwright |
| Produzione | Docker multi-stage, nginx |

## Requisiti

- Node.js 22.12 o successivo (verificato in sviluppo con Node 24);
- npm 10 o successivo;
- browser moderno con WebAssembly e Web Worker;
- HTTPS in produzione per microfono, Clipboard e Web Share;
- Docker opzionale.

## Installazione e sviluppo

Aprire un terminale nella cartella del progetto, quindi:

```bash
cd pixel-voice-chess
cp .env.example .env
npm install
npm run dev
```

Aprire <http://localhost:5173>. `npm run dev` compila `shared` e avvia client e
server insieme. Il backend ascolta su `http://localhost:3001`; il server Vite
inoltra `/socket.io` e `/health`.

Lo script `postinstall` individua nel pacchetto npm la variante
`stockfish-18-lite-single`, copia JS/WASM/licenza in
`client/public/stockfish` e genera `engine-manifest.json`. Questi file sono
generati e non versionati.

## Comandi

```bash
npm run dev          # client + server + watcher shared
npm run typecheck    # TypeScript strict per tutti i workspace
npm run lint         # ESLint
npm test             # unità e dominio
npm run test:e2e     # flussi Playwright
npm run build        # build produzione
npm run build:pages  # artefatto statico GitHub Pages
npm run check        # typecheck + lint + unit test + build
```

Se Playwright non ha ancora un browser installato:

```bash
npx playwright install chromium
```

## Controllo vocale

Il pulsante microfono avvia il riconoscimento del browser. La scorciatoia
predefinita è `Spazio` e può essere cambiata in `V` o `M`. Sono disponibili
push-to-talk e ascolto continuo quando il browser lo consente.

Esempi:

```text
Cavallo in effe tre
Cavallo da g1 a f3
Donna prende h7
Arrocco corto
Knight to f3
Queen takes h7
Castle queenside
g1f3
Nf3
```

La modalità “automatica bilingue” rende bilingue il **parser**. Il servizio
acustico Web Speech accetta comunque una lingua principale per sessione: viene
scelta dalla lingua del browser. Una frase trascritta con parole dell'altra
lingua viene ugualmente interpretata, ma la qualità della trascrizione dipende
dal provider del browser.

Il fallback testuale usa esattamente lo stesso parser e resta disponibile quando
microfono, permesso o Web Speech non sono disponibili.

## Stockfish e spiegazioni

Stockfish gira fuori dal thread UI. Gli otto livelli mappano realmente `Skill
Level`, `UCI_LimitStrength`/`UCI_Elo` quando disponibili, profondità e tempo di
ricerca. Gli intervalli Elo mostrati sono indicativi, non certificati.

In modalità normale è disponibile la spiegazione post-mossa. Variante corrente
e “mossa migliore” non sono mostrate durante la partita se la modalità assistita
non è stata abilitata nella configurazione.

`LocalExplanationProvider` non inventa una motivazione: combina output UCI reale
e differenze misurabili tra FEN: materiale, sviluppo, centro, mobilità,
struttura pedonale, pedoni passati, pressione sul re e pezzi attaccati ma non
protetti. Gli aspetti strategici euristici sono formulati come probabilità. L'interfaccia `ExplanationProvider` permette un provider futuro
senza rendere necessaria un'API a pagamento.

## Stanze online

1. Il creatore sceglie colore e tempo.
2. Il server genera un room id casuale e un token privato.
3. Il link contiene solo il room id.
4. Il secondo browser accetta l'invito e occupa l'altro posto.
5. Ogni proposta UCI viene verificata sul FEN ufficiale dal server.

Il token, salvato localmente per stanza, consente il refresh. Le stanze
abbandonate e quelle concluse vengono eliminate dopo la scadenza configurata.
Alla disconnessione
gli orologi vengono messi in pausa; il posto resta recuperabile per
`RECONNECT_GRACE_SECONDS`, poi il giocatore perde per abbandono. Se entrambi
restano disconnessi, la partita viene annullata. Le stanze vuote scadono dopo
`ROOM_EXPIRATION_MINUTES`.

Non sono implementati spettatori, account, classifiche o chat libera. Il terzo
utente riceve “stanza piena”.

### Clock

Il server conserva tempo residuo, lato attivo e timestamp. Il client interpola
solo la visualizzazione. Incremento, timeout e materiale sufficiente per vincere
sono decisi dal server.

## Configurazione

```env
PORT=3001
CLIENT_URL=http://localhost:5173
SERVER_URL=http://localhost:3001
CORS_ORIGIN=http://localhost:5173,http://127.0.0.1:5173,http://localhost:8080
ROOM_EXPIRATION_MINUTES=60
RECONNECT_GRACE_SECONDS=90
RATE_LIMIT_WINDOW_MS=10000
RATE_LIMIT_MAX=80
TRUST_PROXY=false
VITE_SERVER_URL=
VITE_ONLINE_ENABLED=true
WEB_PORT=8080
```

Per sviluppo non serve impostare `VITE_SERVER_URL`: il client usa la propria
origin e il proxy Vite. In produzione nginx usa la stessa strategia. Quando
client e server hanno origin separate, impostare sia `VITE_SERVER_URL` in fase
di build sia l'allowlist esatta `CORS_ORIGIN`.

## Docker

```bash
docker compose up --build
```

Aprire <http://localhost:8080> (o la porta impostata in `WEB_PORT`).
nginx serve la SPA e inoltra Socket.IO al
container server. Entrambe le immagini espongono health check.

In questo ambiente Docker non era installato: sono stati verificati il comando
production-only dello stage runtime server e il relativo endpoint `/health`,
ma non è stato eseguito un vero `docker compose build`.

Per un dominio reale:

1. terminare TLS davanti a nginx;
2. impostare `CLIENT_URL` e `CORS_ORIGIN` sull'origin HTTPS esatta;
3. mantenere l'upgrade WebSocket sul percorso `/socket.io/`;
4. usare sticky sessions con repository in memoria;
5. prima di scalare orizzontalmente, implementare repository e adapter Redis
   come descritto in [`docs/REDIS.md`](docs/REDIS.md).

## Struttura

```text
pixel-voice-chess/
├── client/
│   ├── public/stockfish/       # generato da npm install
│   └── src/
│       ├── analysis/           # ExplanationProvider locale
│       ├── audio/              # effetti Web Audio originali
│       ├── chess/              # regole/helper puri
│       ├── components/         # board, pixel art, voce e pannelli
│       ├── engine/             # adapter UCI Stockfish
│       ├── hooks/
│       ├── online/             # client Socket.IO e token
│       ├── pages/
│       ├── settings/
│       └── voice/              # Web Speech + parser contestuale
├── server/src/
│   ├── game/                   # dominio autorevole e clock
│   ├── rooms/                  # repository sostituibile
│   └── sockets/                # protocollo, rate limit e broadcast
├── shared/src/                 # tipi, schemi Zod ed eventi
├── e2e/
├── docs/
├── docker-compose.yml
└── README.md
```

La specifica estesa di modelli, eventi e rischi è in
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Sicurezza

- validazione Zod di ogni payload;
- legalità, turno, risultato e clock solo sul server;
- room id/token con CSPRNG e token conservati come SHA-256 sul server;
- nomi sanificati, payload Socket.IO limitati a 16 KiB;
- rate limit HTTP e per socket; `TRUST_PROXY` è attivo nel compose nginx e
  resta disattivato quando il server è esposto direttamente;
- CORS allowlist, CSP e security headers nginx;
- reazioni enumerate, nessun HTML o testo libero remoto;
- nessun segreto nel repository.

## Persistenza locale

`localStorage` contiene impostazioni, nome e token di riconnessione per stanza.
Non contiene audio né trascrizioni vocali complete. Le trascrizioni correnti
restano solo nello stato volatile del componente.

## Compatibilità browser

La tabella distingue test eseguiti da compatibilità attesa; non è una promessa
per piattaforme non verificate.

| Browser/superficie | Scacchi | Stockfish | Voce | Stato verifica |
| --- | --- | --- | --- | --- |
| Chromium desktop Playwright | sì | sì, worker reale | adapter mock | E2E verificato |
| Chromium mobile emulato | home/configurazione/layout | non eseguito nel test mobile | non eseguita | smoke verificato |
| Chrome/Edge recenti | atteso | atteso | Web Speech normalmente disponibile | non verificato manualmente |
| Firefox recente | atteso | atteso | Web Speech spesso non disponibile | non verificato manualmente |
| Safari recente | atteso | atteso su OS supportati | supporto/permessi variabili | non verificato manualmente |

In ogni browser senza Web Speech il gioco resta completo tramite board e testo.
Il microfono richiede un contesto sicuro (`https` o localhost) e un gesto utente.

## Aggiungere una lingua vocale

1. aggiungere il codice a `SpeechLanguage`/`VoiceLanguage` in `shared`;
2. estendere alias pezzi, verbi, numeri e promozioni in
   `VoiceMoveParser.ts`;
3. aggiungere un locale all'adapter Web Speech;
4. aggiungere test per coordinate, catture, arrocco, promozione e ambiguità;
5. aggiungere le stringhe UI nelle traduzioni.

La risoluzione deve continuare a filtrare esclusivamente mosse legali.

## Limiti noti

- le stanze in memoria non sopravvivono al riavvio del server e richiedono un
  solo processo;
- la disponibilità/qualità Web Speech dipende dal browser e talvolta da un
  servizio di riconoscimento remoto gestito dal browser;
- Stockfish lite è più piccolo e meno forte del build completo, pur restando
  molto forte; il build single-thread evita requisiti di cross-origin isolation;
- nessun sistema account, spettatore, rating o chat libera nella prima release;
- il test voce usa un adapter simulato e non concede un microfono reale in CI.

## Licenze

Vedere [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md). Stockfish.js e
Stockfish sono GPLv3; il testo `COPYING.txt` accompagna il bundle generato.
