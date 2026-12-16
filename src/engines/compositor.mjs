import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { sanitizeSvg } from "./svg-dom.mjs";
import { bgmFilters, resolveBgmTiming } from "./bgm-timing.mjs";
import { hasValidPngChunks, readImageDimensions } from "./png-inspect.mjs";
import {
  getChromeBinaryPath,
  getEnhancedPath,
  getFfprobePath,
  requireFfmpeg,
  requirePythonWithPillow,
} from "./runtime-env.mjs";

const execFileAsync = promisify(execFile);

const PY_COMPOSITE_SCRIPT = `
import sys, json, math
from PIL import Image, ImageEnhance, ImageFilter

spec = json.loads(sys.stdin.read())
W = int(spec["canvasWidth"])
H = int(spec["canvasHeight"])
bg = spec.get("canvasBg") or "transparent"

if bg == "transparent":
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
else:
    hex_c = bg.lstrip("#")
    if len(hex_c) == 6:
        r, g, b = int(hex_c[0:2], 16), int(hex_c[2:4], 16), int(hex_c[4:6], 16)
        canvas = Image.new("RGBA", (W, H), (r, g, b, 255))
    else:
        canvas = Image.new("RGBA", (W, H), (13, 14, 18, 255))

for layer in spec.get("layers", []):
    if not layer.get("visible", True):
        continue
    p = layer.get("path")
    if not p:
        continue
    im = Image.open(p).convert("RGBA")
    if im.size != (W, H):
        im = im.resize((W, H), Image.Resampling.LANCZOS)

    brightness = float(layer.get("brightness", 1.0))
    contrast = float(layer.get("contrast", 1.0))
    saturation = float(layer.get("saturation", 1.0))
    if brightness != 1.0 or contrast != 1.0 or saturation != 1.0:
        alpha = im.getchannel("A")
        rgb = im.convert("RGB")
        if brightness != 1.0:
            rgb = ImageEnhance.Brightness(rgb).enhance(brightness)
        if contrast != 1.0:
            rgb = ImageEnhance.Contrast(rgb).enhance(contrast)
        if saturation != 1.0:
            rgb = ImageEnhance.Color(rgb).enhance(saturation)
        im = rgb.convert("RGBA")
        im.putalpha(alpha)

    blur = float(layer.get("blur", 0.0))
    feather = float(layer.get("feather", 0.0))
    total_blur = blur + (feather * 0.28 if feather > 0 else 0.0)
    if total_blur > 0.05:
        im = im.filter(ImageFilter.GaussianBlur(radius=total_blur))

    opacity = max(0.0, min(1.0, float(layer.get("opacity", 1.0))))
    if opacity < 1.0:
        a = im.getchannel("A").point(lambda px: int(px * opacity))
        im.putalpha(a)

    box = layer.get("contentBox") or {"x": 0, "y": 0, "w": W, "h": H}
    cx = float(box["x"]) + float(box["w"]) / 2.0
    cy = float(box["y"]) + float(box["h"]) / 2.0
    tx = float(layer.get("x", 0.0))
    ty = float(layer.get("y", 0.0))
    scale = max(0.05, float(layer.get("scale", 1.0)))
    rot_deg = float(layer.get("rotation", 0.0))
    flip_x = -1.0 if layer.get("flipX") else 1.0
    flip_y = -1.0 if layer.get("flipY") else 1.0

    rad = math.radians(-rot_deg)
    cos_r = math.cos(rad)
    sin_r = math.sin(rad)
    inv_sx = 1.0 / (scale * flip_x)
    inv_sy = 1.0 / (scale * flip_y)
    a = inv_sx * cos_r
    b = -inv_sx * sin_r
    d = inv_sy * sin_r
    e = inv_sy * cos_r
    ox = cx + tx
    oy = cy + ty
    c = cx - (a * ox + b * oy)
    f = cy - (d * ox + e * oy)

    if abs(tx) > 0.01 or abs(ty) > 0.01 or abs(scale - 1.0) > 0.001 or abs(rot_deg) > 0.01 or flip_x < 0 or flip_y < 0:
        transformed = im.transform((W, H), Image.Transform.AFFINE, (a, b, c, d, e, f), resample=Image.Resampling.BICUBIC)
    else:
        transformed = im

    canvas = Image.alpha_composite(canvas, transformed)

out_path = spec["outPath"]
canvas.save(out_path, "PNG")
print(json.dumps({"ok": True, "width": W, "height": H, "outPath": out_path}))
`;

const PY_CROP_SCRIPT = `
import sys, json
from PIL import Image

spec = json.loads(sys.stdin.read())
im = Image.open(spec["inPath"]).convert("RGBA")
W, H = im.size
x = max(0, min(W - 1, int(round(spec["x"]))))
y = max(0, min(H - 1, int(round(spec["y"]))))
w = max(8, min(W - x, int(round(spec["w"]))))
h = max(8, min(H - y, int(round(spec["h"]))))
cropped = im.crop((x, y, x + w, y + h))
cropped.save(spec["outPath"], "PNG")
print(json.dumps({"ok": True, "width": w, "height": h, "outPath": spec["outPath"]}))
`;

