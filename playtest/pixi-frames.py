"""将 pixi-review.js --record 的两组无损帧并排输出，原图逐帧统计。"""
import csv
import json
import os
from pathlib import Path
import subprocess

import numpy as np
from PIL import Image, ImageDraw, ImageFont

base = Path(os.environ.get("SHOTS", "../review/pixi2"))
names = dict(zip(
    "table carry return focus foil close item fold edit lift remove aim insert".split(),
    "牌桌 拖动 回位 详情 扫光 收起 道具 展开 编辑 提起 出槽 瞄准 入槽".split(),
))
font = ImageFont.truetype(os.environ.get(
    "CJK_FONT", "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"), 17)
folders = [base / name for name in ("canvas", "pixi")]
original, trial = [json.loads((d / "frames.json").read_text()) for d in folders]
if len(original) != len(trial) or not original:
    raise ValueError("录制帧数不一致或缺帧")

cmd = ["ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24",
       "-s", "804x912", "-r", "125/2", "-i", "-", "-pix_fmt", "yuv420p",
       "-threads", "3", "-crf", "16", "-preset", "veryfast", "-movflags", "+faststart",
       str(base / "compare.mp4")]
with (base / "frames.csv").open("w", encoding="utf-8-sig", newline="") as output, \
        subprocess.Popen(cmd, stdin=subprocess.PIPE) as video:
    writer = csv.writer(output)
    writer.writerow(["帧", "操作", "时钟、状态与折页相同", "飞行框最大偏差 px（-1 为数量不同）",
                     "平均通道绝对误差", "任一通道差值大于 16 的像素占比 %", "累计粒子矩形"])
    for i, (a, b) in enumerate(zip(original, trial)):
        if a["label"] != b["label"]:
            raise ValueError(f"第 {i} 帧操作不同")
        name = names[a["label"]]
        left, right = [Image.open(d / f"{i:04d}.png").convert("RGB") for d in folders]
        diff = np.abs(np.asarray(left, dtype=np.int16) - np.asarray(right, dtype=np.int16))
        same = all(a.get(k) == b.get(k) for k in ("now", "motion", "rune", "focus"))
        delta = -1
        if len(a["flying"]) == len(b["flying"]):
            delta = max((abs(x-y) for l, r in zip(a["flying"], b["flying"])
                         for x, y in zip(l, r)), default=0)
        writer.writerow([i, name, int(same), delta, round(diff.mean(), 4),
                         round(100 * (diff.max(axis=2) > 16).mean(), 4), b["gpu"]["particles"]])
        frame = Image.new("RGB", (804, 912), "#131321")
        frame.paste(left, (8, 40))
        frame.paste(right, (406, 40))
        draw = ImageDraw.Draw(frame)
        for x, label in [(10, "原版 · Canvas"), (408, "试验版 · PixiJS")]:
            draw.text((x, 6), label, font=font, fill="#ffdfa2")
        draw.text((315, 6), f"{i:03} 帧", font=font, fill="#ece6ff")
        draw.text((700, 6), name, font=font, fill="#96d7fa")
        draw.text((12, 884), f"{16*(i+1):04d} ms    ×1    390 × 844", font=font)
        draw.text((408, 884), f"{b['motion']}  /  {b['rune']}", font=font)
        video.stdin.write(frame.tobytes())
if video.returncode:
    raise RuntimeError("视频编码失败")
