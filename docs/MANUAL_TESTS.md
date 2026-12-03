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
| M22 | Gaz — gęstość normalna i temperatura | jak M21; następnie ρn = 12 kg/Nm³; następnie T = 80 °C | większa ρn zwiększa Re i prędkość przy tym samym Nm³/h; wyższa temperatura zmniejsza gęstość operacyjną i zwiększa prędkość wylotową |
| M23 | Gaz — ciśnienie wlotowe | jak M21; następnie p_wlot = 200 i 1000 kPa(a) | większe ciśnienie zwiększa gęstość operacyjną i zmniejsza prędkość wlotową oraz Δp całkowity |
| M24 | Gaz — równoważne przepływy | jak M21, potem Typ przepływu `Mass`, Q = 432 kg/h | wyniki identyczne jak dla 360 Nm³/h |
| M25 | Solver gazowy kontynuuje dla następnych średnic | Typ medium `Gas`, Q = 15000 Nm³/h, ρn = 0.75 kg/Nm³, μ = 1.002 mPa·s, p_wlot = 300 kPa(a), T = 20 °C, L = 150 m, ε = 0.04572 mm, ΣK = 0, ID 50–500 mm co 50 mm, Δp_max = 25 kPa/100 m | ID 50/100/150 mm mają status `Nieobliczalna` z widoczną przyczyną; 200 mm jest `Fail` (ok. 34.65 kPa/100 m); 250–500 mm są obliczone i spełniają kryterium. Pozostałe średnice liczą się mimo błędu solvera dla mniejszych |
| M25 | Gaz — lepkość dynamiczna i kinematyczna | jak M21; potem ν odpowiednia dla gęstości operacyjnej i lepkości 0.02 mPa·s | Re, f i wszystkie składniki spadku są identyczne |
| M26 | Gaz — temperatura fizycznie niedozwolona | Typ medium `Gas`, T = -273.15 °C lub mniej | błąd pola temperatury, brak tabeli wyników |
| M27 | Gaz — jednostki przepływu | dla gazu wybierz `Nm³/h` przy przepływie objętościowym; wybierz `kg/h` lub `t/h` przy przepływie masowym; sprawdź `m³/h` | Nm³/h i jednostki masowe są poprawnie przyjmowane, m³/h jest odrzucane dla gazu |
| M28 | Gaz — kryterium bez straty miejscowe | jak M21, ΣK = 0 i 100, Δp_max = 100 kPa/100 m | oba przypadki są oceniane na podstawie Δp prostego/100 m; ΣK wpływa na Δp miejscowy i całkowity, ale nie jest dodawane do kryterium |
| M29 | Gaz — bilans wyników | jak M21 | Δp całk. = Δp prosty + Δp miejscowy + Δp kinetyczny ≈ p_wlot - p_wylot; ρ i v wylotowe spełniają równania ciągłości |
| M30 | Gaz — brak zbieżności | Q = 10 000 000 Nm³/h, p = 500 kPa(a), ID = 10 mm | komunikat pola calculation; brak błędnego błędu chropowatości lub średnicy |