const PY_SLICE_STICKERS_SCRIPT = `
import sys, json, os
from collections import deque
from PIL import Image

spec = json.loads(sys.stdin.read())
im = Image.open(spec["sheetPath"]).convert("RGBA")
W, H = im.size
out_dir = spec["outDir"]
os.makedirs(out_dir, exist_ok=True)

scale = max(1, int(max(W, H) / 220))
sw, sh = max(1, W // scale), max(1, H // scale)
small_a = im.getchannel("A").resize((sw, sh), Image.Resampling.BILINEAR)
px = small_a.load()

visited = [[False]*sw for _ in range(sh)]
boxes = []
for y in range(sh):
    for x in range(sw):
        if px[x, y] > 18 and not visited[y][x]:
            q = deque([(x, y)])
            visited[y][x] = True
            minx = maxx = x
            miny = maxy = y
            area = 0
            while q:
                cx, cy = q.popleft()
                area += 1
                if cx < minx: minx = cx
                if cx > maxx: maxx = cx
                if cy < miny: miny = cy
                if cy > maxy: maxy = cy
                for dx, dy in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(-1,-1),(1,-1),(-1,1)):
                    nx, ny = cx + dx, cy + dy
                    if 0 <= nx < sw and 0 <= ny < sh and not visited[ny][nx] and px[nx, ny] > 18:
                        visited[ny][nx] = True
                        q.append((nx, ny))
            if area >= 28:
                boxes.append((minx, miny, maxx + 1, maxy + 1))

boxes.sort(key=lambda b: (b[1] // max(1, sh // 4), b[0]))
results = []
pad = 12
for idx, (x0, y0, x1, y1) in enumerate(boxes[:12]):
    rx0 = max(0, x0 * scale - pad)
    ry0 = max(0, y0 * scale - pad)
    rx1 = min(W, x1 * scale + pad)
    ry1 = min(H, y1 * scale + pad)
    sub = im.crop((rx0, ry0, rx1, ry1))
    bbox = sub.getchannel("A").getbbox()
    if bbox:
        bx0 = max(0, bbox[0] - 8)
        by0 = max(0, bbox[1] - 8)
        bx1 = min(sub.width, bbox[2] + 8)
        by1 = min(sub.height, bbox[3] + 8)
        sub = sub.crop((bx0, by0, bx1, by1))
    outp = os.path.join(out_dir, f"sticker_{idx+1:02d}.png")
    sub.save(outp, "PNG")
    results.append({"index": idx + 1, "path": outp, "width": sub.width, "height": sub.height})

print(json.dumps({"ok": True, "count": len(results), "stickers": results}))
`;

const PY_PARALLAX_VIDEO_SCRIPT = `
import sys, json, math, subprocess
from PIL import Image, ImageEnhance, ImageFilter

spec = json.loads(sys.stdin.read())
W = int(spec["width"])
H = int(spec["height"])
W = W - (W % 2)
H = H - (H % 2)
fps = int(spec.get("fps", 30))
dur = float(spec.get("durationSec", 4.0))
total_frames = max(12, int(round(fps * dur)))
motion = spec.get("motion", "orbit")
intensity = float(spec.get("intensity", 1.0))
out_path = spec["outPath"]
ffmpeg_bin = spec.get("ffmpegPath") or "ffmpeg"
bg = spec.get("canvasBg") or "#0d0e12"

hex_c = bg.lstrip("#")
bg_rgba = (13, 14, 18, 255)
if len(hex_c) == 6:
    bg_rgba = (int(hex_c[0:2], 16), int(hex_c[2:4], 16), int(hex_c[4:6], 16), 255)

layers = []
for idx, l in enumerate(spec.get("layers", [])):
    if not l.get("visible", True):
        continue
    im = Image.open(l["path"]).convert("RGBA")
    if im.size != (W, H):
        im = im.resize((W, H), Image.Resampling.LANCZOS)

    # Apply the exact same grading, blur/feather, opacity, and static layer transform as PY_COMPOSITE_SCRIPT
    brightness = float(l.get("brightness", 1.0))
    contrast = float(l.get("contrast", 1.0))
    saturation = float(l.get("saturation", 1.0))
    if brightness != 1.0 or contrast != 1.0 or saturation != 1.0:
        alpha = im.getchannel("A")
        rgb = im.convert("RGB")
        if brightness != 1.0:
            rgb = ImageEnhance.Brightness(rgb).enhance(brightness)
        if contrast != 1.0:
            rgb = ImageEnhance.Contrast(rgb).enhance(contrast)
        if saturation != 1.0:
            rgb = ImageEnhance.Color(rgb).enhance(saturation)
        im = rgb.convert("RGBA")
        im.putalpha(alpha)

    blur = float(l.get("blur", 0.0))
    feather = float(l.get("feather", 0.0))
    total_blur = blur + (feather * 0.28 if feather > 0 else 0.0)
    if total_blur > 0.05:
        im = im.filter(ImageFilter.GaussianBlur(radius=total_blur))

    opacity = max(0.0, min(1.0, float(l.get("opacity", 1.0))))
    if opacity < 1.0:
        im.putalpha(im.getchannel("A").point(lambda p: int(p * opacity)))

    box = l.get("contentBox") or {"x": 0, "y": 0, "w": W, "h": H}
    cx = float(box["x"]) + float(box["w"]) / 2.0
    cy = float(box["y"]) + float(box["h"]) / 2.0
    tx = float(l.get("x", 0.0))
    ty = float(l.get("y", 0.0))
    scale = max(0.05, float(l.get("scale", 1.0)))
    rot_deg = float(l.get("rotation", 0.0))
    flip_x = -1.0 if l.get("flipX") else 1.0
    flip_y = -1.0 if l.get("flipY") else 1.0

    if abs(tx) > 0.01 or abs(ty) > 0.01 or abs(scale - 1.0) > 0.001 or abs(rot_deg) > 0.01 or flip_x < 0 or flip_y < 0:
        rad = math.radians(-rot_deg)
        cos_r = math.cos(rad)
        sin_r = math.sin(rad)
        inv_sx = 1.0 / (scale * flip_x)
        inv_sy = 1.0 / (scale * flip_y)
        a = inv_sx * cos_r
        b = -inv_sx * sin_r
        d = inv_sy * sin_r
        e = inv_sy * cos_r
        ox = cx + tx
        oy = cy + ty
        c = cx - (a * ox + b * oy)
        f = cy - (d * ox + e * oy)
        im = im.transform((W, H), Image.Transform.AFFINE, (a, b, c, d, e, f), resample=Image.Resampling.BICUBIC)

    layers.append({
        "im": im,
        "depth": float(l.get("depth", idx)),
    })

if not layers:
    raise RuntimeError("No visible layers for parallax render")

max_d = max(1.0, max(l["depth"] for l in layers))

cmd = [
    ffmpeg_bin, "-hide_banner", "-loglevel", "error", "-y",
    "-f", "rawvideo", "-pix_fmt", "rgb24",
    "-s", f"{W}x{H}", "-r", str(fps),
    "-i", "-",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "veryfast", "-crf", "18",
    "-movflags", "+faststart",
    out_path
]
proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)

for fidx in range(total_frames):
    t = fidx / float(total_frames)
    angle = t * 2.0 * math.pi
    frame = Image.new("RGBA", (W, H), bg_rgba)

    for l in layers:
        d_norm = l["depth"] / max_d
        overscan = 1.08 + 0.06 * intensity
        dx = 0.0
        dy = 0.0
        z_scale = overscan

        if motion == "orbit":
            amp_x = (W * 0.038) * intensity * (d_norm - 0.35)
            amp_y = (H * 0.024) * intensity * (d_norm - 0.35)
            dx = math.sin(angle) * amp_x
            dy = math.cos(angle) * amp_y
            z_scale = overscan + 0.025 * intensity * math.sin(angle) * d_norm
        elif motion == "dolly-in":
            prog = 0.5 - 0.5 * math.cos(angle)
            z_scale = 1.02 + prog * (0.06 + 0.14 * d_norm) * intensity
            dy = -prog * (H * 0.015) * d_norm * intensity
        elif motion == "pan-horizontal":
            wave = math.sin(angle)
            dx = wave * (W * 0.05) * intensity * (d_norm - 0.25)
        elif motion == "float-breathe":
            dy = math.sin(angle + d_norm * 1.4) * (H * 0.026) * intensity * (0.25 + d_norm)
            dx = math.cos(angle * 0.5 + d_norm) * (W * 0.014) * intensity * d_norm
            z_scale = overscan + 0.02 * math.sin(angle) * d_norm
        elif motion == "dramatic-reveal":
            ease = 1.0 - pow(1.0 - min(1.0, t * 1.35), 3)
            z_scale = 1.16 - 0.12 * ease + 0.06 * d_norm * ease * intensity
            dy = (1.0 - ease) * (H * 0.05) * (0.3 + d_norm) * intensity

        cx, cy = W / 2.0, H / 2.0
        inv_s = 1.0 / max(0.1, z_scale)
        c_off = cx - inv_s * (cx + dx)
        f_off = cy - inv_s * (cy + dy)
        layer_img = l["im"].transform(
            (W, H),
            Image.Transform.AFFINE,
            (inv_s, 0.0, c_off, 0.0, inv_s, f_off),
            resample=Image.Resampling.BILINEAR,
        )
        frame = Image.alpha_composite(frame, layer_img)

    proc.stdin.write(frame.convert("RGB").tobytes())

proc.stdin.close()
stderr = proc.stderr.read().decode("utf-8", errors="ignore")
ret = proc.wait()
if ret != 0:
    raise RuntimeError(f"ffmpeg failed ({ret}): {stderr[-400:]}")
print(json.dumps({"ok": True, "width": W, "height": H, "fps": fps, "durationSec": dur, "outPath": out_path}))
`;

