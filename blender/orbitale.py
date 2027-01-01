#!/usr/bin/env python3
"""Hydrogen-like orbitals of carbon: functions, 90 % surfaces, control values.

Runs with the system Python (numpy, scipy, scikit-image):

    python3 orbitale.py --test          # only check the control values
    python3 orbitale.py --out WORKDIR   # check, then write WORKDIR/netze.npz

The analytic functions below need numpy only, so atom.py can import this module
inside Blender and project reduced meshes back onto the exact surface.

Units: lengths in angstrom at every interface, wave functions in a0^(-3/2).
"""
import argparse
import sys
from pathlib import Path

import numpy as np

A0 = 0.529177210903  # bohr radius in angstrom

# Effective nuclear charges of carbon (Clementi & Raimondi 1963).
Z_1S, Z_2S, Z_2P = 5.673, 3.217, 3.136

# Benzene geometry in angstrom.
CC, CH = 1.39, 1.09
# Share of the pi density inside the drawn benzene rings. At 90 % the six
# contributions almost close the hole in the middle, at 50 % the ring is strongly
# pinched between the atoms. The 65 % contour of the same density is a clear,
# continuous ring that leaves the hexagon of the skeleton readable.
PI_SHARE = 0.65


# --- wave functions ---------------------------------------------------------

def psi_1s(r):
    x = np.asarray(r) / A0
    return Z_1S**1.5 / np.sqrt(np.pi) * np.exp(-Z_1S * x)


def psi_2s(r):
    """Overall sign chosen so that the outer part is positive.

    The global sign of a wave function is arbitrary. What matters is the change
    of sign at the node.
    """
    x = np.asarray(r) / A0
    return Z_2S**1.5 / (4 * np.sqrt(2 * np.pi)) * (Z_2S * x - 2) * np.exp(-Z_2S * x / 2)


def psi_2p(pos, axis=2):
    pos = np.asarray(pos)
    r = np.linalg.norm(pos, axis=-1) / A0
    return Z_2P**2.5 / (4 * np.sqrt(2 * np.pi)) * pos[..., axis] / A0 * np.exp(-Z_2P * r / 2)


def carbon_positions():
    a = np.arange(6) * np.pi / 3
    return np.stack([CC * np.cos(a), CC * np.sin(a), 0 * a], axis=1)


def _overlap_2p(d):
    """Overlap of two parallel 2p orbitals at distance d (Slater exponent Z/2)."""
    p = Z_2P / 2 * d / A0
    return np.exp(-p) * (1 + p + 2 * p**2 / 5 + p**3 / 15)


def pi_amplitude(pos):
    """Square root of the pi density of benzene (six electrons), normalised to 1.

    The three occupied Hueckel orbitals a2u and e1g are built from the same 2p
    functions as the atom, including overlap in the normalisation.
    """
    pos = np.asarray(pos)
    p = np.stack([psi_2p(pos - c) for c in carbon_positions()], axis=-1)
    k = np.arange(6) * np.pi / 3
    coeff = np.stack([np.ones(6), np.cos(k), np.sin(k)])
    c = carbon_positions()
    s = _overlap_2p(np.linalg.norm(c[:, None] - c[None], axis=-1))
    rho = 0
    for row in coeff:
        rho = rho + (p @ row) ** 2 / (row @ s @ row) / 3
    return np.sqrt(rho)


# --- exact surface tools (used after smoothing and triangle reduction) -------

def gradient(f, pos, h=1e-4):
    g = np.empty_like(pos)
    for i in range(3):
        d = np.zeros(3)
        d[i] = h
        g[:, i] = (f(pos + d) - f(pos - d)) / (2 * h)
    return g


def project(f, iso, pos, steps=6, limit=0.04):
    """Newton steps along the gradient onto the surface f = iso."""
    for _ in range(steps):
        g = gradient(f, pos)
        step = ((iso - f(pos)) / np.maximum((g * g).sum(1), 1e-12))[:, None] * g
        n = np.linalg.norm(step, axis=1, keepdims=True)
        pos = pos + step * np.minimum(1, limit / np.maximum(n, 1e-12))
    return pos


