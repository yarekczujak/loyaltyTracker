# Backend — deployment

Backend to trzy kontenery Dockera uruchamiane przez `docker compose` z katalogu `apps/api`:

| Kontener | Co robi |
|---|---|
| `db` | Postgres 18; dane w wolumenie `pgdata`; port nie jest wystawiony na zewnątrz |
| `api` | API (Fastify) dla aplikacji klienta i panelu; migracje bazy uruchamia sam przy starcie |
| `caddy` | wystawia wszystko na porcie **443** hosta: panel pod `/`, API pod `/app/*`, `/panel/*`, `/health` |

Na zewnątrz backend jest widoczny przez tunel VS Code (Dev Tunnels), który przekierowuje port 443 tego komputera.

## Wymagania

- Docker z `docker compose` (na tym komputerze polecenia `docker` wymagają `sudo`),
- uruchomiony Docker: `sudo systemctl start docker`,
- przekierowany port **443** w VS Code (zakładka **Ports**) z widocznością **Public**.

## Pierwsze uruchomienie

1. Utwórz plik `apps/api/.env` na podstawie `apps/api/.env.example`:

   ```
   POSTGRES_PASSWORD=<same litery i cyfry>
   PUBLIC_HOST=<adres tunelu bez https://, np. n5xf425v-443.eun1.devtunnels.ms>
   ADMIN_EMAIL=<twój e-mail do panelu>
   ADMIN_PASSWORD=<co najmniej 8 znaków>
   ```

   `OWNER_EMAIL` i `OWNER_PASSWORD` są opcjonalne (konto właściciela Troll Kebab). Plik `.env` nie trafia do gita.

2. Zbuduj i uruchom stack:

   ```bash
   cd apps/api
   sudo docker compose up -d --build
   ```

3. Załóż konto admina i kontrahenta Troll Kebab (można uruchamiać wielokrotnie — nic nie dubluje, hasła się nie zmieniają):

   ```bash
   sudo docker compose run --rm api npm run seed
   ```

4. Sprawdź:

   ```bash
   curl https://<PUBLIC_HOST>/health      # {"ok":true}
   ```

   Panel: `https://<PUBLIC_HOST>/` — logowanie e-mailem i hasłem admina z `.env`.

## Wdrożenie nowej wersji

1. Uruchom testy z katalogu głównego repozytorium:

   ```bash
   npm test
   ```

2. Przebuduj i podmień kontenery:

   ```bash
   cd apps/api
   sudo docker compose up -d --build          # API i panel
   sudo docker compose up -d --build caddy    # tylko panel
   ```

   Nowe migracje z `apps/api/migrations/` wykonują się same przy starcie API. Dane w bazie zostają.

3. W przeglądarce odśwież panel z pominięciem pamięci podręcznej: `Ctrl+Shift+R`.

## Na co dzień

| Co | Polecenie (w `apps/api`) |
|---|---|
| stan kontenerów | `sudo docker compose ps` |
| logi API | `sudo docker compose logs -f api` |
| konsola bazy | `sudo docker compose exec db psql -U loyalty -d loyalty` |
| kopia bazy | `sudo docker compose exec -T db pg_dump -U loyalty loyalty > backup.sql` |
| zatrzymanie | `sudo docker compose down` |

**Uwaga:** `sudo docker compose down -v` usuwa także wolumen `pgdata`, czyli **wszystkie dane**.

## Testy na prawdziwym Postgresie

`npm test` używa Postgresa w pamięci (PGlite). Ten sam zestaw można puścić na prawdziwym Postgresie:

```bash
sudo docker run -d --rm --name loyalty-test-pg -e POSTGRES_PASSWORD=test -p 127.0.0.1:55432:5432 postgres:18-alpine
cd apps/api
TEST_DATABASE_URL=postgres://postgres:test@127.0.0.1:55432/postgres npm run test:pg
sudo docker rm -f loyalty-test-pg
```

## Aplikacja i kody kas

- Aplikacja klienta łączy się z adresem z `apps/mobile/src/config.ts` (domyślnie tunel). Inny adres ustawia się przy budowaniu aplikacji: `EXPO_PUBLIC_API_URL=https://... `.
- Kody QR kas pobiera się z panelu: kontrahent → **Kasy** → **Pobierz kod (PNG)**. Każdy kod ma losowy fragment; po usunięciu i ponownym dodaniu kasy stare kody przestają działać.
