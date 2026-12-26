"""Conservative visual estimates from three views. No identity matching or storage."""
from dataclasses import dataclass

import cv2
import numpy as np

from .engine import PortraitError, WIDTH, X, Y, as_image, blurred
from .hair_profile import estimate_hair


@dataclass
class View:
    rgb: np.ndarray
    hair: np.ndarray
    skin: np.ndarray


def check_photos(images):
    """Catch a blank, very blurry, repeated or mirrored upload before inference."""
    previous = []
    for name, rgb in zip(("Front", "Side", "Top"), images):
        if min(rgb.shape[:2]) < 160:
            raise PortraitError(f"{name} photo is too small. Move closer and retake it.")
        gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
        thumb = cv2.resize(gray, (192, 192), interpolation=cv2.INTER_AREA)
        if np.percentile(thumb, 97) - float(np.percentile(thumb, 3)) < 22:
            raise PortraitError(f"{name} photo needs more even light and visible hair detail.")
        if cv2.Laplacian(thumb, cv2.CV_32F).var() < 4:
            raise PortraitError(f"{name} photo looks blurry. Hold still and focus on the hair.")
        small = cv2.resize(thumb, (42, 42), interpolation=cv2.INTER_AREA)
        for other in previous:
            if max(cv2.matchTemplate(small, orig, cv2.TM_CCOEFF_NORMED).item()
                   for orig in (other, other[:, ::-1])) > .984:
                raise PortraitError(f"{name} photo repeats another view. Retake it from the indicated angle.")
        previous.append(small)


def check_angle(studio, image, name):
    """Use pose as a veto when a face is available. Never require one here."""
    faces = studio.landmarks.detect(image).face_landmarks
    if len(faces) > 1:
        raise PortraitError(f"{name} photo shows more than one face. Keep only yourself in frame.")
    if not faces:
        return
    p = np.float32([(a.x, a.y, a.z) for a in faces[0]])
    width = max(.001, np.linalg.norm(p[234] - p[454]))
    turn = abs(p[234, 2] - p[454, 2]) / width
    bow = (p[152, 2] - p[10, 2]) / width
    if name == "Side" and turn < .33:
        raise PortraitError("Side photo looks too straight on. Turn further so one ear and temple are visible.")
    if name == "Top" and bow < .53:
        raise PortraitError("Top photo needs a clearer crown. Tip your head down and photograph it from above.")


def extra_view(studio, rgb, name):
    # Unlike the upright transfer pipeline these masks must also work when
    # the face is almost hidden. Do not apply a face mesh to the crown.
    image = as_image(rgb)
    check_angle(studio, image, name)
    specialist = studio.segments[0].segment(image)
    multiclass = studio.segments[1].segment(image)
    strand = specialist.confidence_masks[1].numpy_view().squeeze()
    scalp, body, face = (m.numpy_view().squeeze() for m in multiclass.confidence_masks[1:4])
    prob = .58 * strand + .42 * scalp
    skin = face + body
    # A little choppy fringe and a visible part can separate two locks.
    # Retain substantial regions with positive support from both models.
    count, labels, stats, _ = cv2.connectedComponentsWithStats((prob > .26).astype(np.uint8))
    seeds = np.bincount(labels[(strand > .5) & (scalp > .35)], minlength=count)
    valid = (seeds > .0008 * prob.size) & (stats[:, cv2.CC_STAT_AREA] > .002 * prob.size)
    valid[0] = False
    hair = prob * valid[labels]
    core = hair > .55
    if core.mean() < (.014 if name == "Side" else .055):
        raise PortraitError(f"{name} photo needs a clearer view of your hair. Move closer in even light.")
    y, x = np.nonzero(core)
    if np.ptp(x) < max(65, rgb.shape[1] * .23) or np.ptp(y) < 24:
        raise PortraitError(f"{name} photo is too distant. Fill more of the frame with your hair.")
    if name == "Top" and np.ptp(y) < .43 * np.ptp(x):
        raise PortraitError("Top photo shows too little of the crown. Lower your chin and aim down from above.")
    return View(rgb, hair, skin)


