"""Record system audio (WASAPI loopback) and the default microphone to two WAV files.

Usage: python record_audio.py <system.wav> <mic.wav>
Prints "START <name> <epoch seconds>" when each stream begins; stops when stdin closes.
"""
import sys
import threading
import time
import wave

import numpy as np
import soundcard as sc

RATE = 48000
BLOCK = RATE // 20


def record(device, path, name, stop):
    with wave.open(path, "wb") as out, device.recorder(samplerate=RATE, channels=2) as rec:
        out.setnchannels(2)
        out.setsampwidth(2)
        out.setframerate(RATE)
        print(f"START {name} {time.time():.3f}", flush=True)
        while not stop.is_set():
            data = rec.record(numframes=BLOCK)
            out.writeframes((np.clip(data, -1, 1) * 32767).astype("<i2").tobytes())


def main():
    system_path, mic_path = sys.argv[1], sys.argv[2]
    stop = threading.Event()
    loopback = sc.get_microphone(id=str(sc.default_speaker().name), include_loopback=True)
    threads = [
        threading.Thread(target=record, args=(loopback, system_path, "system", stop)),
        threading.Thread(target=record, args=(sc.default_microphone(), mic_path, "mic", stop)),
    ]
    for thread in threads:
        thread.start()
    sys.stdin.read()
    stop.set()
    for thread in threads:
        thread.join()


if __name__ == "__main__":
    main()
