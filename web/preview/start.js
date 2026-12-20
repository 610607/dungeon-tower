// 六人试玩页（python3 web/build.py --company）的预设开局，只在没有存档时用：
// 种子 2、开商路、点上降服和收编、开「同伴」和「仓库」页、500 金币、第二个部下位空着、第一件道具换成传说修女。
if (!saved) {
  const fresh = TowerEngine.createGame(DATA, null, { seed: 2 });
  G.loadSave(fresh.exportSave());
  fresh.free();
  G.edit(state => {
    state.open.push("border", "trade");
    state.magic = 500;
    state.feats = Object.assign(state.feats || {}, { tab_team: 1, tab_bag: 1 });
    // 降服和收编改成天赋以后（2026-12-19），试玩页开局直接点上，不然牢房不出现
    state.runes = Object.assign(state.runes || {}, { capture: 1, recruit: 1 });
    Object.assign(state.items[1], { id: "weeping", rar: DATA.balance.rar_unique ?? 3, enh: 6 });
  });
  G.uninstall("mob", G.state.floors[0].mobs[1]);
  G.drainFx();
}
