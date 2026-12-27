"""Eyes, eyelids and expressions for the fitted heads."""
import numpy as np
from scipy.interpolate import RBFInterpolator
from scipy.optimize import least_squares

import bl
import human
from fit import LIDS
from skin import head_faces, unwrap

UNITS = 'expression/units/caucasian/'
SHAPES = {
    'blinkRight': [('eye-right-closure', 1.0)],
    'blinkLeft': [('eye-left-closure', 1.0)],
    'brows': [('eyebrows-left-up', 0.6), ('eyebrows-right-up', 0.6), ('eyebrows-left-inner-up', 0.3)],
    'smile': [('mouth-corner-puller', 0.45), ('mouth-retraction', 0.15)],
}
RADIUS = 0.0121


def eyeballs(fit):
    """Seat a sphere behind the rim of each pair of eyelids."""
    out = []
    for ring, guess in zip(LIDS, fit['eyes']):
        rim = fit['goal'][ring]
        rim = rim[~np.isnan(rim[:, 0])]
        mid = (rim.max(0) + rim.min(0)) / 2

        def cost(c):
            d = np.linalg.norm(rim - c, axis=1) - RADIUS - 0.0003
            return np.r_[d * 1000 * np.where(np.abs(rim[:, 0] - mid[0]) < 0.010, 1, 0.12), (c[:2] - mid[:2]) * 700]

        out.append(least_squares(cost, mid - [0, 0, 0.011]).x)
    return np.array(out)


def outside(pos, centres):
    """Push skin off the eyeballs."""
    q = pos.copy()
    for c in centres:
        d = q - c
        r = np.linalg.norm(d, axis=1)
        near = (r < 0.0126) & (d[:, 2] > 0.0025)
        q[near] = c + d[near] / r[near, None] * 0.0126
    return q


def expressions(fit, head):
    """Morph offsets on the subdivided head, in rest space."""
    _, uv, faces, fuv, group = human.base()
    v = fit['v']
    bones, _ = human.skeleton(v)
    keep = head_faces(v, faces, fuv, group, bones['neck01']['head'][1] - 0.055)
    corner, _ = unwrap(uv, [fuv[i] for i in keep])
    used = head['used']
    remap = {j: k for k, j in enumerate(used)}
    quads = [[remap[j] for j in faces[i]] for i in keep]
    centres = eyeballs(fit)
    base = outside(head['pos'], centres)
    out = {}
    for name, units in SHAPES.items():
        d = np.zeros_like(v)
        for u, k in units:
            human.target(d, UNITS + u, k * 0.1)
        bl.reset()
        ob = bl.mesh('m', (v + d)[used], quads, corner)
        bl.apply(ob, 'SUBSURF', levels=1)
        out[name] = outside(bl.coords(ob), centres) - base
        out[name][np.linalg.norm(out[name], axis=1) < 2e-5] = 0
    return base, centres, out
