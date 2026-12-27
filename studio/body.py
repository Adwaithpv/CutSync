"""The customer's body as distances: something for the clothes to hang on.

Metres, Y up, Z towards the viewer, in the frame of `customer.glb`.
"""
import numpy as np
from numba import njit, prange
from scipy.interpolate import PchipInterpolator

# Joints on the left side of the customer (x > 0). The right side mirrors them.
HIP = np.array([0.09, 0.735, -0.055])
BELT = 0.848
SHOULDER = np.array([0.172, 1.163, -0.054])
UPPER, LOWER, THIGH, SHIN = 0.27, 0.27, 0.43, 0.462


def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


POSES = {
    # Directions of the upper arm, forearm, thigh and shin.
    'cut': ([0.72, -0.7, 0.0], [0.72, -0.7, 0.05], [0.03, -1, 0.02], [0.0, -1, -0.02]),
    'stand': ([0.16, -0.98, -0.06], [0.02, -0.97, 0.2], [0.02, -1, 0.02], [0.0, -1, -0.03]),
    'sit': ([0.128, -0.225, 0.07], [0.07, -0.055, 1], [0.085, -0.065, 1], [0.005, -0.443, 0.133]),
}


def joints(a, b=None, t=0.0):
    """shoulder, elbow, wrist, hip, knee, ankle for a pose between a and b."""
    d = [unit(x) for x in POSES[a]]
    if b:
        d = [unit(x * (1 - t) + unit(y) * t) for x, y in zip(d, POSES[b])]
    elbow = SHOULDER + d[0] * UPPER
    knee = HIP + d[2] * THIGH
    return np.array([SHOULDER, elbow, elbow + d[1] * LOWER, HIP, knee, knee + d[3] * SHIN])


# Height, half width, half depth, and how far the ring sits forward.
RINGS = np.array([
    [0.60, 0.120, 0.090, -0.050],
    [0.67, 0.156, 0.110, -0.052],
    [0.74, 0.168, 0.116, -0.052],
    [0.82, 0.160, 0.111, -0.048],
    [0.90, 0.150, 0.106, -0.043],
    [0.98, 0.151, 0.106, -0.041],
    [1.06, 0.160, 0.110, -0.042],
    [1.12, 0.163, 0.106, -0.044],
    [1.17, 0.142, 0.088, -0.046],
    [1.205, 0.102, 0.066, -0.043],
    [1.235, 0.066, 0.053, -0.036],
    [1.30, 0.050, 0.048, -0.015],
])
_y = np.linspace(RINGS[0, 0], RINGS[-1, 0], 71)
RINGS = np.column_stack([_y, *(PchipInterpolator(RINGS[:, 0], RINGS[:, k])(_y) for k in (1, 2, 3))])
# From the neck to the shoulder: two ends and two radii.
YOKE = np.array([0.022, 1.233, -0.052, 0.150, 1.172, -0.056, 0.040, 0.046])


@njit(cache=True, fastmath=True)
def cone(px, py, pz, a, b, r1, r2):
    """A bone with flesh: a capsule with two radii."""
    ax, ay, az = b[0] - a[0], b[1] - a[1], b[2] - a[2]
    qx, qy, qz = px - a[0], py - a[1], pz - a[2]
    h = (qx * ax + qy * ay + qz * az) / (ax * ax + ay * ay + az * az)
    h = min(1.0, max(0.0, h))
    x, y, z = qx - ax * h, qy - ay * h, qz - az * h
    return np.sqrt(x * x + y * y + z * z) - (r1 + (r2 - r1) * h)


@njit(cache=True, fastmath=True)
def join(a, b, k):
    h = max(k - abs(a - b), 0.0) / k
    return min(a, b) - h * h * k * 0.25


@njit(cache=True, fastmath=True)
def trunk(x, y, z, rings):
    n = len(rings)
    f = (y - rings[0, 0]) / (rings[1, 0] - rings[0, 0])
    f = min(max(f, 0.0), n - 1.001)
    i = int(f)
    t = f - i
    a = rings[i, 1] + (rings[i + 1, 1] - rings[i, 1]) * t
    b = rings[i, 2] + (rings[i + 1, 2] - rings[i, 2]) * t
    c = rings[i, 3] + (rings[i + 1, 3] - rings[i, 3]) * t
    u, v = abs(x) / a, abs(z - c) / b
    # A chest is squarer than an ellipse.
    r = (u**2.4 + v**2.4) ** (1 / 2.4) + 1e-6
    g = np.sqrt((u**1.4 / a) ** 2 + (v**1.4 / b) ** 2) * r**-1.4 + 1e-6
    d = max((r - 1) / g, -min(a, b))
    e = max(rings[0, 0] - y, y - rings[n - 1, 0], 0.0)
    return np.sqrt(d * d + e * e) if d > 0 and e > 0 else max(d, e) if e > 0 else d


