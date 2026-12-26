"""Local, non-generative photo overlay.

Align portraits using eye-line rotation, cheek width and temple centre. Infer both
hair masks on that common grid. Copy actual reference texture, estimate uncovered
background/forehead locally, and restore the source face at native resolution.
"""
from dataclasses import dataclass
from pathlib import Path

import cv2
import mediapipe as mp
import numpy as np

from .hair_profile import estimate_hair
from .silhouettes import suggest

V = mp.tasks.vision
MODELS = Path(__file__).with_name("models")
# Leave room for hair below the ears as well as tall crowns.
N, WIDTH = 768, 282.
ANCHOR = np.float32([N / 2, 380])
Y, X = np.mgrid[:N, :N].astype(np.float32)
X = (X - ANCHOR[0]) / WIDTH
Y = (Y - ANCHOR[1]) / WIDTH


class PortraitError(Exception):
    pass


def model(name):
    path = MODELS / name
    return mp.tasks.BaseOptions(model_asset_buffer=path.read_bytes())


def as_image(rgb):
    return mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb))


def warp(img, transform, size=(N, N), interpolation=cv2.INTER_LINEAR, border=0):
    return cv2.warpAffine(img, transform, size, flags=interpolation,
                          borderMode=cv2.BORDER_CONSTANT, borderValue=border)


def blurred(a, sigma):
    return cv2.GaussianBlur(a, (0, 0), sigma)


def ramp(x, a, b):
    u = np.clip((x - a) / (b - a), 0, 1)
    return u * u * (3.0 - 2.0 * u)


def mix(a, b, alpha):
    return (a + (b.astype(np.float32) - a) * alpha[..., None]).round().clip(0, 255).astype(np.uint8)


@dataclass
class Portrait:
    matrix: np.ndarray
    aligned: np.ndarray
    points: np.ndarray
    width: float
    visible: np.ndarray
    hair: np.ndarray | None = None
    background: np.ndarray | None = None
    skin: np.ndarray | None = None
    removal: np.ndarray | None = None

    def to_original(self):
        return cv2.invertAffineTransform(self.matrix)

    def protected(self):
        """The selected core face region excludes the forehead and hairline."""
        contour = [70, 63, 105, 66, 107, 9, 336, 296, 334, 293, 300, 356, 454,
                   323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176,
                   149, 150, 136, 172, 58, 132, 93, 234, 127]
        pts = self.points[contour].copy()
        # Follow the actual brows, preserving a parting between them.
        pts[5, 1] = max(pts[4, 1], pts[6, 1]) + WIDTH * .045
        return cv2.fillPoly(np.zeros((N, N), np.uint8),
                            [np.rint(pts).astype(np.int32)], 1)

    def shape_hint(self):
        p = self.points
        length = (p[152, 1] - p[10, 1]) / WIDTH
        jaw = (p[397, 0] - p[172, 0]) / WIDTH
        temple = (p[251, 0] - p[21, 0]) / WIDTH
        if length > 1.34:
            return "Oblong"
        if jaw > .84:
            return "Square"
        if temple - jaw > .23:
            return "Heart"
        if length < 1.10:
            return "Round"
        return "Oval"


