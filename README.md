# Loyalty Tracker

Monorepo (npm workspaces):

- `apps/mobile`: aplikacja klienta (Expo SDK 58, Expo Router), na razie dla Troll Kebab, bez backendu
- `packages/shared`: typy i logika wspólna dla aplikacji, panelu firmy i backendu (pieczątki, kod QR z kasy)
- `tools/till-qr.mjs`: generuje kod QR do wydruku przy kasie

## Uruchomienie

```bash
npm install
npm run mobile        # Expo dev server; zeskanuj QR w Expo Go na telefonie
npm run typecheck
npm run till-qr       # tools/out/till-troll-kebab-lokal-1.{svg,png}
```

## Jak działają pieczątki (MVP)

- Przy kasie (w środku, pokazywany przy płatności) jest **jeden** kod QR: `LT1:TILL:<firma>:<lokal>`.
- Klient skanuje go w aplikacji i dostaje pieczątkę. Każdy skan to jedna pieczątka, bez czekania (7 kebabów = 7 skanów).
- Karta ma max 10 pieczątek. Skan przy pełnej karcie zamiast 11. pieczątki proponuje darmowego kebaba,
  a po potwierdzeniu pokazuje ekran nagrody (z godziną i numerem klienta) dla kasjera.
- Dane leżą w telefonie (AsyncStorage) za interfejsem `LoyaltyService`. Backend podmieni tylko ten plik.
- `src/config.ts` → `DEMO`: w skanerze jest przycisk „Symuluj skan”, który działa bez wydrukowanego kodu.

## Do podmiany

- `apps/mobile/assets/brand/logo.png`: na razie zaślepka, wstaw logo Troll Kebab
- ikona i splash aplikacji (`assets/icon.png`, `android-icon-*.png`)
