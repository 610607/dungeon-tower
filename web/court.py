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
    "legion_xp": 53, "root": 52, "chain": skills["chain"], "sock_item": skills["ring"], "sock_mob": 63, "jail": skills["jail"],
    # 12-12 新解锁节点先借现有图标（art/registry 记 borrowed）
    "rx_echo": skills["burst"], "rx_overburn": 7, "rx_toxic": 10, "syn_when": skills["clock"], "syn_and": skills["cards"], "syn_ally": 24,
    "auto_merge": 23, "auto_deploy": 74, "auto_socket": skills["ring"], "auto_raid": skills["wing"], "auto_region": 22,
}
BOSS_TALENTS = dict(pow=skills["burst"], cd=skills["clock"], skill2=skills["cards"], hp=skills["heart"], regen=skills["potion"], revive=skills["wing"], mob_atk=24, mob_regen=skills["potion"], mob_revive=skills["wing"], rise_x=62)


def build(data):
    from PIL import Image
    sheet = Image.open(os.path.join(libart.HERE, 'treasury.png'))
    frames = {}
    required = {
        # borrow：美术包里还没有图的件先借别的件的图、换成冰蓝色（12-13 冰痕的霜石，等美术补图）
        "items": {o["id"] for o in data["items"] if not o.get("borrow")},
        "mobs": {o["id"] for o in data["mobs"]},
        "bosses": {o["id"] for o in data["bosses"] if not o.get("from")},
        "kinds": {o["id"] for o in data["kinds"]},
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

    def icy(im):
        r, g, b, a = im.convert("RGBA").split()
        from PIL import ImageChops
        lum = Image.merge("RGB", (r, g, b)).convert("L")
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
            frames[key] = [icy(frames[key][0])]
            frames[key + ".leg"] = [icy(frames[key + ".leg"][0])]
    for mob in data["mobs"]:
        i = MOBS.index(mob["id"])
        key = "mob." + mob["id"]
        tile(key, 24 + i)
        first, last = mob["forms"]
        tile(key + "." + first["id"], 24 + i, "#95d5fa")
        tile(key + "." + last["id"], 36 + i)
        tile(key + "." + last["id"] + ".portrait", 101 + i)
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
    for i, k in enumerate(ICONS):
        tile("icon." + k, 52 + i)
    for i in range(4):
        tile("chest." + str(i), 70 + i)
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
    return libart.pack(frames)
