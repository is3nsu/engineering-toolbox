/*
 * Liquid and preliminary isothermal ideal-gas pipe hydraulics, SI units throughout.
 *
 *   A  = π D² / 4                         [m²]
 *   v  = Q / A                            [m/s]
 *   Re = ρ v D / μ                        [-]
 *   f  : Darcy friction factor            [-]  (NOT Fanning; f_Darcy = 4 f_Fanning)
 *   Δp_major = f (L/D) ρ v² / 2           [Pa]
 *   Δp_minor = ΣK ρ v² / 2                [Pa]
 */
(function (global) {
  'use strict';
  var ET = global.ET || (global.ET = {});

  var RE_LAMINAR_MAX = 2300;     // Re < 2300  -> laminar
  var RE_TURBULENT_MIN = 4000;   // Re >= 4000 -> turbulent; between: transitional

  // Validity range of Colebrook-White / Haaland as represented by the Moody chart.
  var RE_CORRELATION_MAX = 1e8;
  var REL_ROUGHNESS_MAX = 0.05;

  function assertPositive(name, x) {
    if (typeof x !== 'number' || !isFinite(x) || x <= 0) {
      throw new RangeError(name + ' must be a positive finite number');
    }
  }
  function assertNonNegative(name, x) {
    if (typeof x !== 'number' || !isFinite(x) || x < 0) {
      throw new RangeError(name + ' must be a non-negative finite number');
    }
  }

  function area(D) { assertPositive('D', D); return Math.PI * D * D / 4; }

  function velocity(Q, D) { assertPositive('Q', Q); return Q / area(D); }

  function reynolds(rho, v, D, mu) {
    assertPositive('rho', rho); assertPositive('v', v);
    assertPositive('D', D); assertPositive('mu', mu);
    return rho * v * D / mu;
  }

  function regime(Re) {
    if (Re < RE_LAMINAR_MAX) return 'laminar';
    if (Re < RE_TURBULENT_MIN) return 'transitional';
    return 'turbulent';
  }

  function frictionLaminar(Re) { assertPositive('Re', Re); return 64 / Re; }

  /**
   * Haaland (1983) explicit approximation:
   *   1/√f = −1.8 log10[ (ε/(3.7 D))^1.11 + 6.9/Re ]
   * relRough = ε/D.
   */
  function frictionHaaland(Re, relRough) {
    assertPositive('Re', Re); assertNonNegative('ε/D', relRough);
    var arg = Math.pow(relRough / 3.7, 1.11) + 6.9 / Re;
    if (!(arg > 0) || arg >= 1) {
      // arg >= 1 would give 1/√f <= 0 — outside any physical range.
      throw new RangeError('Haaland: invalid logarithm argument');
    }
    var invSqrt = -1.8 * Math.log10(arg);
    return 1 / (invSqrt * invSqrt);
  }

  /**
   * Colebrook-White, solved iteratively for x = 1/√f:
   *   x = −2 log10( (ε/D)/3.7 + 2.51 x / Re )
   * Newton iteration on g(x) = x + 2 log10(a + b x), a = (ε/D)/3.7, b = 2.51/Re,
   * started from the Haaland value. Converges in a few iterations.
   */
  function frictionColebrook(Re, relRough, opts) {
    assertPositive('Re', Re); assertNonNegative('ε/D', relRough);
    opts = opts || {};
    var tol = opts.tol || 1e-12;
    var maxIter = opts.maxIter || 100;
    var a = relRough / 3.7;
    var b = 2.51 / Re;
    var x = 1 / Math.sqrt(frictionHaaland(Re, relRough));
    var LN10 = Math.LN10;
    for (var i = 0; i < maxIter; i++) {
      var s = a + b * x;
      if (!(s > 0)) throw new RangeError('Colebrook: invalid logarithm argument');
      var g = x + 2 * Math.log10(s);
      var dg = 1 + 2 * b / (s * LN10);
      var xNew = x - g / dg;
      if (!(xNew > 0) || !isFinite(xNew)) throw new RangeError('Colebrook: iteration diverged');
      if (Math.abs(xNew - x) <= tol * xNew) {
        return { f: 1 / (xNew * xNew), iterations: i + 1 };
      }
      x = xNew;
    }
    throw new RangeError('Colebrook: no convergence');
  }

  function turbulentFriction(method, Re, relRough) {
    if (method === 'haaland') return frictionHaaland(Re, relRough);
    if (method === 'colebrook') return frictionColebrook(Re, relRough).f;
    throw new Error('Unknown friction method: ' + method);
  }

  /**
   * Darcy friction factor with regime handling.
   * - laminar      : f = 64/Re
   * - turbulent    : selected correlation (Colebrook-White or Haaland)
   * - transitional : flow regime is indeterminate. Both laminar and turbulent
   *                  values are computed and the HIGHER one is used
   *                  (conservative for pressure drop). Result is flagged.
   */
  function darcyFriction(Re, relRough, method) {
    var reg = regime(Re);
    var warnings = [];
    var fLam = null, fTurb = null, f, basis;

    if (reg === 'laminar') {
      fLam = frictionLaminar(Re);
      f = fLam; basis = 'laminar';
    } else {
      fTurb = turbulentFriction(method, Re, relRough);
      if (reg === 'transitional') {
        fLam = frictionLaminar(Re);
        f = Math.max(fLam, fTurb);
        basis = f === fLam ? 'transitional-laminar' : 'transitional-turbulent';
        warnings.push('transitional');
      } else {
        f = fTurb; basis = 'turbulent';
      }
      if (Re > RE_CORRELATION_MAX) warnings.push('re_above_correlation_range');
    }
    if (relRough > REL_ROUGHNESS_MAX && reg !== 'laminar') warnings.push('rel_roughness_above_range');

    return { f: f, regime: reg, basis: basis, fLaminar: fLam, fTurbulent: fTurb, warnings: warnings };
  }

  function dynamicPressure(rho, v) { return rho * v * v / 2; }

  function pressureDropMajor(f, L, D, rho, v) {
    assertPositive('L', L); assertPositive('D', D);
    return f * (L / D) * dynamicPressure(rho, v);
  }

  function pressureDropMinor(sumK, rho, v) {
    assertNonNegative('ΣK', sumK);
    return sumK * dynamicPressure(rho, v);
  }

  function gasPressureFailure(code, message, details) {
    var error = new RangeError(message);
    error.gasPressureFailure = true;
    error.code = code;
    error.details = details;
    return error;
  }

  /**
   * Full calculation for one internal diameter.
   * input: { Q [m³/s], rho [kg/m³], mu [Pa·s], L [m], eps [m], sumK [-], D [m], method }
   */
  function calculateSegment(input) {
    var D = input.D;
    var A = area(D);
    var v = input.Q / A;
    var Re = reynolds(input.rho, v, D, input.mu);
    var relRough = input.eps / D;
    var fr = darcyFriction(Re, relRough, input.method);
    var q = dynamicPressure(input.rho, v);
    var dpMajor = pressureDropMajor(fr.f, input.L, D, input.rho, v);
    var dpMinor = pressureDropMinor(input.sumK, input.rho, v);
    return {
      D: D,
      A: A,
      v: v,
      Re: Re,
      regime: fr.regime,
      relRough: relRough,
      f: fr.f,
      fBasis: fr.basis,
      fLaminar: fr.fLaminar,
      fTurbulent: fr.fTurbulent,
      dynamicPressure: q,
      dpMajor: dpMajor,                       // Pa
      dpMinor: dpMinor,                       // Pa
      dpTotal: dpMajor + dpMinor,             // Pa
      dpPer100m: dpMajor / input.L * 100,     // Pa per 100 m, straight pipe only
      warnings: fr.warnings
    };
  }

  /**
   * Preliminary isothermal ideal-gas segment at inlet conditions.
   * Uses mass flux G [kg/m²/s] and solves P1²-P2² from:
   * P1²-P2² = G² Rs T [f L/D + ΣK + 2 ln(P1/P2)].
   * Z = 1 and temperature are assumed constant.
   */
  function calculateGasSegment(input) {
    var D = input.D;
    var A = area(D);
    var mdot = input.massFlow;
    var G = mdot / A;
    var vInlet = G / input.rhoInlet;
    var Re = reynolds(input.rhoInlet, vInlet, D, input.mu);
    var relRough = input.eps / D;
    var fr = darcyFriction(Re, relRough, input.method);
    var p1 = input.pInlet;
    var T = input.temperatureK;
    var Rs = input.rs;

    var lower = 0;
    var upper = p1;
    var p2 = p1;
    var constant = G * G * Rs * T;
    var frictionTerm = fr.f * input.L / D;
    var minorTerm = input.sumK;
    var residual = 0;
    var failureDetails = {
      A: A,
      v: vInlet,
      Re: Re,
      regime: fr.regime,
      relRough: relRough,
      f: fr.f,
      fBasis: fr.basis,
      fLaminar: fr.fLaminar,
      fTurbulent: fr.fTurbulent,
      dynamicPressure: dynamicPressure(input.rhoInlet, vInlet),
      warnings: fr.warnings.slice()
    };

    for (var i = 0; i < 120; i++) {
      p2 = (lower + upper) / 2;
      residual = p1 * p1 - p2 * p2 -
        constant * (frictionTerm + minorTerm + 2 * Math.log(p1 / p2));
      if (residual > 0) lower = p2;
      else upper = p2;
      if (Math.abs(residual) / (p1 * p1) < 1e-10) break;
    }
    p2 = (lower + upper) / 2;
    residual = p1 * p1 - p2 * p2 -
      constant * (frictionTerm + minorTerm + 2 * Math.log(p1 / p2));
    if (!(p2 > 0 && p2 < p1) || !isFinite(residual)) {
      throw gasPressureFailure('GAS_PRESSURE_NO_SOLUTION', 'gas pressure solution did not converge', failureDetails);
    }

    var pressureDrop = p1 - p2;
    var paPerSquarePa = 1 / (p1 + p2);
    var dpMajor = constant * frictionTerm * paPerSquarePa;
    var dpMinor = constant * minorTerm * paPerSquarePa;
    var dpKinetic = constant * 2 * Math.log(p1 / p2) * paPerSquarePa;
    var dpTotal = dpMajor + dpMinor + dpKinetic;

    if (Math.abs(dpTotal - pressureDrop) / pressureDrop > 1e-6) {
      throw gasPressureFailure('GAS_PRESSURE_INCONSISTENT', 'gas pressure solution is inconsistent', failureDetails);
    }

    return {
      D: D,
      A: A,
      v: vInlet,
      vInlet: vInlet,
      Re: Re,
      regime: fr.regime,
      relRough: relRough,
      f: fr.f,
      fBasis: fr.basis,
      fLaminar: fr.fLaminar,
      fTurbulent: fr.fTurbulent,
      dynamicPressure: input.rhoInlet * vInlet * vInlet / 2,
      dpMajor: dpMajor,
      dpMinor: dpMinor,
      dpKinetic: dpKinetic,
      dpTotal: dpTotal,
      dpPer100m: dpMajor / input.L * 100,
      pInlet: p1,
      pOutlet: p2,
      rhoOutlet: p2 / (Rs * T),
      vOutlet: G / (p2 / (Rs * T)),
      warnings: fr.warnings
    };
  }

  ET.hydraulics = {
    RE_LAMINAR_MAX: RE_LAMINAR_MAX,
    RE_TURBULENT_MIN: RE_TURBULENT_MIN,
    RE_CORRELATION_MAX: RE_CORRELATION_MAX,
    REL_ROUGHNESS_MAX: REL_ROUGHNESS_MAX,
    area: area,
    velocity: velocity,
    reynolds: reynolds,
    regime: regime,
    frictionLaminar: frictionLaminar,
    frictionHaaland: frictionHaaland,
    frictionColebrook: frictionColebrook,
    darcyFriction: darcyFriction,
    dynamicPressure: dynamicPressure,
    pressureDropMajor: pressureDropMajor,
    pressureDropMinor: pressureDropMinor,
    calculateSegment: calculateSegment,
    calculateGasSegment: calculateGasSegment
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = ET.hydraulics;
})(typeof globalThis !== 'undefined' ? globalThis : this);
