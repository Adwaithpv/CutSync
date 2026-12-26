"""Self-contained, loopback HTTP regression test. Run from CutSync with python -m vision.smoke_test."""
import base64
import json
import socket
import threading
import time
from contextlib import contextmanager
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import cv2
import numpy as np
import uvicorn

from .app import app, decode, png
from .engine import N, WIDTH, X, Y
from .hair_profile import estimate_hair
from .hair_scan import View, crown_coverage, texture_estimate
from .silhouettes import suggest

SAMPLES = Path(__file__).parents[1] / "public" / "styles"


def sample(name):
    path = SAMPLES / f"{name}.png"
    return "data:image/png;base64," + base64.b64encode(path.read_bytes()).decode("ascii")


def check_hair_estimates(request):
    """Check the editable outline hints without assuming texture or density."""
    cases = {
        "buzz": ("buzz", "close"),
        "model": ("short", "close"),
        "crop": ("short", "close"),
        "quiff": ("medium", "full"),
        "curtains": ("long", "overEar"),
        "wolf": ("long", "overEar"),
    }
    for name, expected in cases.items():
        photo = decode(sample(name), "Selfie")
        mirror = cv2.resize(photo[:, ::-1], (370, 370), interpolation=cv2.INTER_AREA)
        analysis = request("/analyze", {"source": png(mirror)})
        assert analysis["closestStyle"] == name
        hair = analysis["hair"]
        assert (hair["length"], hair["sides"]) == expected, (name, hair)
        assert hair["confidence"] in {"medium", "high"} and hair["evidence"]
        assert hair["texture"] == hair["density"] == "unknown"

    cropped = decode(sample("model"), "Selfie")[80:]
    hair = request("/analyze", {"source": png(cropped)})["hair"]
    assert hair["length"] == "unknown" and hair["confidence"] == "low"

    # A missing top, a few weak pixels or a tall featureless silhouette
    # cannot justify a confident medium or long hair recommendation.
    visible = np.ones((N, N), np.uint8)
    sides = (abs(X) > .45) & (abs(X) < .65) & (Y > -.4) & (Y < .25)
    tall = (abs(X) < .40) & (Y < -.44) & (Y > -1.08)
    for mask in (np.zeros_like(X), sides.astype(np.float32), tall * .3, tall.astype(np.float32)):
        hint = estimate_hair(mask, visible, X, Y, WIDTH)
        assert hint["length"] == "unknown" and hint["confidence"] == "low", hint
    print("Hair length, sides, mirrored portraits and uncertain outlines verified.")


def check_multiple_views(request):
    """Use the bundled subject's actual side and top views over loopback."""
    def shot(path):
        image = cv2.imdecode(np.frombuffer(path.read_bytes(), np.uint8), cv2.IMREAD_COLOR)
        ok, encoded = cv2.imencode(".jpg", image, [cv2.IMWRITE_JPEG_QUALITY, 88])
        assert ok
        return "data:image/jpeg;base64," + base64.b64encode(encoded).decode("ascii")

    angles = SAMPLES.parent / "angles"
    body = {"source": shot(SAMPLES / "model.png"), "side": shot(angles / "side.jpg"),
            "crown": shot(angles / "crown.jpg")}
    result = request("/hair-scan", body)
    assert result["hair"] == {"length": "short", "sides": "close",
                              "texture": "straight", "density": "average"}, result
    assert set(result["confidence"]) == set(result["hair"])
    assert result["evidence"] and "base64" not in json.dumps(result)
    assert result["confidence"]["texture"] == result["confidence"]["density"] == "medium"

    # A repeated, front-facing, blank, invalid or absent extra view cannot
    # silently turn into a high-confidence suggestion.
    blank = png(np.zeros((220, 220, 3), np.uint8))
    mirror = png(decode(body["source"], "Selfie")[:, ::-1])
    for field, value in [("side", mirror), ("side", sample("quiff")),
                         ("crown", body["side"]), ("crown", blank), ("crown", "invalid")]:
        detail = request("/hair-scan", {**body, field: value}, 422)["detail"]
        assert ("Side" if field == "side" else "Top") in detail, detail
    assert request("/hair-scan", {"source": body["source"]}, 422)["detail"]

    # Hold the coverage geometry fixed while introducing a skin-coloured
    # gap, then remove colour contrast. Do not rely only on the mask area.
    skin = np.uint8([192, 143, 112])
    front = View(np.tile(skin, (N, N, 1)), np.ones_like(X), np.ones_like(X))
    mask = np.ones((192, 192), np.float32)
    top = View(np.full((192, 192, 3), 38, np.uint8), mask, 1 - mask)
    assert crown_coverage(top, front, "medium") == "full"
    top.rgb[:, 80:112] = skin
    assert crown_coverage(top, front, "medium") == "light"
    top.rgb[:] = skin
    assert crown_coverage(top, front, "medium") == "unknown"
    assert texture_estimate((front, top, top), "buzz") == "unknown"
    assert texture_estimate((top, top, top), "long") == "unknown"
    print("Three-view hair scan, visible coverage, duplicate and angle checks verified.")