@njit(cache=True, fastmath=True)
def upper_body(x, y, z, j, rings, yoke):
    """Trunk and arms."""
    s = abs(x)
    d = trunk(x, y, z, rings)
    d = join(d, cone(s, y, z, yoke[0:3], yoke[3:6], yoke[6], yoke[7]), 0.03)
    arm = cone(s, y, z, j[0], j[1], 0.053, 0.049)
    arm = join(arm, cone(s, y, z, j[1], j[2], 0.045, 0.028), 0.02)
    return join(d, arm, 0.03)


@njit(cache=True, fastmath=True)
def lower_body(x, y, z, j, rings):
    """Pelvis and legs."""
    s = abs(x)
    d = trunk(x, min(y, 0.95), z, rings)
    if y > 0.95:
        d = np.sqrt(max(d, 0.0) ** 2 + (y - 0.95) ** 2)
    leg = cone(s, y, z, j[3], j[4], 0.080, 0.056)
    leg = join(leg, cone(s, y, z, j[4], j[5], 0.055, 0.038), 0.02)
    return join(d, leg, 0.035)


@njit(cache=True, fastmath=True)
def slab(x, y, z, cx, cy, cz, hx, hy, hz, r, tilt):
    dy, dz = y - cy, z - cz
    c, s = np.cos(tilt), np.sin(tilt)
    py, pz = c * dy + s * dz, -s * dy + c * dz
    a, b, d = abs(x - cx) - hx + r, abs(py) - hy + r, abs(pz) - hz + r
    out = np.sqrt(max(a, 0) ** 2 + max(b, 0) ** 2 + max(d, 0) ** 2)
    return out + min(max(a, b, d), 0.0) - r


@njit(cache=True, fastmath=True)
def chair(x, y, z):
    s = abs(x)
    # The leather gives a little under the weight.
    d = slab(s, y, z, 0.0, 0.57, 0.022, 0.303, 0.053, 0.27, 0.045, 0.0)
    d = min(d, slab(s, y, z, 0.0, 0.848, -0.227, 0.285, 0.247, 0.057, 0.05, -0.09))
    d = min(d, slab(s, y, z, 0.335, 0.853, 0.055, 0.0735, 0.0415, 0.2775, 0.038, 0.0))
    return min(d, slab(s, y, z, 0.335, 0.8, 0.075, 0.06, 0.05, 0.288, 0.03, 0.0))


@njit(cache=True, fastmath=True)
def solid(x, y, z, j, rings, yoke, part, seat):
    """part 0: trunk and arms over the legs. part 1: pelvis and legs.
    part 2: trunk and arms alone."""
    if part == 2:
        return upper_body(x, y, z, j, rings, yoke)
    d = lower_body(x, y, z, j, rings)
    if part == 0:
        # The belt holds the shirt off the hips.
        d = min(upper_body(x, y, z, j, rings, yoke), d - 0.007 - 0.008 * np.exp(-(((y - 0.848) / 0.024) ** 4)))
    if seat > 0:
        d = min(d, chair(x, y + 0.45 * (1 - seat), z + 0.1 * (1 - seat)))
    return d


@njit(cache=True, parallel=True, fastmath=True)
def field(p, j, rings, yoke, part, seat):
    out = np.empty(len(p))
    for i in prange(len(p)):
        out[i] = solid(p[i, 0], p[i, 1], p[i, 2], j, rings, yoke, part, seat)
    return out


def frame(x, up):
    x = unit(x)
    z = unit(np.cross(x, up))
    return np.stack([x, np.cross(z, x), z], 1)


def turns(a, b):
    """How far each bone on the left side turns from pose a to pose b."""
    out = []
    for d, e, hinge in ((0, 1, None), (1, 0, None), (2, 3, [1, 0, 0]), (3, 2, [1, 0, 0])):
        r = []
        for p in (a, b):
            q = [unit(x) for x in POSES[p]]
            n = hinge if hinge else np.cross(q[0], q[1])
            r.append(frame(q[d], np.asarray(n, float)))
        out.append(r[1] @ r[0].T)
    return out
