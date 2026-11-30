"""Assemble the AccessBridge Edge demo video from real takes, slides and narration.

Usage: python artifacts/video/scripts/build.py <voice-dir-name> <out-name>
  e.g. python artifacts/video/scripts/build.py vo-gemini-Sulafat gemini

Every on-screen result comes from a real take recorded on the live site (artifacts/video/raw/*.mkv, with
*.events.json timelines). Time compression is always labelled "Sped up"; real-time waits show a timer.
Writes artifacts/video/final/accessbridge-edge-demo-<out-name>.mp4 and captions-<out-name>.srt, plus
artifacts/video/final/edl-<out-name>.json (what was cut from where).
"""
import json
import os
import re
import subprocess
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
V = os.path.join(ROOT, "artifacts", "video")
RAW, WORK, FINAL = os.path.join(V, "raw"), os.path.join(V, "work"), os.path.join(V, "final")
FFDIR = os.path.join(os.environ["LOCALAPPDATA"], "Microsoft", "WinGet", "Packages",
                     "Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe", "ffmpeg-9.1-full_build", "bin")
FF, FP = os.path.join(FFDIR, "ffmpeg.exe"), os.path.join(FFDIR, "ffprobe.exe")
FONT = os.path.join(WORK, "fonts", "AtkinsonHyperlegibleNext.ttf").replace("\\", "/").replace(":", "\\:")
voice, outname = sys.argv[1], sys.argv[2]
os.makedirs(FINAL, exist_ok=True)
seg_dir = os.path.join(WORK, f"seg-{outname}")
os.makedirs(seg_dir, exist_ok=True)


def run(args):
    r = subprocess.run([FF, "-y", "-hide_banner", "-loglevel", "error", *args], capture_output=True, text=True)
    if r.returncode:
        raise SystemExit("ffmpeg failed: " + r.stderr[-2000:])


def dur(path):
    return float(subprocess.check_output([FP, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path]).strip())


def ev(take):
    return json.load(open(os.path.join(RAW, f"{take}.events.json"), encoding="utf-8"))["events"]


def t_of(take, label, nth=0, **match):
    hits = [e for e in ev(take) if e["label"] == label and all(e.get(k) == v for k, v in match.items())]
    return hits[nth]["t"]


VO = {f"S{i}": os.path.join(RAW, voice, f"S{i}.wav") for i in range(1, 11)}
VO_TEXT = json.loads(subprocess.check_output(
    ["node", "-e", "import('./artifacts/video/scripts/vo-lines.mjs').then(m=>console.log(JSON.stringify(m.VO)))"], cwd=ROOT))

LABEL = ("drawbox=x=40:y=36:w={w}:h=74:color=black@0.85:t=fill,"
         "drawtext=fontfile='{font}':text='{text}':x=62:y=50:fontsize=44:fontcolor=white")
BASE = "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:white,fps=30,format=yuv420p"


def label(text):
    return LABEL.format(w=44 + 25 * len(text), font=FONT, text=text)


segments = []  # (scene, path, duration, note)


def add(scene, name, vf_input, vf, d, note):
    out = os.path.join(seg_dir, f"{len(segments):02d}-{scene}-{name}.mp4")
    run([*vf_input, "-vf", vf, "-t", f"{d:.3f}", "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-r", "30", out])
    segments.append((scene, out, dur(out), note))


def still(scene, png, d, extra=""):
    vf = BASE + ("," + extra if extra else "")
    add(scene, os.path.basename(png).split(".")[0], ["-loop", "1", "-i", png], vf, d, f"still {os.path.basename(png)}")


def pan(scene, png, d):
    h = int(subprocess.check_output([FP, "-v", "error", "-show_entries", "stream=height", "-of", "csv=p=0", png]).strip())
    hold = 1.5
    vf = f"crop=1920:1080:0:'min(max(0,(t-{hold})/({d}-2*{hold}))*{h - 1080},{h - 1080})',fps=30,format=yuv420p"
    add(scene, "pan", ["-loop", "1", "-i", png], vf, d, f"pan over {os.path.basename(png)} (screenshot of the live page)")


def clip(scene, take, start, end, speed=1.0, text=None, timer=False, pad_end=0.0, crop=None):
    src = os.path.join(RAW, f"{take}.mkv")
    cr = f"crop={crop[2]}:{crop[3]}:{crop[0]}:{crop[1]}," if crop else ""
    vf = f"trim=start={start:.3f}:end={end:.3f},setpts=(PTS-STARTPTS)/{speed},{cr}{BASE}"
    if speed != 1:
        vf += "," + label(text or f"Sped up {speed:g}×")
    elif text:
        vf += "," + label(text)
    if timer:
        vf += (f",drawbox=x=40:y=124:w=470:h=74:color=black@0.85:t=fill,drawtext=fontfile='{FONT}':"
               "text='Real time %{eif\\:t\\:d} s':x=62:y=138:fontsize=44:fontcolor=white")
    if pad_end:
        vf += f",tpad=stop_mode=clone:stop_duration={pad_end:.3f}"
    d = (end - start) / speed + pad_end
    add(scene, f"{take}-{int(start)}", ["-i", src], vf, d, f"{take} {start:.2f}-{end:.2f} s at {speed:g}x" + (" +timer" if timer else "") + (f" crop {crop}" if crop else ""))


