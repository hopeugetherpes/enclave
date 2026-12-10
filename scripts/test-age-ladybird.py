"""Maintenance-only Ladybird UI smoke test (real browser, local DevTools).
Usage: python scripts/test-age-ladybird.py /path/to/ladybird [out/enclave.html]
The page is not modified on disk. A temporary profile and synthetic data are used.
Intercepts the download handoff to verify Blob bytes and filenames, not OS saving.
The DevTools port is local and is closed at the end of the test.
"""
import contextlib
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time

if len(sys.argv) not in (2, 3):
    raise SystemExit(__doc__)

browser = Path(sys.argv[1]).resolve(strict=True)
page = Path(sys.argv[2] if len(sys.argv) == 3 else "out/enclave.html").resolve(strict=True)
harness = Path(__file__).with_name("test-age-ladybird-ui.js").read_text()
with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]


def connect():
    for _ in range(100):
        try:
            return socket.create_connection(("127.0.0.1", port), timeout=60)
        except OSError:
            time.sleep(.1)
    raise RuntimeError("Ladybird DevTools did not start")


def run():
    with tempfile.TemporaryDirectory(prefix="enclave-ladybird-") as directory:
        path = Path(directory)
        with (path / "browser.log").open("w+") as log:
            env = dict(os.environ)
            if sys.platform.startswith("linux"):
                env.setdefault("QT_QPA_PLATFORM", "offscreen")
            proc = subprocess.Popen(
                [str(browser), "--headless=manual", f"--devtools={port}",
                 "--force-cpu-painting", "--temporary-profile", page.as_uri()],
                env=env, stdout=log, stderr=log,
            )
            try:
                time.sleep(2)
                with connect() as sock, sock.makefile("rb") as stream:
                    def receive():
                        size = bytearray()
                        while True:
                            char = stream.read(1)
                            if char == b":":
                                break
                            if not char:
                                raise EOFError("Ladybird disconnected")
                            size += char
                        return json.loads(stream.read(int(size)))

                    def send(message):
                        data = json.dumps(message).encode()
                        sock.sendall(str(len(data)).encode() + b":" + data)

                    def request(actor, kind, **params):
                        send({"to": actor, "type": kind, **params})
                        while True:
                            response = receive()
                            if response.get("from") == actor:
                                if response.get("error"):
                                    raise RuntimeError(response)
                                return response

                    receive()  # Root greeting
                    for _ in range(100):
                        tabs = request("root", "listTabs")["tabs"]
                        target = next((tab for tab in tabs if tab["url"] == page.as_uri()), None)
                        if target:
                            break
                        time.sleep(.1)
                    else:
                        raise RuntimeError("The offline page did not open")
                    watcher = request(target["actor"], "getWatcher")["actor"]
                    send({"to": watcher, "type": "watchTargets", "targetType": "frame"})
                    while True:
                        response = receive()
                        if response.get("type") == "target-available-form":
                            console = response["target"]["consoleActor"]
                            break

                    def evaluate(source):
                        send({"to": console, "type": "evaluateJSAsync", "text": source})
                        while True:
                            result = receive()
                            if result.get("from") == console and result.get("type") == "evaluationResult":
                                if result.get("hasException"):
                                    raise RuntimeError(result.get("exceptionMessage"))
                                return result["result"]

                    print(evaluate("navigator.userAgent"), flush=True)
                    # Ensure hydration has attached handlers before injecting test events.
                    for _ in range(100):
                        if evaluate('Boolean(document.querySelector("input[type=file]") && Object.keys(document.querySelector("input[type=file]")).some(k=>k.startsWith("__reactProps")))'):
                            break
                        time.sleep(.1)
                    else:
                        raise RuntimeError("Enclave did not hydrate")
                    evaluate(harness + '; "started"')
                    printed = 0
                    for _ in range(180):
                        time.sleep(1)
                        state = json.loads(evaluate("JSON.stringify(globalThis.__enclaveTest || null)"))
                        if state:
                            for line in state["logs"][printed:]:
                                print(line, flush=True)
                            printed = len(state["logs"])
                            if state["done"]:
                                if state.get("failed"):
                                    raise RuntimeError("Ladybird UI test failed")
                                return
                    raise TimeoutError("Ladybird UI test timed out")
            except Exception:
                log.seek(0)
                print(log.read()[-6000:], file=sys.stderr)
                raise
            finally:
                proc.terminate()
                with contextlib.suppress(subprocess.TimeoutExpired):
                    proc.wait(timeout=60)
                if proc.poll() is None:
                    proc.kill()


run()