const PY_BLUEPRINT_DIAGRAM_SCRIPT = `
import sys, json, math
from PIL import Image, ImageDraw

spec = json.loads(sys.stdin.read())
W, H = 960, 720
im = Image.new("RGB", (W, H), (14, 17, 24))
draw = ImageDraw.Draw(im)

for x in range(0, W, 32):
    draw.line([(x, 0), (x, H)], fill=(28, 34, 48), width=1)
for y in range(0, H, 32):
    draw.line([(0, y), (W, y)], fill=(28, 34, 48), width=1)

pad = 64
rx0, ry0, rx1, ry1 = pad, pad, W - pad, H - pad
rw, rh = rx1 - rx0, ry1 - ry0
draw.rectangle([rx0, ry0, rx1, ry1], outline=(244, 239, 230), width=3)
draw.text((rx0 + 12, ry0 - 24), f"FAR WALL · {spec.get('roomName', 'Room')}", fill=(180, 174, 165))
draw.text((rx0 + 12, ry1 + 10), "CAMERA SIDE (VIEWING UPWARD)", fill=(232, 84, 50))

for item in spec.get("items", []):
    ix = rx0 + (float(item.get("xPct", 40)) / 100.0) * rw
    iy = ry0 + (float(item.get("yPct", 40)) / 100.0) * rh
    iw = max(28, (float(item.get("wPct", 16)) / 100.0) * rw)
    ih = max(24, (float(item.get("hPct", 14)) / 100.0) * rh)
    rot = math.radians(float(item.get("rotation", 0)))
    cx, cy = ix + iw / 2.0, iy + ih / 2.0
    corners = [(-iw/2, -ih/2), (iw/2, -ih/2), (iw/2, ih/2), (-iw/2, ih/2)]
    pts = []
    for px, py in corners:
        rx = cx + px * math.cos(rot) - py * math.sin(rot)
        ry = cy + px * math.sin(rot) + py * math.cos(rot)
        pts.append((rx, ry))
    draw.polygon(pts, fill=(40, 48, 66), outline=(232, 84, 50))
    draw.text((cx - iw*0.35, cy - 6), str(item.get("name", "Item"))[:18], fill=(244, 239, 230))

im.save(spec["outPath"], "PNG")
print(json.dumps({"ok": True, "outPath": spec["outPath"]}))
`;

async function runPythonJson(script, payload, timeout = 120_000, { signal = null, featureLabel = "图像处理" } = {}) {
  const pythonBin = requirePythonWithPillow(featureLabel);
  const childPromise = execFileAsync(pythonBin, ["-c", script], {
    maxBuffer: 12 * 1024 * 1024,
    timeout,
    signal: signal || undefined,
    env: { ...process.env, PATH: getEnhancedPath() },
  });
  // Guard stdin against EPIPE so a fast Python failure never crashes the MCP server!
  if (childPromise.child?.stdin) {
    childPromise.child.stdin.on("error", () => {});
    try {
      childPromise.child.stdin.write(JSON.stringify(payload));
      childPromise.child.stdin.end();
    } catch {}
  }
  const { stdout } = await childPromise;
  return JSON.parse(stdout.trim());
}

