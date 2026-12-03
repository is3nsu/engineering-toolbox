#!/usr/bin/env node
/*
 * Unit tests for the calculation core. No dependencies, no network.
 * Run:  node tests/run-tests.js
 */
'use strict';
var path = require('path');
var fs = require('fs');

['version', 'units', 'validation', 'fluid', 'pipes', 'hydraulics', 'lineSizing', 'report'].forEach(function (m) {
  require(path.join(__dirname, '..', 'src', 'core', m + '.js'));
});
var ET = globalThis.ET;
var U = ET.units, V = ET.validation, F = ET.fluid, H = ET.hydraulics, LS = ET.lineSizing, R = ET.report, P = ET.pipes;
var REF = JSON.parse(fs.readFileSync(path.join(__dirname, 'reference', 'reference_cases.json'), 'utf8')).cases;
function ref(name) { return REF.filter(function (c) { return c.name === name; })[0]; }

var passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
function close(actual, expected, relTol, msg) {
  relTol = relTol === undefined ? 1e-9 : relTol;
  var err = Math.abs(actual - expected) / Math.max(Math.abs(expected), 1e-300);
  if (!(err <= relTol)) throw new Error((msg || '') + ' expected ' + expected + ', got ' + actual + ' (rel err ' + err.toExponential(2) + ')');
}
function throws(fn, msg) {
  var t = false; try { fn(); } catch (e) { t = true; }
  if (!t) throw new Error(msg || 'expected exception');
}

/** Raw (UI-like, string) input for the module; override fields per test. */
function rawInput(over) {
  var base = {
    mediumName: 'Test liquid', mediumType: 'liquid',
    flowType: 'volumetric', flowValue: '36', flowUnit: 'm3/h',
    density: '998.2', viscosityMode: 'dynamic', viscosityValue: '1.002',
    length: '100', roughnessMm: '0.045', frictionMethod: 'colebrook',
    sumK: '', maxVelocity: '', maxDpPer100m: '', inletPressure: '', temperature: '',
    diameterMode: 'list', diameters: [{ label: 'A', idMm: '100' }]
  };
  Object.keys(over || {}).forEach(function (k) { base[k] = over[k]; });
  return base;
}
function runRow(over) {
  var out = LS.run(rawInput(over));
  if (!out.validation.ok) throw new Error('validation failed: ' + JSON.stringify(out.validation.errors));
  return out.result.rows[0];
}
function checkAgainstRef(row, c, tolF) {
  close(row.A, c.A, 1e-12, 'A');
  close(row.v, c.v, 1e-12, 'v');
  close(row.Re, c.Re, 1e-9, 'Re');
  assert(row.regime === c.regime, 'regime ' + row.regime + ' != ' + c.regime);
  close(row.f, c.f, tolF, 'f');
  close(row.dpMajorKPa * 1000, c.dpMajor, tolF, 'dpMajor');
  close(row.dpMinorKPa * 1000, c.dpMinor || 0, 1e-9, 'dpMinor');
  close(row.dpTotalKPa * 1000, c.dpTotal, tolF, 'dpTotal');
  close(row.dpPer100mKPa * 1000, c.dpPer100m, tolF, 'dpPer100m');
}

console.log('Units');
test('volumetric flow conversions', function () {
  close(U.volumetricToSI(3600, 'm3/h'), 1);
  close(U.volumetricToSI(3600, 'Nm3/h'), 1);
  close(U.volumetricToSI(1, 'L/s'), 1e-3);
  close(U.volumetricToSI(60, 'L/min'), 1e-3);
  close(U.volumetricToSI(2.5, 'm3/s'), 2.5);
});
test('mass flow conversions', function () {
  close(U.massToSI(3600, 'kg/h'), 1);
  close(U.massToSI(3.6, 't/h'), 1);
  close(U.massToSI(2, 'kg/s'), 2);
});
test('viscosity and length conversions', function () {
  close(U.mPasToPas(1.002), 1.002e-3);
  close(U.cStToM2s(1), 1e-6);
  close(U.mmToM(45), 0.045);
  close(U.paToKPa(1500), 1.5);
});
test('unknown unit throws', function () { throws(function () { U.volumetricToSI(1, 'gpm'); }); });