def normals(f, pos):
    """Outward normals: f falls from the inside to the outside."""
    g = -gradient(f, pos)
    return g / np.linalg.norm(g, axis=1, keepdims=True)


def relax(f, iso, pos, tris, rounds=12, strength=0.5):
    """Tangential smoothing that keeps every vertex on the exact surface."""
    n = len(pos)
    e = np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]])
    e = np.concatenate([e, e[:, ::-1]])
    count = np.bincount(e[:, 0], minlength=n)[:, None]
    for _ in range(rounds):
        mean = np.stack([np.bincount(e[:, 0], pos[e[:, 1], i], n) for i in range(3)], 1) / count
        d = mean - pos
        nn = normals(f, pos)
        d -= (d * nn).sum(1, keepdims=True) * nn
        pos = project(f, iso, pos + strength * d, steps=2)
    return project(f, iso, pos)


# --- thresholds ---------------------------------------------------------------

def radial_grid():
    return np.linspace(0, 8, 400001)


def sphere_radius(psi, share=0.9):
    """Radius of the sphere that holds the given share of the density."""
    r = radial_grid()
    w = psi(r) ** 2 * 4 * np.pi * r**2 / A0**3
    cum = np.concatenate([[0], np.cumsum((w[1:] + w[:-1]) / 2) * (r[1] - r[0])])
    return float(np.interp(share, cum, r)), float(cum[-1])


def iso_s(psi, share=0.9):
    """|psi| threshold whose region |psi| > iso holds the given share."""
    from scipy.optimize import brentq
    r = radial_grid()
    dr = r[1] - r[0]
    val = np.abs(psi(r))
    w = val**2 * 4 * np.pi * r**2 / A0**3 * dr
    return brentq(lambda t: w[val > t].sum() - share, 1e-5, val.max() * 0.999, xtol=1e-9)


def iso_2p(share=0.9):
    """Same for 2p, integrated in spherical coordinates (r, cos theta)."""
    from scipy.optimize import brentq
    r = (np.arange(3000) + 0.5) * 6 / 3000
    c = (np.arange(1500) + 0.5) / 1500
    R, C = np.meshgrid(r, c, indexing="ij")
    val = psi_2p(np.stack([R * np.sqrt(1 - C**2), 0 * R, R * C], -1))
    w = val**2 * 4 * np.pi * R**2 / A0**3 * (6 / 3000) / 1500
    return brentq(lambda t: w[val > t].sum() - share, 1e-4, 0.3, xtol=1e-9), float(w.sum())


def iso_pi(share=PI_SHARE, h=0.05):
    from scipy.optimize import brentq
    ax = np.arange(-4.2 + h / 2, 4.2, h)
    az = np.arange(h / 2, 3.4, h)
    g = np.stack(np.meshgrid(ax, ax, az, indexing="ij"), -1)
    val = np.stack([pi_amplitude(s) for s in g])  # slice by slice, saves memory
    w = val**2 * 2 * h**3 / A0**3
    return brentq(lambda t: w[val > t].sum() - share, 1e-3, 0.2, xtol=1e-5), float(w.sum())


# --- marching cubes -------------------------------------------------------------

def marching(f, iso, lo, hi, h):
    from skimage.measure import marching_cubes
    axes = [np.arange(a, b + h, h) for a, b in zip(lo, hi)]
    g = np.stack(np.meshgrid(*axes, indexing="ij"), -1)
    val = np.stack([f(s) for s in g])
    v, t, _, _ = marching_cubes(val, iso, spacing=(h, h, h), gradient_direction="ascent")
    v = v + np.array([a[0] for a in axes])
    # make sure triangles face outwards (f falls to the outside)
    a, b, c = (v[t[:, i]] for i in range(3))
    face = np.cross(b - a, c - a)
    if (face * normals(f, (a + b + c) / 3)).sum() < 0:
        t = t[:, ::-1]
    return v.astype(float), t.astype(np.int64)


