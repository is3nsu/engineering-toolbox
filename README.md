# Engineering Toolbox

Lokalny, offline'owy zestaw narzędzi do wstępnych obliczeń inżynierskich.
Moduł: **Line Sizing — jednofazowy przepływ cieczy lub izotermiczny przepływ gazu doskonałego** (układ SI).

> Wyniki mają charakter pomocniczy. Przed wykorzystaniem w projekcie zweryfikuj dane wejściowe,
> właściwości medium, kryteria projektowe, standardy i wyniki zgodnie z procedurami organizacji.

Wersja aplikacji: **0.2.1** · moduł Line Sizing: **0.2.1** (`src/core/version.js`).

## Historia wersji

- **0.2.1** — błędy rozwiązania ciśnienia gazu są przypisywane do konkretnej średnicy; pozostałe średnice nadal są obliczane, a przyczyna jest widoczna w wynikach i raporcie.
- **0.2.0** — dodano wstępne obliczenia jednofazowego gazu doskonałego w przepływie izotermicznym, z przepływem normalnym `Nm³/h` i ciśnieniem wylotowym.
- **0.1.0** — pierwsza wersja MVP do doboru średnic dla jednofazowego przepływu cieczy, z kryteriami projektowymi, eksportem CSV i raportem do druku.

## Uruchomienie offline

Nie wymaga instalacji, serwera ani Internetu.

1. Skopiuj cały katalog (np. do zatwierdzonego przez IT katalogu firmowego).
2. Otwórz `index.html` w przeglądarce (Chrome, Edge, Firefox) — dwuklik lub `file:///…/index.html`.

Aplikacja nie wykonuje żadnych żądań sieciowych (wymusza to także nagłówek Content-Security-Policy
w `index.html`), nie używa CDN, zewnętrznych fontów ani analityki i nie zapisuje danych —
formularz nie jest zapamiętywany w przeglądarce (brak `localStorage`/cookies).

## Funkcje (MVP)

- Przepływ objętościowy (m³/h, m³/s, L/s, L/min) lub masowy (kg/h, kg/s, t/h).
- Lepkość dynamiczna [mPa·s] lub kinematyczna [cSt].
- Chropowatość wpisana ręcznie lub wybrana z listy typowych wartości (Moody 1944, z podanym źródłem; edytowalna).
- Średnice wewnętrzne: lista `Custom ID` (dowolna liczba pozycji) lub zakres min/max/krok.
- Prędkość, Re, reżim, ε/D, Darcy friction factor (Colebrook-White lub Haaland), Δp na odcinku prostym,
  Δp/100 m, straty miejscowe ΣK, Δp całkowite.
- Opcjonalne kryteria v<sub>max</sub> i Δp<sub>max</sub> [kPa/100 m] → statusy `Pass` / `Fail` / `Review`
  oraz wynik pomocniczy „najmniejsza średnica wewnętrzna spełniająca wszystkie kryteria”.
  Bez kryteriów — neutralne porównanie.
- Dwufaza i zawiesiny: komunikat „Ten przypadek nie jest obsługiwany w tej wersji”, bez obliczeń.
- Gaz: izotermiczny przepływ gazu doskonałego (Z = 1), obowiązkowe ciśnienie i temperatura na wlocie oraz gęstość normalna w kg/Nm³. `Nm³/h` jest przeliczane jako przepływ w stanie normalnym (0 °C, 101,325 kPa).
- Walidacja przy polach, sortowanie tabeli, szczegóły obliczeń wybranej średnicy.
- `Export CSV` (UTF-8 z BOM; `;` + przecinek dziesiętny albo `,` + kropka) i `Print / Save as PDF`
  (raport z datą, danymi wejściowymi, metodą, wzorami, wynikami, ostrzeżeniami i ograniczeniami).
- Przycisk „Wczytaj przykład” wypełnia formularz **syntetycznymi** danymi demonstracyjnymi.

## Struktura

```
index.html                  UI (statyczny HTML)
src/core/                   logika obliczeniowa — bez DOM, testowana w Node
  version.js                numery wersji
  units.js                  konwersje jednostek → SI
  validation.js             parsowanie i walidacja liczb
  fluid.js                  właściwości płynu (ρ, μ/ν, Q z ṁ)
  pipes.js                  średnice (Custom ID, zakres), presety chropowatości, szkielet biblioteki rur
  hydraulics.js             A, v, Re, reżim, Darcy f (64/Re, Colebrook-White, Haaland), Darcy-Weisbach
  lineSizing.js             moduł: walidacja wejścia, przeliczenie wszystkich średnic, statusy
  report.js                 formatowanie liczb, eksport CSV
src/ui/
  method.js                 opis metody/założeń (ekran + raport)
  app.js                    obsługa formularza, tabela, szczegóły, CSV, druk
  styles.css                style ekranowe i wydruku
tests/
  run-tests.js              testy jednostkowe (Node, bez zależności)
  reference/                niezależne wartości referencyjne (Python, tylko biblioteka standardowa)
docs/
  METHOD.md                 wzory, jednostki, zakres przejściowy
  MANUAL_TESTS.md           ręczne przypadki testowe
```

Pliki `src/core/*.js` to zwykłe skrypty (nie moduły ES), rejestrujące się w globalnym obiekcie `ET`,
dzięki czemu działają z `file://` i jednocześnie mogą być ładowane przez `require()` w testach.

## Testy

Wymagany Node.js (dowolna aktualna wersja LTS), bez Internetu i bez `npm install`:

```
node tests/run-tests.js      # lub: npm test
```

Wartości referencyjne (`tests/reference/reference_cases.json`) generuje niezależna implementacja
w Pythonie (`tests/reference/generate_reference.py`): Colebrook-White rozwiązywany bisekcją,
przepływ laminarny z równania Hagena-Poiseuille'a. Ręczne przypadki testowe: `docs/MANUAL_TESTS.md`.

## Rozbudowa

- Nowy moduł: logika w `src/core/<moduł>.js` (bez DOM) + testy + UI; wpis w `ET.version.modules` i nawigacji.
- Biblioteka rur: `ET.pipes.PIPE_LIBRARY` jest celowo pusta. Każda pozycja musi mieć
  `source`, `standard`, `size`, `schedule`, `odMm`, `wallMm`; ID = OD − 2·t (`pipeFromLibraryEntry`).

## Ograniczenia i elementy do zatwierdzenia przez inżyniera

Patrz sekcja 6 w aplikacji oraz `docs/METHOD.md`. W skrócie: tylko ciecz jednofazowa, newtonowska,
izotermiczna; brak różnicy wysokości, kawitacji, uderzenia hydraulicznego; straty miejscowe tylko przez
jawne ΣK; brak tabel DN/schedule; właściwości medium, chropowatość, średnice wewnętrzne i kryteria
doboru wymagają weryfikacji. Narzędzie nie deklaruje zgodności z żadną normą.
