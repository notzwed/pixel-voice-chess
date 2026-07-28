# Predisposizione Redis

La prima release usa `InMemoryGameRoomRepository` e quindi un singolo processo
server. Il contratto `GameRoomRepository` separa già persistenza e dominio:

```ts
interface GameRoomRepository {
  create(room: GameRoom): Promise<void>;
  findById(roomId: string): Promise<GameRoom | null>;
  update(room: GameRoom): Promise<void>;
  delete(roomId: string): Promise<void>;
  list(): Promise<GameRoom[]>;
}
```

Una `RedisGameRoomRepository` di produzione dovrà:

1. serializzare solo `GameRoom` (mai istanze `Chess`, socket o timer);
2. usare una chiave `pvc:room:{roomId}` con TTL pari a
   `ROOM_EXPIRATION_MINUTES`;
3. mantenere un set indicizzato delle stanze attive per il tick dei clock;
4. proteggere ogni mutazione con lock breve o script Lua compare-and-set;
5. pubblicare gli snapshot su un adapter Socket.IO Redis quando esistono più
   processi server;
6. non salvare mai il token in chiaro: il modello conserva già soltanto SHA-256.

Il lock in-process di `RoomService` è sufficiente per il repository in memoria,
ma non sostituisce un lock distribuito. Per questo la configurazione Redis non è
esposta finché repository e adapter Socket.IO non vengono implementati insieme.