console.log('Validation');
test('parseNumber accepts dot and comma decimals', function () {
  assert(V.parseNumber('1.5').value === 1.5);
  assert(V.parseNumber('1,5').value === 1.5);
  assert(V.parseNumber(' 2e-3 ').value === 0.002);
  assert(V.parseNumber('').empty);
});
test('parseNumber rejects non-numeric / ambiguous / infinite', function () {
  ['12 0', '1 000', 'abc', '1,000.5', '1,2,3', 'NaN', 'Infinity', '1e999', '--1', '1.2.3'].forEach(function (s) {
    assert(V.parseNumber(s).invalid, s + ' should be invalid');
  });
  assert(V.parseNumber(NaN).invalid);
  assert(V.parseNumber(Infinity).invalid);
});
test('zero / negative rejected for positive quantities, per field', function () {
  var v = LS.validate(rawInput({ flowValue: '0', density: '-1', viscosityValue: 'x', length: '0', diameters: [{ label: '', idMm: '-5' }] }));
  assert(!v.ok);
  ['flowValue', 'density', 'viscosityValue', 'length', 'diameter_0'].forEach(function (k) {
    assert(v.errors[k], 'missing error for ' + k);
  });
});
test('roughness may be 0 but not negative; ΣK may be 0 but not negative', function () {
  assert(LS.validate(rawInput({ roughnessMm: '0', sumK: '0' })).ok);
  var v = LS.validate(rawInput({ roughnessMm: '-0.01', sumK: '-1' }));
  assert(v.errors.roughnessMm && v.errors.sumK);
});
test('missing required fields block calculation', function () {
  var out = LS.run(rawInput({ mediumName: ' ', density: '', roughnessMm: '' }));
  assert(!out.validation.ok && out.result === null);
  assert(out.validation.errors.mediumName && out.validation.errors.density && out.validation.errors.roughnessMm);
});
test('flow unit must match flow type', function () {
  assert(LS.validate(rawInput({ flowType: 'mass', flowUnit: 'm3/h' })).errors.flowUnit);
});
test('non-liquid medium is rejected without calculation', function () {
  ['two-phase', 'other'].forEach(function (t) {
    var out = LS.run(rawInput({ mediumType: t }));
    assert(out.validation.unsupported && out.result === null);
    assert(out.validation.errors.mediumType === 'Ten przypadek nie jest obsługiwany w tej wersji');
  });
});
test('roughness >= ID/2 is a field error, not an exception', function () {
  var raw = rawInput({ roughnessMm: '50' });
  raw.diameters = [{ label: 'small', idMm: '10' }, { label: 'big', idMm: '200' }];
  var out = LS.run(raw);
  assert(!out.validation.ok && out.validation.errors.roughnessMm, 'roughness error expected');
  assert(out.validation.errors.roughnessMm.indexOf('small') !== -1);
  assert(out.result === null);
});
test('range parameters are kept in validated input', function () {
  var out = LS.run(rawInput({ diameterMode: 'range', rangeMin: '50', rangeMax: '99', rangeStep: '25' }));
  assert(out.validation.ok);
  var r = out.validation.input.range;
  assert(r.minMm === 50 && r.maxMm === 99 && r.stepMm === 25);
  assert(out.result.rows.length === 2);
});
test('no diameters -> error', function () {
  assert(LS.validate(rawInput({ diameters: [{ label: '', idMm: '' }] })).errors.diameters);
});
test('optional informational fields validated if given', function () {
  var v = LS.validate(rawInput({ temperature: 'abc', inletPressure: '-5' }));
  assert(v.errors.temperature && v.errors.inletPressure);
  assert(LS.validate(rawInput({ temperature: '-10', inletPressure: '101.325' })).ok);
});
test('diameter range generation', function () {
  var v = LS.validate(rawInput({ diameterMode: 'range', rangeMin: '50', rangeMax: '100', rangeStep: '25' }));
  assert(v.ok);
  assert(v.input.diameters.map(function (d) { return d.idMm; }).join() === '50,75,100');
  assert(LS.validate(rawInput({ diameterMode: 'range', rangeMin: '100', rangeMax: '50', rangeStep: '5' })).errors.rangeMax);
  assert(LS.validate(rawInput({ diameterMode: 'range', rangeMin: '1', rangeMax: '1000', rangeStep: '1' })).errors.rangeStep);
});

