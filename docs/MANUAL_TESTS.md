# Ręczne przypadki testowe — Line Sizing v0.2.0

Wartości oczekiwane pochodzą z niezależnej implementacji `tests/reference/generate_reference.py`
(Colebrook-White — bisekcja, laminar — Hagen-Poiseuille). Dane są syntetyczne.
Wspólne ustawienia, jeśli nie podano inaczej: Typ medium `Liquid`, metoda `Colebrook-White`, kryteria puste.
Tolerancja odczytu: ±1 na ostatniej wyświetlanej cyfrze.

| # | Cel | Dane wejściowe | Oczekiwany wynik |
|---|---|---|---|
| M1 | Przepływ turbulentny, ΣK = 0 | Q = 36 m³/h, ρ = 998.2, μ = 1.002 mPa·s, L = 100 m, ε = 0.045 mm, ID = 100 mm | v = 1.273 m/s, Re ≈ 126841, Turbulent, f = 0.01951, Δp prosty = 15.79 kPa, Δp/100 m = 15.79 kPa, Δp miejscowe = 0, uwaga „ΣK = 0 … NIE są uwzględnione” |
| M2 | Dodatnie straty miejscowe | jak M1, ΣK = 5 | Δp miejscowe = 4.046 kPa, Δp całk. = 19.83 kPa; Δp/100 m bez zmian; uwaga o kompletności ΣK |
| M3 | Przepływ laminarny | Q = 2 m³/h, ρ = 870, μ = 100 mPa·s, L = 100 m, ε = 0.045 mm, ID = 50 mm | Re ≈ 123.1, Laminar, f = 64/Re = 0.52, Δp prosty = 36.22 kPa |
| M4 | Zakres przejściowy | Q = 0.4 m³/h, ρ = 1000, μ = 1 mPa·s, L = 50 m, ε = 0.045 mm, ID = 50 mm, v_max = 3 m/s | Re ≈ 2829, „⚠ Transitional”, f = max(64/Re = 0.02262; Colebrook = 0.0451) = 0.0451, status **Review**, ostrzeżenie o zakresie przejściowym |
| M5 | Zmiana średnicy przy stałym Q | jak M1, lista ID 80 / 100 / 150 mm | v maleje ∝ 1/D²; Δp/100 m: 48.26 / 15.79 / 2.13 kPa |
| M6 | Masowy = objętościowy | jak M1, ale Typ przepływu `Mass`, 35935.2 kg/h (= 36 × 998.2) | wyniki identyczne jak M1 |
| M7 | Dynamiczna = kinematyczna | jak M1, ale lepkość kinematyczna ν = 1.003807 cSt (= 1.002/998.2 × 1000) | wyniki jak M1 (różnica wynika wyłącznie z zaokrąglenia ν) |
| M8 | Jednostki przepływu | jak M1, Q = 10 L/s; następnie Q = 600 L/min; następnie Q = 0.01 m³/s | wyniki identyczne jak M1 |
| M9 | Kryteria Pass/Fail | jak M5, v_max = 1.5 m/s | 80 mm Fail (v podświetlona), 100 i 150 mm Pass; „najmniejsza średnica wewnętrzna spełniająca wszystkie kryteria”: 100 mm |
| M10 | Kryterium Δp ignoruje ΣK | jak M5 (80 i 100 mm), ΣK = 50, Δp_max = 20 kPa/100 m | 80 mm Fail, 100 mm Pass |
| M11 | Brak kryteriów | jak M5, kryteria puste | kolumna Status „—”, komunikat o neutralnym porównaniu, brak wyniku pomocniczego |
| M12 | Niepoprawne dane | Przepływ = `abc`, gęstość = `0`, lepkość = `-1`, L puste, ε = `-0.1`, ΣK = `-1`, ID = `0` | komunikaty przy każdym z pól, brak tabeli wyników |
| M13 | Medium spoza zakresu | Typ medium `Two-phase` lub `Zawiesina` | komunikat „Ten przypadek nie jest obsługiwany w tej wersji”, przycisk Oblicz nieaktywny, brak wyników |
| M14 | Przecinek dziesiętny | gęstość `998,2` | akceptowane jak 998.2; `1,000.5` — błąd |
| M15 | Zakres średnic | tryb Zakres: 50 / 100 / 25 mm | sprawdzane 50, 75, 100 mm; 1 / 1000 / 1 → błąd „więcej niż 50 średnic” |
| M16 | Nieaktualne wyniki | po obliczeniu zmień dowolne pole | baner „Dane wejściowe zmieniły się…”, Export CSV i Print nieaktywne do ponownego obliczenia |
| M17 | Export CSV | po M9 kliknij Export CSV (oba formaty) | plik UTF-8 otwiera się poprawnie w arkuszu (polskie znaki, ;/przecinek lub ,/kropka), zawiera dane wejściowe, wyniki, statusy, ostrzeżenia |
| M18 | Print / Save as PDF | po M9 kliknij Print / Save as PDF | podgląd zawiera: datę, wersje, zastrzeżenie, dane wejściowe z jednostkami, wyniki, uwagi, szczegóły wybranej średnicy, wzory, założenia, ograniczenia |
| M19 | Sortowanie i szczegóły | kliknij nagłówki ID / v / Δp; kliknij wiersz | sortowanie rosnąco/malejąco; panel szczegółów pokazuje obliczenia krok po kroku |
| M20 | Praca offline | odłącz sieć, otwórz `index.html` z dysku | aplikacja działa w pełni; w DevTools → Network brak żądań poza plikami lokalnymi |
| M21 | Gaz izotermiczny z Nm³/h | Typ medium `Gas`, Q = 360 Nm³/h, ρn = 1.2 kg/Nm³, μ = 0.02 mPa·s, p_wlot = 500 kPa(a), T = 20 °C, L = 100 m, ID = 100 mm | wynik zawiera dodatnie ciśnienie wylotowe niższe niż wlotowe, prędkość wylotową większą niż wlotową, gęstość normalną i operacyjną oraz składnik kinetyczny spadku |
