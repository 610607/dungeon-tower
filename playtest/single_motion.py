"""Check the original single-fold clock, owner and socket landing in both rune captures."""
import argparse
import csv
import json
import math
from pathlib import Path

from PIL import ImageChops
from record_frame import frame_rgb


def check_stock(directory, first):
    # The late-save shelf has a stationary stack behind the right edge of
    # the rune fan. The returning item passes below it in paint order.
    images = [frame_rgb(directory / f"{i:04d}.png") for i in (first, first+1)]
    if images[0].size != images[1].size:
        raise ValueError("展开期间画布尺寸变化")
    w, h = images[0].size
    area = (round(305*w/390), round(640*h/844), round(380*w/390), round(671*h/844))
    diff = ImageChops.difference(*(im.crop(area) for im in images))
    if diff.getbbox():
        raise ValueError(f"第 {first} 帧展开时仓库右下角静止卡被遮挡或移动")



def compare(reference, recording, output):
    with output.open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.writer(stream)
        writer.writerow(["场景", "帧", "操作", "焦点", "原版进度", "当前进度", "差值", "整句权重"])
        for scene, expected in (("runes", 412), ("exchange", 236)):
            original = json.loads((reference / scene / "before/frames.json").read_text())
            current = json.loads((recording / scene / "frames.json").read_text())
            if len(original) != expected or len(current) != expected:
                raise ValueError(f"{scene} 应有 {expected} 帧")
            if scene == "runes":
                first = next(i for i, frame in enumerate(current) if frame["label"] == "fold")
                check_stock(recording / scene, first)
            errors = []
            for i, (ref, state) in enumerate(zip(original, current, strict=True)):
                if ref["label"] != state["label"]:
                    raise ValueError(f"{scene} 第 {i} 帧操作不一致")
                if not ref["focus"]:
                    if state["focus"] or state["foldProgress"]:
                        raise ValueError(f"{scene} 第 {i} 帧焦点残留")
                    continue
                (key, progress), = ref["focus"]
                delta = abs(progress - state["foldProgress"])
                boxes = state["boxes"]
                if state["focus"] != [key] or not math.isfinite(delta) or delta > 1e-5:
                    raise ValueError(f"{scene} 第 {i} 帧焦点或折页进度不一致")
                if [k for k in boxes if k.endswith("/" + key)] != ["focus/" + key]:
                    raise ValueError(f"{scene} 第 {i} 帧焦点实体重复或缺失")
                if state["label"] == "edit" and state.get("phraseMix") == 0:
                    x, _, width, _ = boxes["focus/" + key]
                    for page in state["slots"]:
                        for q in page:
                            if q["open"] and q["rune"] is not None:
                                left, _, w, _ = boxes[f"slot/glyph:{q['rune']}"]
                                if abs(left + w/2 - x - .14*width) > .25:
                                    raise ValueError(f"{scene} 第 {i} 帧符文未停在原版落点")
                errors.append(delta)
                writer.writerow([scene, i, ref["label"], key, progress, state["foldProgress"],
                                 delta, state.get("phraseMix", "")])
            print(scene, len(errors), max(errors))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("reference", "recording", "output"):
        parser.add_argument(name, type=Path)
    compare(**vars(parser.parse_args()))