console.log('Hydraulics vs independent reference (tests/reference)');
test('laminar flow vs Hagen-Poiseuille', function () {
  var c = ref('laminar_oil_DN50');
  var row = runRow({ flowValue: '2', density: '870', viscosityValue: '100', diameters: [{ idMm: '50' }] });
  checkAgainstRef(row, c, 1e-9);
  close(row.f, 64 / row.Re, 1e-12);
  assert(row.warnings.length === 0);
});
test('turbulent flow vs Colebrook (bisection), ΣK = 0', function () {
  var row = runRow({});
  checkAgainstRef(row, ref('turbulent_water_D100_K0'), 1e-9);
  assert(row.dpMinorKPa === 0);
});
test('positive minor losses ΣK = 5', function () {
  var row = runRow({ sumK: '5' });
  checkAgainstRef(row, ref('turbulent_water_D100_K5'), 1e-9);
  close(row.dpMinorKPa, 5 * row.dynamicPressureKPa, 1e-12);
  close(row.dpTotalKPa, row.dpMajorKPa + row.dpMinorKPa, 1e-12);
});
test('diameter change at constant flow (80 / 100 / 150 mm)', function () {
  var out = LS.run(rawInput({ diameters: [{ idMm: '80' }, { idMm: '100' }, { idMm: '150' }] }));
  var rows = out.result.rows;
  checkAgainstRef(rows[0], ref('turbulent_water_D80'), 1e-9);
  checkAgainstRef(rows[2], ref('turbulent_water_D150'), 1e-9);
  // v ∝ 1/D² at constant Q
  close(rows[0].v / rows[1].v, Math.pow(100 / 80, 2), 1e-12);
  assert(rows[0].dpPer100mKPa > rows[1].dpPer100mKPa && rows[1].dpPer100mKPa > rows[2].dpPer100mKPa);
});
test('smooth pipe Re = 1e5: Colebrook reference and Blasius cross-check', function () {
  var c = ref('turbulent_smooth_Re1e5');
  var fr = H.darcyFriction(1e5, 0, 'colebrook');
  close(fr.f, c.f, 1e-9);
  close(fr.f, 0.3164 * Math.pow(1e5, -0.25), 0.02, 'Blasius within 2%');
});
test('Haaland vs reference and within 2% of Colebrook', function () {
  ['turbulent_water_D100_K0', 'turbulent_water_D80', 'turbulent_water_D150', 'turbulent_smooth_Re1e5'].forEach(function (n) {
    var c = ref(n);
    close(H.frictionHaaland(c.Re, c.relRough), c.fHaaland, 1e-12, n);
    close(c.fHaaland, c.fColebrook, 0.02, n);
  });
  var row = runRow({ frictionMethod: 'haaland' });
  close(row.f, ref('turbulent_water_D100_K0').fHaaland, 1e-12);
});
test('Colebrook solution satisfies the implicit equation', function () {
  [[4000, 0], [1e5, 1e-4], [1e7, 1e-3], [5e4, 0.05]].forEach(function (p) {
    var f = H.frictionColebrook(p[0], p[1]).f;
    var lhs = 1 / Math.sqrt(f);
    var rhs = -2 * Math.log10(p[1] / 3.7 + 2.51 / (p[0] * Math.sqrt(f)));
    close(lhs, rhs, 1e-10);
  });
});
test('transitional range flagged, conservative f, status Review', function () {
  var c = ref('transitional_water_D50');
  var row = runRow({ flowValue: '0.4', density: '1000', viscosityValue: '1', length: '50', diameters: [{ idMm: '50' }], maxVelocity: '3' });
  checkAgainstRef(row, c, 1e-9);
  assert(row.warnings.indexOf('transitional') !== -1);
  close(row.f, Math.max(64 / row.Re, c.fColebrook), 1e-9);
  assert(row.status === 'Review');
});
test('regime boundaries', function () {
  assert(H.regime(2299.999) === 'laminar');
  assert(H.regime(2300) === 'transitional');
  assert(H.regime(3999.999) === 'transitional');
  assert(H.regime(4000) === 'turbulent');
});
test('guards: zero / invalid arguments throw instead of returning NaN', function () {
  throws(function () { H.area(0); });
  throws(function () { H.reynolds(1000, 1, 0.1, 0); });
  throws(function () { H.frictionLaminar(0); });
  throws(function () { H.frictionHaaland(-1, 0); });
  throws(function () { H.frictionColebrook(1e5, -1e-4); });
  throws(function () { H.pressureDropMinor(-1, 1000, 1); });
  throws(function () { H.pressureDropMajor(0.02, 0, 0.1, 1000, 1); });
});
test('out-of-range correlation warnings', function () {
  assert(H.darcyFriction(2e8, 1e-5, 'colebrook').warnings.indexOf('re_above_correlation_range') !== -1);
  assert(H.darcyFriction(1e5, 0.06, 'colebrook').warnings.indexOf('rel_roughness_above_range') !== -1);
});

