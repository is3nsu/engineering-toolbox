# Metoda obliczeń — Line Sizing (ciecz i gaz doskonały) v0.2.0

Wszystkie obliczenia w spójnych jednostkach SI. Używana jest średnica **wewnętrzna** D.

## Konwersje wejścia

| Wielkość | Wejście | SI |
|---|---|---|
| Przepływ objętościowy | m³/h, m³/s, L/s, L/min | `Q [m³/s] = Q_in × współczynnik` (1/3600, 1, 10⁻³, 10⁻³/60) |
| Przepływ masowy | kg/h, kg/s, t/h | `ṁ [kg/s]` (1/3600, 1, 1000/3600); `Q = ṁ / ρ` |
| Lepkość dynamiczna | mPa·s (= cP) | `μ [Pa·s] = μ_in × 10⁻³` |
| Lepkość kinematyczna | cSt (= mm²/s) | `ν [m²/s] = ν_in × 10⁻⁶`, `μ = ρ ν` |
| Średnica, chropowatość | mm | × 10⁻³ → m |
| Ciśnienia (wyniki) | Pa | prezentowane w kPa (× 10⁻³) |
| Gęstość normalna gazu | kg/Nm³, 0 °C, 101,325 kPa | ρ = ρ<sub>n</sub> × (p / 101,325 kPa) × (273,15 K / T) |
| Przepływ gazu w Nm³/h | 0 °C, 101,325 kPa | ṁ = Q<sub>Nm</sub> × ρ<sub>n</sub> |

Liczby można wpisywać z kropką lub przecinkiem dziesiętnym (`1.5` / `1,5`); separator tysięcy jest odrzucany.

## Wzory

```
A  = π D² / 4
v  = Q / A
Re = ρ v D / μ
ε/D  — chropowatość względna

Laminar (Re < 2300):       f = 64 / Re
Colebrook-White:           1/√f = −2 log10( (ε/D)/3.7 + 2.51 / (Re √f) )
Haaland (1983):            1/√f = −1.8 log10( (ε/(3.7 D))^1.11 + 6.9 / Re )

Δp_major    = f (L/D) ρ v² / 2        (Darcy-Weisbach, odcinek prosty)
Δp_minor    = ΣK ρ v² / 2
Δp_total    = Δp_major + Δp_minor
Δp_per_100m = Δp_major / L × 100      (tylko odcinek prosty — tak też definiowane jest kryterium)
```

`f` jest zawsze współczynnikiem **Darcy'ego** (f_Darcy = 4 f_Fanning).

Colebrook-White rozwiązywany jest metodą Newtona dla x = 1/√f, startując z wartości Haalanda,
z tolerancją względną 10⁻¹² (zwykle 2–4 iteracje). Brak zbieżności lub niepoprawny argument
logarytmu powoduje błąd zamiast cichego wyniku NaN.

## Zakres przejściowy (2300 ≤ Re < 4000)

Reżim jest nieokreślony. Narzędzie:

1. oblicza `f_lam = 64/Re` oraz `f_turb` wybraną korelacją turbulentną,
2. przyjmuje **większą** z tych wartości (konserwatywnie dla spadku ciśnienia),
3. pokazuje obie wartości w szczegółach i oznacza wynik ostrzeżeniem,
4. przy podanych kryteriach nadaje status **Review** (o ile średnica nie ma już statusu Fail).

## Inne ostrzeżenia

- Re > 10⁸ lub ε/D > 0,05 w przepływie nie-laminarnym — poza zakresem wykresu Moody'ego,
  na którym oparte są Colebrook-White i Haaland.
- ΣK = 0 (lub puste) — straty miejscowe nie są uwzględnione.
- ΣK > 0 — kompletność ΣK jest odpowiedzialnością użytkownika.
- Powtórzona średnica na liście.
- Dla gazu błąd rozwiązania ciśnienia wylotowego oznacza status `Not calculated` tylko dla danej średnicy; pozostałe średnice są nadal obliczane. Przyczyna jest pokazywana w tabeli, szczegółach i raporcie. Taki wiersz nie może otrzymać statusu `Pass`.

## Statusy

| Sytuacja | Status |
|---|---|
| Brak kryteriów | brak statusu (neutralne porównanie), brak wyniku pomocniczego |
| Narusza ≥ 1 kryterium | `Fail` |
| Spełnia kryteria, ma ostrzeżenie | `Review` |
| Spełnia kryteria, bez ostrzeżeń | `Pass` |
| Nie udało się rozwiązać ciśnienia gazu dla tej średnicy | `Not calculated` |

Wynik pomocniczy: najmniejsze ID ze statusem `Pass`, wyświetlane razem z kryteriami.

## Chropowatość — lista typowych wartości

Wartości dla **nowych** rur z: L.F. Moody, *Friction factors for pipe flow*, Trans. ASME 66 (1944), podane w stopach i przeliczone (1 ft = 304,8 mm):

| Materiał | ft | mm |
|---|---|---|
| Drawn tubing | 0.000005 | 0.001524 |
| Commercial steel / wrought iron | 0.00015 | 0.04572 |
| Asphalted cast iron | 0.0004 | 0.12192 |
| Galvanized iron | 0.0005 | 0.1524 |
| Cast iron | 0.00085 | 0.25908 |

Wybór z listy jedynie wypełnia edytowalne pole ε; źródło trafia do raportu.

## Założenia

Ciecz jednofazowa, newtonowska, nieściśliwa, izotermiczna; przepływ ustalony i w pełni rozwinięty
w pełnej rurze o przekroju kołowym; brak różnicy wysokości i zmian energii kinetycznej między
wlotem a wylotem; właściwości płynu stałe i podane przez użytkownika.