const PY_CAPTION_CARDS_SCRIPT = `
import sys, os, json
from PIL import Image, ImageDraw, ImageFont

spec = json.loads(sys.stdin.read())
W = int(spec["width"])
H = int(spec["height"])
style = spec.get("style", "pill")
position = spec.get("position", "bottom")
font_size = int(spec.get("fontSize") or max(22, min(58, round(H * 0.048))))
out_dir = spec["outDir"]
cues = spec.get("cues", [])

FONT_CANDIDATES = [
    "/System/Library/Fonts/Hiragino Sans GB.ttc",
    "/System/Library/Fonts/STHeiti Medium.ttc",
    "/System/Library/Fonts/PingFang.ttc",
    "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
    "/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc",
    "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "C:/Windows/Fonts/msyhbd.ttc",
    "C:/Windows/Fonts/msyh.ttc",
    "/System/Library/Fonts/Helvetica.ttc",
]

font = None
for fp in FONT_CANDIDATES:
    if os.path.exists(fp):
        try:
            font = ImageFont.truetype(fp, font_size)
            break
        except Exception:
            continue
if font is None:
    font = ImageFont.load_default()

def measure_text(draw, s):
    bb = draw.textbbox((0, 0), s, font=font)
    return (bb[2] - bb[0], bb[3] - bb[1])

def wrap_lines(draw, text, max_w):
    out = []
    for raw_line in text.split("\\n"):
        raw_line = raw_line.strip()
        if not raw_line:
            continue
        cur = ""
        # Tokenize preserving spaces for Latin words while allowing CJK char breaks
        tokens = []
        buf = ""
        for ch in raw_line:
            if ord(ch) > 127 or ch.isspace():
                if buf:
                    tokens.append(buf)
                    buf = ""
                tokens.append(ch)
            else:
                buf += ch
        if buf:
            tokens.append(buf)
        for tok in tokens:
            cand = (cur + tok).strip() if not cur else (cur + tok)
            tw, _ = measure_text(draw, cand.strip())
            if tw <= max_w or not cur.strip():
                cur = cand
            else:
                out.append(cur.strip())
                cur = tok.lstrip()
        if cur.strip():
            out.append(cur.strip())
    return out[:3] if out else [text[:48]]

max_text_w = int(W * 0.82)
rendered = []
for idx, cue in enumerate(cues):
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(im)
    lines = wrap_lines(draw, str(cue.get("text", "")), max_text_w)
    line_metrics = [measure_text(draw, ln) for ln in lines]
    line_gap = max(6, round(font_size * 0.28))
    block_w = max((m[0] for m in line_metrics), default=100)
    block_h = sum((m[1] for m in line_metrics)) + line_gap * max(0, len(lines) - 1)

    pad_x = max(18, round(font_size * 0.65))
    pad_y = max(10, round(font_size * 0.38))
    box_w = min(W - 32, block_w + pad_x * 2 + (10 if style == "editorial" else 0))
    box_h = block_h + pad_y * 2

    margin_y = max(24, round(H * 0.075))
    if position == "top":
        box_y = margin_y
    elif position == "center":
        box_y = (H - box_h) // 2
    else:
        box_y = H - margin_y - box_h
    box_x = (W - box_w) // 2

    if style == "pill":
        radius = max(10, round(font_size * 0.42))
        draw.rounded_rectangle(
            [box_x, box_y, box_x + box_w, box_y + box_h],
            radius=radius,
            fill=(14, 16, 22, 208),
            outline=(244, 239, 230, 48),
            width=1,
        )
    elif style == "editorial":
        radius = max(6, round(font_size * 0.22))
        draw.rounded_rectangle(
            [box_x, box_y, box_x + box_w, box_y + box_h],
            radius=radius,
            fill=(16, 17, 22, 222),
        )
        # Warm vermilion Obsidian Atelier accent bar (NO green!)
        draw.rounded_rectangle(
            [box_x, box_y, box_x + 6, box_y + box_h],
            radius=3,
            fill=(232, 84, 50, 255),
        )

    cur_y = box_y + pad_y
    stroke_w = max(2, round(font_size * 0.09)) if style == "outline" else 0
    for ln, (tw, th) in zip(lines, line_metrics):
        tx = (W - tw) // 2 + (4 if style == "editorial" else 0)
        if style == "outline":
            draw.text((tx + 2, cur_y + 2), ln, font=font, fill=(0, 0, 0, 175))
            draw.text(
                (tx, cur_y),
                ln,
                font=font,
                fill=(255, 255, 255, 255),
                stroke_width=stroke_w,
                stroke_fill=(10, 11, 16, 245),
            )
        else:
            draw.text((tx, cur_y), ln, font=font, fill=(244, 239, 230, 255))
        cur_y += th + line_gap

    out_png = os.path.join(out_dir, f"cue_{idx:04d}.png")
    im.save(out_png, "PNG")
    rendered.append({
        "png": out_png,
        "startSec": float(cue["startSec"]),
        "endSec": float(cue["endSec"]),
    })

print(json.dumps({"ok": True, "rendered": rendered, "fontSize": font_size}))
`;

async function probeVideoDimensions(filePath) {
  const ffprobe = getFfprobePath();
  if (!ffprobe || !filePath || !fs.existsSync(filePath)) return { width: 1280, height: 720 };
  try {
    const { stdout } = await execFileAsync(
      ffprobe,
      [
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=width,height",
        "-of",
        "json",
        filePath,
      ],
      { timeout: 10_000, env: { ...process.env, PATH: getEnhancedPath() } }
    );
    const parsed = JSON.parse(stdout);
    const st = parsed?.streams?.[0];
    if (st?.width && st?.height) {
      return { width: Number(st.width), height: Number(st.height) };
    }
  } catch {}
  return { width: 1280, height: 720 };
}

function parseSrtCuesLocal(srtText) {
  const clean = String(srtText || "")
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .trim();
  if (!clean) return [];
  const toSec = (raw) => {
    const m = String(raw || "").trim().match(/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/);
    if (!m) return null;
    return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4].padEnd(3, "0")) / 1000;
  };
  const cues = [];
  for (const block of clean.split(/\n{2,}/)) {
    const lines = block.split("\n").map((l) => l.trimEnd()).filter((l) => l.trim().length > 0);
    if (lines.length < 2) continue;
    const tIdx = /^\d+$/.test(lines[0].trim()) && lines.length >= 3 ? 1 : 0;
    const tm = lines[tIdx].match(/^(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,.]\d{1,3})/);
    if (!tm) continue;
    const startSec = toSec(tm[1]);
    const endSec = toSec(tm[2]);
    if (startSec === null || endSec === null || endSec <= startSec) continue;
    const text = lines.slice(tIdx + 1).join("\n").replace(/<[^>]+>/g, "").trim();
    if (text) cues.push({ startSec, endSec, text });
  }
  return cues;
}

/**
 * Portable Styled Caption Burner:
 * Renders crisp CJK+Latin transparent RGBA subtitle cards via Python+Pillow and composites them
 * onto any MP4 using FFmpeg's universal `overlay` filter (ZERO libass/libfreetype build dependency!).
 */