console.log('Equivalence of input forms');
test('mass flow and volumetric flow give the same result', function () {
  var a = runRow({});
  var b = runRow({ flowType: 'mass', flowUnit: 'kg/h', flowValue: String(36 * 998.2) });
  var c = runRow({ flowType: 'mass', flowUnit: 'kg/s', flowValue: String(0.01 * 998.2) });
  [b, c].forEach(function (x) {
    close(x.v, a.v, 1e-12); close(x.Re, a.Re, 1e-12); close(x.dpTotalKPa, a.dpTotalKPa, 1e-12);
  });
  close(runRow({ flowUnit: 'L/s', flowValue: '10' }).v, a.v, 1e-12);
});
test('dynamic and kinematic viscosity give the same result', function () {
  var a = runRow({});
  // ν [cSt] = μ [mPa·s] / ρ [kg/m³] × 1000
  var nuCSt = 1.002 / 998.2 * 1000;
  close(F.dynamicViscosity('kinematic', nuCSt, 998.2), 1.002e-3, 1e-12);
  var b = runRow({ viscosityMode: 'kinematic', viscosityValue: String(nuCSt) });
  close(b.Re, a.Re, 1e-12); close(b.f, a.f, 1e-12); close(b.dpTotalKPa, a.dpTotalKPa, 1e-12);
});

test('isothermal gas pressure solution is positive and internally consistent', function () {
  var out = LS.run(rawInput({
    mediumType: 'gas',
    flowType: 'volumetric',
    flowValue: '360',
    flowUnit: 'Nm3/h',
    density: '1.2',
    viscosityMode: 'dynamic',
    viscosityValue: '0.02',
    inletPressure: '500',
    temperature: '20',
    length: '100',
    roughnessMm: '0.045',
    sumK: '2',
    diameters: [{ idMm: '100' }]
  }));
  assert(out.validation.ok, JSON.stringify(out.validation.errors));
  var r = out.result.rows[0];
  assert(r.pOutletKPa > 0 && r.pOutletKPa < r.pInletKPa);
  assert(r.dpTotalKPa > 0);
  close(r.dpTotalKPa, r.dpMajorKPa + r.dpMinorKPa + r.dpKineticKPa, 1e-9);
  assert(r.rhoOutlet > 0 && r.vOutlet > r.v);
  assert(out.validation.input.normalDensity === 1.2);
});

test('gas inlet pressure and temperature are required', function () {
  var out = LS.run(rawInput({ mediumType: 'gas', inletPressure: '', temperature: '' }));
  assert(out.validation.errors.inletPressure);
  assert(out.validation.errors.temperature);
});

test('Nm3/h is converted to mass flow from normal density', function () {
  var out = LS.run(rawInput({
    mediumType: 'gas',
    flowType: 'volumetric',
    flowValue: '360',
    flowUnit: 'Nm3/h',
    density: '1.2',
    inletPressure: '500',
    temperature: '20',
    diameters: [{ idMm: '100' }]
  }));
  assert(out.validation.ok);
  close(out.validation.input.si.massFlow, 360 / 3600 * 1.2, 1e-12);
  close(out.validation.input.si.rho, 1.2 * 500 / 101.325 * 273.15 / 293.15, 1e-12);
});

test('gas mass flow uses normal density to derive operating density', function () {
  var out = LS.run(rawInput({
    mediumType: 'gas',
    flowType: 'mass',
    flowValue: '4320',
    flowUnit: 'kg/h',
    density: '1.2',
    inletPressure: '500',
    temperature: '20',
    diameters: [{ idMm: '100' }]
  }));
  assert(out.validation.ok);
  assert(out.validation.input.normalDensity === 1.2);
  close(out.validation.input.si.massFlow, 1.2, 1e-12);
  close(out.validation.input.si.rho, 1.2 * 500 / 101.325 * 273.15 / 293.15, 1e-12);
});

