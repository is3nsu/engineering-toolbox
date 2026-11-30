/*
 * Input parsing and validation. Pure functions, no DOM access.
 * Errors are returned per field so the UI can show them next to the inputs.
 */
(function (global) {
  'use strict';
  var ET = global.ET || (global.ET = {});

  var NUMBER_RE = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;

  /**
   * Parse a user-entered number. Accepts a dot or a single comma as decimal
   * separator ("1.5" or "1,5"). Thousands separators and inner spaces are rejected.
   * Returns { empty: true } | { value: Number } | { invalid: true }.
   */
  function parseNumber(raw) {
    if (typeof raw === 'number') {
      return isFinite(raw) ? { value: raw } : { invalid: true };
    }
    if (raw === undefined || raw === null) return { empty: true };
    var s = String(raw).trim();
    if (s === '') return { empty: true };
    if (/\s/.test(s)) return { invalid: true };
    if (s.indexOf(',') !== -1) {
      if (s.indexOf('.') !== -1 || s.split(',').length > 2) return { invalid: true };
      s = s.replace(',', '.');
    }
    if (!NUMBER_RE.test(s)) return { invalid: true };
    var v = Number(s);
    return isFinite(v) ? { value: v } : { invalid: true };
  }

  var MSG = {
    required: 'Pole wymagane.',
    nan: 'Wpisz poprawną liczbę.',
    positive: 'Wartość musi być większa od zera.',
    nonNegative: 'Wartość nie może być ujemna.'
  };

  /**
   * kind: 'positive' | 'nonNegative' | 'any'
   * required: when false, an empty field yields value null without error.
   */
  function checkNumber(errors, field, raw, kind, required) {
    var p = parseNumber(raw);
    if (p.empty) {
      if (required) errors[field] = MSG.required;
      return null;
    }
    if (p.invalid) { errors[field] = MSG.nan; return null; }
    if (kind === 'positive' && !(p.value > 0)) { errors[field] = MSG.positive; return null; }
    if (kind === 'nonNegative' && !(p.value >= 0)) { errors[field] = MSG.nonNegative; return null; }
    return p.value;
  }

  ET.validation = {
    MSG: MSG,
    parseNumber: parseNumber,
    checkNumber: checkNumber
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = ET.validation;
})(typeof globalThis !== 'undefined' ? globalThis : this);
