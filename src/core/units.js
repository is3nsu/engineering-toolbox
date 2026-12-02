/*
 * Unit conversions to the internal SI system.
 * All factors are exact definitions (no rounding).
 */
(function (global) {
  'use strict';
  var ET = global.ET || (global.ET = {});

  // Volumetric flow -> m³/s
  var VOLUMETRIC_FLOW = {
    'm3/h':  { label: 'm³/h',  toSI: 1 / 3600 },
    'm3/s':  { label: 'm³/s',  toSI: 1 },
    'L/s':   { label: 'L/s',   toSI: 1e-3 },
    'L/min': { label: 'L/min', toSI: 1e-3 / 60 },
    'Nm3/h': { label: 'Nm³/h', toSI: 1 / 3600, normal: true }
  };

  // Mass flow -> kg/s
  var MASS_FLOW = {
    'kg/h': { label: 'kg/h', toSI: 1 / 3600 },
    'kg/s': { label: 'kg/s', toSI: 1 },
    't/h':  { label: 't/h',  toSI: 1000 / 3600 }
  };

  function factor(table, unit) {
    if (!Object.prototype.hasOwnProperty.call(table, unit)) {
      throw new Error('Unknown unit: ' + unit);
    }
    return table[unit].toSI;
  }

  ET.units = {
    VOLUMETRIC_FLOW: VOLUMETRIC_FLOW,
    MASS_FLOW: MASS_FLOW,

    volumetricToSI: function (value, unit) { return value * factor(VOLUMETRIC_FLOW, unit); },
    massToSI: function (value, unit) { return value * factor(MASS_FLOW, unit); },

    /** Dynamic viscosity: mPa·s (= cP) -> Pa·s */
    mPasToPas: function (v) { return v * 1e-3; },
    /** Kinematic viscosity: cSt (= mm²/s) -> m²/s */
    cStToM2s: function (v) { return v * 1e-6; },

    mmToM: function (v) { return v * 1e-3; },
    mToMm: function (v) { return v * 1e3; },
    paToKPa: function (v) { return v * 1e-3; },

    isVolumetricUnit: function (u) { return Object.prototype.hasOwnProperty.call(VOLUMETRIC_FLOW, u); },
    isMassUnit: function (u) { return Object.prototype.hasOwnProperty.call(MASS_FLOW, u); },
    isNormalVolumetricUnit: function (u) { return u === 'Nm3/h'; },
    normalVolumetricToSI: function (value) { return value / 3600; }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = ET.units;
})(typeof globalThis !== 'undefined' ? globalThis : this);
