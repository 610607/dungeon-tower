"""Pack the checked-in 48px resources. No asset library or Node required at runtime."""
import json
import os
import libart

with open(os.path.join(libart.HERE, 'company48/layout.json')) as source:
    layout = json.load(source)
ITEMS = layout["items"]
MOBS = layout["mobs"]
ICONS = "here team bag rune region gear sack gold dust lock up boss skill.blood_rain skill.nightmare skill.gold_rain skill.feast skill.echo bolt".split()
with open(os.path.join(libart.HERE, 'company48/talents.json')) as source:
    skills = {name: i for i, name in enumerate(json.load(source)["ids"], 128)}
TALENTS = {
    "slot_cap": 62, "dig_b2": skills["pick"], "dig_b3": skills["stair"], "skill_slot": 55, "drop_rate": skills["search"], "pack_luck": skills["luck"],
    "pack_stash": 70, "auto_open": skills["open"], "auto_scrap": skills["break"], "greed_magic": 59, "greed_bounty": 66,
    "greed_alch": 60, "greed_offline": skills["hourglass"], "legion_atk": 74, "legion_hp": skills["heart"], "legion_trap": 0,
    "legion_xp": 53, "root": 52, "chain": skills["chain"], "sock_item": skills["ring"], "sock_mob": 63, "jail": skills["jail"], "capture": skills["chain"], "recruit": skills["cards"],
}
# 12-12 新解锁节点的图标，美术 12-14 补齐（宝库图集 157–167，layout.json 的 extra）
TALENTS.update({k[2:]: i for k, i in layout["extra"].items() if k.startswith("t.")})
with open(os.path.join(libart.HERE, 'beasts.json')) as source:
    BEASTS = json.load(source)
BOSS_TALENTS = dict(pow=skills["burst"], cd=skills["clock"], skill2=skills["cards"], hp=skills["heart"], regen=skills["potion"], revive=skills["wing"], mob_atk=24, mob_regen=skills["potion"], mob_revive=skills["wing"], rise_x=62)
BOSS_TALENTS.update(chase=74, knell=skills["hourglass"], hellfire=7, hoard=66,
                    chill=layout["extra"]["item.frost"], usher=skills["wing"],
                    reave=23, echo=TALENTS["rx_echo"], doubt=skills["chain"], funeral=skills["stair"])


