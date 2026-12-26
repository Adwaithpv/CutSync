"""Editable estimates from the visible outline of an aligned, frontal portrait."""
import cv2
import numpy as np

from .silhouettes import rank


def estimate_hair(mask, visible, x, y, width):
    """Use cheek width as a scale. All lengths below describe the *outline*.

    Styling, curl shrinkage and camera angle can all change that outline.
    Never infer fibre type, density, a measured strand length or a diagnosis.
    """
    def result(evidence, length="unknown", sides="unknown", confidence="low"):
        return {"length": length, "sides": sides, "texture": "unknown", "density": "unknown",
                "confidence": confidence, "evidence": evidence}

    hair = mask > .55
    front = hair & (abs(x) < .30) & (y < -.07)
    # Visible scalp at the sides alone says little about available top length.
    if front.sum() < .10 * width**2 or front.any(axis=0).sum() < .48 * width:
        return result("I can’t see enough of the top and front. Check your length below.")
    frame = cv2.erode(visible, np.ones((11, 11), np.uint8),
                      borderType=cv2.BORDER_CONSTANT, borderValue=0)
    if np.count_nonzero(hair & (frame == 0) & (y < .08)) > .04 * width:
        return result("Some hair reaches the edge of the photo. Check the top and sides.")

    # Compare the two temples separately. A lock falling on only one side
    # cannot demonstrate enough hair to drape over both ears.
    temples, ears = [], []
    for sign in (-1, 1):
        side = x * sign
        temples.append(np.count_nonzero(hair & (side > .48) & (y > -.32) & (y < .03)) / width**2)
        ears.append(np.count_nonzero(hair & (side > .50) & (y > 0) & (y < .43)) / width**2)
    if min(ears) > .012 and min(temples) > .06:
        sides = "overEar"
    elif min(temples) > .033:
        sides = "full"
    elif max(temples) < .035 and max(ears) < .01:
        sides = "close"
    else:
        sides = "unknown"

    # Mean depth of the central silhouette and the lower edge of the fringe.
    depth = front.sum() / (.60 * width**2)
    edge = np.max(np.where(front, y, -2), axis=0)
    fringe = np.percentile(edge[edge > -2], 90)
    matches = rank(mask)
    error, closest = matches[0] if matches else (1., None)
    margin = matches[1][0] - error if len(matches) > 1 else 0.
    strong = error < .14 and margin > .06
    confidence = "high" if error < .06 and strong else "medium"

    # A compact crown and very little hair outside both temples can indicate
    # a buzz even if the library index is unavailable. Err on the short side.
    compact = depth < .37 and max(temples) < .021
    matched_buzz = strong and closest == "buzz" and depth < .42
    if sides == "close" and fringe < -.32 and (compact or matched_buzz):
        return result("The top and both sides look closely clipped.", "buzz", sides, confidence)
    if strong and closest in {"curtains", "waves", "wolf"} and sides == "overEar" and depth > .38:
        return result("The outline extends over both ears and matches a longer cut.",
                      "long", sides, confidence)
    if sides == "overEar" and min(ears) > .045 and depth > .4 and fringe > -.3:
        return result("Hair falls towards the brows and past both ears.", "long", sides, "medium")
    # A tall outline by itself could be a short, styled crop. Require a clear
    # match across the whole head before suggesting more top length.
    if strong and closest in {"quiff", "slick", "curls"} and depth > .4 and sides != "overEar":
        return result("The top and sides resemble a medium cut. Check the front length when loose.",
                      "medium", sides, "medium")
    if strong and closest in {"crop", "model", "ivy", "part", "spikes"} and sides != "overEar":
        return result("The top and sides match a short cut.", "short", sides, confidence)
    if sides == "close" and depth < .47 and fringe < -.33:
        return result("The sides look close. Check whether the top is buzzed or a little longer.",
                      "buzz" if depth < .37 else "short", sides, "low")
    return result("I can’t tell how far the front reaches when loose. Check your length below.",
                  sides=sides)
