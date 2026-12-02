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


def gas_case(name, normal_flow_m3s, normal_density, mu_pas, d_m, l_m,
             eps_m, sum_k, inlet_pressure_pa, temperature_c):
    a = math.pi * d_m ** 2 / 4
    temperature_k = temperature_c + 273.15
    rho_inlet = normal_density * (inlet_pressure_pa / 101325.0) * (273.15 / temperature_k)
    rs = inlet_pressure_pa / (rho_inlet * temperature_k)
    mass_flow = normal_flow_m3s * normal_density
    g = mass_flow / a
    v_inlet = g / rho_inlet
    re = rho_inlet * v_inlet * d_m / mu_pas
    rel_rough = eps_m / d_m
    f_cw = colebrook_bisection(re, rel_rough)

    lower = 0.0
    upper = inlet_pressure_pa
    constant = g * g * rs * temperature_k
    friction_term = f_cw * l_m / d_m
    for _ in range(200):
        p2 = 0.5 * (lower + upper)
        residual = inlet_pressure_pa ** 2 - p2 ** 2 - constant * (
            friction_term + sum_k + 2 * math.log(inlet_pressure_pa / p2)
        )
        if residual > 0:
            lower = p2
        else:
            upper = p2
    p2 = 0.5 * (lower + upper)

    pa_per_square_pa = 1 / (inlet_pressure_pa + p2)
    dp_major = constant * friction_term * pa_per_square_pa
    dp_minor = constant * sum_k * pa_per_square_pa
    dp_kinetic = constant * 2 * math.log(inlet_pressure_pa / p2) * pa_per_square_pa
    dp_total = dp_major + dp_minor + dp_kinetic
    rho_outlet = p2 / (rs * temperature_k)

    return dict(
        name=name,
        inputs=dict(
            normalFlow=normal_flow_m3s,
            normalDensity=normal_density,
            mu=mu_pas,
            D=d_m,
            L=l_m,
            eps=eps_m,
            sumK=sum_k,
            pInlet=inlet_pressure_pa,
            temperatureC=temperature_c,
        ),
        A=a,
        rhoInlet=rho_inlet,
        massFlow=mass_flow,
        vInlet=v_inlet,
        Re=re,
        relRough=rel_rough,
        regime="laminar" if re < 2300 else ("transitional" if re < 4000 else "turbulent"),
        f=f_cw,
        dpMajor=dp_major,
        dpMinor=dp_minor,
        dpKinetic=dp_kinetic,
        dpTotal=dp_total,
        dpPer100m=dp_major / l_m * 100,
        pInlet=inlet_pressure_pa,
        pOutlet=p2,
        rhoOutlet=rho_outlet,
        vOutlet=g / rho_outlet,
    )


CASES = [
    # Synthetic, non-confidential example data.
    case("laminar_oil_DN50", 2 / 3600, 870.0, 0.100, 0.050, 100.0, 0.045e-3, 0.0),
    case("turbulent_water_D100_K0", 0.01, 998.2, 1.002e-3, 0.100, 100.0, 0.045e-3, 0.0),
    case("turbulent_water_D100_K5", 0.01, 998.2, 1.002e-3, 0.100, 100.0, 0.045e-3, 5.0),
    case("turbulent_water_D80", 0.01, 998.2, 1.002e-3, 0.080, 100.0, 0.045e-3, 0.0),
    case("turbulent_water_D150", 0.01, 998.2, 1.002e-3, 0.150, 100.0, 0.045e-3, 0.0),
    case("turbulent_smooth_Re1e5", 1e5 * 1e-3 / 1000 * math.pi * 0.05 / 4, 1000.0, 1e-3, 0.050, 10.0, 0.0, 0.0),
    case("transitional_water_D50", 0.4 / 3600, 1000.0, 1e-3, 0.050, 50.0, 0.045e-3, 0.0),
    gas_case("isothermal_gas_D100_K2", 360 / 3600, 1.2, 0.02e-3,
             0.100, 100.0, 0.045e-3, 2.0, 500e3, 20.0),
]

if __name__ == "__main__":
    print(json.dumps({"generator": "tests/reference/generate_reference.py", "cases": CASES}, indent=2))