class HairStudio:
    def __init__(self):
        self.landmarks = V.FaceLandmarker.create_from_options(
            V.FaceLandmarkerOptions(base_options=model("face_landmarker.task"),
                                    num_faces=2, min_face_detection_confidence=.5)
        )
        self.segments = [
            V.ImageSegmenter.create_from_options(
                V.ImageSegmenterOptions(base_options=model(name),
                                        output_category_mask=False,
                                        output_confidence_masks=True)
            ) for name in ["hair_segmenter.tflite", "selfie_multiclass.tflite"]
        ]

    def close(self):
        for task in [self.landmarks, *self.segments]:
            task.close()

    def portrait(self, img, who):
        h, w = img.shape[:2]
        s = min(1, 1024 / max(h, w))
        preview = cv2.resize(img, None, fx=s, fy=s, interpolation=cv2.INTER_AREA) if s < 1 else img
        found = self.landmarks.detect(as_image(preview)).face_landmarks
        if not found:
            raise PortraitError(f"No clear face in the {who}. Try a well-lit, front-facing photo.")
        if len(found) > 1:
            raise PortraitError(f"Please crop the {who} to one person.")
        p = np.float32([(a.x * w, a.y * h) for a in found[0]])
        width = float(np.linalg.norm(p[454] - p[234]))
        if width < max(65, min(w, h) * .14):
            raise PortraitError(f"Move closer or crop in on the {who}.")
        # Down is perpendicular to the eye line. Width is less sensitive to
        # expression and gaze when estimated between the cheek landmarks.
        eye = p[263] - p[33]
        right = eye / max(float(np.linalg.norm(eye)), .01)
        down = np.array([-right[1], right[0]], np.float32)
        midpoint = (p[127] + p[356]) * .5
        midpoint += down * np.dot((p[33] + p[263]) * .5 - midpoint, down)
        rot = np.stack([right, down]) * (WIDTH / width)
        m = np.column_stack([rot, ANCHOR - rot @ midpoint])
        pts = p @ rot.T + m[:, 2]
        if abs(pts[1, 0] - ANCHOR[0]) > .205 * WIDTH or right[0] < .75:
            raise PortraitError(f"Use a straighter, front-facing {who} with both ears visible.")
        if np.any(p[[33, 263, 10, 152]] < 0) or np.any(p[[33, 263, 10, 152]] > [w, h]):
            raise PortraitError(f"Keep the full face and hair in frame in the {who}.")
        # Neutral padding avoids artificially extending hair at frame edges.
        aligned = warp(img, m, border=(175, 175, 175))
        visible = warp(np.ones((h, w), np.uint8), m)
        return Portrait(m, aligned, pts, width, visible)

    def segment(self, portrait):
        # Average predictions from both orientations. This reduces left/right
        # bias at the parting and provides separate skin evidence around ears.
        def predict(rgb):
            image = as_image(rgb)
            specialist = self.segments[0].segment(image)
            hair = specialist.confidence_masks[1].numpy_view().squeeze()
            result = self.segments[1].segment(image)
            bg, scalp, body, face = (m.numpy_view().squeeze() for m in result.confidence_masks[:4])
            return np.dstack((hair * .58 + scalp * .42, bg, face + body, scalp))

        rgb = portrait.aligned
        probs = .5 * (predict(rgb) + predict(rgb[:, ::-1])[:, ::-1])
        guide = cv2.ximgproc.createGuidedFilter(rgb.astype(np.float32) / 255., 6, .003)
        mask, portrait.background, portrait.skin, scalp = [
            guide.filter(plane).clip(0, 1) for plane in cv2.split(probs)
        ]
        # Keep brows, beard, shirt and background out of the reference.
        mask *= portrait.visible * (1 - ramp(Y, 1.16, 1.32))
        mask *= 1 - (1 - ramp(abs(X), .32, .49)) * ramp(Y, -.07, .02)
        mask[portrait.protected() > 0] = 0
        count, labels = cv2.connectedComponents((mask > .14).astype(np.uint8))
        # Hysteresis: a fine strand may extend a confident scalp region,
        # but cannot start a new island of hair underneath the ears.
        roots = (mask > .53) & (Y < -.12) & (abs(X) < .55)
        valid = np.bincount(labels[roots], minlength=count) >= 12
        valid[0] = False
        portrait.hair = mask * valid[labels]
        # Source cleanup can also remove locks hidden behind the subject's
        # ears. These are deliberately never pasted onto someone else's head.
        side = (abs(X) > .36) & (abs(X) < 1.18) & (Y > -.09)
        portrait.removal = np.maximum(portrait.hair, scalp * side * portrait.visible)

    def analyze(self, source):
        p = self.portrait(source, "selfie")
        self.segment(p)
        closest = suggest(p.hair)
        note = ("Closest outline only. Check the fringe, texture and sides with your barber."
                if closest else "No clear hairstyle match. Use the photo and choose the details manually.")
        return {"shape": p.shape_hint(), "closestStyle": closest,
                "hair": estimate_hair(p.hair, p.visible, X, Y, WIDTH),
                "notes": ["Estimated from the face outline. Adjust this if it looks off.", note]}

    def transfer(self, source, reference, keep_color, scale, dx, dy):
        src = self.portrait(source, "selfie")
        ref = self.portrait(reference, "reference")
        self.segment(src)
        self.segment(ref)
        if np.count_nonzero(ref.hair > .45) < .025 * WIDTH**2:
            raise PortraitError("Hair is hard to see in this reference. Use a clear front view without hats.")
        h, w = source.shape[:2]
        notes = []
        movement = src.matrix[:, :2] @ np.float32([dx * w, dy * h])
        # If a swept-up style would expose a very narrow strip of new
        # forehead, fit its parting to the observed hairline instead.
        def hairline(p):
            hair = p.hair[:, int(ANCHOR[0] - .24 * WIDTH):int(ANCHOR[0] + .24 * WIDTH)]
            bottom = np.max(np.where(hair > .52, np.arange(N)[:, None], -1), axis=0)
            return np.median(bottom)
        lower_src, lower_ref = hairline(src), hairline(ref)
        if lower_ref > 0 and lower_src > lower_ref and lower_ref < ANCHOR[1] - .32 * WIDTH:
            movement[1] += min(lower_src - lower_ref + 1, WIDTH * .066)
        # Avoid cutting off tall styles when the original has little headroom.
        if dx == dy == 0 and scale == 1:
            ys, xs = np.where(ref.hair > .5)
            to_photo = src.to_original()
            highest = (to_photo[1, :2] @ (np.vstack((xs, ys)) + movement[:, None])).min() + to_photo[1, 2]
            if highest < .018 * h:
                movement[1] += min(.05 * WIDTH, (.018 * h - highest) * WIDTH / src.width)
        # Restore a few missing millimetres at the temples for close fades
        # where the colour of short stubble blends into the scalp.
        def span(p):
            region = (p.hair > .42) & (Y > -.42) & (Y < -.24)
            if not region.any():
                return 0.
            return float(np.percentile(abs(X[region]), 98))
        a, b = span(src), span(ref)
        sx = scale
        if .4 < b < a < .65 and b < .57:
            sx *= min(1.086, a / b)
        factors = np.float32([sx, scale])
        adjust = np.column_stack((np.diag(factors), ANCHOR * (1 - factors) + movement))
        # A matching colour palette is optional. Shape and texture come from
        # the reference rather than from a freely generated face.
        ref_rgb = ref.aligned
        if keep_color:
            src_samples = src.aligned[src.hair > .65]
            ref_samples = ref.aligned[ref.hair > .65]
            if len(src_samples) > 300 and len(ref_samples) > 300:
                ref_rgb = match_color(ref_rgb, src_samples, ref_samples)
            else:
                notes.append("Source hair color was unclear. Used the reference color.")
        overlay = warp(clean_edges(ref_rgb, ref), adjust, interpolation=cv2.INTER_CUBIC)
        prob = warp(ref.hair, adjust)
        core = src.protected()
        guard_distance = cv2.distanceTransform(1 - core, cv2.DIST_L2, 5)
        soft_guard = ramp(guard_distance, 0., 6.)
        alpha = blurred(ramp(prob, .14, .72), .65) * soft_guard
        if np.any((Y > .27) & (abs(X) > .42) & (alpha > .82)):
            overlay, alpha = behind_ears(src, overlay, alpha)
        if np.count_nonzero(alpha > .5) < .018 * WIDTH**2:
            raise PortraitError("The hair moved outside the preview. Reset the positioning controls.")
        old = removal_mask(src, guard_distance, alpha)
        uncovered = old * (1 - alpha)
        revealed = np.count_nonzero((src.removal > .35) & (uncovered > .55))
        if revealed > .003 * WIDTH**2:
            if revealed > .075 * WIDTH**2:
                notes.append("Newly exposed forehead and background are approximate.")
            filled = fill_old_hair(src, old, alpha)
        else:
            filled = src.aligned
            old = np.zeros_like(old)
        # Apply an alpha-correct feathered composite to the unscaled original.
        weight = alpha + old * (1 - alpha)
        rgb = overlay * alpha[..., None] + filled * ((1 - alpha) * old)[..., None]
        inv = src.to_original()
        size = (w, h)
        # Prefilter the premultiplied layers when shrinking to a small selfie.
        # Otherwise one-pixel locks become sharper than the entire portrait.
        if src.width < .88 * WIDTH:
            sigma = .52 * np.sqrt((WIDTH / src.width)**2 - 1)
            weight = blurred(weight, sigma)
            rgb = blurred(rgb, sigma)
        back = warp(weight, inv, size).clip(0, 1)
        projected = warp(rgb, inv, size)
        out = (source * (1 - back)[..., None] + projected).round().clip(0, 255).astype(np.uint8)
        protected = warp(core, inv, size, cv2.INTER_NEAREST).astype(bool)
        if not protected.any():
            raise PortraitError("Could not verify the protected face region. Try another photo.")
        out[protected] = source[protected]
        if not np.any(back[~protected] > .5):
            raise PortraitError("Keep the full head in frame and reset the placement.")
        if np.any(back[:2] > .4):
            notes.append("The cut reaches the frame. Try a selfie with more headroom.")
        return out, protected, notes


