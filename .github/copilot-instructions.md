# Engineering Toolbox

## Repository purpose

This is a dependency-free, offline browser application for preliminary engineering calculations. The MVP is Line Sizing for steady, incompressible, Newtonian, single-phase liquids and preliminary isothermal ideal-gas pipe flow. It opens directly from `index.html` through `file://` and makes no network requests or persistent browser storage.

## Build and test commands

There is no build, bundler, or install step.

- Run the application: open `index.html` directly in a browser.
- Run the complete test suite: `npm test` or `node tests/run-tests.js`
- Regenerate independent reference values: `npm run reference`

The test suite has no built-in name/filter option. `tests/run-tests.js` always runs every test. For a focused ad hoc check, load the required core modules and call their public `ET` API from Node; the test runner itself uses this pattern:

```text
node -e "require('./src/core/units.js'); require('./src/core/fluid.js'); require('./src/core/hydraulics.js'); console.log(globalThis.ET.hydraulics.regime(2500))"
```

The reference generator requires Python 3 and uses only the standard library. On Windows, use `python tests/reference/generate_reference.py > tests/reference/reference_cases.json` if `python3` is unavailable.

## High-level architecture

- `index.html` is the static application shell and loads scripts in dependency order.
- `src/core/*.js` contains the DOM-free calculation and reporting logic. Core files are ordinary scripts that attach APIs to `globalThis.ET`, but also export through `module.exports` when loaded by Node.
- `src/ui/app.js` reads form state, calls `ET.lineSizing.run(...)`, renders results/details/CSV/print output, and tracks whether displayed results are stale.
- `src/ui/method.js` provides the shared method, assumptions, and limitations text used by the screen and printable report.
- `src/ui/styles.css` contains both screen and print styles.
- `docs/METHOD.md` is the engineering method specification. `docs/MANUAL_TESTS.md` contains browser/manual acceptance cases.
- `tests/run-tests.js` is dependency-free Node coverage. `tests/reference/reference_cases.json` contains values generated independently by `tests/reference/generate_reference.py`.

Scripts must keep the load order in `index.html`: version, units, validation, fluid, pipes, hydraulics, lineSizing, report, method, app. The core modules depend on earlier `ET` namespaces, and their browser and Node entry points must remain compatible.

## Calculation conventions

- Internal calculations use SI units. Display conversion happens at the UI/report boundary.
- Internal diameter is the only diameter basis. Do not treat DN/NPS, outside diameter, wall thickness, or schedule as implemented pipe sizing.
- `ET.pipes.PIPE_LIBRARY` is intentionally empty. Future library entries require `source`, `standard`, `size`, `schedule`, `odMm`, and `wallMm`; internal diameter is `OD - 2 * wall`.
- Supported media are one-phase liquid and isothermal ideal gas (`Z = 1`). Gas inputs use normal density in `kg/Nm³` at 0 °C and 101.325 kPa; convert it to inlet-condition density using inlet pressure and temperature. Gas calculations require inlet pressure, temperature, normal density, and viscosity; unsupported media must follow the existing validation/unsupported-result path.
- Darcy friction factors are used throughout; do not replace or label them as Fanning factors.
- For `2300 <= Re < 4000`, calculate both laminar and turbulent friction factors and conservatively use the larger value. Mark the result for review.
- Pressure-drop criteria use major loss on the straight pipe in kPa/100 m only; `Sigma K` is excluded from that criterion.
- Preserve the `Pass` / `Fail` / `Review` / neutral-status behavior and `smallestPass` auxiliary result.
- The application is advisory. Engineering assumptions, warnings, and limitations in `docs/METHOD.md` and `src/ui/method.js` must remain consistent when formulas or behavior change.

## Code conventions

- Core modules must not access the DOM. Browser interaction belongs in `src/ui/app.js`.
- Raw UI values are strings. Validation and parsing belong in `ET.validation` and `ET.lineSizing.validate`; accept both `1.5` and `1,5`, but reject thousands separators, ambiguous decimals, and non-finite numbers.
- Validation should return field-keyed errors rather than throwing for ordinary bad user input. `ET.lineSizing.run(raw)` is the UI-facing validation-plus-calculation entry point.
- Export and reporting code must preserve UTF-8 CSV with BOM, Polish and international CSV formats, spreadsheet formula-injection protection, and explicit metadata/disclaimer text.
- Keep CSP-compatible static code: no network calls, CDN imports, inline scripts, external fonts, analytics, or persistent storage.
- UI text is primarily Polish; preserve existing Polish labels and engineering terminology when editing the MVP.
- For a new module, add pure logic under `src/core/<module>.js`, add a version entry under `ET.version.modules`, update script loading and UI navigation, and add Node tests.

## Test conventions

- Add tests to `tests/run-tests.js` using the existing `test(name, fn)`, `assert`, `close`, and `throws` helpers.
- Cover independent reference behavior in the appropriate reference JSON case and keep it generated from `tests/reference/generate_reference.py`, rather than deriving expected values from the JavaScript implementation.
- Run manual acceptance cases from `docs/MANUAL_TESTS.md` after UI/report/CSV/CSP changes. The worktree has no browser automation setup.
