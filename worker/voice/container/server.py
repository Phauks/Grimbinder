"""Turns one phrase into Bella's voice: POST /line {"voice", "text", "speed"} answers an MP3.

One phrase at a time, on every core the container has. The Worker in front
(worker/voice/service.ts) keeps every phrase it gets, so each is made once.
"""

import io
import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np
import onnxruntime as ort
import soundfile as sf
from kokoro_onnx import Kokoro

# Samples quieter than this at either end are silence; the app puts the pauses in itself.
QUIET = 0.01
LEAD, TAIL = 0.03, 0.06

# As many threads as the container has cores: left alone, the runtime counts the whole machine's
# and they get in each other's way (twice as slow in a test on one core).
options = ort.SessionOptions()
options.intra_op_num_threads = len(os.sched_getaffinity(0))
options.inter_op_num_threads = 1
session = ort.InferenceSession(
    "kokoro-v1.0.onnx", options, providers=["CPUExecutionProvider"]
)
kokoro = Kokoro.from_session(session, "voices-v1.0.bin")
making = threading.Lock()


def trimmed(samples, rate):
    """The phrase without the silence round it, a breath left at each end."""
    loud = np.where(np.abs(samples) > QUIET)[0]
    if len(loud) == 0:
        return samples
    return samples[max(0, loud[0] - int(rate * LEAD)) : loud[-1] + int(rate * TAIL)]


def make(text, voice, speed):
    with making:
        samples, rate = kokoro.create(text, voice=voice, speed=speed, lang="en-us")
    out = io.BytesIO()
    sf.write(out, trimmed(samples, rate), rate, format="MP3")
    return out.getvalue()


class Lines(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def answer(self, status, body, kind="text/plain"):
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self.answer(200, b"ready")

    def do_POST(self):
        length = int(self.headers.get("Content-Length") or 0)
        try:
            ask = json.loads(self.rfile.read(length))
            body = make(ask["text"], ask["voice"], float(ask["speed"]))
        except Exception as error:  # noqa: BLE001 one bad phrase must not stop the rest
            # Never the text: these logs are kept.
            print("line failed:", type(error).__name__)
            self.answer(500, b"failed")
            return
        self.answer(200, body, "audio/mpeg")

    def log_message(self, *args):
        pass


# Listens only once the model is loaded, so an open port means ready.
ThreadingHTTPServer(("0.0.0.0", 8080), Lines).serve_forever()