def enclosed(psi2, lo, hi, h, inside):
    """Density inside a region, by midpoint rule on a grid."""
    axes = [np.arange(a + h / 2, b, h) for a, b in zip(lo, hi)]
    total = 0.0
    for x in axes[0]:
        g = np.stack(np.meshgrid([x], axes[1], axes[2], indexing="ij"), -1)
        total += psi2(g)[inside(g)].sum()
    return total * h**3 / A0**3


# --- nucleus ----------------------------------------------------------------------

def nucleus(radius=0.060, seed=6):
    """Dense cluster of 12 equal spheres; protons and neutrons well mixed."""
    from itertools import combinations
    from scipy.optimize import minimize
    rng = np.random.default_rng(seed)
    iu = np.triu_indices(12, 1)

    def energy(x):
        p = x.reshape(12, 3)
        d = p[iu[0]] - p[iu[1]]
        r2 = (d * d).sum(1)
        s6 = 1 / r2**3
        g = np.zeros_like(p)
        k = ((-12 * s6**2 + 12 * s6) / r2)[:, None] * d
        np.add.at(g, iu[0], k)
        np.add.at(g, iu[1], -k)
        return (s6**2 - 2 * s6).sum(), g.ravel()

    best = min((minimize(energy, rng.normal(0, 1.1, 36), jac=True, method="L-BFGS-B")
                for _ in range(150)), key=lambda s: s.fun)
    pos = best.x.reshape(12, 3)
    dist = np.linalg.norm(pos[iu[0]] - pos[iu[1]], axis=1)
    # The cluster is an icosahedron with one corner missing. Turn the gap to the
    # back, away from the default view direction (+x, -y, +z).
    inner = np.argmin(np.linalg.norm(pos - pos.mean(0), axis=1))
    gap = pos[inner] - np.delete(pos, inner, 0).mean(0)
    a, b = gap / np.linalg.norm(gap), np.array([-1, 1, -1]) / np.sqrt(3)
    v, c = np.cross(a, b), a @ b
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    pos = pos @ (np.eye(3) + k + k @ k / (1 + c)).T
    pos = (pos - pos.mean(0)) * 2 * radius / dist.min()
    touch = [(a, b) for a, b, d in zip(*iu, dist) if d < 1.2 * dist.min()]
    # the split with the most proton-neutron contacts, both kinds equally central
    def score(pr):
        pr = set(pr)
        mixed = sum((a in pr) != (b in pr) for a, b in touch)
        centre = np.linalg.norm(pos[sorted(pr)].mean(0)) / radius
        return mixed - centre
    protons = max(combinations(range(12), 6), key=score)
    mask = np.isin(np.arange(12), protons)
    return pos[mask], pos[~mask], float(best.fun), len(touch)


# --- control values ----------------------------------------------------------------

