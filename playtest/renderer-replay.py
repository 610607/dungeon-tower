"""核对同一 PixiJS 原版在两轮录制中的波动。完整保留原始差异，不扣除波动。"""
import argparse
import csv
import json
from pathlib import Path
from PIL import ImageChops
from record_frame import frame_rgb


def channel_max(left, right):
    if left.size != right.size:
        raise ValueError("截图尺寸不一致")
    r, g, b = ImageChops.difference(left, right).split()
    return ImageChops.lighter(r, ImageChops.lighter(g, b))


def audit(directory, folders):
    if folders[0].samefile(folders[1]):
        raise ValueError(directory + " 没有独立复录")
    logs = [json.loads((path / "frames.json").read_text()) for path in folders]
    if not logs[0] or len(set(map(len, logs))) != 1:
        raise ValueError(directory + " 录制帧数不同")
    for i, frames in enumerate(zip(*logs)):
        states = [{k: v for k, v in frame.items() if k != "gpu"} for frame in frames]
        if states[0] != states[1] or states[1] != states[2]:
            raise ValueError(f"{directory} 第 {i} 帧状态不同")
        if [f["gpu"]["mode"] for f in frames] != ["pixi", "pixi", "godot"]:
            raise ValueError(f"{directory} 第 {i} 帧后端不符")
        a, b, c = (frame_rgb(path / f"{i:04}.png") for path in folders)
        repeat = channel_max(a, b)
        now = channel_max(b, c)
        prior = channel_max(a, c)
        # 仅描述位置重叠。相同位置的色差仍须计入完整的 RGB 验收。
        stable = repeat.point([255] + [0] * 255)
        extra = ImageChops.darker(now, stable)
        values = []
        for diff in (repeat, now, prior, extra):
            hist = diff.histogram()
            values.extend((sum(hist[1:]), diff.getextrema()[1], sum(hist[17:])))
        yield [directory, i, frames[0]["label"], frames[0]["now"], *values]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("previous", type=Path)
    parser.add_argument("current", type=Path)
    parser.add_argument("--table-bases", type=Path, nargs=2, metavar=("OLD", "NEW"),
                        help="另外核对两版原始牌桌录制目录，默认使用两轮的 base 子目录")
    args = parser.parse_args()
    old, new = args.previous, args.current
    a, b = (json.loads((p / "inputs.json").read_text()) for p in (old, new))
    if old.samefile(new) or any(a[key] != b[key] for key in ("before.html", "late.save")):
        parser.error("请使用同一原版和后期档的两次独立录制")
    header = ["场景", "帧", "动作", "时钟"]
    for case in ("原版复录", "正式版对本轮原版", "正式版对上轮原版", "两次原版相同位置上的正式版偏差"):
        header.extend(case + metric for metric in ("像素数", "最大通道差值", "超过16的像素数"))
    rows = []
    base_a, base_b = args.table_bases or (old / "base", new / "base")
    groups = {}
    if args.table_bases or base_a.exists() or base_b.exists():
        for group in ("hand", "pile", "field", "store", "court", "pair", "bounty", "loot"):
            groups[group] = (base_a / group / "pixi", base_b / group / "pixi", new / "table" / group / "godot")
    for group in ("runes", "exchange"):
        groups[group] = (old / group / "before", new / group / "before", new / group / "godot")
    for group, folders in groups.items():
        records = list(audit(group, folders))
        rows.extend(records)
        print(group, len(records), [(sum(r[k] > 0 for r in records), max(r[k+1] for r in records),
                                     sum(r[k+2] > 0 for r in records)) for k in range(4, 16, 3)], flush=True)
    with (new / "replay.csv").open("w", newline="", encoding="utf-8-sig") as file:
        writer = csv.writer(file)
        writer.writerow(header)
        writer.writerows(rows)


if __name__ == "__main__":
    main()