def clean_edges(rgb, ref):
    """Limit colour spill from the reference wall or skin at soft edges.

    Treat confident local hair as a foreground sample. Project only the
    component of edge colour pointing towards the nearby non-hair colour
    out of mixed pixels. Preserve highlights away from those boundaries.
    """
    def average(where):
        def smooth(v):
            return cv2.blur(v, (27, 27))
        den = smooth(where)
        mean = smooth(rgb * where[..., None]) / np.maximum(den, .001)[..., None]
        return mean, den

    hair, inside = average(ramp(ref.hair, .65, .93))
    outside = (1 - ramp(ref.hair, 0., .15)) * np.maximum(ref.skin, ref.background)
    wall, outside = average(outside * ref.visible)
    direction = wall - hair
    along = ((rgb - hair) * direction).sum(axis=2)
    contrast = (direction * direction).sum(axis=2)
    spill = (along / (contrast + 400)).clip(0., 1.)
    spill *= ramp(np.minimum(inside, outside), .015, .13) * (1 - ramp(ref.hair, .28, .72))
    return (rgb - direction * (.74 * spill)[..., None]).round().clip(0, 255).astype(np.uint8)


def behind_ears(src, overlay, alpha):
    """Fill the space between a long style and the outer contour of the
    subject's ears and neck. Only affect the visible background there.
    """
    supported = (alpha > .64) & (abs(X) > .34)
    inward = np.zeros_like(alpha)
    for sign in (1., -1.):
        pos = X * sign
        edge = np.max(supported * pos, axis=1)
        edge = cv2.morphologyEx(edge[:, None], cv2.MORPH_CLOSE, np.ones((34, 1), np.uint8))
        distance = edge - pos
        inward += ramp(distance, .015, .05) * ramp(pos, .28, .36)
    # Keep the subject's ear lobes and neck in front of the new hair. Use
    # appearance evidence, so a long lock can still fall over the upper ear.
    behind = blurred(inward, 4) * ramp(Y, .055, .17)
    behind *= 1 - ramp(abs(X), .65, .74)
    behind *= 1 - ramp(Y, 1.1, 1.28)
    foreground = ramp(src.skin, .32, .7) * ramp(Y, .01, .16)
    if not np.any(behind > .2):
        return overlay, alpha
    # For a narrow gap, extend the nearest valid strand. Defocus that
    # extension so it reads as a shadow behind the ear.
    solid = (alpha > .89) & supported
    if not solid.any():
        return overlay, alpha
    gap, indices = cv2.distanceTransformWithLabels(
        (~solid).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL
    )
    samples = overlay[solid]
    # Clamp any remaining skin contamination to a deep hair shadow. Blend
    # across the boundary of the reference ear to avoid tracing its shape.
    shade = np.percentile(samples[::4], 20, axis=0).astype(np.uint8)
    extension = blurred(np.minimum(samples[indices - 1], shade), 3.8)
    behind *= 1 - ramp(gap, 26., 56.)
    rgb = mix(overlay, extension, ramp(behind, .04, .4) * (1 - blurred(ramp(alpha, .6, 1.), 2.2)))
    return rgb, np.maximum(alpha, behind) * (1 - foreground)