def check_hairline(request):
    """Reproduce the old fringe seam and two loose patches under the ears."""
    original = decode(sample("curls"), "Selfie")

    def render(source, style):
        data = request("/transfer", {"source": png(source), "reference": sample(style)})
        result = decode(data["image"], "Selfie")
        lock = decode(data["mask"], "Selfie")[:, :, 0] > 0
        assert data["changedProtected"] == 0 and lock.any()
        assert np.array_equal(source[lock], result[lock])
        assert result.shape == source.shape and not np.array_equal(source, result)
        return result

    for size in (508, 305):
        # Exercise an ordinary upload and a small portrait in a tall frame.
        side, top = (0, 0) if size == 508 else (15, 32)
        photo = cv2.resize(original, (size, size), interpolation=cv2.INTER_AREA)
        if side:
            photo = cv2.copyMakeBorder(photo, top, 500 - size - top, side, side, cv2.BORDER_REPLICATE)
        result = render(photo, "curtains")
        change = (cv2.absdiff(photo, result).max(axis=2) > 12).astype(np.uint8)
        _, _, stats, centers = cv2.connectedComponentsWithStats(change)
        # Both of the old disconnected locks contained >100 changed pixels.
        islands = stats[1:, cv2.CC_STAT_AREA][centers[1:, 1] > top + .59 * size]
        assert not np.any(islands > 35), "Detached hair below the ears"
        # This strip of the bundled portrait is between the two hairlines
        # and the brows. A dark arc across it previously produced >45 levels
        # of vertical contrast, even after smoothing out individual pores.
        def px(value):
            return round(size * value / 508)
        gray = cv2.cvtColor(result, cv2.COLOR_RGB2GRAY)
        area = cv2.GaussianBlur(gray, (0, 0), 1.1)[
            top + px(157):top + px(188), side + px(212):side + px(302)]
        variation = np.percentile(np.ptp(area, axis=0), 95)
        assert variation < 34, f"Old hairline still visible ({variation})"
        print(f"Curtains at {size}px. No detached locks. Forehead contrast {variation:.1f}.")

    cropped = render(original, "buzz")
    crown = cropped[64:73, 233:262].astype(np.float32)
    assert np.mean(crown[:, :, 0] - crown[:, :, 2]) < 25, "Skin exposed above the new crown"


@contextmanager
def worker():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        server = uvicorn.Server(uvicorn.Config(app, log_level="warning", access_log=False))
        thread = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
        thread.start()
        try:
            for _ in range(400):
                if server.started:
                    break
                time.sleep(.05)
            assert server.started, "Local vision server did not start."
            yield f"http://127.0.0.1:{port}"
        finally:
            server.should_exit = True
            thread.join(10)


def run(url):
    def request(route, body=None, status=200):
        payload = json.dumps(body).encode() if body else None
        try:
            with urlopen(Request(url + route, payload, {"Content-Type": "application/json"}), timeout=45) as response:
                assert status == response.status
                return json.load(response)
        except HTTPError as e:
            message = e.read()
            assert status == e.code, message[:240]
            assert b"base64" not in message
            return json.loads(message)

    source = sample("model")
    src = decode(source, "Selfie")
    assert request("/health")["ok"]
    analysis = request("/analyze", {"source": source})
    assert analysis["shape"] in {"Heart", "Round", "Oval", "Oblong", "Square"}
    assert analysis["closestStyle"] == "model"
    assert analysis["hair"]["length"] == "short"
    check_hair_estimates(request)
    check_multiple_views(request)
    assert suggest(np.zeros((640, 640), np.float32)) is None
    assert suggest(np.ones((640, 640), np.float32)) is None
    for bad in ["invalid format", png(np.zeros((320, 320, 3), np.uint8)), "data:image/png;base64,XXXX"]:
        assert request("/analyze", {"source": bad}, 422)["detail"]
    assert request("/transfer", {"source": source, "reference": sample("crop"), "scale": 2}, 422)["detail"]
    assert request("/transfer", {"source": source, "reference": "invalid"}, 422)["detail"]
    baseline = None
    for name, settings in [("crop", {}), ("curtains", {}), ("part", {}), ("curls", {}), ("quiff", {}),
                           ("crop", {"scale": 1.02, "keepColor": False, "dx": .01, "dy": .02})]:
        t0 = time.perf_counter()
        data = request("/transfer", {"source": source, "reference": sample(name), **settings})
        output = decode(data["image"], "Selfie")
        lock = decode(data["mask"], "Selfie")[:, :, 0] > 0
        assert output.shape == src.shape
        assert int(lock.sum()) == data["protectedPixels"] > 10000
        assert data["changedProtected"] == 0
        assert np.array_equal(output[lock], src[lock])
        assert np.count_nonzero(np.any(output != src, axis=-1)) > 10000
        if name == "crop" and not settings:
            baseline = output
        else:
            assert not np.array_equal(output, baseline)
        print(f"{name} {time.perf_counter() - t0:.2f}s. {lock.sum()} protected pixels verified.")
    check_hairline(request)
    # A scene with multiple faces must not generate.
    two = cv2.hconcat([src, src])
    assert request("/analyze", {"source": png(two)}, 422)["detail"]
    print("All vision checks passed.")


if __name__ == "__main__":
    with worker() as url:
        run(url)
