# Pixel Voice Chess — architettura tecnica

## Obiettivi e confini

Pixel Voice Chess è un monorepo npm workspaces composto da:

- `client`: React, TypeScript, Vite, UI accessibile e responsive;
- `server`: Express e Socket.IO, autorità esclusiva per le partite online;
- `shared`: schemi Zod, contratti Socket.IO e modelli serializzabili condivisi.

`chess.js` è l'unica fonte delle regole sia nel client locale sia nel server. Il
client online non applica mai una mossa come stato ufficiale: invia una proposta
UCI e attende lo snapshot firmato logicamente dal server.

## Stati applicativi

La UI usa un discriminante `GamePhase`:

`MENU → CONFIGURING_BOT | CONFIGURING_ONLINE → WAITING_FOR_OPPONENT | PLAYING`

Da `PLAYING` sono possibili `PROMOTION_REQUIRED`, `VOICE_AMBIGUITY`,
`RECONNECTING`, `GAME_OVER` ed `ERROR`. Gli stati modali conservano il precedente
stato giocabile senza mutare FEN o cronologia.

## Modelli condivisi

- `RoomSnapshot`: FEN, PGN, mosse SAN/UCI, turno, giocatori, clock e risultato.
- `PlayerSeat`: colore, nome sanificato, stato di connessione.
- `ClockSnapshot`: tempi residui, incremento, lato attivo, timestamp server.
- `GameResult`: causa e risultato PGN.
- `MoveInput`: stanza e mossa UCI; il server ricava sempre promozione e legalità.
- `TimeControl`: preset o valori personalizzati con limiti validati.

Gli oggetti runtime (`Chess`, socket e timer) non attraversano mai il protocollo.

## Eventi client-server

### Client → server

| Evento | Payload | Risposta |
| --- | --- | --- |
| `room:create` | nome, preferenza colore, tempo | token privato + snapshot |
| `room:join` | roomId, nome, token di riconnessione opzionale | token + snapshot |
| `game:move` | roomId, token, UCI | ack oppure errore strutturato |
| `game:resign` | roomId, token | ack |
| `draw:offer` | roomId, token | ack |
| `draw:reply` | roomId, token, accetta/rifiuta | ack |
| `reaction:send` | roomId, token, reazione enumerata | ack |
| `room:sync` | roomId, token | snapshot corrente |

### Server → client

| Evento | Scopo |
| --- | --- |
| `room:state` | snapshot autorevole dopo ogni transizione |
| `clock:sync` | riallineamento periodico con timestamp server |
| `room:error` | errore sicuro e localizzabile |
| `reaction:received` | reazione predefinita, mai HTML libero |

Ogni mutazione controlla appartenenza, token, turno, legalità e rate limit.

## Stanza e riconnessione

L'URL pubblico contiene solo un identificatore casuale non prevedibile. Il token
privato del posto è restituito separatamente e salvato dal browser per stanza.
Un refresh presenta il token a `room:join`; il server riassocia il nuovo socket.
Le stanze concluse o vuote vengono eliminate dopo una scadenza configurabile.

`GameRoomRepository` separa il dominio dalla persistenza.
`InMemoryGameRoomRepository` è l'implementazione iniziale; una futura
implementazione Redis deve conservare lo stesso snapshot serializzabile e usare
un lock per stanza per le transizioni concorrenti.

## Orologi

Il server conserva tempo residuo e `activeSince`. A una mossa:

1. sottrae il tempo trascorso al lato attivo;
2. verifica l'eventuale bandierina;
3. applica la mossa;
4. aggiunge l'incremento al giocatore che ha mosso;
5. attiva l'orologio avversario.

Il client interpola solo la visualizzazione. Snapshot periodici correggono deriva
e throttling delle schede. Il timer parte solo con due giocatori collegati.

## Parser vocale

Il riconoscimento e l'interpretazione sono separati:

- `WebSpeechRecognitionAdapter` emette trascrizioni o errori e non conserva audio;
- `VoiceMoveParser` è puro e riceve testo, lingua e FEN.

Pipeline:

1. normalizzazione Unicode, punteggiatura e numeri italiani/inglesi;
2. normalizzazione fonetica delle colonne A–H;
3. riconoscimento intenti speciali (arrocco, promozione, spiegazione);
4. tentativo UCI e SAN;
5. estrazione di pezzo, origine, destinazione, cattura e promozzione;
6. filtro di tutte le mosse legali prodotte da `chess.js`;
7. risultato unico, ambiguo o errore motivato.

Nessuna euristica può superare il controllo delle mosse legali. Se restano più
candidati la UI richiede origine, indice parlato o click.

## Stockfish

Il pacchetto WebAssembly viene copiato in `client/public/stockfish` durante
`postinstall`. `StockfishAdapter` comunica via UCI con un Web Worker dedicato.
Ogni ricerca possiede un id locale; `stop` invalida la ricerca precedente e
impedisce a un `bestmove` tardivo di completare la richiesta nuova.

Gli otto livelli configurano `Skill Level`, limite Elo quando supportato,
profondità e tempo. Le indicazioni Elo sono esplicitamente approssimative.

`LocalExplanationProvider` combina dati UCI reali (valutazione, profondità e PV)
con differenze deterministiche tra le due posizioni (materiale, sviluppo,
centro, sicurezza del re e attività). Le osservazioni euristiche usano un
linguaggio probabilistico.

## Sicurezza

- Zod valida ogni payload a runtime.
- Gli identificatori e i token provengono da generatori crittografici.
- Nomi con lunghezza limitata e caratteri di controllo rimossi.
- Rate limit HTTP e token bucket per socket.
- CORS è una allowlist di ambiente.
- Nessun payload ricevuto viene interpretato come HTML.
- Le reazioni sono un enum chiuso.
- Il client non decide mai risultato, clock o mossa online.

## Rischi tecnici e mitigazioni

- **Web Speech API non uniforme:** adapter con capability detection e input
  testuale sempre disponibile.
- **WASM/worker e header hosting:** asset same-origin e controllo esplicito degli
  errori; nessuna UI bloccante.
- **Clock con processi multipli:** l'implementazione in memoria è single-process;
  Redis richiederà lock/lease, documentato come limite di produzione.
- **Sospensione tab mobile:** tempo calcolato dal server, non dal tick client.
- **Ambiguità fonetica:** correzioni limitate alle mosse legali, mai esecuzione
  casuale.
- **Browser senza Web Share/Clipboard:** fallback con selezione/copia manuale.