def strand_flow(view):
    """Estimate how strongly locks follow the same direction at two scales.

    A local structure tensor is invariant to the direction hair grows in.
    Pool within hair only, so a crisp outer silhouette cannot pass as
    straight strands. Return no vote when there is too little resolved hair.
    """
    core = view.hair > .67
    y, x = np.nonzero(core)
    if len(x) < 700 or np.ptp(x) < 86:
        return None
    scale = min(1.6, 260 / np.ptp(np.percentile(x, [2, 98])).clip(1))
    # Limit the working region on very tall input images.
    region = np.s_[y.min():y.max() + 1, x.min():x.max() + 1]
    g = cv2.cvtColor(view.rgb[region], cv2.COLOR_RGB2GRAY)
    g = cv2.resize(g, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    mask = cv2.resize(core[region].astype(np.uint8), g.shape[::-1], interpolation=cv2.INTER_NEAREST)
    distance = cv2.distanceTransform(mask, cv2.DIST_L2, 5)
    inner = distance > 8
    if inner.sum() < 400:
        return None
    g = blurred(g.astype(np.float32), .86)
    dx = cv2.Sobel(g, cv2.CV_32F, 1, 0) * .25
    dy = cv2.Sobel(g, cv2.CV_32F, 0, 1) * .25
    power = dx**2 + dy**2
    if np.sqrt(power[inner].mean()) < 3.6:
        return None
    tensor = np.dstack([dx**2 - dy**2, 2 * dx * dy, power]) * mask[..., None]
    def coherence(sigma):
        a, b, energy = cv2.split(blurred(tensor, sigma))
        return np.median((np.hypot(a, b) / (energy + .1))[inner])
    return float(.45 * coherence(3) + .55 * coherence(9))


def texture_estimate(views, length):
    if length == "buzz":
        return "unknown"
    values = [v for view in views if (v := strand_flow(view)) is not None]
    if len(values) < 2 or np.ptp(values) > .34:
        return "unknown"
    # These are appearance bands, not a learned curl classifier. Compression,
    # close clipping or smoothing can make the underlying pattern ambiguous.
    score = np.median(values)
    if length == "short":
        # Short, aligned bristles have less directional coherence than
        # long straight strands. Require agreement across every view.
        return "straight" if min(values) > .53 and score > .57 else "unknown"
    if length == "unknown" and score < .48:
        return "unknown"
    if score >= .75:
        return "straight"
    if score >= .57:
        return "wavy"
    if score >= .36:
        return "curly"
    return "coily" if max(values) < .44 else "unknown"


def crown_coverage(top, front, length):
    """Estimate exposed scalp *appearance*, not follicle or strand density.

    Compare the central crown to this person's own visible skin and hair
    colours. Confidence of the segmenter alone does not count as density.
    """
    y, x = np.nonzero(top.hair > .5)
    if x.size < 800:
        return "unknown"
    x0, x1 = np.percentile(x, [2, 98])
    y0, y1 = np.percentile(y, [2, 98])
    if min(x1 - x0, y1 - y0) < 60:
        return "unknown"
    yy, xx = np.ogrid[:top.hair.shape[0], :top.hair.shape[1]]
    interior = ((xx - (x0+x1)*.5) / ((x1-x0)*.36))**2
    interior = interior + ((yy - (y0*.55+y1*.45)) / ((y1-y0)*.35))**2 < 1
    cheek = (abs(X) > .16) & (abs(X) < .34) & (Y > .07) & (Y < .24) & (front.skin > .72)
    if cheek.sum() < 120:
        return "unknown"
    # Down-weight absolute brightness. Bright reflections alone are not skin.
    lab = cv2.cvtColor(top.rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    face_lab = cv2.cvtColor(front.rgb, cv2.COLOR_RGB2LAB).astype(np.float32)
    skin_sample = np.median(face_lab[cheek], axis=0)
    roots = interior & (top.hair > .65)
    if roots.sum() < .24 * interior.sum():
        return "unknown"
    hair_sample = np.median(lab[roots], axis=0)
    axis = (skin_sample - hair_sample) * np.float32([.5, 1., 1.])
    contrast = float(np.linalg.norm(axis))
    if contrast < 18:
        return "unknown"
    samples = (lab[interior] - hair_sample) * np.float32([.5, 1., 1.])
    skin_distance = np.linalg.norm(samples - axis, axis=1)
    hair_distance = np.linalg.norm(samples, axis=1)
    similar = (skin_distance < .8 * hair_distance) & (skin_distance < .66 * contrast)
    warm = np.linalg.norm(samples[:, 1:] - axis[1:], axis=1) < 16
    visible = similar & (warm | (top.skin[interior] > .38))
    gaps = float(visible.mean())
    fraction = float((top.hair[interior] > .55).mean())
    if gaps > .10:
        return "light"
    if fraction < .76 or (lab[roots, 0] < 5).mean() > .42:
        return "unknown"
    if length == "buzz":
        return "average"
    # Do not recommend volume-heavy styles from a dark crown alone.
    front_coverage = ((front.hair > .65) & (abs(X) < .34) & (Y < -.12)).sum() / WIDTH**2
    if gaps < .012 and fraction > .97 and contrast > 35 and front_coverage > .285:
        return "full"
    return "average"


def outline_estimate(portrait, side):
    """Check the frontal hint against how far the hair falls in profile."""
    hint = estimate_hair(portrait.hair, portrait.visible, X, Y, WIDTH)
    length, sides = hint["length"], hint["sides"]
    # Examine hair that hangs low on the profile, scaled to the head width
    # rather than the image frame. This avoids requiring a visible ear.
    y, x = np.nonzero(side.hair > .55)
    width = max(1., np.ptp(np.percentile(x, [1, 99])))
    depth = (y - np.percentile(y, 1)) / width
    drape = ((depth > .8) & (depth < 1.05)).sum() / (.25 * width**2)
    frontal = (portrait.hair > .55) & (abs(X) < .30) & (Y < -.07)
    clear = (portrait.visible > 0) & (Y < -.07)
    border = cv2.erode(clear.astype(np.uint8), np.ones((11, 11), np.uint8),
                       borderType=cv2.BORDER_CONSTANT, borderValue=0)
    # Only the frame edge matters for truncation, not the brow line.
    clipped = np.count_nonzero((border == 0) & frontal & (Y < -.12)) > .04 * WIDTH
    if length == "buzz":
        return length, "close", hint["confidence"]
    if sides == "overEar" and drape < .065:
        sides = "unknown"
        if length == "long":
            length = "unknown"
    if length == "unknown" and not clipped and frontal.sum() > .17 * WIDTH**2:
        fringe = np.percentile(np.max(np.where(frontal, Y, -2), axis=0)[abs(X[0]) < .28], 90)
        depth_front = frontal.sum() / (.60 * WIDTH**2)
        # A tall, brushed-up shape by itself cannot establish strand length.
        if fringe > -.21 and sides == "overEar" and drape > .17 and depth_front > .48:
            length = "long"
        elif fringe > -.29 and drape > .085 and depth_front > .42:
            length = "medium"
        elif sides == "close" and depth_front < .44 and drape < .20:
            length = "short" if depth_front > .37 else "buzz"
    if sides == "unknown" and length != "long" and drape < .06:
        sides = "close"
    return length, sides, hint["confidence"]


def scan_hair(studio, source, side, crown):
    check_photos((source, side, crown))
    portrait = studio.portrait(source, "front photo")
    studio.segment(portrait)
    front = View(portrait.aligned, portrait.hair, portrait.skin)
    profile = extra_view(studio, side, "Side")
    top = extra_view(studio, crown, "Top")
    length, sides, certainty = outline_estimate(portrait, profile)
    hair = {
        "length": length,
        "sides": sides,
        "texture": texture_estimate((front, profile, top), length),
        "density": crown_coverage(top, front, length),
    }
    confidence = {key: "medium" if value != "unknown" else "low" for key, value in hair.items()}
    if length != "unknown":
        confidence["length"] = certainty
    if sides != "unknown" and sides in {"close", "overEar"} and certainty == "high":
        confidence["sides"] = "high"
    notes = []
    if length == "unknown":
        notes.append("Check how far your dry front hair reaches. The outline was unclear.")
    if sides == "unknown":
        notes.append("Check how much hair covers your temples and ears.")
    if hair["texture"] == "unknown":
        notes.append("The natural pattern was hard to see. Choose how your hair dries without styling.")
    if hair["density"] == "unknown":
        notes.append("Glare or low contrast can hide scalp visibility. Check coverage in even light.")
    evidence = "Front and side show the outline. The top view helps estimate visible coverage."
    return {"hair": hair, "confidence": confidence, "evidence": evidence, "notes": notes}
