/*
 * Line Sizing module — liquid or isothermal ideal gas, SI.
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

  var GAS_CALCULATION_ERRORS = {
    GAS_PRESSURE_NO_SOLUTION: 'Nie znaleziono wiarygodnego ciśnienia wylotowego dla tej średnicy. Wyników spadku ciśnienia nie obliczono.',
    GAS_PRESSURE_INCONSISTENT: 'Kontrola bilansu ciśnień nie powiodła się dla tej średnicy. Wyników spadku ciśnienia nie obliczono.'
  };

  /** Validate raw (string) input. Returns { ok, unsupported, errors, input }. */
  function validate(raw) {
    var errors = {};
    var c = V.checkNumber;

    var mediumType = raw.mediumType;
    if (mediumType !== 'liquid' && mediumType !== 'gas') {
      return { ok: false, unsupported: true, errors: { mediumType: UNSUPPORTED_MESSAGE }, input: null };
    }

    var mediumName = (raw.mediumName || '').trim();
    if (!mediumName) errors.mediumName = V.MSG.required;

    var flowType = raw.flowType;
    if (flowType !== 'volumetric' && flowType !== 'mass') errors.flowType = 'Wybierz typ przepływu.';
    var flowUnitOk = (flowType === 'volumetric' && U.isVolumetricUnit(raw.flowUnit)) ||
                     (flowType === 'mass' && U.isMassUnit(raw.flowUnit));
    if (!flowUnitOk) errors.flowUnit = 'Wybierz jednostkę zgodną z typem przepływu.';
    if (mediumType === 'liquid' && flowType === 'volumetric' && U.isNormalVolumetricUnit(raw.flowUnit)) {
      errors.flowUnit = 'Jednostka Nm³/h jest dostępna tylko dla gazu.';
    }
    if (mediumType === 'gas' && flowType === 'volumetric' && raw.flowUnit !== 'Nm3/h') {
      errors.flowUnit = 'Dla gazu wybierz Nm³/h.';
    }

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
    var inletPressure = c(errors, 'inletPressure', raw.inletPressure, 'positive', mediumType === 'gas');
    var temperature = c(errors, 'temperature', raw.temperature, 'any', mediumType === 'gas');
    if (mediumType === 'gas' && temperature !== null && temperature <= -273.15) {
      errors.temperature = 'Temperatura musi być większa niż -273,15 °C.';
    }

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
      var Q = F.volumetricFlow(flowType, flowValue, raw.flowUnit, density);
      var temperatureK = temperature === null ? null : temperature + 273.15;
      var pInletPa = inletPressure === null ? null : inletPressure * 1000;
      var normalDensity = mediumType === 'gas' ? density : null;
      var massFlow;
      var rhoOperating = mediumType === 'gas'
        ? normalDensity * (pInletPa / 101325) * (273.15 / temperatureK)
        : density;
      if (mediumType === 'gas' && flowType === 'volumetric' && U.isNormalVolumetricUnit(raw.flowUnit)) {
        massFlow = U.normalVolumetricToSI(flowValue) * normalDensity;
      } else if (flowType === 'volumetric') {
        massFlow = Q * density;
      } else {
        massFlow = U.massToSI(flowValue, raw.flowUnit);
      }
      var rs = mediumType === 'gas' ? pInletPa / (rhoOperating * temperatureK) : null;
      var mu = F.dynamicViscosity(viscosityMode, viscosityValue, rhoOperating);
      input = {
        mediumName: mediumName,
        mediumType: mediumType,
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
        normalDensity: normalDensity,
        // SI values used in calculations
        si: {
          Q: Q,
          massFlow: mediumType === 'gas' ? massFlow : Q * density,
          rho: rhoOperating,
          mu: mu,
          nu: mu / rhoOperating,
          L: length,
          eps: U.mmToM(roughnessMm),
          sumK: sumK === null ? 0 : sumK,
          pInlet: pInletPa,
          temperatureK: temperatureK,
          rs: rs,
          normalDensity: normalDensity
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
      var r;
      if (input.mediumType === 'gas') {
        try {
          r = H.calculateGasSegment({
            massFlow: input.si.massFlow, rhoInlet: input.si.rho, mu: input.si.mu, L: input.si.L,
            eps: input.si.eps, sumK: input.si.sumK, D: U.mmToM(d.idMm), method: input.frictionMethod,
            pInlet: input.si.pInlet, temperatureK: input.si.temperatureK, rs: input.si.rs
          });
        } catch (e) {
          if (!e.gasPressureFailure || !GAS_CALCULATION_ERRORS[e.code]) throw e;
          var details = e.details || {};
          return {
            index: i,
            label: d.label,
            idMm: d.idMm,
            A: details.A === undefined ? null : details.A,
            v: details.v === undefined ? null : details.v,
            Re: details.Re === undefined ? null : details.Re,
            regime: details.regime || null,
            relRough: details.relRough === undefined ? null : details.relRough,
            f: details.f === undefined ? null : details.f,
            fBasis: details.fBasis || null,
            fLaminar: details.fLaminar === undefined ? null : details.fLaminar,
            fTurbulent: details.fTurbulent === undefined ? null : details.fTurbulent,
            dynamicPressureKPa: details.dynamicPressure === undefined ? null : U.paToKPa(details.dynamicPressure),
            dpPer100mKPa: null,
            dpMajorKPa: null,
            dpMinorKPa: null,
            dpTotalKPa: null,
            dpKineticKPa: null,
            pInletKPa: input.inletPressure,
            pOutletKPa: null,
            rhoOutlet: null,
            vOutlet: null,
            warnings: details.warnings ? details.warnings.slice() : [],
            velocityOk: crit.maxVelocity === null || details.v === undefined ? null : details.v <= crit.maxVelocity,
            dpOk: null,
            status: 'Not calculated',
            calculationError: GAS_CALCULATION_ERRORS[e.code]
          };
        }
      } else {
        r = H.calculateSegment({
          Q: input.si.Q, rho: input.si.rho, mu: input.si.mu, L: input.si.L,
          eps: input.si.eps, sumK: input.si.sumK, D: U.mmToM(d.idMm), method: input.frictionMethod
        });
      }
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
        dpKineticKPa: r.dpKinetic === undefined ? null : U.paToKPa(r.dpKinetic),
        pInletKPa: r.pInlet === undefined ? null : U.paToKPa(r.pInlet),
        pOutletKPa: r.pOutlet === undefined ? null : U.paToKPa(r.pOutlet),
        rhoOutlet: r.rhoOutlet === undefined ? null : r.rhoOutlet,
        vOutlet: r.vOutlet === undefined ? null : r.vOutlet,
        warnings: r.warnings.slice(),
        velocityOk: null,
        dpOk: null,
        status: null,
        calculationError: null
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
    rows.forEach(function (r) {
      if (r.calculationError) {
        var diameterLabel = r.label === 'ID ' + r.idMm + ' mm' ? r.label : r.label + ' (ID ' + r.idMm + ' mm)';
        notes.push(diameterLabel + ': ' + r.calculationError);
      }
    });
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
      validation.errors.calculation = 'Nie można wykonać obliczenia dla podanych warunków (' + e.message + ').';
      return { validation: validation, result: null };
    }
  }

  ET.lineSizing = {
    UNSUPPORTED_MESSAGE: UNSUPPORTED_MESSAGE,
    WARNING_TEXT: WARNING_TEXT,
    FRICTION_METHODS: FRICTION_METHODS,
    GAS_CALCULATION_ERRORS: GAS_CALCULATION_ERRORS,
    validate: validate,
    evaluate: evaluate,
    run: run
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = ET.lineSizing;
})(typeof globalThis !== 'undefined' ? globalThis : this);
