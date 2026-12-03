/*
 * Static description of the method, assumptions and limitations.
 * Shared by the on-screen "Method" section and the printable report.
 */
(function (global) {
  'use strict';
  var ET = global.ET || (global.ET = {});
  ET.ui = ET.ui || {};

  ET.ui.methodHTML = function () {
    return '' +
      '<h4>Wzory (jednostki SI)</h4>' +
      '<table class="formulas"><tbody>' +
      '<tr><td>Przepływ objętościowy</td><td><code>Q = Q<sub>input</sub> × współczynnik</code> &nbsp;lub&nbsp; <code>Q = ṁ / ρ</code></td><td>m³/s</td></tr>' +
      '<tr><td>Lepkość dynamiczna</td><td><code>μ = μ<sub>input</sub>[mPa·s] × 0,001</code> &nbsp;lub&nbsp; <code>μ = ρ · ν<sub>input</sub>[cSt] × 10⁻⁶</code></td><td>Pa·s</td></tr>' +
      '<tr><td>Pole przekroju</td><td><code>A = π D² / 4</code> (D — średnica wewnętrzna)</td><td>m²</td></tr>' +
      '<tr><td>Prędkość średnia</td><td><code>v = Q / A</code></td><td>m/s</td></tr>' +
      '<tr><td>Liczba Reynoldsa</td><td><code>Re = ρ v D / μ</code></td><td>–</td></tr>' +
      '<tr><td>Darcy friction factor — laminar (Re &lt; 2300)</td><td><code>f = 64 / Re</code></td><td>–</td></tr>' +
      '<tr><td>Darcy friction factor — Colebrook-White</td><td><code>1/√f = −2 log₁₀( (ε/D)/3,7 + 2,51/(Re √f) )</code> — rozwiązywane iteracyjnie (Newton, start z Haalanda, tolerancja względna 10⁻¹²)</td><td>–</td></tr>' +
      '<tr><td>Darcy friction factor — Haaland</td><td><code>1/√f = −1,8 log₁₀( (ε/(3,7 D))<sup>1,11</sup> + 6,9/Re )</code></td><td>–</td></tr>' +
      '<tr><td>Strata na odcinku prostym (Darcy-Weisbach)</td><td><code>Δp<sub>major</sub> = f (L/D) ρ v² / 2</code></td><td>Pa</td></tr>' +
      '<tr><td>Straty miejscowe</td><td><code>Δp<sub>minor</sub> = ΣK ρ v² / 2</code></td><td>Pa</td></tr>' +
      '<tr><td>Strata całkowita</td><td><code>Δp<sub>total</sub> = Δp<sub>major</sub> + Δp<sub>minor</sub></code></td><td>Pa</td></tr>' +
      '<tr><td>Jednostkowy spadek ciśnienia</td><td><code>Δp<sub>100</sub> = Δp<sub>major</sub> / L × 100</code> (tylko odcinek prosty)</td><td>Pa/100 m</td></tr>' +
      '</tbody></table>' +
      '<p class="small">Współczynnik tarcia jest zawsze współczynnikiem <strong>Darcy\'ego</strong> (f<sub>Darcy</sub> = 4 f<sub>Fanning</sub>). Wyniki ciśnień prezentowane są w kPa.</p>' +

      '<h4>Reżimy przepływu</h4>' +
      '<ul>' +
      '<li><strong>Laminar</strong>: Re &lt; 2300 — f = 64/Re.</li>' +
      '<li><strong>Transitional</strong>: 2300 ≤ Re &lt; 4000 — reżim nieokreślony. Obliczane są f = 64/Re oraz f wg wybranej korelacji turbulentnej; ' +
      'przyjmowana jest <strong>większa</strong> wartość (konserwatywnie dla spadku ciśnienia). Wynik jest oznaczany ostrzeżeniem, a przy podanych kryteriach statusem <strong>Review</strong>.</li>' +
      '<li><strong>Turbulent</strong>: Re ≥ 4000 — Colebrook-White lub Haaland (wybór użytkownika). Ostrzeżenie, gdy Re &gt; 10⁸ lub ε/D &gt; 0,05 (poza zakresem wykresu Moody\'ego).</li>' +
      '<li><strong>Gaz — gaz doskonały, izotermiczny</strong>: dla przepływu masowego podanego przez użytkownika obliczane jest ciśnienie wylotowe z równania P<sub>1</sub><sup>2</sup> − P<sub>2</sub><sup>2</sup> = G<sup>2</sup>R<sub>s</sub>T(fL/D + ΣK + 2 ln(P<sub>1</sub>/P<sub>2</sub>)). Przyjęto Z = 1 i stałą temperaturę. Wynik nie obejmuje przepływu dźwiękowego, przepływu niskiego ciśnienia lub warunków poza zakresem gazu doskonałego.</li>' +
      '</ul>' +

      '<h4>Statusy</h4>' +
      '<ul>' +
      '<li>Bez kryteriów: neutralne porównanie, bez statusów i bez wskazań.</li>' +
      '<li><strong>Pass</strong> — spełnia wszystkie wprowadzone kryteria i nie ma ostrzeżeń.</li>' +
      '<li><strong>Fail</strong> — nie spełnia co najmniej jednego kryterium (ma pierwszeństwo przed Review).</li>' +
      '<li><strong>Review</strong> — spełnia kryteria, ale wynik ma ostrzeżenie (np. zakres przejściowy) wymagające oceny.</li>' +
      '<li><strong>Nieobliczalna</strong> — solver gazowy nie uzyskał wiarygodnego ciśnienia wylotowego dla tej średnicy. Pozostałe średnice są nadal liczone; przyczyna jest pokazana w tabeli, szczegółach i raporcie.</li>' +
      '<li>Wynik pomocniczy: „najmniejsza średnica wewnętrzna spełniająca wszystkie kryteria” = najmniejsze ID ze statusem Pass. Nie jest to rekomendacja projektowa.</li>' +
      '</ul>' +

      '<h4>Założenia</h4>' +
      '<ul>' +
      '<li>Ciecz jednofazowa, newtonowska, nieściśliwa; stała gęstość i lepkość na całej długości (izotermicznie).</li>' +
      '<li>Przepływ ustalony, w pełni rozwinięty, w rurze o przekroju kołowym całkowicie wypełnionej cieczą.</li>' +
      '<li>Właściwości płynu, chropowatość i średnice wewnętrzne pochodzą wyłącznie od użytkownika; nic nie jest uzupełniane automatycznie.</li>' +
      '<li>Wartości chropowatości z listy to typowe wartości dla nowych rur wg Moody (1944); rzeczywista chropowatość zależy od stanu rury i musi być potwierdzona.</li>' +
      '<li>Straty miejscowe uwzględniane są wyłącznie przez jawnie podane ΣK (puste pole = 0). Kompletność ΣK jest odpowiedzialnością użytkownika.</li>' +
      '<li>Różnica wysokości (ciśnienie hydrostatyczne) i zmiany prędkości między wlotem a wylotem nie są uwzględniane.</li>' +
      '<li>Dla cieczy ciśnienie na wlocie i temperatura są wyłącznie informacyjne. Dla gazu ciśnienie i temperatura na wlocie są obowiązkowe dla obliczeń izotermicznych.</li>' +
      '</ul>' +

      '<h4>Ograniczenia (poza zakresem wersji MVP)</h4>' +
      '<ul>' +
      '<li>Dwufazowe przepływy, zawiesiny i ciecze nienewtonowskie.</li>' +
      '<li>Gaz jako przepływ nieizotermiczny lub rzeczywisty (Z ≠ 1), przepływ dźwiękowy, zmiany wysokości i rozprężanie krytyczne.</li>' +
      '<li>Kawitacja, flashing, uderzenie hydrauliczne, erozja — nie są sprawdzane.</li>' +
      '<li>Brak bibliotek DN/NPS/schedule; brak doboru grubości ścianki, wytrzymałości, materiałów, armatury i pomp.</li>' +
      '<li>Brak przeliczania właściwości płynu z temperatury lub ciśnienia.</li>' +
      '</ul>' +

      '<h4>Elementy wymagające weryfikacji przez inżyniera</h4>' +
      '<ul>' +
      '<li>Właściwości medium (ρ, μ/ν) w warunkach pracy.</li>' +
      '<li>Chropowatość dla rzeczywistego materiału i stanu rury (w tym starzenie, osady, korozja).</li>' +
      '<li>Średnice wewnętrzne wynikające z właściwego standardu i serii rur.</li>' +
      '<li>Kryteria doboru (prędkość, spadek ciśnienia) zgodnie ze specyfikacją projektu/klienta.</li>' +
      '<li>Kompletność ΣK oraz pozostałe zjawiska spoza zakresu narzędzia.</li>' +
      '<li>Wszystkie wyniki ze statusem Review lub z ostrzeżeniami.</li>' +
      '</ul>';
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
