# Zasady pracy w projekcie

## Robimy tylko to, co mówi użytkownik

- Wykonuj wyłącznie to, o co użytkownik prosi. Nic nie rób z własnej inicjatywy: żadnych dodatkowych funkcji, plików, refaktorów, zależności, zmian w już podjętych decyzjach ani „przy okazji” poprawek.
- Jeśli coś wydaje się potrzebne albo lepsze, zaproponuj to w jednym zdaniu i poczekaj na decyzję. Nie wprowadzaj tego sam.
- Gdy polecenie jest niejasne, zapytaj, zamiast zgadywać.

## Dokumentacja tylko na polecenie

- Nie twórz ani nie aktualizuj dokumentacji (README, pliki w `docs/`, opisy, changelogi) bez wyraźnej prośby użytkownika.

## TDD: najpierw testy

- Każda zmiana w kodzie zaczyna się od testu, który ją opisuje.
- Kolejność:
  1. Napisz test.
  2. Uruchom go i pokaż, że nie przechodzi (czerwony).
  3. Napisz minimum kodu, żeby przeszedł (zielony).
  4. Ewentualny refaktor przy zielonych testach.
- Bez testu, który tego wymaga, nie ma kodu produkcyjnego.
- Poprawka błędu też zaczyna się od testu, który ten błąd odtwarza.

## Wszystko, co nie jest dla release, zależy od `__DEV__`

- Narzędzia deweloperskie i demo (przyciski symulujące, dopełnianie danych, skróty do testów) włączaj wyłącznie przez `__DEV__`, nigdy przez stałą `true`/`false` do ręcznego przełączenia przed wydaniem.
- Do każdej takiej rzeczy test, że w buildzie release (`__DEV__ = false`) jej nie ma.
- Powód: 2026-11-26 przycisk „Symuluj skan kodu z kasy” trafił do buildu release, bo był włączony stałą `DEMO = true`, i dodawał pieczątki bez skanowania kodu.
