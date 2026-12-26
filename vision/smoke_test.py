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
from .silhouettes import suggest

SAMPLES = Path(__file__).parents[1] / "public" / "styles"


def sample(name):
    path = SAMPLES / f"{name}.png"
    return "data:image/png;base64," + base64.b64encode(path.read_bytes()).decode("ascii")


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
    for name in ("crop", "quiff", "wolf"):
        photo = decode(sample(name), "Reference")
        flip = cv2.resize(photo[:, ::-1], (370, 370), interpolation=cv2.INTER_AREA)
        assert request("/analyze", {"source": png(flip)})["closestStyle"] == name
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
    # A scene with multiple faces must not generate.
    two = cv2.hconcat([src, src])
    assert request("/analyze", {"source": png(two)}, 422)["detail"]
    print("All vision checks passed.")


if __name__ == "__main__":
    with worker() as url:
        run(url)
