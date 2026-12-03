/*
 * Reporting helpers: number formatting and CSV export. No DOM access.
 */
(function (global) {
  'use strict';
  var ET = global.ET || (global.ET = {});

  var CSV_FORMATS = {
    // Semicolon separator + decimal comma: opens directly in Excel with Polish locale.
    'pl': { delimiter: ';', decimal: ',', label: 'Separator ";" / przecinek dziesiętny' },
    'intl': { delimiter: ',', decimal: '.', label: 'Separator "," / kropka dziesiętna' }
  };

  var REGIME_LABEL = { laminar: 'Laminar', transitional: 'Transitional', turbulent: 'Turbulent' };

  /** Significant-digit formatting for display; returns '' for null. */
  function fmt(x, sig) {
    if (x === null || x === undefined || !isFinite(x)) return '';
    sig = sig || 4;
    var ax = Math.abs(x);
    if (ax !== 0 && (ax >= 1e7 || ax < 1e-4)) return x.toExponential(sig - 1);
    return Number(x.toPrecision(sig)).toString();
  }

  function csvCell(value, fmtOpts) {
    var s;
    if (value === null || value === undefined) s = '';
    else if (typeof value === 'number') {
      s = isFinite(value) ? Number(value.toPrecision(8)).toString() : '';
      if (fmtOpts.decimal !== '.') s = s.replace('.', fmtOpts.decimal);
      if (s.indexOf(fmtOpts.delimiter) !== -1) s = '"' + s + '"';
      return s;
    } else {
      s = String(value);
      // Guard against spreadsheet formula injection from free-text fields.
      if (s.length > 1 && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    }
    // RFC 4180 quoting
    if (s.indexOf(fmtOpts.delimiter) !== -1 || s.indexOf(',') !== -1 || s.indexOf(';') !== -1 || /["\r\n]/.test(s)) {
      s = '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  var CSV_COLUMNS = [
    ['label', 'Pipe / label'],
    ['idMm', 'ID [mm]'],
    ['A', 'Area A [m2]'],
    ['v', 'Velocity v [m/s]'],
    ['Re', 'Reynolds Re [-]'],
    ['regime', 'Regime'],
    ['relRough', 'Relative roughness eps/D [-]'],
    ['f', 'Darcy friction factor f [-]'],
    ['dpPer100mKPa', 'dp straight pipe [kPa/100 m]'],
    ['dpMajorKPa', 'dp straight pipe [kPa]'],
    ['dpMinorKPa', 'dp minor losses [kPa]'],
    ['dpTotalKPa', 'dp total [kPa]'],
    ['pOutletKPa', 'Outlet pressure [kPa(a)]'],
    ['rhoOutlet', 'Outlet density [kg/m3]'],
    ['vOutlet', 'Outlet velocity [m/s]'],
    ['status', 'Status'],
    ['calculationError', 'Calculation note'],
    ['warnings', 'Warnings']
  ];

  /**
   * Build a CSV string (UTF-8, with BOM so spreadsheets detect the encoding).
   * meta: array of [key, value] lines written above the table.
   */
  function toCSV(rows, meta, formatKey) {
    var fo = CSV_FORMATS[formatKey] || CSV_FORMATS.pl;
    var lines = [];
    (meta || []).forEach(function (m) {
      lines.push(m.map(function (x) { return csvCell(x, fo); }).join(fo.delimiter));
    });
    if (meta && meta.length) lines.push('');
    lines.push(CSV_COLUMNS.map(function (c) { return csvCell(c[1], fo); }).join(fo.delimiter));
    rows.forEach(function (r) {
      lines.push(CSV_COLUMNS.map(function (c) {
        var v = r[c[0]];
        if (c[0] === 'regime') v = REGIME_LABEL[v] || v;
        if (c[0] === 'warnings') v = (v || []).join(' | ');
        if (c[0] === 'status' && v === null) v = '-';
        return csvCell(v, fo);
      }).join(fo.delimiter));
    });
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

  ET.report = {
    CSV_FORMATS: CSV_FORMATS,
    CSV_COLUMNS: CSV_COLUMNS,
    REGIME_LABEL: REGIME_LABEL,
    fmt: fmt,
    csvCell: csvCell,
    toCSV: toCSV
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = ET.report;
})(typeof globalThis !== 'undefined' ? globalThis : this);