export async function burnSubtitlesIntoVideo({
  videoPath,
  srtText,
  outMp4Path,
  style = "pill",
  position = "bottom",
  fontSize = 0,
  signal = null,
}) {
  if (!videoPath || !fs.existsSync(videoPath)) {
    throw new Error(`找不到源视频文件：${videoPath || "(空)"}`);
  }
  const cues = parseSrtCuesLocal(srtText);
  if (cues.length === 0) {
    throw new Error("SRT 字幕内容为空或时间戳格式无效（示例：00:00:00,000 --> 00:00:02,500）。");
  }
  const ffmpegBin = requireFfmpeg("视频字幕烧录");
  fs.mkdirSync(path.dirname(outMp4Path), { recursive: true });
  const { width, height } = await probeVideoDimensions(videoPath);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-captions-"));

  try {
    const safeStyle = ["pill", "outline", "editorial"].includes(style) ? style : "pill";
    const safePos = ["bottom", "top", "center"].includes(position) ? position : "bottom";
    const cardRes = await runPythonJson(
      PY_CAPTION_CARDS_SCRIPT,
      {
        width,
        height,
        style: safeStyle,
        position: safePos,
        fontSize: Number(fontSize) || 0,
        outDir: tmpDir,
        cues,
      },
      90_000,
      { signal, featureLabel: "字幕卡片渲染" }
    );
    const items = cardRes?.rendered || [];
    if (items.length === 0) throw new Error("字幕卡片生成为空。");

    // Batch overlays in chunks of 24 so long videos with many cues never hit filter_complex or FD limits
    const CHUNK = 24;
    let currentIn = videoPath;
    for (let offset = 0; offset < items.length; offset += CHUNK) {
      if (signal?.aborted) throw new Error("字幕烧录已取消。");
      const batch = items.slice(offset, offset + CHUNK);
      const isLast = offset + CHUNK >= items.length;
      const stepOut = isLast ? outMp4Path : path.join(tmpDir, `pass_${offset}.mp4`);

      const ffArgs = ["-hide_banner", "-loglevel", "error", "-y", "-i", currentIn];
      for (const item of batch) ffArgs.push("-i", item.png);

      const filters = [];
      let prev = "0:v";
      batch.forEach((item, i) => {
        const outLabel = i === batch.length - 1 ? "vout" : `ov${i}`;
        const t0 = item.startSec.toFixed(3);
        const t1 = item.endSec.toFixed(3);
        filters.push(`[${prev}][${i + 1}:v]overlay=0:0:enable='between(t,${t0},${t1})'[${outLabel}]`);
        prev = outLabel;
      });

      ffArgs.push(
        "-filter_complex",
        filters.join(";"),
        "-map",
        "[vout]",
        "-map",
        "0:a?",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-preset",
        "veryfast",
        "-crf",
        "18",
        "-c:a",
        "copy",
        "-movflags",
        "+faststart",
        stepOut
      );
      await execFileAsync(ffmpegBin, ffArgs, { timeout: 180_000, signal: signal || undefined });
      currentIn = stepOut;
    }

    const durationSec = await probeMediaDurationSec(outMp4Path);
    return {
      ok: true,
      outPath: outMp4Path,
      cueCount: cues.length,
      style: safeStyle,
      position: safePos,
      width,
      height,
      durationSec: durationSec ? Number(durationSec.toFixed(2)) : null,
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
  }
}

export async function probeMediaDurationSec(filePath) {
  const ffprobe = getFfprobePath();
  if (!ffprobe || !filePath || !fs.existsSync(filePath)) return null;
  try {
    const { stdout } = await execFileAsync(
      ffprobe,
      ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", filePath],
      { timeout: 10_000, env: { ...process.env, PATH: getEnhancedPath() } }
    );
    const val = Number.parseFloat(stdout.trim());
    return Number.isFinite(val) && val > 0 ? val : null;
  } catch {
    return null;
  }
}

export async function compositeExtractProject(project, outPngPath, { signal = null } = {}) {
  const visibleLayers = (project.layers || []).filter((l) => l.visible);
  const missingVisible = visibleLayers
    .filter((l) => !l.path || !fs.existsSync(l.path))
    .map((l) => l.name || l.id || l.path || "未命名图层");
  if (missingVisible.length > 0) {
    throw new Error(`合成已中止：可见图层素材缺失（${missingVisible.join("、")}），避免静默输出残缺成片。`);
  }
  const payload = {
    canvasWidth: project.canvasWidth || 1024,
    canvasHeight: project.canvasHeight || 1024,
    canvasBg: project.canvasBg || "#0d0e12",
    layers: visibleLayers,
    outPath: outPngPath,
  };
  if (payload.layers.length === 0) throw new Error("当前工程没有可合成的可见图层。");
  fs.mkdirSync(path.dirname(outPngPath), { recursive: true });
  return runPythonJson(PY_COMPOSITE_SCRIPT, payload, 60_000, { signal, featureLabel: "Extract 图层合成" });
}

export async function cropImageFile(inPath, outPath, { x, y, w, h }, { signal = null } = {}) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  return runPythonJson(PY_CROP_SCRIPT, { inPath, outPath, x, y, w, h }, 30_000, { signal, featureLabel: "图层裁剪" });
}

export async function sliceStickerSheet(sheetPath, outDir, { signal = null } = {}) {
  fs.mkdirSync(outDir, { recursive: true });
  return runPythonJson(PY_SLICE_STICKERS_SCRIPT, { sheetPath, outDir }, 45_000, { signal, featureLabel: "贴纸自动切图" });
}

export async function renderBlueprintDiagramPng(plan, outPath, { signal = null } = {}) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  return runPythonJson(PY_BLUEPRINT_DIAGRAM_SCRIPT, { ...plan, outPath }, 20_000, { signal, featureLabel: "Blueprint 平面图渲染" });
}

