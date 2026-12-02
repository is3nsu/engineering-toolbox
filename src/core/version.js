/* Engineering Toolbox — version information. */
(function (global) {
  'use strict';
  var ET = global.ET || (global.ET = {});

  ET.version = {
    app: '0.2.0',
    modules: {
      lineSizing: { name: 'Line Sizing — liquid / isothermal gas', version: '0.2.0' }
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = ET.version;
})(typeof globalThis !== 'undefined' ? globalThis : this);