test('isothermal gas vs independent reference', function () {
  var c = ref('isothermal_gas_D100_K2');
  var out = LS.run(rawInput({
    mediumName: 'Air',
    mediumType: 'gas',
    flowType: 'volumetric',
    flowValue: '360',
    flowUnit: 'Nm3/h',
    density: '1.2',
    viscosityMode: 'dynamic',
    viscosityValue: '0.02',
    inletPressure: '500',
    temperature: '20',
    length: '100',
    roughnessMm: '0.045',
    sumK: '2',
    diameters: [{ idMm: '100' }]
  }));
  assert(out.validation.ok, JSON.stringify(out.validation.errors));
  var r = out.result.rows[0];
  close(r.A, c.A, 1e-12, 'A');
  close(r.v, c.vInlet, 1e-12, 'v inlet');
  close(r.Re, c.Re, 1e-9, 'Re');
  close(r.relRough, c.relRough, 1e-12, 'relative roughness');
  close(r.f, c.f, 1e-9, 'f');
  close(r.dpMajorKPa * 1000, c.dpMajor, 1e-9, 'dpMajor');
  close(r.dpMinorKPa * 1000, c.dpMinor, 1e-9, 'dpMinor');
  close(r.dpKineticKPa * 1000, c.dpKinetic, 1e-7, 'dpKinetic');
  close(r.dpTotalKPa * 1000, c.dpTotal, 1e-9, 'dpTotal');
  close(r.dpPer100mKPa * 1000, c.dpPer100m, 1e-9, 'dpPer100m');
  close(r.pInletKPa * 1000, c.pInlet, 1e-9, 'p inlet');
  close(r.pOutletKPa * 1000, c.pOutlet, 1e-9, 'p outlet');
  close(r.rhoOutlet, c.rhoOutlet, 1e-9, 'rho outlet');
  close(r.vOutlet, c.vOutlet, 1e-9, 'v outlet');
});

test('gas normal-density and temperature sensitivity', function () {
  var normal20 = runGasRow({ density: '1.2', inletPressure: '500', temperature: '20' });
  var dense = runGasRow({ density: '12', inletPressure: '500', temperature: '20' });
  var hot = runGasRow({ density: '1.2', inletPressure: '500', temperature: '80' });
  assert(dense.Re > normal20.Re);
  assert(dense.v > normal20.v);
  assert(hot.rhoOutlet < normal20.rhoOutlet);
  assert(hot.vOutlet > normal20.vOutlet);
});

test('gas inlet-pressure sensitivity', function () {
  var low = runGasRow({ inletPressure: '200', temperature: '20' });
  var high = runGasRow({ inletPressure: '1000', temperature: '20' });
  assert(high.rhoOutlet > low.rhoOutlet);
  assert(high.v < low.v);
  assert(high.dpTotalKPa < low.dpTotalKPa);
});

test('gas Nm3/h and kg/h give the same result', function () {
  var a = runGasRow({ flowType: 'volumetric', flowValue: '360', flowUnit: 'Nm3/h' });
  var b = runGasRow({ flowType: 'mass', flowValue: '432', flowUnit: 'kg/h' });
  ['A', 'v', 'Re', 'f', 'dpMajorKPa', 'dpMinorKPa', 'dpKineticKPa', 'dpTotalKPa', 'dpPer100mKPa', 'pOutletKPa', 'rhoOutlet', 'vOutlet'].forEach(function (k) {
    close(a[k], b[k], 1e-9, k);
  });
});

test('gas dynamic and kinematic viscosity give the same result', function () {
  var dynamic = runGasRow({ viscosityMode: 'dynamic', viscosityValue: '0.02' });
  var rho = dynamic ? 1.2 * 500 / 101.325 * 273.15 / 293.15 : null;
  var nuCSt = 0.02 / rho * 1000;
  var kinematic = runGasRow({ viscosityMode: 'kinematic', viscosityValue: String(nuCSt) });
  ['v', 'Re', 'f', 'dpMajorKPa', 'dpMinorKPa', 'dpKineticKPa', 'dpTotalKPa', 'dpPer100mKPa', 'pOutletKPa', 'rhoOutlet', 'vOutlet'].forEach(function (k) {
    close(dynamic[k], kinematic[k], 1e-9, k);
  });
});

