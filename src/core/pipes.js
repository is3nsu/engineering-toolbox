/*
 * Pipe dimensions and roughness reference data.
 *
 * MVP: no standard DN/NPS/schedule library is shipped. Diameters are entered
 * by the user as internal diameters ("Custom ID") or generated from a range.
 *
 * Future library entries MUST carry: source, standard, size designation,
 * series/schedule, outside diameter and wall thickness; ID is derived as
 * OD − 2·t. See PIPE_LIBRARY_SCHEMA and pipeFromLibraryEntry().
 */
(function (global) {
  'use strict';
  var ET = global.ET || (global.ET = {});

  var PIPE_LIBRARY_SCHEMA = ['source', 'standard', 'size', 'schedule', 'odMm', 'wallMm'];

  // Intentionally empty until verified dimensional data is added.
  var PIPE_LIBRARY = [];

  /*
   * Typical absolute roughness of NEW, CLEAN pipe, from:
   * L.F. Moody, "Friction factors for pipe flow", Trans. ASME 66 (1944), Fig. 2,
   * where values are given in feet; converted here to mm (1 ft = 304.8 mm).
   * Actual roughness depends on condition, ageing, corrosion and deposits —
   * the user must confirm the value. Selecting a preset only fills the
   * editable ε field.
   */
  var ROUGHNESS_PRESETS = [
    { id: 'drawn',       label: 'Drawn tubing (new)',                  ft: 0.000005 },
    { id: 'steel',       label: 'Commercial steel / wrought iron (new)', ft: 0.00015 },
    { id: 'asphalted',   label: 'Asphalted cast iron (new)',           ft: 0.0004 },
    { id: 'galvanized',  label: 'Galvanized iron (new)',               ft: 0.0005 },
    { id: 'castiron',    label: 'Cast iron (new)',                     ft: 0.00085 }
  ].map(function (p) {
    return { id: p.id, label: p.label, mm: p.ft * 304.8, source: 'Moody (1944), Trans. ASME 66, Fig. 2 — typical, new pipe' };
  });

  function pipeFromLibraryEntry(entry) {
    PIPE_LIBRARY_SCHEMA.forEach(function (k) {
      if (entry[k] === undefined || entry[k] === null || entry[k] === '') {
        throw new Error('Pipe library entry missing field: ' + k);
      }
    });
    var idMm = entry.odMm - 2 * entry.wallMm;
    if (!(idMm > 0)) throw new Error('Pipe library entry gives non-positive ID');
    return {
      label: entry.size + ' ' + entry.schedule + ' (' + entry.standard + ')',
      idMm: idMm,
      source: entry.source
    };
  }

  /**
   * Generate internal diameters [mm] from min..max with step (inclusive).
   * Returns null when the inputs are not usable.
   */
  function diameterRange(minMm, maxMm, stepMm, maxCount) {
    maxCount = maxCount || 50;
    if (!(minMm > 0) || !(maxMm >= minMm) || !(stepMm > 0)) return null;
    var out = [];
    var n = Math.floor((maxMm - minMm) / stepMm + 1e-9);
    if (n + 1 > maxCount) return null;
    for (var i = 0; i <= n; i++) {
      out.push(+(minMm + i * stepMm).toPrecision(12));
    }
    return out;
  }

  ET.pipes = {
    PIPE_LIBRARY_SCHEMA: PIPE_LIBRARY_SCHEMA,
    PIPE_LIBRARY: PIPE_LIBRARY,
    ROUGHNESS_PRESETS: ROUGHNESS_PRESETS,
    pipeFromLibraryEntry: pipeFromLibraryEntry,
    diameterRange: diameterRange
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = ET.pipes;
})(typeof globalThis !== 'undefined' ? globalThis : this);