export async function renderParallaxVideo(
  project,
  outPath,
  { motion = "orbit", durationSec = 4, fps = 30, intensity = 1.0, width, height, signal = null } = {}
) {
  const ffmpegBin = requireFfmpeg("2.5D 视差 MP4 渲染");
  const srcW = project.canvasWidth || 1080;
  const srcH = project.canvasHeight || 1080;
  const targetW = width || Math.min(1280, srcW);
  const ratio = srcH / srcW;
  const targetH = height || Math.round(targetW * ratio);
  const sx = targetW / srcW;
  const sy = targetH / srcH;

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  return runPythonJson(
    PY_PARALLAX_VIDEO_SCRIPT,
    {
      width: targetW,
      height: targetH,
      fps,
      durationSec,
      motion,
      intensity,
      ffmpegPath: ffmpegBin,
      canvasBg: project.canvasBg || "#0d0e12",
      layers: (project.layers || []).map((l, idx) => {
        const box = l.contentBox || { x: 0, y: 0, w: srcW, h: srcH };
        return {
          path: l.path,
          visible: l.visible,
          opacity: l.opacity ?? 1,
          scale: l.scale ?? 1,
          rotation: l.rotation ?? 0,
          flipX: Boolean(l.flipX),
          flipY: Boolean(l.flipY),
          brightness: l.brightness ?? 1,
          contrast: l.contrast ?? 1,
          saturation: l.saturation ?? 1,
          blur: l.blur ?? 0,
          feather: l.feather ?? 0,
          x: (l.x || 0) * sx,
          y: (l.y || 0) * sy,
          contentBox: {
            x: (box.x || 0) * sx,
            y: (box.y || 0) * sy,
            w: (box.w || srcW) * sx,
            h: (box.h || srcH) * sy,
          },
          depth: idx,
        };
      }),
      outPath,
    },
    180_000,
    { signal, featureLabel: "2.5D 视差 MP4 渲染" }
  );
}

export async function rasterizeSvgToPng(svgPath, outPngPath, width = 1280, height = 768, { signal = null } = {}) {
  signal?.throwIfAborted();
  if (!svgPath || !fs.existsSync(svgPath)) throw new Error(`找不到 SVG 文件：${svgPath}`);
  const chrome = getChromeBinaryPath();
  if (!chrome) throw new Error("未检测到本机 Chrome/Chromium，无法在服务端无头栅格化 SVG（可设置 CRAFT_FLOW_CHROME_PATH）。");

  fs.mkdirSync(path.dirname(outPngPath), { recursive: true });
  // Strictly sanitize SVG BEFORE injecting into temp HTML for headless Chrome!
  const safeSvgText = sanitizeSvg(fs.readFileSync(svgPath, "utf8"));
  const w = Math.max(64, Math.round(width || 1280));
  const h = Math.max(64, Math.round(height || 768));

  // Block scripts in the document. Disabling Blink scripting globally also breaks
  // Chrome's own headless screenshot command, which can exit 0 without a PNG.
  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; base-uri 'none'; form-action 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:;" />
  <style>html,body{margin:0;padding:0;width:${w}px;height:${h}px;overflow:hidden;background:transparent;}svg{width:${w}px;height:${h}px;display:block;}</style>
</head>
<body>${safeSvgText}</body>
</html>`;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "craft-flow-svg-"));
  try {
    const tmpHtml = path.join(tmpDir, "render.html");
    const tmpPng = path.join(tmpDir, "render.png");
    fs.writeFileSync(tmpHtml, html, "utf8");
    const capture = execFileAsync(
      chrome,
      [
        "--headless=new",
        `--user-data-dir=${path.join(tmpDir, "profile")}`,
        ...(process.platform === "darwin" ? ["--use-mock-keychain"] : []),
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-gpu",
        "--disable-extensions",
        "--disable-background-networking",
        "--host-resolver-rules=MAP * ~NOTFOUND",
        "--hide-scrollbars",
        "--force-device-scale-factor=1",
        `--window-size=${w},${h}`,
        "--virtual-time-budget=2500",
        `--screenshot=${tmpPng}`,
        pathToFileURL(tmpHtml).href,
      ],
      { timeout: 30_000, maxBuffer: 4 * 1024 * 1024, signal: signal || undefined }
    );
    // An abort can reject execFile before Chrome has stopped writing its profile.
    const closed = new Promise((resolve) => capture.child.once("close", resolve));
    try {
      await capture.finally(() => closed);
    } catch (error) {
      signal?.throwIfAborted();
      // Chrome 159 on macOS can finish the screenshot, then exit 2 while
      // shutting down. Recover only the exact file it reported writing.
      const stderr = String(error.stderr || "");
      const teardown = stderr.indexOf("Teardown watchdog expired");
      if (error.code !== 2 || error.killed || error.signal || teardown < 0 ||
          !fs.existsSync(tmpPng)) throw error;
      const bytes = fs.readFileSync(tmpPng);
      if (!stderr.slice(0, teardown).split(/\r?\n/).includes(`${bytes.length} bytes written to file ${tmpPng}`) ||
          !hasValidPngChunks(bytes, true)) throw error;
    }
    signal?.throwIfAborted();

    const size = readImageDimensions(tmpPng);
    if (size.width !== w || size.height !== h) {
      throw new Error(`无头 Chrome 未生成有效的 ${w}×${h} PNG 预览图。`);
    }
    fs.copyFileSync(tmpPng, outPngPath);
    return { ok: true, width: w, height: h, outPath: outPngPath };
  } finally {
    await fs.promises.rm(tmpDir, { recursive: true, force: true, maxRetries: 3 });
  }
}

/**
 * Local Kinetic Camera Motion synthesizer (Ken Burns pan/zoom) via ffmpeg.
 */
export async function renderKineticClip({
  imagePath,
  outMp4Path,
  motion = "zoom-in",
  durationSec = 4,
  fps = 30,
  width = 1280,
  height = 720,
  signal = null,
}) {
  if (!imagePath || !fs.existsSync(imagePath)) throw new Error(`找不到源图：${imagePath}`);
  const ffmpegBin = requireFfmpeg("Kinetic 运镜视频渲染");
  fs.mkdirSync(path.dirname(outMp4Path), { recursive: true });
  const w = width - (width % 2);
  const h = height - (height % 2);
  const frames = Math.max(24, Math.round(durationSec * fps));

  let zp = `zoompan=z='min(zoom+0.0012,1.18)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${w}x${h}:fps=${fps}`;
  if (motion === "zoom-out") {
    zp = `zoompan=z='if(lte(zoom,1.0),1.18,max(1.0,zoom-0.0012))':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${w}x${h}:fps=${fps}`;
  } else if (motion === "pan-left") {
    zp = `zoompan=z='1.12':x='(iw-iw/zoom)*(1-on/${frames})':y='ih/2-(ih/zoom/2)':d=${frames}:s=${w}x${h}:fps=${fps}`;
  } else if (motion === "pan-right") {
    zp = `zoompan=z='1.12':x='(iw-iw/zoom)*(on/${frames})':y='ih/2-(ih/zoom/2)':d=${frames}:s=${w}x${h}:fps=${fps}`;
  }

  const vf = `scale=${w * 2}:${h * 2}:force_original_aspect_ratio=increase,crop=${w * 2}:${h * 2},${zp},setsar=1,format=yuv420p`;

  await execFileAsync(
    ffmpegBin,
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-loop",
      "1",
      "-i",
      imagePath,
      "-vf",
      vf,
      "-t",
      String(durationSec),
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "18",
      "-movflags",
      "+faststart",
      outMp4Path,
    ],
    { timeout: 120_000, maxBuffer: 8 * 1024 * 1024, signal: signal || undefined }
  );

  return { ok: true, outPath: outMp4Path, width: w, height: h, durationSec, fps };
}