def build(data):
    from PIL import Image
    sheet = Image.open(os.path.join(libart.HERE, 'treasury.png'))
    frames = {}
    required = {
        # borrow：美术包里还没有图的件先借别的件的图、换成冰蓝色（12-13 冰痕的霜石，等美术补图）
        "items": {o["id"] for o in data["items"] if not o.get("borrow")},
        # 12-16 #223 起部下、层主、冒险者也能 borrow（冰、毒的新件等美术补图）
        "mobs": {o["id"] for o in data["mobs"] if not o.get("borrow")},
        "bosses": {o["id"] for o in data["bosses"] if not o.get("from") and not o.get("borrow")},
        "kinds": {o["id"] for o in data["kinds"] if not o.get("borrow")},
    }
    for group, ids in required.items():
        if set(layout[group]) != ids or len(layout[group]) != len(ids):
            raise ValueError(f"Review treasury layout for {group}: {set(layout[group]) ^ ids}")
    for group, nodes, icons in (
        ("runes", data["runes"], TALENTS),
        ("boss_tree", data["boss_tree"], BOSS_TALENTS),
        ("skills", data["skills"], {k.removeprefix("skill.") for k in ICONS if k.startswith("skill.")}),
    ):
        missing = {o.get("stat", o["id"]) for o in nodes}.difference(icons)
        if missing:
            raise ValueError(f"Missing {group} icons: {missing}")

    def tile(key, index, border=None):
        x, y = index % 12 * 48, index // 12 * 48
        im = sheet.crop((x, y, x + 48, y + 48))
        if not im.getchannel("A").getbbox():
            raise ValueError(key)
        frames[key] = [libart._outline(im, border) if border else im]

    def icy(im, elem="ice"):
        r, g, b, a = im.convert("RGBA").split()
        lum = Image.merge("RGB", (r, g, b)).convert("L")
        if elem == "poison":
            # 毒绿：暗处墨绿、亮处黄绿
            out = Image.merge("RGB", (lum.point(lambda v: min(255, int(20 + v * 0.6))), lum.point(lambda v: min(255, int(50 + v * 0.8))), lum.point(lambda v: int(v * 0.35))))
        elif elem == "dark":
            # 暗紫：暗处深紫、亮处淡紫
            out = Image.merge("RGB", (lum.point(lambda v: min(255, int(45 + v * 0.7))), lum.point(lambda v: int(v * 0.5)), lum.point(lambda v: min(255, int(70 + v * 0.75)))))
        elif elem in ("blade", "oil"):
            # 琥珀：暗处褐、亮处金黄
            out = Image.merge("RGB", (lum.point(lambda v: min(255, int(60 + v * 0.8))), lum.point(lambda v: min(255, int(30 + v * 0.65))), lum.point(lambda v: int(v * 0.3))))
        else:
            # 按亮度上冰蓝：暗处深蓝、亮处近白
            out = Image.merge("RGB", (lum.point(lambda v: int(v * 0.55)), lum.point(lambda v: min(255, int(40 + v * 0.85))), lum.point(lambda v: min(255, int(90 + v * 0.75)))))
        out.putalpha(a)
        return out

    for item in data["items"]:
        key = "item." + item["id"]
        src = item.get("borrow") or item["id"]
        tile(key, ITEMS.index(src))
        # A legendary relic still has its humanoid manifestation.
        tile(key + ".leg", 76 + ITEMS.index(src))
        if item.get("borrow"):
            # 道具图美术补了（霜石 156），传说化身那格还借着
            own = layout["extra"].get(key)
            if own is not None:
                tile(key, own)
            else:
                frames[key] = [icy(frames[key][0], item.get("tag"))]
            frames[key + ".leg"] = [icy(frames[key + ".leg"][0], item.get("tag"))]
    for mob in data["mobs"]:
        i = MOBS.index(mob.get("borrow") or mob["id"])
        key = "mob." + mob["id"]
        tile(key, 24 + i)
        first, last = mob["forms"]
        tile(key + "." + first["id"], 24 + i, "#95d5fa")
        tile(key + "." + last["id"], 36 + i)
        tile(key + "." + last["id"] + ".portrait", 101 + i)
        if mob.get("borrow"):
            for k in (key, key + "." + first["id"], key + "." + last["id"], key + "." + last["id"] + ".portrait"):
                frames[k] = [icy(frames[k][0], mob.get("elem"))]
        if mob["id"] == "skeleton":
            tile(key + ".portrait", 100)
            tile(key + "." + first["id"] + ".portrait", 100, "#95d5fa")
    for j, name in enumerate(layout["bosses"]):
        i = 34 + j if j < 2 else 44 + j
        tile("boss." + name + ".portrait", 111 + j)
        key = "boss." + name
        tile(key, i)
        for lv, col in ((5, "#7cadff"), (10, "#be83ff"), (20, "#ffcd60")):
            tile(key + ".aw" + str(lv), i, col)
    # 借图的层主：抄被借的那位的各格，换成本类型的颜色
    for b in data["bosses"]:
        src = b.get("borrow")
        if not src:
            continue
        for k in [k for k in frames if k == "boss." + src or k.startswith("boss." + src + ".")]:
            frames["boss." + b["id"] + k[len("boss." + src):]] = [icy(frames[k][0], b.get("elem"))]
    for i, k in enumerate(ICONS):
        tile("icon." + k, 52 + i)
    # 宝箱六档（普通…神话），关 144+档、开 150+档
    for i in range(6):
        tile("chest." + str(i), layout["extra"]["chest_closed." + str(i)])
        tile("chest." + str(i) + ".open", layout["extra"]["chest_open." + str(i)])
    # 整只的兽形层主（鼠王、炎魔）：一个姿势一格，脚底中点对 pivot；只认底边居中的格子
    beasts = Image.open(os.path.join(libart.HERE, 'beasts.png'))
    cw, ch = BEASTS["cell"]
    if BEASTS["pivot"] != [cw // 2, ch - 1]:
        raise ValueError("beasts.json pivot is not bottom centre")
    for b in BEASTS["beasts"]:
        for j, pose in enumerate(b["poses"]):
            im = beasts.crop((j * cw, b["row"] * ch, (j + 1) * cw, (b["row"] + 1) * ch))
            if not im.getchannel("A").getbbox():
                raise ValueError("beast " + b["id"] + " " + pose)
            frames["boss." + b["id"] + ("" if pose == "idle" else "." + pose)] = [im]
        for lv, col in ((5, "#7cadff"), (10, "#be83ff"), (20, "#ffcd60")):
            frames["boss." + b["id"] + ".aw" + str(lv)] = [libart._outline(frames["boss." + b["id"]][0], col)]
    for k, i in dict(glyph=55, attack=74, shield=75, pack=22, crystal=23, fire=7, poison=10).items():
        tile("icon." + k, i)
    for prefix, nodes in (("t", TALENTS), ("bt", BOSS_TALENTS)):
        for k, i in nodes.items():
            tile("icon." + prefix + "." + k, i)
    # G fallback until the pose renderer has decoded both layers.
    for i, kind in enumerate(layout["kinds"]):
        tile("adv." + kind, 118 + i)
        frames["mob." + kind] = frames["adv." + kind]
        frames["boss.hero_" + kind] = frames["adv." + kind]
    for k in data["kinds"]:
        if k.get("borrow"):
            frames["adv." + k["id"]] = [icy(frames["adv." + k["borrow"]][0], k.get("elem"))] if k.get("elem") in ("ice", "poison") else frames["adv." + k["borrow"]]
            frames["mob." + k["id"]] = frames["adv." + k["id"]]
    return libart.pack(frames)