test('gas temperature below absolute zero is rejected', function () {
  ['-273.15', '-274', '-300', 'abc'].forEach(function (temperature) {
    var out = LS.run(rawInput({
      mediumType: 'gas', flowValue: '360', flowUnit: 'Nm3/h',
      density: '1.2', inletPressure: '500', temperature: temperature,
      diameters: [{ idMm: '100' }]
    }));
    assert(!out.validation.ok && out.result === null);
    assert(out.validation.errors.temperature);
  });
});

test('gas unit combinations are validated', function () {
  assert(!LS.validate(rawInput({
    mediumType: 'gas', flowType: 'volumetric', flowUnit: 'Nm3/h',
    inletPressure: '500', temperature: '20'
  })).errors.flowUnit);
  assert(LS.validate(rawInput({
    mediumType: 'gas', flowType: 'volumetric', flowUnit: 'm3/h',
    inletPressure: '500', temperature: '20'
  })).errors.flowUnit);
  ['kg/s', 'kg/h', 't/h'].forEach(function (unit) {
    assert(!LS.validate(rawInput({
      mediumType: 'gas', flowType: 'mass', flowUnit: unit,
      inletPressure: '500', temperature: '20'
    })).errors.flowUnit, unit);
  });
});

test('gas pressure criterion is based on major loss, independent of minor-loss status', function () {
  var zeroK = runGasRow({ sumK: '0', maxDpPer100m: '100' });
  var largeK = runGasRow({ sumK: '100', maxDpPer100m: '100' });
  assert(largeK.dpMinorKPa > zeroK.dpMinorKPa);
  assert(zeroK.dpOk === largeK.dpOk);
  assert(zeroK.status === 'Pass' && largeK.status === 'Pass');
});

test('gas balance is internally consistent', function () {
  var r = runGasRow({ sumK: '2' });
  var rhoInlet = 1.2 * 500 / 101.325 * 273.15 / 293.15;
  var rs = (500 * 1000) / (rhoInlet * 293.15);
  close(r.dpTotalKPa, r.dpMajorKPa + r.dpMinorKPa + r.dpKineticKPa, 1e-9);
  close(r.dpTotalKPa, r.pInletKPa - r.pOutletKPa, 1e-7);
  close(r.rhoOutlet, r.pOutletKPa * 1000 / (rs * 293.15), 1e-9);
  close(r.vOutlet, r.v * r.pInletKPa / r.pOutletKPa, 1e-9);
});

test('gas pressure-solver failure is isolated to its diameter', function () {
  var out = LS.run(rawInput({
    mediumName: 'Air',
    mediumType: 'gas',
    flowType: 'volumetric',
    flowValue: '100000',
    flowUnit: 'Nm3/h',
    density: '1.2',
    viscosityMode: 'dynamic',
    viscosityValue: '0.02',
    inletPressure: '500',
    temperature: '20',
    length: '100',
    roughnessMm: '0.045',
    sumK: '2',
    diameters: [{ label: 'Too small', idMm: '10' }, { label: 'Larger', idMm: '500' }]
  }));
  assert(out.validation.ok, JSON.stringify(out.validation.errors));
  assert(out.result.rows.length === 2);
  assert(out.result.rows[0].status === 'Not calculated');
  assert(out.result.rows[0].calculationError);
  assert(out.result.rows[0].v > out.result.rows[1].v);
  assert(out.result.rows[0].dpTotalKPa === null);
  assert(out.result.rows[1].pOutletKPa > 0);
  assert(out.result.notes.some(function (note) { return note.indexOf('Too small') !== -1; }));
});

function runGasRow(over) {
  var base = {
    mediumName: 'Air', mediumType: 'gas',
    flowType: 'volumetric', flowValue: '360', flowUnit: 'Nm3/h',
    density: '1.2', viscosityMode: 'dynamic', viscosityValue: '0.02',
    length: '100', roughnessMm: '0.045', frictionMethod: 'colebrook',
    sumK: '2', maxVelocity: '', maxDpPer100m: '',
    inletPressure: '500', temperature: '20',
    diameterMode: 'list', diameters: [{ label: 'A', idMm: '100' }]
  };
  Object.keys(over || {}).forEach(function (k) { base[k] = over[k]; });
  var out = LS.run(base);
  assert(out.validation.ok, JSON.stringify(out.validation.errors));
  return out.result.rows[0];
}

