"""Record system audio (WASAPI loopback of the default speaker) to a 48 kHz stereo WAV.
Usage: python loopback.py out.wav seconds
Stops early if the file <out.wav>.stop appears."""
import os
import sys
import wave

import numpy as np
import soundcard as sc

out, seconds = sys.argv[1], float(sys.argv[2])
rate = 48000
mic = sc.get_microphone(id=str(sc.default_speaker().name), include_loopback=True)
chunks = []
with mic.recorder(samplerate=rate, channels=2) as rec:
    print("RECORDING", flush=True)
    for _ in range(int(seconds * 10)):
        chunks.append(rec.record(numframes=rate // 10))
        if os.path.exists(out + ".stop"):
            break
data = np.clip(np.concatenate(chunks), -1, 1)
with wave.open(out, "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(rate)
    w.writeframes((data * 32767).astype("<i2").tobytes())
print("SAVED", out, len(data) / rate, "s peak", float(np.abs(data).max()), flush=True)
