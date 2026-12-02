/*
 * Fluid properties. MVP: user-supplied density and viscosity only.
 * No property is derived from the medium name or temperature.
 */
(function (global) {
  'use strict';
  var ET = global.ET || (global.ET = {});
  var U = ET.units;

  ET.fluid = {
    SUPPORTED_MEDIUM_TYPES: ['liquid', 'gas'],

    isSupportedMediumType: function (type) {
      return this.SUPPORTED_MEDIUM_TYPES.indexOf(type) !== -1;
    },

    /**
     * Dynamic viscosity μ [Pa·s] from user input.
     * mode 'dynamic'   : value in mPa·s           -> μ = value × 1e-3
     * mode 'kinematic' : value in cSt, ρ [kg/m³]  -> ν = value × 1e-6, μ = ρ ν
     */
    dynamicViscosity: function (mode, value, density) {
      if (mode === 'dynamic') return U.mPasToPas(value);
      if (mode === 'kinematic') return density * U.cStToM2s(value);
      throw new Error('Unknown viscosity mode: ' + mode);
    },

    /** Volumetric flow Q [m³/s] from user input (Q = ṁ / ρ for mass flow). */
    volumetricFlow: function (flowType, value, unit, density) {
      if (flowType === 'volumetric') return U.volumetricToSI(value, unit);
      if (flowType === 'mass') return U.massToSI(value, unit) / density;
      throw new Error('Unknown flow type: ' + flowType);
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = ET.fluid;
})(typeof globalThis !== 'undefined' ? globalThis : this);