# ---------- scene plan ----------
A = "takeA1"
a_click, a_read, a_make, a_first, a_done = (t_of(A, "flyer_click"), t_of(A, "flyer_read"), t_of(A, "make_click"),
                                            t_of(A, "first_step"), t_of(A, "done"))
a_show, a_show_done = t_of(A, "show_where"), t_of(A, "show_where_done")
a_ask1, a_ans1, a_ask2, a_ans2 = t_of(A, "ask_click", 0), t_of(A, "ask_answer", 0), t_of(A, "ask_click", 1), t_of(A, "ask_answer", 1)

plan = {
    "S1": lambda: still("S1", os.path.join(WORK, "s1.png"), 10),
    "S2": lambda: (still("S2", os.path.join(WORK, "s2a.png"), 3.5), still("S2", os.path.join(WORK, "s2b.png"), 7)),
    "S3": lambda: pan("S3", os.path.join(RAW, "s3-landing-full.png"), 12),
    "S4": lambda: (
        clip("S4", A, a_click - 1.5, a_click + 1.5),
        clip("S4", A, a_click + 1.5, a_read + 0.5, speed=10),
        clip("S4", A, a_read + 0.5, a_make),
        clip("S4", A, a_make, a_first + 1.5, timer=True),
        clip("S4", A, a_first + 1.5, a_done, speed=8),
        clip("S4", A, a_done, a_done + 1.0),  # ends before the scroll that would show step 3 (never flagged in this take)
    ),
    "S5": lambda: (
        clip("S5", A, a_show + 0.2, a_show_done - 0.1, crop=(0, 440, 1030, 390)),  # step 2 card only; ends before the scroll to Ask
        clip("S5", "take-b", t_of("take-b", "first_step") - 0.5, t_of("take-b", "warning_shown")),
        *([clip("S5", "owner", *S9_UNKNOWNS)] if S9_UNKNOWNS else []),
    ),
    "S6": lambda: (
        clip("S6", A, a_ask1 - 2.0, a_ans1, speed=3),
        clip("S6", A, a_ans1, a_ans1 + 4.0),
        clip("S6", A, a_ask2 - 1.0, a_ans2, speed=3),
        clip("S6", A, a_ans2, a_ans2 + 4.0),
    ),
    "S7": lambda: clip("S7", S7_TAKE, *S7_CUT) if S7_CUT else still("S7", os.path.join(WORK, "s9-placeholder.png"), 11),
    "S8": lambda: clip("S8", "take-s8", t_of("take-s8", "offline_banner") - 1.0, t_of("take-s8", "basic_reading") + 6.0)
    if os.path.exists(os.path.join(RAW, "take-s8.events.json")) else still("S8", os.path.join(WORK, "s9-placeholder.png"), 10),
    "S9": lambda: clip("S9", "owner", *S9_MAIN, speed=S9_SPEED) if S9_MAIN else still("S9", os.path.join(WORK, "s9-placeholder.png"), 12),
    "S10": lambda: (still("S10", os.path.join(V, "architecture-1080p.png"), 6), still("S10", os.path.join(V, "numbers-1080p.png"), 6),
                    still("S10", os.path.join(WORK, "s10-end.png"), 5)),
}
S7_SPEECH = 7.0
S9 = json.load(open(os.path.join(RAW, "owner.cuts.json"))) if os.path.exists(os.path.join(RAW, "owner.cuts.json")) else {}
S9_MAIN, S9_SPEED, S9_UNKNOWNS, S7_CUT = S9.get("s9"), S9.get("s9_speed", 1.0), S9.get("unknowns"), S9.get("s7")
S7_TAKE = S9.get("s7_take", "owner")

# VO offsets inside each scene (seconds); S4 narration starts when the photo has been read.
VO_AT = {"S1": 0.6, "S2": 0.5, "S3": 0.8, "S4": 3.0 + (a_read + 0.5 - a_click - 1.5) / 10, "S5": 0.5, "S6": 0.4, "S7": 0.3,
         "S8": 0.5, "S9": 0.5, "S10": 0.5}

timeline, t = [], 0.0
SCENES = [f"S{i}" for i in range(1, 11) if not (f"S{i}" == "S7" and not S7_CUT)]  # S7 dropped: no speech voice on this PC
for scene in SCENES:
    first = len(segments)
    plan[scene]()
    sd = sum(d for _, _, d, _ in segments[first:])
    need = VO_AT[scene] + dur(VO[scene]) + 0.6
    if sd < need:  # hold the last frame; never cuts a step mid-appearance
        sc, p, d, note = segments[-1]
        held = p.replace(".mp4", "-hold.mp4")
        run(["-i", p, "-vf", f"tpad=stop_mode=clone:stop_duration={need - sd:.3f}", "-an", "-c:v", "libx264", "-crf", "18", held])
        segments[-1] = (sc, held, dur(held), note + f" +hold {need - sd:.2f} s")
        sd = need
    timeline.append({"scene": scene, "start": round(t, 3), "duration": round(sd, 3), "vo_at": round(t + VO_AT[scene], 3),
                     "vo_dur": round(dur(VO[scene]), 3)})
    t += sd