async function probeHasAudioStream(filePath) {
  const ffprobe = getFfprobePath();
  if (!ffprobe || !filePath || !fs.existsSync(filePath)) return false;
  try {
    const { stdout } = await execFileAsync(
      ffprobe,
      ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=codec_type", "-of", "default=noprint_wrappers=1:nokey=1", filePath],
      { timeout: 10_000, env: { ...process.env, PATH: getEnhancedPath() } }
    );
    return stdout.trim().toLowerCase().includes("audio");
  } catch {
    return false;
  }
}

/**
 * Scene Builder Timeline Stitcher:
 * Validates inputs, supports per-clip trimStart/trimEnd, normalizes video + image clips with setsar=1,
 * optionally preserves native clip stereo audio (e.g. Gemini Omni 1.2 Flash synced audio) with aligned acrossfade,
 * pads short voiceover with apad so video is never truncated, and returns measured final duration.
 */
export async function buildSceneTimelineVideo({
  clips = [],
  bgmPath = null,
  bgmVolume = 0.28,
  bgmStartSec = 0,
  bgmFadeSec = 0,
  voicePath = null,
  voiceVolume = 1.0,
  preserveClipAudio = true,
  outMp4Path,
  width = 1280,
  height = 720,
  fps = 30,
  transitionSec = 0.4,
  signal = null,
}) {
  if (!Array.isArray(clips) || clips.length === 0) {
    throw new Error("时间线中至少需要 1 个视频或图片镜头。");
  }
  const missing = clips
    .map((c, idx) => (!c?.path || !fs.existsSync(c.path) ? `#${idx + 1} (${c?.label || c?.path || "空路径"})` : null))
    .filter(Boolean);
  if (missing.length > 0) {
    throw new Error(`时间线包含缺失的镜头文件，已中止合片以免交付残缺成片：${missing.join("、")}`);
  }
  if (bgmPath && !fs.existsSync(bgmPath)) {
    throw new Error(`找不到 BGM 配乐文件：${bgmPath}`);
  }
  if (voicePath && !fs.existsSync(voicePath)) {
    throw new Error(`找不到旁白配音文件：${voicePath}`);
  }

  const timing = resolveBgmTiming(null, bgmPath, { bgmStartSec, bgmFadeSec });
  if (bgmStartSec > 0) {
    const sourceSec = await probeMediaDurationSec(bgmPath);
    if (!sourceSec) throw new Error("无法读取配乐时长。请检查 FFprobe 或将配乐入点设为 0。");
    resolveBgmTiming(null, bgmPath, timing, sourceSec);
  }

  const ffmpegBin = requireFfmpeg("Scene Builder 合片渲染");
  fs.mkdirSync(path.dirname(outMp4Path), { recursive: true });
  const w = width - (width % 2);
  const h = height - (height % 2);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-scene-"));

  try {
    // Check whether ANY video clip carries native audio so we only synthesize uniform clip audio tracks when needed
    const clipHasAudio = [];
    for (let i = 0; i < clips.length; i++) {
      const c = clips[i];
      const ext = path.extname(c.path).toLowerCase();
      const isImage = [".png", ".jpg", ".jpeg", ".webp"].includes(ext);
      if (preserveClipAudio && !isImage && !c.muteAudio) {
        clipHasAudio.push(await probeHasAudioStream(c.path));
      } else {
        clipHasAudio.push(false);
      }
    }
    const useClipAudio = clipHasAudio.some(Boolean);

    const normalized = [];
    for (let i = 0; i < clips.length; i++) {
      if (signal?.aborted) throw new Error("合片渲染已取消。");
      const c = clips[i];
      const segPath = path.join(tmpDir, `seg_${String(i).padStart(2, "0")}.mp4`);
      const ext = path.extname(c.path).toLowerCase();
      const isImage = [".png", ".jpg", ".jpeg", ".webp"].includes(ext);
      const trimStart = Math.max(0, Number(c.trimStart) || 0);
      const rawTrimEnd = Number(c.trimEnd);
      const hasTrimEnd = Number.isFinite(rawTrimEnd) && rawTrimEnd > trimStart;
      const targetDur = hasTrimEnd
        ? Math.max(0.5, rawTrimEnd - trimStart)
        : Math.max(0.5, Number(c.durationSec) || 4);

      if (isImage) {
        const silentVid = useClipAudio ? path.join(tmpDir, `seg_${String(i).padStart(2, "0")}_v.mp4`) : segPath;
        await renderKineticClip({
          imagePath: c.path,
          outMp4Path: silentVid,
          motion: c.motion || "zoom-in",
          durationSec: targetDur,
          fps,
          width: w,
          height: h,
          signal,
        });
        if (useClipAudio) {
          await execFileAsync(
            ffmpegBin,
            [
              "-hide_banner",
              "-loglevel",
              "error",
              "-y",
              "-i",
              silentVid,
              "-f",
              "lavfi",
              "-i",
              "anullsrc=channel_layout=stereo:sample_rate=48000",
              "-map",
              "0:v:0",
              "-map",
              "1:a:0",
              "-shortest",
              "-c:v",
              "copy",
              "-c:a",
              "aac",
              "-ar",
              "48000",
              "-ac",
              "2",
              "-b:a",
              "192k",
              segPath,
            ],
            { timeout: 120_000, signal: signal || undefined }
          );
        }
      } else {
        const ffArgs = ["-hide_banner", "-loglevel", "error", "-y"];
        if (trimStart > 0.001) ffArgs.push("-ss", trimStart.toFixed(3));
        ffArgs.push("-i", c.path);
        const vf = `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=#0b0c10,setsar=1,fps=${fps},format=yuv420p`;
        if (useClipAudio && clipHasAudio[i]) {
          ffArgs.push(
            "-t",
            targetDur.toFixed(3),
            "-vf",
            vf,
            "-af",
            "aresample=48000,aformat=channel_layouts=stereo",
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "18",
            "-c:a",
            "aac",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-b:a",
            "192k",
            segPath
          );
        } else if (useClipAudio) {
          ffArgs.push(
            "-f",
            "lavfi",
            "-i",
            "anullsrc=channel_layout=stereo:sample_rate=48000",
            "-t",
            targetDur.toFixed(3),
            "-map",
            "0:v:0",
            "-map",
            "1:a:0",
            "-vf",
            vf,
            "-shortest",
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "18",
            "-c:a",
            "aac",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-b:a",
            "192k",
            segPath
          );
        } else {
          ffArgs.push(
            "-t",
            targetDur.toFixed(3),
            "-vf",
            vf,
            "-an",
            "-c:v",
            "libx264",
            "-preset",
            "veryfast",
            "-crf",
            "18",
            segPath
          );
        }
        await execFileAsync(ffmpegBin, ffArgs, { timeout: 120_000, signal: signal || undefined });
      }
      const probedDur = await probeMediaDurationSec(segPath);
      normalized.push({ path: segPath, durationSec: probedDur || targetDur });
    }

    const stitchedPath = path.join(tmpDir, "stitched_video.mp4");
    if (normalized.length === 1) {
      fs.copyFileSync(normalized[0].path, stitchedPath);
    } else {
      const minClipDur = Math.min(...normalized.map((s) => s.durationSec));
      const td = Math.min(Math.max(0, Number(transitionSec) || 0), 0.8, Math.max(0, minClipDur - 0.3));
      const args = ["-hide_banner", "-loglevel", "error", "-y"];
      if (td > 0.05) {
        for (const seg of normalized) args.push("-i", seg.path);
        const filters = [];
        let accDur = normalized[0].durationSec;
        let prevV = "0:v";
        let prevA = "0:a";
        for (let i = 1; i < normalized.length; i++) {
          const offset = Math.max(0.1, accDur - td);
          const outV = i === normalized.length - 1 ? "vout" : `v${i}`;
          filters.push(
            `[${prevV}][${i}:v]xfade=transition=fade:duration=${td.toFixed(3)}:offset=${offset.toFixed(3)}[${outV}]`
          );
          if (useClipAudio) {
            const outA = i === normalized.length - 1 ? "aout" : `a${i}`;
            filters.push(`[${prevA}][${i}:a]acrossfade=d=${td.toFixed(3)}:c1=tri:c2=tri[${outA}]`);
            prevA = outA;
          }
          accDur = offset + normalized[i].durationSec;
          prevV = outV;
        }
        args.push("-filter_complex", filters.join(";"), "-map", "[vout]");
        if (useClipAudio) args.push("-map", "[aout]");
        args.push("-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "veryfast", "-crf", "18");
        if (useClipAudio) args.push("-c:a", "aac", "-ar", "48000", "-ac", "2", "-b:a", "192k");
        args.push(stitchedPath);
      } else {
        const listFile = path.join(tmpDir, "concat.txt");
        fs.writeFileSync(listFile, normalized.map((s) => `file '${s.path.replace(/'/g, "'\\''")}'`).join("\n"), "utf8");
        args.push("-f", "concat", "-safe", "0", "-i", listFile, "-c", "copy", stitchedPath);
      }
      await execFileAsync(ffmpegBin, args, { timeout: 180_000, signal: signal || undefined });
    }

    const hasBgm = Boolean(bgmPath && fs.existsSync(bgmPath));
    const hasVoice = Boolean(voicePath && fs.existsSync(voicePath));
    if (bgmPath && !hasBgm) throw new Error(`找不到 BGM 配乐文件：${bgmPath}`);
    if (voicePath && !hasVoice) throw new Error(`找不到旁白配音文件：${voicePath}`);

    if (!hasBgm && !hasVoice) {
      fs.copyFileSync(stitchedPath, outMp4Path);
    } else {
      const mixArgs = ["-hide_banner", "-loglevel", "error", "-y", "-i", stitchedPath];
      const filterSteps = [];
      const mixInputs = [];
      let nextIdx = 1;

      if (useClipAudio) {
        filterSteps.push(`[0:a]volume=1.0[clipa]`);
        mixInputs.push("[clipa]");
      }
      if (hasBgm) {
        mixArgs.push("-stream_loop", "-1", "-i", bgmPath);
        // Measure the stitched result after trims, crossfades and frame rounding.
        const sceneSec = bgmFadeSec > 0 ? await probeMediaDurationSec(stitchedPath) : null;
        filterSteps.push(`[${nextIdx}:a]${bgmFilters(bgmVolume, timing, sceneSec)}[bgm]`);
        mixInputs.push("[bgm]");
        nextIdx++;
      }
      if (hasVoice) {
        mixArgs.push("-i", voicePath);
        // Pad short voiceover with apad so `-shortest` ALWAYS preserves full video length!
        filterSteps.push(`[${nextIdx}:a]volume=${voiceVolume},apad[vo]`);
        mixInputs.push("[vo]");
        nextIdx++;
      }

      if (mixInputs.length === 1) {
        const singleTag = mixInputs[0].replace(/^\[|\]$/g, "");
        mixArgs.push(
          "-filter_complex",
          filterSteps.join(";"),
          "-map",
          "0:v:0",
          "-map",
          `[${singleTag}]`
        );
      } else {
        filterSteps.push(
          `${mixInputs.join("")}amix=inputs=${mixInputs.length}:duration=first:dropout_transition=2:normalize=0[aout]`
        );
        mixArgs.push(
          "-filter_complex",
          filterSteps.join(";"),
          "-map",
          "0:v:0",
          "-map",
          "[aout]"
        );
      }

      mixArgs.push(
        "-shortest",
        "-c:v",
        "copy",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-movflags",
        "+faststart",
        outMp4Path
      );
      await execFileAsync(ffmpegBin, mixArgs, { timeout: 120_000, signal: signal || undefined });
    }

    const measured = await probeMediaDurationSec(outMp4Path);
    const estDur = normalized.reduce((s, x) => s + x.durationSec, 0) - Math.max(0, normalized.length - 1) * Math.min(transitionSec, 0.8);
    const durationSec = Number(((measured || Math.max(0.5, estDur))).toFixed(2));
    return {
      ok: true,
      outPath: outMp4Path,
      width: w,
      height: h,
      clipCount: normalized.length,
      durationSec,
      preservedClipAudio: useClipAudio,
    };
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
  }
}