test('gas pressure-solver failure keeps validation successful and exposes its reason', function () {
  var out = LS.run(rawInput({
    mediumType: 'gas',
    flowValue: '10000000',
    flowUnit: 'Nm3/h',
    density: '1.2',
    inletPressure: '500',
    temperature: '20',
    diameters: [{ idMm: '100' }]
  }));
  assert(out.validation.ok, JSON.stringify(out.validation.errors));
  assert(out.result && out.result.rows[0].status === 'Not calculated');
  assert(out.result.rows[0].calculationError);
  assert(out.result.rows[0].v > 0);
  assert(out.result.rows[0].dpTotalKPa === null);
  assert(!out.validation.errors.roughnessMm);
});

console.log('Criteria and status');
test('no criteria -> neutral comparison, no status, no helper result', function () {
  var out = LS.run(rawInput({ diameters: [{ idMm: '80' }, { idMm: '100' }] }));
  assert(!out.result.criteriaActive && out.result.smallestPass === null);
  out.result.rows.forEach(function (r) { assert(r.status === null); });
});
test('velocity criterion: Pass/Fail and smallest passing ID', function () {
  var out = LS.run(rawInput({ maxVelocity: '1.5', diameters: [{ idMm: '150' }, { idMm: '80' }, { idMm: '100' }] }));
  var s = out.result.rows.map(function (r) { return r.status; }).join();
  assert(s === 'Pass,Fail,Pass', s);
  assert(out.result.smallestPass.idMm === 100);
});
test('pressure drop criterion uses straight-pipe kPa/100 m only', function () {
  var out = LS.run(rawInput({ sumK: '50', maxDpPer100m: '20', diameters: [{ idMm: '80' }, { idMm: '100' }] }));
  var rows = out.result.rows;
  assert(rows[0].status === 'Fail' && rows[0].dpOk === false);
  assert(rows[1].status === 'Pass' && rows[1].dpOk === true, 'ΣK must not affect kPa/100 m');
});
test('notes on minor losses', function () {
  assert(/NIE są uwzględnione/.test(LS.run(rawInput({})).result.notes[0]));
  assert(/kompletność/.test(LS.run(rawInput({ sumK: '2' })).result.notes[0]));
});

console.log('Pipes and CSV');
test('pipe library entry requires full provenance; ID = OD − 2t', function () {
  throws(function () { P.pipeFromLibraryEntry({ odMm: 100, wallMm: 5 }); });
  var p = P.pipeFromLibraryEntry({ source: 's', standard: 'std', size: 'X', schedule: 'S', odMm: 100, wallMm: 5 });
  close(p.idMm, 90);
  assert(P.PIPE_LIBRARY.length === 0, 'no unverified dimensional data shipped');
});
test('roughness presets converted from Moody (1944) feet values', function () {
  var st = P.ROUGHNESS_PRESETS.filter(function (p) { return p.id === 'steel'; })[0];
  close(st.mm, 0.04572, 1e-12);
});
test('CSV: UTF-8 BOM, decimal comma, quoting, injection guard', function () {
  var rows = LS.run(rawInput({ diameters: [{ label: 'Line "A"; =1+1', idMm: '100' }] })).result.rows;
  rows[0].label = '=HYPERLINK("x")';
  var csv = R.toCSV(rows, [['Medium', 'Woda; test ąę']], 'pl');
  assert(csv.charCodeAt(0) === 0xFEFF);
  assert(csv.indexOf('"Woda; test ąę"') !== -1);
  assert(csv.indexOf('"\'=HYPERLINK(""x"")"') !== -1);
  var dataLine = csv.split('\r\n')[3];
  assert(/;100;/.test(dataLine) && /0,0078/.test(dataLine), dataLine);
  var intl = R.toCSV(rows, [], 'intl');
  assert(/,0\.0078/.test(intl));
});
test('fmt', function () {
  assert(R.fmt(1234.5678, 4) === '1235');
  assert(R.fmt(0.000012345, 3) === '1.23e-5');
  assert(R.fmt(null) === '');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