total = t
print(f"total {total:.2f} s")
if total > 175:
    raise SystemExit(f"Too long: {total:.1f} s > 175 s")

# ---------- captions ----------
def chunks(text, limit=58):
    parts = re.split(r"(?<=[.?!,])\s+", text)
    out, cur = [], ""
    for p in parts:
        if cur and len(cur) + 1 + len(p) > limit:
            out.append(cur)
            cur = p
        else:
            cur = (cur + " " + p).strip()
    if cur:
        out.append(cur)
    return out


def ts(x, srt):
    h, m, s = int(x // 3600), int(x % 3600 // 60), x % 60
    return f"{h:02d}:{m:02d}:{s:06.3f}".replace(".", ",") if srt else f"{h}:{m:02d}:{s:05.2f}"


cues = []
for row in timeline:
    parts = chunks(VO_TEXT[row["scene"]])
    total_chars = sum(len(p) for p in parts)
    x = row["vo_at"]
    for p in parts:
        d = row["vo_dur"] * len(p) / total_chars
        cues.append((x, x + d, p))
        x += d

with open(os.path.join(FINAL, f"captions-{outname}.srt"), "w", encoding="utf-8") as f:
    for i, (a, b, txt) in enumerate(cues, 1):
        f.write(f"{i}\n{ts(a, True)} --> {ts(b, True)}\n{txt}\n\n")

ass = os.path.join(WORK, f"captions-{outname}.ass")
with open(ass, "w", encoding="utf-8") as f:
    f.write("[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\nWrapStyle: 0\n\n[V4+ Styles]\n"
            "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, "
            "StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n"
            "Style: Cap,Atkinson Hyperlegible Next,50,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,3,14,0,2,"
            "160,160,46,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n")
    for a, b, txt in cues:
        f.write(f"Dialogue: 0,{ts(a, False)},{ts(b, False)},Cap,,0,0,0,,{txt}\n")

# ---------- video concat ----------
lst = os.path.join(seg_dir, "list.txt")
with open(lst, "w") as f:
    for _, p, _, _ in segments:
        f.write(f"file '{p}'\n")
silent = os.path.join(seg_dir, "video.mp4")
run(["-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", silent])

# ---------- audio ----------
inputs, filters, n = [], [], 0
for row in timeline:
    inputs += ["-i", VO[row["scene"]]]
    filters.append(f"[{n}:a]aresample=48000,aformat=channel_layouts=stereo,adelay={int(row['vo_at'] * 1000)}:all=1[a{n}]")
    n += 1
s7 = next((r for r in timeline if r["scene"] == "S7"), None)
speech = os.path.join(RAW, f"{S7_TAKE}.wav")
if S7_CUT and os.path.exists(speech):
    # owner.wav and owner.mkv start together (audio first, video ~audio_and_video_started later)
    off = t_of(S7_TAKE, "audio_and_video_started")
    a0, a1 = S7_CUT[0] + off, S7_CUT[1] + off
    inputs += ["-i", speech]
    filters.append(f"[{n}:a]atrim={a0:.3f}:{a1:.3f},asetpts=PTS-STARTPTS,afade=t=in:d=0.3,afade=t=out:st={a1 - a0 - 0.6:.3f}:d=0.6,"
                   f"aresample=48000,adelay={int(s7['start'] * 1000)}:all=1[a{n}]")
    n += 1
mix = "".join(f"[a{i}]" for i in range(n)) + f"amix=inputs={n}:normalize=0,alimiter=limit=0.95,apad=whole_dur={total:.3f}[aout]"
audio = os.path.join(seg_dir, "audio.wav")
run([*inputs, "-filter_complex", ";".join(filters) + ";" + mix, "-map", "[aout]", "-t", f"{total:.3f}", audio])

# ---------- final ----------
out = os.path.join(FINAL, f"accessbridge-edge-demo-{outname}.mp4")
fontsdir = os.path.join(WORK, "fonts").replace("\\", "/").replace(":", "\\:")
assf = ass.replace("\\", "/").replace(":", "\\:")
run(["-i", silent, "-i", audio, "-vf", f"subtitles='{assf}':fontsdir='{fontsdir}'", "-c:v", "libx264", "-preset", "slow", "-crf", "18",
     "-profile:v", "high", "-pix_fmt", "yuv420p", "-r", "30", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart",
     "-t", f"{total:.3f}", out])
json.dump({"voice": voice, "total": total, "timeline": timeline,
           "segments": [{"scene": s, "file": os.path.basename(p), "duration": round(d, 3), "source": note} for s, p, d, note in segments]},
          open(os.path.join(FINAL, f"edl-{outname}.json"), "w"), indent=1)
print("wrote", out, f"{dur(out):.2f} s")
