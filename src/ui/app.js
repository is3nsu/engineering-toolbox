/*
 * Line Sizing UI. Reads the form, calls ET.lineSizing (pure calculation core)
 * and renders results. No network access, no persistent storage.
 */
(function () {
  'use strict';
  var ET = window.ET, U = ET.units, P = ET.pipes, LS = ET.lineSizing, R = ET.report;

  var state = { result: null, input: null, sort: { key: 'idMm', dir: 1 }, selected: null, stale: false };

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var fmt = R.fmt;

  var SIMPLE_FIELDS = ['mediumName', 'mediumType', 'flowType', 'flowValue', 'flowUnit', 'density', 'viscosityMode',
    'viscosityValue', 'length', 'roughnessMm', 'frictionMethod', 'sumK', 'maxVelocity', 'maxDpPer100m',
    'inletPressure', 'temperature', 'rangeMin', 'rangeMax', 'rangeStep'];

  // ---------- Form setup ----------
  function fillFlowUnits() {
    var table = $('flowType').value === 'mass' ? U.MASS_FLOW : U.VOLUMETRIC_FLOW;
    var sel = $('flowUnit'), prev = sel.value;
    var gas = $('mediumType').value === 'gas';
    sel.innerHTML = Object.keys(table).filter(function (k) {
      return $('flowType').value === 'mass' || (gas ? k === 'Nm3/h' : k !== 'Nm3/h');
    }).map(function (k) {
      return '<option value="' + esc(k) + '">' + esc(table[k].label) + '</option>';
    }).join('');
    if (table[prev]) sel.value = prev;
    updateGasFlowHint();
  }

  function updateGasFlowHint() {
    if ($('mediumType').value !== 'gas') {
      $('densityHint').textContent = '';
      return;
    }
    $('densityHint').textContent = 'Wprowadź gęstość normalną gazu przy 0 °C i 101,325 kPa.';
  }

  function updateViscosityLabel() {
    var dyn = $('viscosityMode').value === 'dynamic';
    $('viscosityLabel').textContent = dyn ? 'Lepkość dynamiczna μ' : 'Lepkość kinematyczna ν';
    $('viscosityUnit').textContent = dyn ? 'mPa·s' : 'cSt';
  }

  function fillRoughnessPresets() {
    var sel = $('roughnessPreset');
    P.ROUGHNESS_PRESETS.forEach(function (p) {
      var o = document.createElement('option');
      o.value = p.id;
      o.textContent = p.label + ' — ' + fmt(p.mm, 4) + ' mm';
      sel.appendChild(o);
    });
  }

  function roughnessSourceText() {
    var id = $('roughnessPreset').value;
    var p = P.ROUGHNESS_PRESETS.filter(function (x) { return x.id === id; })[0];
    return p ? p.label + ' — ' + p.source : 'Wartość wprowadzona przez użytkownika';
  }

  function onPresetChange() {
    var id = $('roughnessPreset').value;
    var p = P.ROUGHNESS_PRESETS.filter(function (x) { return x.id === id; })[0];
    if (p) $('roughnessMm').value = fmt(p.mm, 4);
    $('roughnessSource').textContent = 'Źródło: ' + roughnessSourceText() + '. Wartość można edytować.';
  }

  function addDiamRow(label, idMm) {
    var tr = document.createElement('tr');
    tr.innerHTML =
      '<td><input type="text" class="d-label" maxlength="60" aria-label="Oznaczenie"></td>' +
      '<td><div class="with-unit"><input type="text" class="d-id" inputmode="decimal" aria-label="Średnica wewnętrzna [mm]"><span class="unit">mm</span></div>' +
      '<p class="err d-err"></p></td>' +
      '<td><button type="button" class="icon d-del" aria-label="Usuń średnicę" title="Usuń">×</button></td>';
    tr.querySelector('.d-label').value = label || '';
    tr.querySelector('.d-id').value = idMm === undefined ? '' : idMm;
    tr.querySelector('.d-del').addEventListener('click', function () {
      tr.remove();
      if (!$('diam-rows').children.length) addDiamRow();
      markStale();
    });
    $('diam-rows').appendChild(tr);
    return tr;
  }

  function diameterMode() {
    return document.querySelector('input[name="diameterMode"]:checked').value;
  }
  function setDiameterMode(mode) {
    document.querySelector('input[name="diameterMode"][value="' + mode + '"]').checked = true;
    $('diam-list').hidden = mode !== 'list';
    $('diam-range').hidden = mode !== 'range';
  }

  // ---------- Read / validate ----------
  function readRaw() {
    var raw = {};
    SIMPLE_FIELDS.forEach(function (f) { raw[f] = $(f).value; });
    raw.diameterMode = diameterMode();
    raw.roughnessSource = roughnessSourceText();
    raw.diameters = Array.prototype.map.call($('diam-rows').children, function (tr) {
      return { label: tr.querySelector('.d-label').value, idMm: tr.querySelector('.d-id').value };
    });
    return raw;
  }

  function clearErrors() {
    Array.prototype.forEach.call(document.querySelectorAll('.err'), function (e) { e.textContent = ''; });
    Array.prototype.forEach.call(document.querySelectorAll('[aria-invalid]'), function (e) { e.removeAttribute('aria-invalid'); });
  }

  function showErrors(errors) {
    clearErrors();
    var rows = $('diam-rows').children;
    var first = null;
    Object.keys(errors).forEach(function (k) {
      if (k === 'calculation') {
        $('calc-status').textContent = errors[k];
        $('calc-status').className = 'bad';
        return;
      }
      var m = /^diameter_(\d+)$/.exec(k), errEl, inputEl;
      if (m) {
        var tr = rows[+m[1]];
        if (!tr) return;
        errEl = tr.querySelector('.d-err'); inputEl = tr.querySelector('.d-id');
      } else {
        errEl = $('err-' + k); inputEl = $(k);
      }
      if (errEl) errEl.textContent = errors[k];
      if (inputEl) { inputEl.setAttribute('aria-invalid', 'true'); first = first || inputEl; }
    });
    return first;
  }

  // ---------- Calculation ----------
  function calculate() {
    var out = LS.run(readRaw());
    var v = out.validation;
    if (v.unsupported) { showUnsupported(); return; }
    if (!v.ok) {
      var first = showErrors(v.errors);
      if (!v.errors.calculation) {
        $('calc-status').textContent = 'Popraw zaznaczone pola — obliczenia nie zostały wykonane.';
        $('calc-status').className = 'bad';
      }
      hideResults();
      if (first) first.focus();
      return;
    }
    clearErrors();
    state.input = v.input;
    state.result = out.result;
    state.generatedAt = new Date();
    if (state.selected === null || state.selected >= out.result.rows.length) state.selected = 0;
    setStale(false);
    $('calc-status').textContent = 'Obliczono ' + out.result.rows.length + ' średnic(e).';
    $('calc-status').className = 'good';
    renderResults();
    renderDetails();
    renderReport();
  }

  function showUnsupported() {
    hideResults();
    clearErrors();
    $('unsupported').hidden = false;
    $('unsupported').textContent = LS.UNSUPPORTED_MESSAGE + '. Obsługiwane są ciecz jednofazowa (Liquid) oraz izotermiczny gaz doskonały (Gas). Obliczenia nie są wykonywane.';
    $('btn-calc').disabled = true;
    $('calc-status').textContent = '';
  }

  function onMediumTypeChange() {
    var type = $('mediumType').value;
    fillFlowUnits();
    if (type === 'two-phase' || type === 'other') { showUnsupported(); return; }
    $('unsupported').hidden = true;
    $('btn-calc').disabled = false;
    if (type === 'gas') {
      $('densityLabel').textContent = 'Gęstość normalna ρn';
      $('densityUnit').textContent = 'kg/Nm³';
      $('inletPressureLabel').textContent = 'Ciśnienie na wlocie *';
      $('temperatureLabel').textContent = 'Temperatura na wlocie *';
      $('gasOperatingHint').textContent = 'Dla gazu ciśnienie i temperatura na wlocie są obowiązkowe.';
      updateGasFlowHint();
    } else {
      $('densityHint').textContent = '';
      $('densityLabel').textContent = 'Gęstość ρ';
      $('densityUnit').textContent = 'kg/m³';
      $('inletPressureLabel').textContent = 'Ciśnienie na wlocie';
      $('temperatureLabel').textContent = 'Temperatura';
      $('gasOperatingHint').textContent = 'Dla cieczy pola są informacyjne.';
    }
  }

  function hideResults() {
    state.result = null; state.input = null;
    $('results-panel').hidden = true;
    $('details-panel').hidden = true;
    $('report').innerHTML = '';
  }

  function setStale(s) {
    state.stale = s;
    $('stale').hidden = !s;
    $('btn-csv').disabled = s;
    $('btn-print').disabled = s;
    if (s) renderReport();
  }
  function markStale() { if (state.result && !state.stale) setStale(true); }

  // ---------- Rendering ----------
  function sortedRows() {
    var k = state.sort.key, d = state.sort.dir;
    return state.result.rows.slice().sort(function (a, b) { return (a[k] - b[k]) * d || a.index - b.index; });
  }

  function statusBadge(s) {
    if (!s) return '<span class="badge neutral">—</span>';
    if (s === 'Not calculated') return '<span class="badge not-calculated">Nieobliczalna</span>';
    return '<span class="badge ' + s.toLowerCase() + '">' + esc(s) + '</span>';
  }

  function regimeCell(r) {
    var t = R.REGIME_LABEL[r.regime] || '—';
    return r.regime === 'transitional' ? '<span class="warn-text" title="Zakres przejściowy — wynik niepewny">⚠ ' + t + '</span>' : t;
  }

  function renderResults() {
    var res = state.result;
    $('results-panel').hidden = false;
    var rows = sortedRows();
    $('results-body').innerHTML = rows.map(function (r) {
      var vCls = r.velocityOk === false ? ' class="exceed"' : '';
      var dCls = r.dpOk === false ? ' class="exceed"' : '';
      var sel = r.index === state.selected ? ' selected' : '';
      return '<tr class="row' + sel + (r.warnings.length ? ' has-warn' : '') + '" data-index="' + r.index + '" tabindex="0">' +
        '<td>' + esc(r.label) + '</td>' +
        '<td class="num">' + fmt(r.idMm, 5) + '</td>' +
        '<td class="num">' + fmt(r.A, 4) + '</td>' +
        '<td class="num"><span' + vCls + '>' + fmt(r.v, 3) + '</span></td>' +
        '<td class="num">' + fmt(r.Re, 4) + '</td>' +
        '<td>' + regimeCell(r) + '</td>' +
        '<td class="num">' + fmt(r.relRough, 3) + '</td>' +
        '<td class="num">' + fmt(r.f, 4) + '</td>' +
        '<td class="num"><span' + dCls + '>' + fmt(r.dpPer100mKPa, 4) + '</span></td>' +
        '<td class="num">' + fmt(r.dpMajorKPa, 4) + '</td>' +
        '<td class="num">' + fmt(r.dpMinorKPa, 4) + '</td>' +
        '<td class="num">' + fmt(r.dpTotalKPa, 4) + '</td>' +
        '<td>' + statusBadge(r.status) + '</td>' +
        '<td>' + esc(r.calculationError || '') + '</td></tr>';
    }).join('');

    Array.prototype.forEach.call(document.querySelectorAll('button.sort'), function (b) {
      var active = b.getAttribute('data-key') === state.sort.key;
      b.classList.toggle('active', active);
      b.setAttribute('data-dir', active ? (state.sort.dir > 0 ? '▲' : '▼') : '');
      b.parentNode.setAttribute('aria-sort', active ? (state.sort.dir > 0 ? 'ascending' : 'descending') : 'none');
    });

    $('helper').innerHTML = helperHTML();
    $('notes').innerHTML = notesHTML();
  }

  function criteriaText() {
    var c = state.result.criteria, parts = [];
    if (c.maxVelocity !== null) parts.push('v ≤ ' + fmt(c.maxVelocity, 6) + ' m/s');
    if (c.maxDpPer100m !== null) parts.push('Δp(odcinek prosty) ≤ ' + fmt(c.maxDpPer100m, 6) + ' kPa/100 m');
    return parts.join(' oraz ');
  }

  function helperHTML() {
    var res = state.result;
    if (!res.criteriaActive) {
      return '<p>Nie podano kryteriów doboru — tabela przedstawia neutralne porównanie wyników (bez statusów i wskazań).</p>' +
        uncalculatedSummary(res);
    }
    var s = '<p>Kryteria: <strong>' + esc(criteriaText()) + '</strong>.</p>';
    if (res.smallestPass) {
      s += '<p>Najmniejsza średnica wewnętrzna spełniająca wszystkie kryteria (status Pass): <strong>' +
        esc(res.smallestPass.label) + ' — ID ' + fmt(res.smallestPass.idMm, 5) + ' mm</strong>. Wynik pomocniczy, nie rekomendacja projektowa.</p>';
    } else {
      s += '<p>Żadna ze sprawdzanych średnic nie ma statusu Pass.</p>';
    }
    var review = res.rows.filter(function (r) { return r.status === 'Review'; });
    if (review.length) s += '<p class="warn-text">Średnice ze statusem Review (' + review.map(function (r) { return esc(r.label); }).join(', ') + ') wymagają oceny inżyniera.</p>';
    return s + uncalculatedSummary(res);
  }

  function uncalculatedSummary(res) {
    var rows = res.rows.filter(function (r) { return r.calculationError; });
    if (!rows.length) return '';
    return '<p class="warn-text">Nie obliczono: ' + rows.map(function (r) {
      var label = r.label === 'ID ' + r.idMm + ' mm' ? r.label : r.label + ' (ID ' + fmt(r.idMm, 5) + ' mm)';
      return esc(label);
    }).join(', ') + '. Szczegóły są w kolumnie „Uwagi obliczeniowe”.</p>';
  }

  function notesHTML() {
    var items = state.result.notes.slice();
    var wset = {};
    state.result.rows.forEach(function (r) { r.warnings.forEach(function (w) { wset[w] = true; }); });
    Object.keys(wset).forEach(function (w) { items.push(LS.WARNING_TEXT[w]); });
    return '<h4>Uwagi i ostrzeżenia</h4><ul>' + items.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>';
  }

  function detailsHTML(r, inp) {
    if (r.calculationError) {
      var diagnostics = [];
      if (r.v !== null) diagnostics.push(['Prędkość na wlocie', fmt(r.v, 5) + ' m/s']);
      if (r.Re !== null) diagnostics.push(['Liczba Reynoldsa', fmt(r.Re, 6)]);
      return '<p class="warn-text">' + esc(r.calculationError) + '</p>' +
        (diagnostics.length ? '<table class="kv"><tbody>' + diagnostics.map(function (line) {
          return '<tr><th>' + line[0] + '</th><td>' + line[1] + '</td></tr>';
        }).join('') + '</tbody></table>' : '');
    }
    var si = inp.si;
    var fLine;
    if (r.fBasis === 'laminar') fLine = 'f = 64 / Re = 64 / ' + fmt(r.Re, 6) + ' = <strong>' + fmt(r.f, 5) + '</strong>';
    else if (r.fBasis === 'turbulent') fLine = LS.FRICTION_METHODS[inp.frictionMethod] + ': <strong>f = ' + fmt(r.f, 5) + '</strong>';
    else fLine = 'Zakres przejściowy: f<sub>lam</sub> = 64/Re = ' + fmt(r.fLaminar, 5) + ', f<sub>turb</sub> (' +
      esc(LS.FRICTION_METHODS[inp.frictionMethod]) + ') = ' + fmt(r.fTurbulent, 5) + ' → przyjęto większą: <strong>f = ' + fmt(r.f, 5) + '</strong>';

    var lines = [
      ['Przepływ objętościowy', 'Q = ' + fmt(si.Q, 6) + ' m³/s (ṁ = ' + fmt(si.massFlow, 6) + ' kg/s)'],
      ['Lepkość', 'μ = ' + fmt(si.mu, 6) + ' Pa·s, ν = ' + fmt(si.nu, 6) + ' m²/s'],
      ['Średnica wewnętrzna', 'D = ' + fmt(r.idMm, 6) + ' mm = ' + fmt(r.idMm / 1000, 6) + ' m'],
      ['Pole przekroju', 'A = π D² / 4 = ' + fmt(r.A, 6) + ' m²'],
      ['Prędkość', 'v = Q / A = ' + fmt(r.v, 5) + ' m/s' + (r.velocityOk === false ? ' <span class="exceed">(&gt; v<sub>max</sub>)</span>' : '')],
      ['Liczba Reynoldsa', 'Re = ρ v D / μ = ' + fmt(r.Re, 6) + ' → ' + R.REGIME_LABEL[r.regime]],
      ['Chropowatość względna', 'ε/D = ' + fmt(si.eps, 6) + ' m / ' + fmt(r.idMm / 1000, 6) + ' m = ' + fmt(r.relRough, 5)],
      ['Darcy friction factor', fLine],
      ['Ciśnienie dynamiczne', 'ρ v² / 2 = ' + fmt(r.dynamicPressureKPa, 5) + ' kPa'],
      ['Strata na odcinku prostym', 'Δp<sub>major</sub> = f (L/D) ρ v²/2 = ' + fmt(r.f, 5) + ' × (' + fmt(si.L, 6) + ' / ' + fmt(r.idMm / 1000, 6) + ') × ' + fmt(r.dynamicPressureKPa, 5) + ' = <strong>' + fmt(r.dpMajorKPa, 5) + ' kPa</strong>'],
      ['Jednostkowy spadek', 'Δp<sub>major</sub> / L × 100 = <strong>' + fmt(r.dpPer100mKPa, 5) + ' kPa/100 m</strong>' + (r.dpOk === false ? ' <span class="exceed">(&gt; kryterium)</span>' : '')],
      ['Straty miejscowe', 'Δp<sub>minor</sub> = ΣK ρ v²/2 = ' + fmt(si.sumK, 6) + ' × ' + fmt(r.dynamicPressureKPa, 5) + ' = <strong>' + fmt(r.dpMinorKPa, 5) + ' kPa</strong>'],
      ['Strata całkowita', 'Δp<sub>total</sub> = <strong>' + fmt(r.dpTotalKPa, 5) + ' kPa</strong>'],
      ['Status', statusBadge(r.status) + (r.status ? '' : ' (brak kryteriów)')]
    ];
    if (inp.mediumType === 'gas') {
      lines.push(
        ['Ciśnienie na wylocie', '<strong>' + fmt(r.pOutletKPa, 5) + ' kPa(a)</strong>'],
        ['Gęstość na wylocie', fmt(r.rhoOutlet, 5) + ' kg/m³'],
        ['Prędkość na wylocie', fmt(r.vOutlet, 5) + ' m/s'],
        ['Składnik kinetyczny spadku', fmt(r.dpKineticKPa, 5) + ' kPa']
      );
    }
    var html = '<table class="kv"><tbody>' + lines.map(function (l) {
      return '<tr><th>' + l[0] + '</th><td>' + l[1] + '</td></tr>';
    }).join('') + '</tbody></table>';
    if (r.warnings.length) {
      html += '<ul class="warn-list">' + r.warnings.map(function (w) { return '<li>' + esc(LS.WARNING_TEXT[w]) + '</li>'; }).join('') + '</ul>';
    }
    return html;
  }

  function renderDetails() {
    var r = state.result.rows[state.selected];
    if (!r) { $('details-panel').hidden = true; return; }
    $('details-panel').hidden = false;
    $('det-title').textContent = r.label === 'ID ' + r.idMm + ' mm'
      ? r.label
      : r.label + ' (ID ' + fmt(r.idMm, 5) + ' mm)';
    $('details').innerHTML = detailsHTML(r, state.input);
  }

  // ---------- Report (print) ----------
  function inputRows(inp) {
    var flowUnitLabel = (inp.flowType === 'mass' ? U.MASS_FLOW : U.VOLUMETRIC_FLOW)[inp.flowUnit].label;
    var rows = [
      ['Medium', inp.mediumName, ''],
      ['Typ medium', inp.mediumType === 'gas' ? 'Gas — izotermiczny gaz doskonały' : 'Liquid', ''],
      ['Typ przepływu', inp.flowType === 'mass' ? 'Mass' : 'Volumetric', ''],
      ['Przepływ', fmt(inp.flowValue, 8), flowUnitLabel],
      [inp.normalDensity === null ? 'Przepływ objętościowy (SI)' : 'Przepływ normalny (SI)',
        fmt(inp.normalDensity === null ? inp.si.Q : (inp.flowType === 'volumetric' ? inp.flowValue / 3600 : inp.si.Q), 6), 'm³/s'],
      [inp.normalDensity === null ? 'Gęstość ρ' : 'Gęstość normalna ρn',
        fmt(inp.normalDensity === null ? inp.density : inp.normalDensity, 8), inp.normalDensity === null ? 'kg/m³' : 'kg/Nm³'],
      inp.normalDensity === null ? null : ['Gęstość operacyjna ρ', fmt(inp.si.rho, 8), 'kg/m³'],
      [inp.viscosityMode === 'dynamic' ? 'Lepkość dynamiczna μ' : 'Lepkość kinematyczna ν', fmt(inp.viscosityValue, 8), inp.viscosityMode === 'dynamic' ? 'mPa·s' : 'cSt'],
      ['Lepkość dynamiczna (SI)', fmt(inp.si.mu, 6), 'Pa·s'],
      ['Długość odcinka prostego L', fmt(inp.length, 8), 'm'],
      ['Chropowatość ε', fmt(inp.roughnessMm, 8), 'mm'],
      ['Źródło chropowatości', inp.roughnessSource, ''],
      ['Metoda f (turbulentny)', LS.FRICTION_METHODS[inp.frictionMethod], ''],
      ['ΣK', fmt(inp.sumK, 8) + (inp.sumKDefaulted ? ' (pole puste → 0)' : ''), '–'],
      ['Kryterium v_max', inp.maxVelocity === null ? 'nie podano' : fmt(inp.maxVelocity, 8), 'm/s'],
      ['Kryterium Δp (odcinek prosty)', inp.maxDpPer100m === null ? 'nie podano' : fmt(inp.maxDpPer100m, 8), 'kPa/100 m'],
      ['Ciśnienie na wlocie', inp.inletPressure === null ? '—' : fmt(inp.inletPressure, 8), 'kPa(a)'],
      ['Temperatura na wlocie', inp.temperature === null ? '—' : fmt(inp.temperature, 8), '°C'],
      ['Średnice', inp.diameterMode === 'range' ? 'zakres' : 'lista Custom ID', '']
    ];
    rows = rows.filter(function (row) { return row !== null; });
    if (inp.range) {
      rows.push(['Zakres ID — min', fmt(inp.range.minMm, 8), 'mm'],
        ['Zakres ID — max', fmt(inp.range.maxMm, 8), 'mm'],
        ['Zakres ID — krok', fmt(inp.range.stepMm, 8), 'mm']);
    }
    return rows;
  }

  function renderReport() {
    if (state.stale) {
      $('report').innerHTML = '<p><strong>Wyniki są nieaktualne — przelicz przed drukowaniem.</strong></p>';
      return;
    }
    var inp = state.input, res = state.result;
    var head = '<tr><th>Oznaczenie</th><th>ID [mm]</th><th>v [m/s]</th><th>Re</th><th>Reżim</th><th>ε/D</th><th>Darcy f</th>' +
      '<th>Δp prosty [kPa/100 m]</th><th>Δp prosty [kPa]</th><th>Δp miejsc. [kPa]</th><th>Δp całk. [kPa]</th><th>Status</th><th>Uwagi obliczeniowe</th></tr>';
    var body = sortedRows().map(function (r) {
      return '<tr><td>' + esc(r.label) + '</td><td>' + fmt(r.idMm, 5) + '</td><td' + (r.velocityOk === false ? ' class="exceed"' : '') + '>' + fmt(r.v, 3) +
        '</td><td>' + fmt(r.Re, 4) + '</td><td>' + (R.REGIME_LABEL[r.regime] || '—') + '</td><td>' + fmt(r.relRough, 3) + '</td><td>' + fmt(r.f, 4) +
        '</td><td' + (r.dpOk === false ? ' class="exceed"' : '') + '>' + fmt(r.dpPer100mKPa, 4) + '</td><td>' + fmt(r.dpMajorKPa, 4) +
        '</td><td>' + fmt(r.dpMinorKPa, 4) + '</td><td>' + fmt(r.dpTotalKPa, 4) + '</td><td>' + statusText(r.status) +
        '</td><td>' + esc(r.calculationError || '') + '</td></tr>';
    }).join('');
    var sel = res.rows[state.selected];

    $('report').innerHTML =
      '<h1>Engineering Toolbox — raport Line Sizing</h1>' +
      '<p class="meta">Wygenerowano: <span id="report-date">' + esc(state.generatedAt.toLocaleString()) + '</span> · Aplikacja v' + esc(ET.version.app) +
      ' · Moduł ' + esc(ET.version.modules.lineSizing.name) + ' v' + esc(ET.version.modules.lineSizing.version) + '</p>' +
      '<p class="disclaimer">Wyniki mają charakter pomocniczy. Przed wykorzystaniem w projekcie zweryfikuj dane wejściowe, właściwości medium, kryteria projektowe, standardy i wyniki zgodnie z procedurami organizacji.</p>' +
      '<h2>Dane wejściowe</h2><table class="kv"><tbody>' + inputRows(inp).map(function (r) {
        return '<tr><th>' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td><td>' + esc(r[2]) + '</td></tr>';
      }).join('') + '</tbody></table>' +
      '<h2>Wyniki</h2>' + helperHTML() +
      '<table class="results"><thead>' + head + '</thead><tbody>' + body + '</tbody></table>' +
      notesHTML() +
      (sel ? '<h2>Szczegóły — ' + esc(sel.label) + '</h2>' + detailsHTML(sel, inp) : '') +
      '<h2>Metoda, założenia i ograniczenia</h2>' + ET.ui.methodHTML();
  }

  function statusText(s) {
    return s === 'Not calculated' ? 'Nieobliczalna' : (s || '—');
  }

  // ---------- CSV ----------
  function exportCSV() {
    if (!state.result || state.stale) return;
    var meta = [['Engineering Toolbox — Line Sizing'], ['Generated', state.generatedAt.toISOString()],
      ['App version', ET.version.app], ['Module version', ET.version.modules.lineSizing.version]];
    // Numeric strings become numbers so the CSV decimal separator is applied to them too.
    // Free-text rows (medium name, roughness source) are kept verbatim.
    var textRows = { 'Medium': true, 'Źródło chropowatości': true };
    inputRows(state.input).forEach(function (r) {
      meta.push(textRows[r[0]] ? r : r.map(function (c) { return /^-?\d+(\.\d+)?(e[+-]?\d+)?$/.test(c) ? Number(c) : c; }));
    });
    state.result.notes.forEach(function (n) { meta.push(['Note', n]); });
    meta.push(['Disclaimer', 'Wyniki mają charakter pomocniczy. Przed wykorzystaniem w projekcie zweryfikuj dane wejściowe, właściwości medium, kryteria projektowe, standardy i wyniki zgodnie z procedurami organizacji.']);
    var rows = sortedRows().map(function (r) {
      var o = {}; Object.keys(r).forEach(function (k) { o[k] = r[k]; });
      o.warnings = r.warnings.map(function (w) { return LS.WARNING_TEXT[w]; });
      return o;
    });
    var csv = R.toCSV(rows, meta, $('csvFormat').value);
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    var d = state.generatedAt, pad = function (n) { return (n < 10 ? '0' : '') + n; };
    a.download = 'line-sizing_' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.csv';
    a.href = URL.createObjectURL(blob);
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  // ---------- Example / clear ----------
  function loadExample() {
    clearForm();
    // Synthetic demonstration data (water-like liquid). Not project data.
    $('mediumName').value = 'PRZYKŁAD — dane syntetyczne (ciecz wodopodobna)';
    $('flowType').value = 'volumetric'; fillFlowUnits();
    $('flowValue').value = '36'; $('flowUnit').value = 'm3/h';
    $('density').value = '998.2';
    $('viscosityMode').value = 'dynamic'; updateViscosityLabel();
    $('viscosityValue').value = '1.002';
    $('length').value = '100';
    $('roughnessPreset').value = 'steel'; onPresetChange();
    $('maxVelocity').value = '2';
    $('maxDpPer100m').value = '25';
    $('diam-rows').innerHTML = '';
    [['Przykład A', '50'], ['Przykład B', '80'], ['Przykład C', '100'], ['Przykład D', '150']].forEach(function (d) { addDiamRow(d[0], d[1]); });
    calculate();
  }

  function clearForm() {
    $('form').reset();
    $('diam-rows').innerHTML = ''; addDiamRow();
    setDiameterMode('list');
    fillFlowUnits(); updateViscosityLabel(); onPresetChange(); onMediumTypeChange();
    clearErrors(); hideResults(); setStale(false);
    $('calc-status').textContent = '';
    state.selected = null;
  }

  // ---------- Wiring ----------
  function init() {
    $('app-version').textContent = 'v' + ET.version.app;
    $('module-version').textContent = 'moduł v' + ET.version.modules.lineSizing.version;
    $('method').innerHTML = ET.ui.methodHTML();
    $('csvFormat').innerHTML = Object.keys(R.CSV_FORMATS).map(function (k) {
      return '<option value="' + k + '">' + esc(R.CSV_FORMATS[k].label) + '</option>';
    }).join('');
    fillFlowUnits(); updateViscosityLabel(); fillRoughnessPresets(); addDiamRow();

    $('flowType').addEventListener('change', fillFlowUnits);
    $('flowUnit').addEventListener('change', updateGasFlowHint);
    $('viscosityMode').addEventListener('change', updateViscosityLabel);
    $('roughnessPreset').addEventListener('change', onPresetChange);
    $('roughnessMm').addEventListener('input', function () {
      if ($('roughnessPreset').value) { $('roughnessPreset').value = ''; onPresetChange(); }
    });
    $('mediumType').addEventListener('change', onMediumTypeChange);
    Array.prototype.forEach.call(document.querySelectorAll('input[name="diameterMode"]'), function (r) {
      r.addEventListener('change', function () { setDiameterMode(diameterMode()); });
    });
    $('btn-add-diam').addEventListener('click', function () { addDiamRow().querySelector('.d-id').focus(); markStale(); });
    $('form').addEventListener('input', markStale);
    $('form').addEventListener('change', markStale);
    $('form').addEventListener('submit', function (e) { e.preventDefault(); calculate(); });
    $('btn-example').addEventListener('click', loadExample);
    $('btn-clear').addEventListener('click', clearForm);
    $('btn-csv').addEventListener('click', exportCSV);
    $('btn-print').addEventListener('click', function () { if (state.result && !state.stale) window.print(); });
    window.addEventListener('beforeprint', function () {
      if (state.result && !state.stale) renderReport();
    });

    Array.prototype.forEach.call(document.querySelectorAll('button.sort'), function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-key');
        state.sort = { key: k, dir: state.sort.key === k ? -state.sort.dir : 1 };
        renderResults(); renderReport();
      });
    });
    function selectFrom(e) {
      var tr = e.target.closest('tr.row');
      if (!tr) return;
      state.selected = +tr.getAttribute('data-index');
      renderResults(); renderDetails(); renderReport();
      var again = document.querySelector('tr.row[data-index="' + state.selected + '"]');
      if (again && e.type === 'keydown') again.focus();
    }
    $('results-body').addEventListener('click', selectFrom);
    $('results-body').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); selectFrom(e); }
    });
  }

  init();
})();
