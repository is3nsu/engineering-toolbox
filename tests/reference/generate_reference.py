#!/usr/bin/env python3
"""
Independent reference values for the Line Sizing unit tests.

Written separately from the JavaScript implementation, using the Python
standard library only:
  * Colebrook-White solved by BISECTION directly on f (JS uses Newton on 1/sqrt(f)),
  * laminar pressure drop from Hagen-Poiseuille dp = 128 mu L Q / (pi D^4)
    (JS uses Darcy-Weisbach with f = 64/Re),
  * Haaland evaluated directly from its closed form.

Run:  python3 tests/reference/generate_reference.py > tests/reference/reference_cases.json
"""
import json
import math


def colebrook_bisection(re, rel_rough):
    def g(f):
        return 1 / math.sqrt(f) + 2 * math.log10(rel_rough / 3.7 + 2.51 / (re * math.sqrt(f)))
    lo, hi = 1e-4, 1.0          # g(lo) > 0, g(hi) < 0 in the turbulent range
    for _ in range(200):
        mid = 0.5 * (lo + hi)
        if g(mid) > 0:
            lo = mid
        else:
            hi = mid
    return 0.5 * (lo + hi)


def haaland(re, rel_rough):
    x = -1.8 * math.log10((rel_rough / 3.7) ** 1.11 + 6.9 / re)
    return 1 / x ** 2


def case(name, q_m3s, rho, mu_pas, d_m, l_m, eps_m, sum_k):
    a = math.pi * d_m ** 2 / 4
    v = q_m3s / a
    re = rho * v * d_m / mu_pas
    out = dict(name=name, inputs=dict(Q=q_m3s, rho=rho, mu=mu_pas, D=d_m, L=l_m, eps=eps_m, sumK=sum_k),
               A=a, v=v, Re=re, relRough=eps_m / d_m)
    if re < 2300:
        out["regime"] = "laminar"
        out["dpMajor"] = 128 * mu_pas * l_m * q_m3s / (math.pi * d_m ** 4)  # Hagen-Poiseuille
        out["f"] = out["dpMajor"] / ((l_m / d_m) * rho * v ** 2 / 2)
    else:
        out["regime"] = "turbulent" if re >= 4000 else "transitional"
        f_cw = colebrook_bisection(re, eps_m / d_m)
        f_h = haaland(re, eps_m / d_m)
        out["fColebrook"] = f_cw
        out["fHaaland"] = f_h
        if out["regime"] == "transitional":
            out["fLaminar"] = 64 / re
            out["f"] = max(64 / re, f_cw)       # conservative rule documented in docs/METHOD.md
        else:
            out["f"] = f_cw
        out["dpMajor"] = out["f"] * (l_m / d_m) * rho * v ** 2 / 2
    out["dpMinor"] = sum_k * rho * v ** 2 / 2
    out["dpTotal"] = out["dpMajor"] + out["dpMinor"]
    out["dpPer100m"] = out["dpMajor"] / l_m * 100
    return out


CASES = [
    # Synthetic, non-confidential example data.
    case("laminar_oil_DN50", 2 / 3600, 870.0, 0.100, 0.050, 100.0, 0.045e-3, 0.0),
    case("turbulent_water_D100_K0", 0.01, 998.2, 1.002e-3, 0.100, 100.0, 0.045e-3, 0.0),
    case("turbulent_water_D100_K5", 0.01, 998.2, 1.002e-3, 0.100, 100.0, 0.045e-3, 5.0),
    case("turbulent_water_D80", 0.01, 998.2, 1.002e-3, 0.080, 100.0, 0.045e-3, 0.0),
    case("turbulent_water_D150", 0.01, 998.2, 1.002e-3, 0.150, 100.0, 0.045e-3, 0.0),
    case("turbulent_smooth_Re1e5", 1e5 * 1e-3 / 1000 * math.pi * 0.05 / 4, 1000.0, 1e-3, 0.050, 10.0, 0.0, 0.0),
    case("transitional_water_D50", 0.4 / 3600, 1000.0, 1e-3, 0.050, 50.0, 0.045e-3, 0.0),
]

if __name__ == "__main__":
    print(json.dumps({"generator": "tests/reference/generate_reference.py", "cases": CASES}, indent=2))