def match_color(image, target_rgb, origin_rgb):
    """Move hair colour towards the selfie while retaining luminance texture."""
    def lab_median(samples):
        sub = np.ascontiguousarray(samples[::max(1, len(samples) // 8192)])
        return np.median(cv2.cvtColor(sub[None], cv2.COLOR_RGB2LAB)[0], axis=0)

    target, origin = lab_median(target_rgb), lab_median(origin_rgb)
    diff = target - origin
    if np.max(abs(diff)) < 3:
        return image
    # Limit extrapolation at fine edges. Fully reversing a bleached blonde
    # style to black is not a physically faithful color simulation.
    shift = np.clip(diff, [-90, -30, -30], [90, 30, 30]).astype(np.float32)
    lab = cv2.cvtColor(image, cv2.COLOR_RGB2LAB).astype(np.float32)
    # Roll off correction in deep shadows. A constant Lab offset clips
    # darker strands to black and turns neutral shadows blue on warm hair.
    influence = ramp(lab[:, :, 0], 0., max(float(origin[0]), 10.))
    lab += (shift * np.float32([.82, .85, .85])) * influence[..., None]
    return cv2.cvtColor(np.clip(lab, 0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB)


def removal_mask(src, guard_distance, alpha):
    """Remove the old silhouette and fringe shadow without painting over ears."""
    distance = cv2.distanceTransform((src.removal < .21).astype(np.uint8), cv2.DIST_L2, 5)
    # An abrupt transition a few pixels below curly bangs leaves the original
    # hairline shadow visible. Taper across the forehead, stopping at the brows.
    forehead = (1 - ramp(abs(X), .29, .47)) * ramp(Y, -.54, -.38)
    forehead *= 1 - ramp(Y, -.13, -.045)
    # Only soften the shadow where the new parting exposes the old fringe.
    # A side trim alone must not smooth the middle of a visible forehead.
    exposed = (src.hair > .20) & (alpha < .93)
    fringe_distance = cv2.distanceTransform((~exposed).astype(np.uint8), cv2.DIST_L2, 5)
    shadow = forehead * (1 - ramp(fringe_distance, 16., 46.))
    outer = 1 - ramp(distance, 9, 23)
    # A fixed-width exclusion band beside the head cuts a rectangular notch
    # into longer hairstyles. Follow the actual visible ear and neck instead.
    side = ramp(abs(X), .34, .48) * ramp(Y, -.41, -.21) + ramp(Y, -.11, .015)
    side = side.clip(0, 1)
    visible = ramp(src.skin, .12, .87)
    cleanup = outer * (1 - side * visible)
    # Keep short sideburns inside the cheek contour. Removing them all the
    # way to the brows makes ears appear to float beneath a close fade.
    temple = (1 - ramp(abs(X), .49, .535)) * ramp(Y, -.18, -.03) * (1 - ramp(Y, .08, .24))
    cleanup *= 1 - temple
    # Leave clearly lit, visible skin farther from the original fringe
    # intact. This also keeps detail when just the outer silhouette changes.
    lit = ramp(src.skin, .78, .92) * (1 - ramp(src.hair, 0., .2))
    cleanup *= 1 - lit * ramp(distance, 3., 15.)
    return np.maximum(cleanup, shadow) * ramp(guard_distance, .5, 9.) * (1 - ramp(Y, 1.23, 1.36))


def fill_old_hair(src, old, alpha):
    """Approximate newly visible skin and backdrop, never the protected face."""
    hair = src.removal
    # The new crown limits the extent of any reconstructed scalp. A fixed
    # ellipse alone can leave an exposed cap above a newly fitted buzz cut.
    top = np.argmax(alpha > .65, axis=0).astype(np.float32)
    top = cv2.GaussianBlur(top[None], (31, 1), 5.)
    under = ramp(np.arange(N, dtype=np.float32)[:, None] - top, 1, 18)
    skull = 1 - ramp((X / .527)**2 + ((Y + .06) / .74)**2, .965, 1.035)
    skull *= under * (1 - ramp(Y, -.05, .08))
    # Inpaint at half resolution for stable, fast background reconstruction.
    remove = (hair > .08) | (old > .04) | (src.background < .8) | (skull > .1) | (src.visible == 0)
    remove = cv2.dilate(remove.astype(np.uint8), np.ones((7, 7), np.uint8))
    small = (N // 2, N // 2)
    hole = cv2.resize(remove, small, interpolation=cv2.INTER_NEAREST)
    if hole.all():
        # A tight crop may not contain any reliable background. Avoid
        # inpainting from the padding or revealing the previous hairstyle.
        candidates = (src.visible > 0) & (src.background > .38) & (hair < .12)
        if not candidates.any():
            raise PortraitError("Leave some visible background around your hair and try again.")
        backdrop = np.broadcast_to(np.median(src.aligned[candidates], axis=0), (*small, 3)).astype(np.uint8)
    else:
        backdrop = cv2.inpaint(cv2.resize(src.aligned, small), hole, 3, cv2.INPAINT_NS)
    backdrop = cv2.resize(backdrop, (N, N))
    # Estimate forehead shading from observed skin across the forehead. With
    # heavy bangs, fall back to cheek colour and the original temple shading.
    clear = (hair < .04) & (Y > -.44) & (Y < -.18) & (abs(X) < .39) & (src.skin > .81)
    cheek = (abs(X) > .19) & (abs(X) < .36) & (Y > .105) & (Y < .235)
    fallback = np.percentile(src.aligned[cheek], 58, axis=0).astype(np.float32)
    # Avoid dark strands or brow shadow counting as reliable forehead samples.
    clear &= src.aligned[:, :, 0] > .84 * fallback[0]
    skin = src.aligned.astype(np.float32)
    cols = clear.sum(axis=0).astype(np.float32)
    sums = (skin * clear[..., None]).sum(axis=0)
    coords = np.arange(N, dtype=np.float32)
    kernel = np.exp(-((coords[:, None] - coords[None]) / 44.)**2)
    observed = ((kernel @ sums + 450 * fallback) / (kernel @ cols + 450)[:, None])
    # Soft cast shadow follows the new hairline, with a gentle frontal highlight.
    shadow = blurred(alpha, 12)
    shading = (1 - .18 * ramp(abs(X), .08, .47) - .11 * ramp(-Y, .34, .66)
               - .25 * shadow + .08 * np.exp(-((X-.08)**2+(Y+.30)**2)/.023))
    # Reuse the selfie's own high-frequency skin detail rather than copying
    # pixels from another person's face when exposing the original forehead.
    texture = skin - blurred(skin, 1.4)
    x, y = ANCHOR.astype(int)
    patches = texture[y + 32:y + 59, x + 56:x + 96].clip(-12, 12)
    detail = cv2.copyMakeBorder(patches, 0, N - 27, 0, N - 40, cv2.BORDER_REFLECT)
    # Carry through local pore detail in the transition to exposed skin.
    # Downweight high-contrast strokes from the previous fringe and brows.
    reliable = ramp(src.skin, .77, .92) * (1 - ramp(hair, .01, .15))
    detail = detail + (texture.clip(-8, 8) - detail) * reliable[..., None]
    skin = np.clip(observed[None] * shading[..., None] + detail * 1.2, 0, 255).astype(np.uint8)
    return mix(backdrop, skin, skull)