def check(verbose=True):
    """Compare with docs/WEBSITE-PROTOKOLL.md, chapter 5.4. Limit: 3 %."""
    from scipy.optimize import brentq
    r1, n1 = sphere_radius(psi_1s)
    r2, n2 = sphere_radius(psi_2s)
    node = brentq(psi_2s, 0.1, 0.8)
    iso_p, np_ = iso_2p()

    # measured on the marching cubes surface itself, not on the formula
    v, t = marching(psi_2p, iso_p, (-1.3, -1.3, -0.02), (1.3, 1.3, 1.7), 0.03)
    tip = v[:, 2].max()
    v1, _ = marching(lambda q: psi_1s(np.linalg.norm(q, axis=-1)), float(psi_1s(r1)),
                     (-.35,) * 3, (.35,) * 3, 0.014)
    v2, _ = marching(lambda q: psi_2s(np.linalg.norm(q, axis=-1)), float(psi_2s(r2)),
                     (0.9, -.5, -.5), (1.7, .5, .5), 0.03)
    v2 = v2[np.linalg.norm(v2, axis=1) > 1.0]
    share_p = 2 * enclosed(lambda g: psi_2p(g) ** 2, (-1.5, -1.5, 0), (1.5, 1.5, 1.8), 0.03,
                           lambda g: psi_2p(g) > iso_p)

    rows = [
        ("1s  90 % radius (A)", 0.25, r1),
        ("1s  90 % radius, mesh (A)", 0.25, np.linalg.norm(v1, axis=1).mean()),
        ("2s  90 % radius (A)", 1.50, r2),
        ("2s  90 % radius, mesh (A)", 1.50, np.linalg.norm(v2, axis=1).mean()),
        ("2s  nodal surface (A)", 0.33, node),
        ("2p  |psi| (a0^-3/2)", 0.0527, iso_p),
        ("2p  lobe tip, mesh (A)", 1.52, tip),
        ("2p  share inside surface", 0.90, share_p),
        ("norm 1s", 1, n1), ("norm 2s", 1, n2), ("norm 2p", 1, np_),
    ]
    ok = True
    if verbose:
        print(f"{'control value':<28}{'target':>9}{'actual':>10}{'dev.':>9}")
    for name, want, got in rows:
        dev = got / want - 1
        good = abs(dev) <= 0.03
        ok &= good
        if verbose:
            print(f"{name:<28}{want:>9.4f}{got:>10.4f}{dev:>+8.2%} {'ok' if good else 'FAIL'}")
    return ok, dict(r1=r1, r2=r2, node=node, iso_p=iso_p)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--out", type=Path)
    ap.add_argument("--test", action="store_true")
    args = ap.parse_args()

    ok, k = check()
    if not ok:
        sys.exit("control values outside the 3 % limit")
    if args.test or not args.out:
        return

    # 2s: region |psi| > iso has a real gap around the node
    from scipy.optimize import brentq
    iso2 = iso_s(psi_2s)
    s2_out = brentq(lambda r: psi_2s(r) - iso2, 1.2, 2.5)
    s2_in = brentq(lambda r: psi_2s(r) - iso2, k["node"], 0.6)
    s2_core = brentq(lambda r: psi_2s(r) + iso2, 0.05, k["node"])
    print(f"2s  iso {iso2:.4f}: outer {s2_out:.3f} A, gap around node {s2_core:.3f} to {s2_in:.3f} A")

    iso_r, n_pi = iso_pi()
    print(f"pi  {PI_SHARE:.0%} contour: amplitude {iso_r:.4f}, norm {n_pi:.3f}")

    lobe_v, lobe_t = marching(psi_2p, k["iso_p"], (-1.3, -1.3, -0.02), (1.3, 1.3, 1.7), 0.03)
    upper = lambda q: np.where(q[..., 2] > 0, pi_amplitude(q), 0)
    ring_v, ring_t = marching(upper, iso_r, (-2.3, -2.3, 0.0), (2.3, 2.3, 1.4), 0.045)
    print(f"marching cubes: lobe {len(lobe_t)} triangles, pi ring {len(ring_t)} triangles; "
          f"ring z {ring_v[:,2].min():.2f} to {ring_v[:,2].max():.2f} A, "
          f"hole radius {np.hypot(*ring_v[:,:2].T).min():.2f} A")
    pr, ne, e, touch = nucleus()
    print(f"nucleus: cluster energy {e:.2f}, {touch} contacts, "
          f"outer radius {np.linalg.norm(np.r_[pr, ne], axis=1).max() + 0.060:.3f} A")

    args.out.mkdir(parents=True, exist_ok=True)
    np.savez(args.out / "netze.npz", lobe_v=lobe_v, lobe_t=lobe_t, ring_v=ring_v, ring_t=ring_t,
             iso_p=k["iso_p"], iso_pi=iso_r, r_1s=k["r1"], r_2s=s2_out, r_2s_gap=s2_in,
             r_2s_core=s2_core, node=k["node"], protons=pr, neutrons=ne, r_nucleon=0.060)
    print("wrote", args.out / "netze.npz")


if __name__ == "__main__":
    main()
