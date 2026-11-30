/*
 * Line Sizing module — liquid, single-phase, SI.
 * Validates raw user input, converts to SI and evaluates every diameter.
 * No DOM access; used by the UI and by the unit tests.
 */
(function (global) {
  'use strict';
  var ET = global.ET || (global.ET = {});
  var U = ET.units, V = ET.validation, F = ET.fluid, H = ET.hydraulics, P = ET.pipes;

  var UNSUPPORTED_MESSAGE = 'Ten przypadek nie jest obsługiwany w tej wersji';

  var WARNING_TEXT = {
    transitional: 'Zakres przejściowy (2300 ≤ Re < 4000): reżim przepływu nieokreślony. ' +
      'Przyjęto większy z f_laminar = 64/Re i f_turbulent (konserwatywnie dla spadku ciśnienia). Wymaga oceny inżyniera.',
    re_above_correlation_range: 'Re > 1·10⁸ — poza zakresem wykresu Moody\'ego / korelacji Colebrooka-White\'a i Haalanda.',
    rel_roughness_above_range: 'ε/D > 0,05 — poza zakresem wykresu Moody\'ego / korelacji Colebrooka-White\'a i Haalanda.'
  };

  var FRICTION_METHODS = {
    colebrook: 'Colebrook-White (iteracyjnie, metoda Newtona)',
    haaland: 'Haaland (1983), jawne przybliżenie'
  };

  /** Validate raw (string) input. Returns { ok, unsupported, errors, input }. */
  function validate(raw) {
    var errors = {};
    var c = V.checkNumber;

    if (raw.mediumType !== 'liquid') {
      return { ok: false, unsupported: true, errors: { mediumType: UNSUPPORTED_MESSAGE }, input: null };
    }

    var mediumName = (raw.mediumName || '').trim();
    if (!mediumName) errors.mediumName = V.MSG.required;

    var flowType = raw.flowType;
    if (flowType !== 'volumetric' && flowType !== 'mass') errors.flowType = 'Wybierz typ przepływu.';
    var flowUnitOk = (flowType === 'volumetric' && U.isVolumetricUnit(raw.flowUnit)) ||
                     (flowType === 'mass' && U.isMassUnit(raw.flowUnit));
    if (!flowUnitOk) errors.flowUnit = 'Wybierz jednostkę zgodną z typem przepływu.';

    var flowValue = c(errors, 'flowValue', raw.flowValue, 'positive', true);
    var density = c(errors, 'density', raw.density, 'positive', true);

    var viscosityMode = raw.viscosityMode;
    if (viscosityMode !== 'dynamic' && viscosityMode !== 'kinematic') errors.viscosityMode = 'Wybierz rodzaj lepkości.';
    var viscosityValue = c(errors, 'viscosityValue', raw.viscosityValue, 'positive', true);

    var length = c(errors, 'length', raw.length, 'positive', true);
    var roughnessMm = c(errors, 'roughnessMm', raw.roughnessMm, 'nonNegative', true);

    var method = raw.frictionMethod;
    if (!FRICTION_METHODS[method]) errors.frictionMethod = 'Wybierz metodę.';

    var sumK = c(errors, 'sumK', raw.sumK, 'nonNegative', false);
    var maxVelocity = c(errors, 'maxVelocity', raw.maxVelocity, 'positive', false);
    var maxDpPer100m = c(errors, 'maxDpPer100m', raw.maxDpPer100m, 'positive', false);
    var inletPressure = c(errors, 'inletPressure', raw.inletPressure, 'positive', false);
    var temperature = c(errors, 'temperature', raw.temperature, 'any', false);

    // Diameters (internal diameter, mm)
    var diameters = [];
    var range = null;
    if (raw.diameterMode === 'range') {
      var dMin = c(errors, 'rangeMin', raw.rangeMin, 'positive', true);
      var dMax = c(errors, 'rangeMax', raw.rangeMax, 'positive', true);
      var dStep = c(errors, 'rangeStep', raw.rangeStep, 'positive', true);
      if (dMin !== null && dMax !== null && dMax < dMin) errors.rangeMax = 'Wartość maksymalna musi być ≥ minimalnej.';
      if (dMin !== null && dMax !== null && dStep !== null && !errors.rangeMax) {
        var ids = P.diameterRange(dMin, dMax, dStep, 50);
        if (!ids) errors.rangeStep = 'Zakres daje więcej niż 50 średnic — zwiększ krok.';
        else diameters = ids.map(function (d) { return { label: 'ID ' + d + ' mm', idMm: d }; });
        range = { minMm: dMin, maxMm: dMax, stepMm: dStep };
      }
    } else {
      var list = raw.diameters || [];
      list.forEach(function (row, i) {
        var label = (row.label || '').trim();
        var labelIsEmpty = label === '';
        var p = V.parseNumber(row.idMm);
        if (p.empty && labelIsEmpty) return; // ignore completely empty rows
        var key = 'diameter_' + i;
        var v = c(errors, key, row.idMm, 'positive', true);
        if (v !== null) diameters.push({ label: labelIsEmpty ? 'ID ' + v + ' mm' : label, idMm: v, row: i });
      });
      if (!Object.keys(errors).some(function (k) { return k.indexOf('diameter_') === 0; }) && diameters.length === 0) {
        errors.diameters = 'Dodaj co najmniej jedną średnicę wewnętrzną.';
      }
    }

    if (roughnessMm !== null && !errors.roughnessMm) {
      var tooRough = diameters.filter(function (d) { return roughnessMm >= d.idMm / 2; });
      if (tooRough.length) {
        errors.roughnessMm = 'Chropowatość musi być mniejsza niż połowa średnicy wewnętrznej (konflikt: ' +
          tooRough.map(function (d) { return d.label; }).join(', ') + ').';
      }
    }

    var ok = Object.keys(errors).length === 0;
    var input = null;
    if (ok) {
      var mu = F.dynamicViscosity(viscosityMode, viscosityValue, density);
      var Q = F.volumetricFlow(flowType, flowValue, raw.flowUnit, density);
      input = {
        mediumName: mediumName,
        mediumType: 'liquid',
        flowType: flowType,
        flowValue: flowValue,
        flowUnit: raw.flowUnit,
        density: density,
        viscosityMode: viscosityMode,
        viscosityValue: viscosityValue,
        roughnessSource: raw.roughnessSource || 'Wartość wprowadzona przez użytkownika',
        length: length,
        roughnessMm: roughnessMm,
        frictionMethod: method,
        sumK: sumK === null ? 0 : sumK,
        sumKDefaulted: sumK === null,
        maxVelocity: maxVelocity,
        maxDpPer100m: maxDpPer100m,
        inletPressure: inletPressure,
        temperature: temperature,
        diameterMode: raw.diameterMode === 'range' ? 'range' : 'list',
        diameters: diameters,
        range: range,
        // SI values used in calculations
        si: {
          Q: Q,
          massFlow: Q * density,
          rho: density,
          mu: mu,
          nu: mu / density,
          L: length,
          eps: U.mmToM(roughnessMm),
          sumK: sumK === null ? 0 : sumK
        }
      };
    }
    return { ok: ok, unsupported: false, errors: errors, input: input };
  }

  /** Evaluate one validated input set for all diameters. */
  function evaluate(input) {
    var crit = { maxVelocity: input.maxVelocity, maxDpPer100m: input.maxDpPer100m };
    var criteriaActive = crit.maxVelocity !== null || crit.maxDpPer100m !== null;

    var rows = input.diameters.map(function (d, i) {
      var r = H.calculateSegment({
        Q: input.si.Q, rho: input.si.rho, mu: input.si.mu, L: input.si.L,
        eps: input.si.eps, sumK: input.si.sumK, D: U.mmToM(d.idMm), method: input.frictionMethod
      });
      var row = {
        index: i,
        label: d.label,
        idMm: d.idMm,
        A: r.A,
        v: r.v,
        Re: r.Re,
        regime: r.regime,
        relRough: r.relRough,
        f: r.f,
        fBasis: r.fBasis,
        fLaminar: r.fLaminar,
        fTurbulent: r.fTurbulent,
        dynamicPressureKPa: U.paToKPa(r.dynamicPressure),
        dpPer100mKPa: U.paToKPa(r.dpPer100m),
        dpMajorKPa: U.paToKPa(r.dpMajor),
        dpMinorKPa: U.paToKPa(r.dpMinor),
        dpTotalKPa: U.paToKPa(r.dpTotal),
        warnings: r.warnings.slice(),
        velocityOk: null,
        dpOk: null,
        status: null
      };
      if (crit.maxVelocity !== null) row.velocityOk = row.v <= crit.maxVelocity;
      if (crit.maxDpPer100m !== null) row.dpOk = row.dpPer100mKPa <= crit.maxDpPer100m;
      if (criteriaActive) {
        if (row.velocityOk === false || row.dpOk === false) row.status = 'Fail';
        else if (row.warnings.length) row.status = 'Review';
        else row.status = 'Pass';
      }
      return row;
    });

    // Auxiliary result: smallest ID with status Pass (explicit rule, criteria shown in UI).
    var smallestPass = null;
    if (criteriaActive) {
      rows.forEach(function (r) {
        if (r.status === 'Pass' && (smallestPass === null || r.idMm < smallestPass.idMm)) smallestPass = r;
      });
    }

    var notes = [];
    if (input.sumKDefaulted || input.si.sumK === 0) {
      notes.push('ΣK = 0 — straty miejscowe NIE są uwzględnione.' +
        (input.sumKDefaulted ? ' (Pole puste — przyjęto 0.)' : ''));
    } else {
      notes.push('ΣK = ' + input.si.sumK + ' — użytkownik odpowiada za kompletność współczynników strat miejscowych.');
    }
    var seen = {};
    input.diameters.forEach(function (d) {
      if (seen[d.idMm]) notes.push('Średnica ID ' + d.idMm + ' mm występuje więcej niż raz.');
      seen[d.idMm] = true;
    });

    return {
      rows: rows,
      criteria: crit,
      criteriaActive: criteriaActive,
      smallestPass: smallestPass,
      notes: notes
    };
  }

  /** Validate and evaluate. Returns { validation, result|null }. */
  function run(raw) {
    var validation = validate(raw);
    if (!validation.ok) return { validation: validation, result: null };
    try {
      return { validation: validation, result: evaluate(validation.input) };
    } catch (e) {
      if (!(e instanceof RangeError)) throw e;
      validation.ok = false;
      validation.input = null;
      validation.errors.roughnessMm = 'Obliczenie nie jest możliwe dla podanych danych (' + e.message + '). Sprawdź chropowatość i średnice.';
      return { validation: validation, result: null };
    }
  }

  ET.lineSizing = {
    UNSUPPORTED_MESSAGE: UNSUPPORTED_MESSAGE,
    WARNING_TEXT: WARNING_TEXT,
    FRICTION_METHODS: FRICTION_METHODS,
    validate: validate,
    evaluate: evaluate,
    run: run
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = ET.lineSizing;
})(typeof globalThis !== 'undefined' ? globalThis : this);
