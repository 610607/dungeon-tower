// ================= 数据：改这里就是改游戏 =================
const T = { fire: '火焰', oil: '油脂', hit: '打击', ember: '余烬', boom: '爆炸', frost: '寒气', water: '水分', ice: '冰', pos: '正电', neg: '负电', spore: '孢子', food: '养分', life: '生命', armor: '护甲', grease: '油甲', thorn: '棘刺', film: '黏膜' };
const ALL = ['fire', 'oil', 'hit', 'ember', 'boom', 'frost', 'water', 'ice', 'pos', 'neg', 'spore', 'food'];      // 会在容器之间流动的标签
const SHELL = ['armor', 'grease', 'thorn', 'film'];       // 只待在外壳上的标签
// 同一个容器里两种标签相遇，按顺序。keep：前一个不消耗；organ：只在器官内；n：跨路线反应的名字，写进战斗记录
// 跨路线反应另有三条不在表里：碎冰在 enter，扩散在 react，余电在 jolt（设计者 2027-01-02）
const PAIR = [
  { a: 'ember', b: 'hit', kind: 'make', out: 'fire', mul: 2, keep: true, n: '引燃' },
  { a: 'fire', b: 'spore', kind: 'make', out: 'ember', mul: 2, n: '焚菌' },
  { a: 'water', b: 'spore', kind: 'make', out: 'spore', mul: 3, n: '滋长' },
  { a: 'ice', b: 'fire', kind: 'make', out: 'water', mul: 1, organ: true },
  { a: 'frost', b: 'water', kind: 'make', out: 'ice', mul: 1 },
  { a: 'pos', b: 'neg', kind: 'zap', organ: true },
  { a: 'fire', b: 'oil', kind: 'make', out: 'boom', mul: 2 },
  { a: 'ember', b: 'oil', kind: 'make', out: 'boom', mul: 2, keep: true },
  { a: 'boom', b: 'life', kind: 'cancel' },
  { a: 'fire', b: 'life', kind: 'cancel' },
  { a: 'hit', b: 'life', kind: 'cancel' },
];
const END = [{ a: 'ember', b: 'life' }];                  // 回合结束
// 外面的东西要进身体时，先过外壳，按顺序
const WALLIN = [
  { tag: 'hit', wall: 'grease', kind: 'splash' },
  { tag: 'fire', wall: 'grease', kind: 'burn', mul: 2 },
  { tag: 'hit', wall: 'armor', kind: 'cancel' },
  { tag: 'fire', wall: 'armor', kind: 'cancel' },
  { tag: 'boom', wall: 'armor', kind: 'cancel' },
];
const CAPS = { armor: 12, grease: 8, thorn: 8, film: 8 };
const SPORE_N = 4, CYST_MAX = 3;
const SHATTER = 2, JOLT = 2;              // 碎冰：每层冰使打击增加几层；余电：每次放电几层
const TIRED = 10;
const CARD_N = 2, ARMOR_N = 3, GREASE_N = 2, BOOM_N = 6, HAND = 4;
// ---- 器官的句子 ----
// 一句 = 时机 w + 动作 acts。时机：turn 每回合 / out 存满或被催动 / in 有某标签进到里面 / pass 某标签要穿过外壳 /
// rx 某容器里出现某标签 / shaken 自己被击破 / foeshaken 敌方器官被击破 / hurt 身体掉生命 /
// block 护甲抵消打击 / release 我方其他器官释放 / strike 我方器官释放打击 / cyst 菌囊释放 / zap 我方放电 /
// boom 任意一方爆炸 / freeze 敌方器官结冰 / guard 护甲抵消打击、火焰或爆炸。句子的 max：每次结算最多几次
// gen 的第 5 项 per：按触发的层数乘；第 6 项 fix：强化不加。没有句子的器官（风箱骨、寒核、导电囊、爆孢骨的后半句）在 has 处读；hold 电荷不移出，brew 冻结时照常生成
// 动作：side 这一方本回合的规则（增流）/ chill 敌方前排的寒气结冰/ brood 按菌囊数生成孢子 / drain 宿主失去生命 / gen 生成 / move 搬 / turn 变 / mul 倍 / del 除 / wrap 包 / burst 破 / grab 吞
// 对象：self 自己里面 / body 身体 / wall 外壳 / foe 对面 / foebody 对面身体（不过外壳）/ next 右边的器官 / batch 触发的那批
// 基础件：决定叫什么、能存多少
const BASE = {
  fire: { n: '火腺', cap: 4, cost: 3, lines: [{ w: 'turn', acts: [['gen', 'self', 'fire', 1]] }], txt: o => '每回合 +' + o.k + ' 火焰' },
  oil: { n: '油腺', cap: 4, cost: 3, lines: [{ w: 'turn', acts: [['gen', 'self', 'oil', 1]] }], txt: o => '每回合 +' + o.k + ' 油脂' },
  oil2: { n: '重油腺', cap: 8, cost: 4, lines: [{ w: 'turn', acts: [['gen', 'self', 'oil', 2], ['gen', 'body', 'oil', 1, null, 'fix']] }], txt: o => '每回合 +' + (o.k + 1) + ' 油脂，身体 +1 油脂' },
  ember: { n: '炭腺', cap: 3, cost: 4, lines: [{ w: 'turn', acts: [['gen', 'self', 'ember', 1]] }], txt: o => '每回合 +' + o.k + ' 余烬' },
  frost: { n: '霜腺', cap: 3, cost: 4, lines: [{ w: 'turn', acts: [['gen', 'self', 'frost', 1]] }], txt: o => '每回合 +' + o.k + ' 寒气' },
  frost1: { n: '霜管', cap: 1, cost: 4, lines: [{ w: 'turn', acts: [['gen', 'self', 'frost', 1]] }], txt: o => '每回合 +' + o.k + ' 寒气' },
  spike: { n: '骨刺', cap: 4, cost: 3, lines: [{ w: 'turn', acts: [['gen', 'self', 'hit', 1]] }], txt: o => '每回合 +' + o.k + ' 打击' },
  spike2: { n: '重骨刺', cap: 7, cost: 4, lines: [{ w: 'turn', acts: [['gen', 'self', 'hit', 2]] }], txt: o => '每回合 +' + (o.k + 1) + ' 打击' },
  staff: { n: '霜杖', cap: 2, lines: [{ w: 'turn', acts: [['gen', 'self', 'frost', 1]] }], txt: o => '每回合 +' + o.k + ' 寒气' },
  stove: { n: '暖炉', cap: 0, lines: [{ w: 'turn', acts: [['thaw', 1]] }], txt: () => '每回合身体和各器官的冰减少 1 层' },
  sac: { n: '储囊', cap: 8, cost: 2, lines: [], txt: () => '' },
  shell: { n: '硬甲', cap: 0, cost: 3, lines: [{ w: 'turn', acts: [['gen', 'wall', 'armor', 1]] }], txt: o => '每回合外壳 +' + o.k + ' 护甲' },
  grease: { n: '脂腺', cap: 0, cost: 3, lines: [{ w: 'turn', acts: [['gen', 'wall', 'grease', 1]] }], txt: o => '每回合外壳 +' + o.k + ' 油甲' },
  heart: { n: '血囊', cap: 0, cost: 4, lines: [{ w: 'turn', acts: [['gen', 'body', 'life', 1]] }], txt: o => '每回合回复 ' + o.k + ' 生命' },
  water: { n: '露腺', cap: 3, cost: 3, lines: [{ w: 'turn', acts: [['gen', 'self', 'water', 1]] }], txt: o => '每回合 +' + o.k + ' 水分' },
  ice: { n: '冰腺', cap: 2, cost: 5, lines: [{ w: 'turn', acts: [['gen', 'self', 'ice', 1]] }], txt: o => '每回合 +' + o.k + ' 冰，自身不会冻结' },
  anode: { n: '正极', cap: 0, cost: 3, lines: [{ w: 'turn', acts: [['gen', 'self', 'pos', 1]] }], txt: o => '每回合 +' + o.k + ' 正电' },
  cathode: { n: '负极', cap: 0, cost: 3, lines: [{ w: 'turn', acts: [['gen', 'self', 'neg', 1]] }], txt: o => '每回合 +' + o.k + ' 负电' },
  bed: { n: '菌床', cap: 0, cost: 3, lines: [{ w: 'turn', acts: [['gen', 'body', 'spore', 1]] }], txt: o => '每回合身体 +' + o.k + ' 孢子' },
  spore: { n: '孢腺', cap: 3, cost: 3, lines: [{ w: 'turn', acts: [['gen', 'self', 'spore', 1]] }], txt: o => '每回合 +' + o.k + ' 孢子' },
  food: { n: '养腺', cap: 0, cost: 3, lines: [{ w: 'turn', acts: [['gen', 'body', 'food', 1]] }], txt: o => '每回合身体 +' + o.k + ' 养分' },
  film: { n: '膜腺', cap: 0, cost: 3, lines: [{ w: 'turn', acts: [['gen', 'wall', 'film', 1]] }], txt: o => '每回合外壳 +' + o.k + ' 黏膜' },
  thornw: { n: '棘腺', cap: 0, cost: 3, lines: [{ w: 'turn', acts: [['gen', 'wall', 'thorn', 1]] }], txt: o => '每回合外壳 +' + o.k + ' 棘刺' },
  cyst: { n: '菌囊', cap: 3, lines: [{ w: 'turn', acts: [['gen', 'self', 'spore', 1]] }], txt: o => '临时器官。每回合 +' + o.k + ' 孢子' },
  vial: { n: '水壶', cap: 2, lines: [{ w: 'turn', acts: [['gen', 'self', 'water', 1]] }], txt: o => '每回合 +' + o.k + ' 水分' },
  node: { n: '结节', cap: 0, cost: 1, lines: [], txt: () => '' },
  // 流派的核心器官（设计者 2027-01-02）
  bellow: { n: '风箱骨', cap: 0, cost: 4, lines: [], txt: () => '敌方前排的余烬每回合只减少四分之一。多件不叠加' },
  forge: { n: '熔炉腺', cap: 4, cost: 4, lines: [{ w: 'turn', acts: [['gen', 'self', 'oil', 1]] }, { w: 'rx', at: 'self', f: 'boom', acts: [['mul', 'self', 'boom', 2], ['move', 'self', 'boom', 'foe'], ['del', 'body', 'life', 3]] }], txt: o => '每回合 +' + o.k + ' 油脂。器官内产生爆炸时不会被击破，爆炸翻倍后释放，自身失去 3 生命' },
  cold: { n: '寒核', cap: 0, cost: 4, lines: [], txt: () => '敌方器官结冰时，冰额外 +1' },
  cellar: { n: '冰窖囊', cap: 4, cost: 4, brew: true, lines: [{ w: 'turn', acts: [['gen', 'self', 'hit', 2]] }], txt: o => '每回合 +' + (o.k + 1) + ' 打击。冻结时照常生成，不受容量限制，解冻后释放' },
  rod: { n: '避雷骨', cap: 8, cost: 4, hold: true, lines: [{ w: 'turn', acts: [['gen', 'self', 'hit', 2]] }], txt: o => '每回合 +' + (o.k + 1) + ' 打击。移入的正电和负电不再移出' },
  coil: { n: '线圈骨', cap: 6, cost: 4, lines: ['pos', 'neg'].map(f => ({ w: 'in', f, acts: [['gen', 'self', 'hit', 1, 'per']] })), txt: o => '每移入 1 层正电或负电，+' + o.k + ' 打击' },
  shock: { n: '导电囊', cap: 0, cost: 4, lines: [], txt: () => '我方放电时，余电额外 +' + JOLT + ' 层' },
  mother: { n: '菌母', cap: 6, cost: 4, lines: [{ w: 'turn', acts: [['brood'], ['gen', 'self', 'spore', 0]] }], txt: o => '每回合我方每有 1 个菌囊，+1 孢子' + (o.k > 1 ? '，另外 +' + (o.k - 1) + ' 孢子' : '') },
  blast: { n: '爆孢骨', cap: 3, cost: 4, lines: [{ w: 'turn', acts: [['gen', 'self', 'hit', 1]] }], txt: o => '每回合 +' + o.k + ' 打击。敌方发生扩散时，传出的孢子翻倍。多件不叠加' },
  para: { n: '寄生腺', cap: 3, cost: 4, lines: [{ w: 'turn', acts: [['gen', 'self', 'food', 1]] }], txt: o => '每回合 +' + o.k + ' 养分' },
  horn: { n: '撞角', cap: 6, cost: 4, lines: [{ w: 'block', acts: [['gen', 'self', 'hit', 1, 'per', 'fix']] }], txt: () => '护甲抵消打击时，+等量打击' },
  flail: { n: '连枷骨', cap: 6, cost: 4, lines: [{ w: 'release', max: 3, acts: [['gen', 'self', 'hit', 1]] }], txt: o => '我方其他器官释放时，+' + o.k + ' 打击，每次结算最多 3 次' },
  jaw: { n: '碎颚', cap: 6, cost: 4, lines: [{ w: 'turn', acts: [['gen', 'self', 'hit', 1]] }, { w: 'foeshaken', acts: [['gen', 'self', 'hit', 3, null, 'fix']] }], txt: o => '每回合 +' + o.k + ' 打击。敌方器官被击破时，+3 打击' },
  // 联动器官：一条路线的事件生成另一条路线的标签
  heater: { n: '电热腺', cap: 4, cost: 4, lines: [{ w: 'zap', max: 3, acts: [['gen', 'self', 'fire', 1]] }], txt: o => '我方放电时，+' + o.k + ' 火焰，每次结算最多 3 次' },
  humus: { n: '腐殖腺', cap: 3, cost: 4, lines: [{ w: 'boom', max: 3, acts: [['gen', 'self', 'spore', 2]] }], txt: o => '任意一方发生爆炸时，+' + (o.k + 1) + ' 孢子，每次结算最多 3 次' },
  hypha: { n: '菌丝', cap: 0, cost: 4, lines: [{ w: 'cyst', max: 3, acts: [['gen', 'self', 'pos', 1]] }], txt: o => '任意菌囊释放时，+' + o.k + ' 正电，每次结算最多 3 次' },
  rimer: { n: '霜甲腺', cap: 3, cost: 4, lines: [{ w: 'guard', max: 3, acts: [['gen', 'self', 'frost', 2]] }], txt: o => '护甲抵消攻击时，+' + (o.k + 1) + ' 寒气，每次结算最多 3 次' },
  crack: { n: '裂冰骨', cap: 5, cost: 4, lines: [{ w: 'freeze', max: 3, acts: [['gen', 'self', 'hit', 4]] }], txt: o => '敌方器官结冰时，+' + (o.k + 3) + ' 打击，每次结算最多 3 次' },
  tough: { n: '硬骨', cap: 0, cost: 4, lines: [{ w: 'strike', max: 3, acts: [['gen', 'wall', 'armor', 1]] }], txt: o => '我方器官释放打击时，外壳 +' + o.k + ' 护甲，每次结算最多 3 次' },
  sword: { n: '剑', cap: 3, lines: [{ w: 'turn', acts: [['gen', 'self', 'hit', 1]] }], txt: o => '每回合 +' + o.k + ' 打击' },
  great: { n: '大剑', cap: 6, lines: [{ w: 'turn', acts: [['gen', 'self', 'hit', 2]] }], txt: o => '每回合 +' + (o.k + 1) + ' 打击' },
  dagger: { n: '匕首', cap: 1, lines: [{ w: 'turn', acts: [['gen', 'self', 'hit', 1]] }], txt: o => '每回合 +' + o.k + ' 打击' },
  hammer: { n: '战锤', cap: 3, mark: '击破最前器官', lines: [{ w: 'turn', acts: [['gen', 'self', 'hit', 1]] }, { w: 'out', acts: [['burst', 'foefirst']] }], txt: o => '每回合 +' + o.k + ' 打击。释放时先击破敌方最前面的器官' },
  knife: { n: '短匕', cap: 1, mark: '击破最后器官', lines: [{ w: 'turn', acts: [['gen', 'self', 'hit', 1]] }, { w: 'out', acts: [['burst', 'foelast']] }], txt: o => '每回合 +' + o.k + ' 打击。释放时先击破敌方最后面的器官' },
  rodp: { n: '正极杖', cap: 0, lines: [{ w: 'turn', acts: [['gen', 'self', 'pos', 1]] }], txt: o => '每回合 +' + o.k + ' 正电' },
  rodn: { n: '负极杖', cap: 0, lines: [{ w: 'turn', acts: [['gen', 'self', 'neg', 1]] }], txt: o => '每回合 +' + o.k + ' 负电' },
  shield: { n: '盾', cap: 0, lines: [{ w: 'turn', acts: [['gen', 'wall', 'armor', 1]] }], txt: o => '每回合外壳 +' + o.k + ' 护甲' },
  potion: { n: '药水', cap: 0, lines: [{ w: 'turn', acts: [['gen', 'body', 'life', 1]] }], txt: o => '每回合回复 ' + o.k + ' 生命' },
  holy: { n: '圣水', cap: 0, lines: [], txt: () => '' },
  torch: { n: '火把', cap: 2, lines: [{ w: 'turn', acts: [['gen', 'self', 'fire', 1]] }], txt: o => '每回合 +' + o.k + ' 火焰' },
  flask: { n: '油壶', cap: 2, lines: [{ w: 'turn', acts: [['gen', 'self', 'oil', 1]] }], txt: o => '每回合 +' + o.k + ' 油脂' },
};
// 出口：有容量的器官存满或被催动时怎么放。名字里换掉最后一个字
const OUT = {
  foe: { cost: 0, lines: [{ w: 'out', acts: [['move', 'self', null, 'foe']] }], txt: o => '存满 ' + o.cap + ' 层时释放' },
  pierce: { ch: '针', cost: 1, capd: -1, lines: [{ w: 'out', acts: [['move', 'self', null, 'foebody']] }], txt: o => '存满 ' + o.cap + ' 层时释放，穿透外壳' },
  mine: { ch: '泡', cost: 2, capd: -1, lines: [{ w: 'out', acts: [['wrap', 'self', null, 2, 'foebody']] }], txt: o => '存满 ' + o.cap + ' 层时封入囊泡释放，穿透外壳，2 回合后破裂' },
  back: { ch: '炮', cost: 1, lines: [{ w: 'out', acts: [['move', 'self', null, 'foeback']] }], txt: o => '存满 ' + o.cap + ' 层时释放，目标为敌方后排' },
  all: { ch: '雾', cost: 1, lines: [{ w: 'out', acts: [['move', 'self', null, 'foeall']] }], txt: o => '存满 ' + o.cap + ' 层时释放，敌方全体平分' },
  hand: { ch: '脉', cost: 0, lines: [{ w: 'out', acts: [['move', 'self', null, 'ally']] }], txt: o => '存满 ' + o.cap + ' 层时移交后一名队友' },
  pipe: { ch: '管', cost: 0, lines: [{ w: 'out', acts: [['move', 'self', null, 'next']] }], txt: o => '存满 ' + o.cap + ' 层时移入右侧器官' },
};
// 附加句：名字加在前面。cap 1 表示要有容量才能带
const ADD = {
  // 通用刻印：改变释放到哪里。out 指向上面的出口
  pierce: { n: '穿透', cost: 2, cap: 1, out: 'pierce', lines: [], txt: '释放时穿透外壳，容量 -1' },
  back: { n: '后排', cost: 2, cap: 1, out: 'back', lines: [], txt: '释放目标改为敌方后排' },
  all: { n: '平分', cost: 2, cap: 1, out: 'all', lines: [], txt: '释放目标改为敌方全体，平分层数' },
  mine: { n: '囊泡', cost: 2, cap: 1, out: 'mine', lines: [], txt: '释放时封入囊泡，穿透外壳，2 回合后破裂，容量 -1' },
  hand: { n: '移交', cost: 2, cap: 1, out: 'hand', lines: [], txt: '释放时移入后一名队友' },
  pipe: { n: '输送', cost: 2, cap: 1, out: 'pipe', lines: [], txt: '释放时移入右侧器官' },
  // 路线刻印里没有句子的几种，在 sealed 处读
  deep: { n: '深寒', cost: 3, cap: 1, lines: [], txt: '释放的寒气遇到水分时，生成 2 倍冰' },
  insul: { n: '绝缘', cost: 2, lines: [], txt: '电荷越过此器官，移入下一个器官' },
  supra: { n: '超导', cost: 3, cap: 1, lines: [], txt: '在此器官内放电时，额外释放 1 次' },
  bud: { n: '分株', cost: 2, lines: [{ w: 'shaken', acts: [['bud']] }], txt: '被击破时，长出 1 个菌囊' },
  husk: { n: '孢壁', cost: 2, cap: 1, lines: [], txt: '被击破时，存量转化为孢子，释放给敌方前排' },
  molt: { n: '蜕壳', cost: 3, lines: [], txt: '每场战斗 1 次，生命归零时，外壳的护甲转化为生命' },
  absorb: { n: '吸油', cost: 2, cap: 1, lines: [{ w: 'turn', acts: [['move', 'body', 'oil', 'self']] }], txt: '每回合将身体内的油脂移入此器官' },
  clean: { n: '净化', cost: 2, lines: [{ w: 'turn', acts: [['del', 'body', 'oil'], ['del', 'body', 'ember'], ['del', 'body', 'mines']] }], txt: '每回合清除身体内的油脂、余烬、囊泡' },
  kiln: { n: '煨烧', cost: 2, cap: 1, lines: [{ w: 'in', f: 'fire', acts: [['turn', 'self', 'fire', 'ember', 2]] }], txt: '进入此器官的火焰转化为 2 倍余烬' },
  engine: { n: '闷燃', cost: 3, cap: 1, lines: [{ w: 'rx', at: 'self', f: 'boom', acts: [['mul', 'self', 'boom', 2], ['move', 'self', 'boom', 'foe'], ['del', 'body', 'life', 3]] }], txt: '器官内产生爆炸时不会被击破。爆炸翻倍后释放，自身失去 3 生命' },
  core: { n: '炉心', cost: 4, lines: [{ w: 'rx', at: 'body', f: 'boom', acts: [['turn', 'body', 'boom', 'armor', 1, 'half'], ['move', 'body', 'armor', 'wall']] }], txt: '身体内的爆炸有一半转化为护甲' },
  maw: { n: '吞噬', cost: 4, lines: [{ w: 'foeshaken', acts: [['grab']] }], txt: '敌方器官被击破时夺取该器官。无空位时替换此器官' },
  thorn: { n: '反刺', cost: 3, lines: [{ w: 'pass', f: 'hit', acts: [['move', 'batch', 'hit', 'foe', 1]] }], txt: '受到打击时，反弹 1 层' },
  slow: { n: '缓燃', cost: 2, lines: [{ w: 'pass', f: 'fire', acts: [['wrap', 'batch', 'fire', 2, 'body']] }], txt: '受到火焰时，将其封入囊泡，2 回合后破裂' },
  rage: { n: '暴怒', cost: 2, cap: 1, lines: [{ w: 'hurt', acts: [['gen', 'self', 'fire', 1]] }], txt: '失去生命时，+1 火焰' },
  quake: { n: '震荡', cost: 2, cap: 1, lines: [{ w: 'shaken', acts: [['burst', 'foeorg']] }], txt: '被击破时，击破敌方层数最多的器官' },
  feed: { n: '哺育', cost: 2, lines: [{ w: 'turn', acts: [['gen', 'ally', 'life', 1]] }], txt: '每回合后一名队友回复 1 生命' },
  hardy: { n: '耐寒', cost: 2, lines: [], txt: '冰每回合额外减少 1 层' },
  wet: { n: '化水', cost: 2, lines: [], txt: '受到火焰时，将其转化为水分，释放给敌方前排' },
  surge: { n: '强放', cost: 3, lines: [], txt: '放电时释放全部存量' },
  loop: { n: '回路', cost: 2, lines: [], txt: '电荷移出最右侧或最左侧时回到另一端，不移入队友' },
  bloom: { n: '繁茂', cost: 2, lines: [], txt: '菌囊上限 +2' },
  root: { n: '共生', cost: 2, lines: [], txt: '身体内的孢子不使自己失去生命' },
  plate: { n: '生甲', cost: 2, lines: [{ w: 'turn', acts: [['gen', 'wall', 'armor', 1]] }], txt: '每回合外壳 +1 护甲' },
  fury: { n: '蛮力', cost: 2, lines: [], txt: '失去生命时，层数最多的打击器官 +1 打击' },
  bone: { n: '碎骨', cost: 2, lines: [], txt: '器官被击破时，其中的打击释放给敌方前排' },
  rime: { n: '凝霜', cost: 3, lines: [{ w: 'pass', f: 'hit', acts: [['gen', 'foe', 'frost', 1]] }], txt: '受到打击时，对敌方前排施加 1 层寒气' },
  blood: { n: '燃血', cost: 3, cap: 1, lines: [{ w: 'turn', acts: [['del', 'body', 'life', 2], ['gen', 'self', 'fire', 3]] }], txt: '每回合失去 2 生命，+3 火焰' },
};
const BUYABLE = ['fire', 'oil', 'oil2', 'ember', 'sac', 'shell', 'grease', 'heart', 'node'];
// 器官图鉴：固定的名字和句子。kind 掉落类别，rar 0 普通 1 稀有 2 史诗，lock 打到第几波后解锁
const KIND = { fire: '火焰类器官', oil: '油脂类器官', frost: '冻结类器官', volt: '传导类器官', spore: '增殖类器官', shell: '外壳类器官', life: '生命类器官', util: '通用器官', seal: '刻印' };
const RAR = ['普通', '稀有', '史诗'];
const CAT = [
  { base: 'fire', out: 'foe', name: '火腺', kind: 'fire', rar: 0 },
  { base: 'ember', out: 'foe', name: '炭腺', kind: 'fire', rar: 1 },
  { base: 'oil', out: 'foe', name: '油腺', kind: 'oil', rar: 0 }, { base: 'oil2', out: 'foe', name: '重油腺', kind: 'oil', rar: 1 },
  { base: 'frost', out: 'foe', name: '霜腺', kind: 'frost', rar: 0 },
  { base: 'spike', out: 'foe', name: '骨刺', kind: 'util', rar: 0 }, { base: 'spike2', out: 'foe', name: '重骨刺', kind: 'util', rar: 1 },
  { base: 'shell', name: '硬甲', kind: 'shell', rar: 0 }, { base: 'film', name: '膜腺', kind: 'shell', rar: 0 }, { base: 'thornw', name: '棘腺', kind: 'shell', rar: 0 },
  { base: 'water', out: 'foe', name: '露腺', kind: 'frost', rar: 0 }, { base: 'ice', out: 'foe', name: '冰腺', kind: 'frost', rar: 2 },
  { base: 'anode', name: '正极', kind: 'volt', rar: 0 }, { base: 'cathode', name: '负极', kind: 'volt', rar: 0 },
  { base: 'bed', name: '菌床', kind: 'spore', rar: 0 }, { base: 'spore', out: 'foe', name: '孢腺', kind: 'spore', rar: 0 }, { base: 'food', name: '养腺', kind: 'spore', rar: 0 }, { base: 'grease', name: '脂腺', kind: 'shell', rar: 0 },
  { base: 'heart', name: '血囊', kind: 'life', rar: 0 },
  { base: 'sac', out: 'foe', name: '储囊', kind: 'util', rar: 0 },
  { base: 'node', name: '结节', kind: 'util', rar: 0 },
  { base: 'bellow', name: '风箱骨', kind: 'fire', rar: 2 },
  { base: 'forge', out: 'foe', name: '熔炉腺', kind: 'oil', rar: 1 },
  { base: 'cold', name: '寒核', kind: 'frost', rar: 1 },
  { base: 'cellar', out: 'foe', name: '冰窖囊', kind: 'frost', rar: 1 },
  { base: 'rod', out: 'foe', name: '避雷骨', kind: 'volt', rar: 1 },
  { base: 'coil', out: 'foe', name: '线圈骨', kind: 'volt', rar: 1 },
  { base: 'shock', name: '导电囊', kind: 'volt', rar: 1 },
  { base: 'mother', out: 'foe', name: '菌母', kind: 'spore', rar: 1 },
  { base: 'blast', out: 'foe', name: '爆孢骨', kind: 'spore', rar: 1 },
  { base: 'para', out: 'foe', name: '寄生腺', kind: 'spore', rar: 1 },
  { base: 'horn', out: 'foe', name: '撞角', kind: 'shell', rar: 1 },
  { base: 'flail', out: 'foe', name: '连枷骨', kind: 'util', route: 'phys', rar: 2 },
  { base: 'jaw', out: 'foe', name: '碎颚', kind: 'util', route: 'phys', rar: 1 },
  { base: 'heater', out: 'foe', name: '电热腺', kind: 'fire', route: 'volt', rar: 1 },
  { base: 'humus', out: 'foe', name: '腐殖腺', kind: 'spore', route: 'burn', rar: 1 },
  { base: 'hypha', name: '菌丝', kind: 'volt', route: 'spore', rar: 1 },
  { base: 'rimer', out: 'foe', name: '霜甲腺', kind: 'frost', route: 'shell', rar: 1 },
  { base: 'crack', out: 'foe', name: '裂冰骨', kind: 'util', route: 'frost', rar: 1 },
  { base: 'tough', name: '硬骨', kind: 'shell', route: 'phys', rar: 1 },
];
const catName = (base, out) => { const c = CAT.find(c => c.base === base && (c.out || null) === (out || null)); return c && c.name; };
const catSpec = c => ({ base: c.base, out: c.out, add: [], lv: 0, name: c.name });
// 通用刻印在商店，路线刻印由精英掉落（设计者 2027-01-02：刻印重做）
const SEAL_GEN = ['pierce', 'back', 'all', 'mine', 'hand', 'pipe', 'clean', 'feed'];
const SEAL_ROUTE = { kiln: 'burn', core: 'burn', rime: 'frost', deep: 'frost', insul: 'volt', supra: 'volt', bud: 'spore', husk: 'spore', thorn: 'shell', molt: 'shell', quake: 'phys', maw: 'phys' };
const SEALS = SEAL_GEN.concat(Object.keys(SEAL_ROUTE));
// 商店卖一个通用刻印，只有一只魔物时不出要队友的；精英掉三个路线刻印，第一个是主路线的
const rollSeal = (rand, solo) => { const p = SEAL_GEN.filter(k => !solo || (k !== 'hand' && k !== 'feed')); return p[Math.floor(rand() * p.length)]; };
function rollSeals(rand, route) { const all = Object.keys(SEAL_ROUTE), out = []; while (out.length < 3) { const p = all.filter(k => !out.includes(k) && (out.length || SEAL_ROUTE[k] === route)); out.push(p[Math.floor(rand() * p.length)]); } return out; }
const sealOk = (o, a) => BASE[o.base].cap || !ADD[a].cap;
const sealCost = a => ADD[a].cost + 2;
// 从图鉴里出一件。kind 限定类别，w 波次（越往后稀有的越多），best 历史最高波次（解锁用）
// 路线：开局魔物决定起手器官和牌堆；掉落和商店偏向主路线
const ROUTES = {
  burn: { n: '燃烧', organs: ['fire', 'oil'], deck: ['go', 'go', 'go', 'fire', 'fire', 'oil', 'oil', 'armor'] },
  frost: { n: '冻结', organs: ['frost', 'water'], deck: ['go', 'go', 'go', 'frost', 'frost', 'water', 'water', 'armor'] },
  volt: { n: '传导', organs: ['anode', 'spike', 'cathode'], deck: ['go', 'go', 'go', 'pos', 'neg', 'hit', 'hit', 'armor'] },
  spore: { n: '增殖', organs: ['bed', 'food', 'spore'], deck: ['go', 'go', 'go', 'spore', 'spore', 'hit', 'hit', 'armor'] },
  shell: { n: '甲壳', organs: ['thornw', 'film', 'spike'], deck: ['go', 'go', 'go', 'film', 'film', 'hit', 'hit', 'armor'] },
  phys: { n: '物理', organs: ['spike', 'spike'], deck: ['go', 'go', 'go', 'hit', 'hit', 'hit', 'armor', 'armor'] },
};
const CARD_ROUTE = { fire: 'burn', oil: 'burn', kindle: 'burn', pour: 'burn', bleed: 'burn', frost: 'frost', water: 'frost', thaw: 'frost', chill: 'frost', pos: 'volt', neg: 'volt', shift: 'volt', flow: 'volt', spore: 'spore', ripen: 'spore', graft: 'spore', armor: 'shell', film: 'shell', swap: 'shell', ram: 'shell', hit: 'phys', over: 'phys', quake: 'phys', chain: 'phys' };
const routeOf = c => !c ? null : c.route ? c.route : c.kind === 'fire' || c.kind === 'oil' ? 'burn' : ROUTES[c.kind] ? c.kind : c.base === 'spike' || c.base === 'spike2' ? 'phys' : null;
const routeOfBase = b => routeOf(CAT.find(c => c.base === b));
// 主路线：身上和仓库里器官最多的那条，相同时取第一只魔物的路线
function mainRoute(run) {
  const n = {}, home = MONS[run.units[0].mon].route;
  run.units.forEach(u => u.organs.forEach(o => { const r = o && routeOfBase(o.base); if (r) n[r] = (n[r] || 0) + 1; }));
  (run.bag || []).forEach(o => { const r = o && routeOfBase(o.base); if (r) n[r] = (n[r] || 0) + .5; });
  let best = home; Object.keys(n).forEach(r => { if (n[r] > (n[best] || 0)) best = r; }); return best;
}
// op：只要操作牌（战后掉落）；不写时生成标签的牌也在内（商店）
const routeCard = (rand, route, skip, wide, op) => { const pool = (op ? PRIZE_CARD : Object.keys(CARD_COST)).filter(c => (CARD_ROUTE[c] === route || (wide && !CARD_ROUTE[c])) && !(skip || []).includes(c)); return pool.length ? pool[Math.floor(rand() * pool.length)] : null; };
function rollCat(rand, kind, w, best, skip) {
  const wt = w < 5 ? [6, 3, 1] : w < 10 ? [4, 4, 2] : [3, 4, 3];
  const pool = CAT.filter(c => (!kind || (typeof kind === 'function' ? kind(c) : c.kind === kind)) && (!c.lock || best >= c.lock) && !(skip || []).includes(c.name));
  const wOf = c => wt[c.rar] / pool.filter(x => x.base === c.base).length;      // 同一器官的不同出口合计只算一份
  let t = pool.reduce((a, c) => a + wOf(c), 0) * rand();
  for (const c of pool) { t -= wOf(c); if (t <= 0) return c; }
  return pool[0] || CAT[0];
}
// 组装：base 基础件，out 出口，add 附加句
function make(base, out, add, lv, name) {
  const b = BASE[base], a = (add || []).map(x => ADD[x]), by = a.find(x => x.out), u = b.cap ? OUT[by ? by.out : out || 'foe'] : null; out = b.cap ? (out || 'foe') : null;
  const o = { base, out, add: add || [], lv: lv || 0, k: 1 + (lv || 0), cap: b.cap ? Math.max(1, b.cap + (u.capd || 0)) + 2 * (lv || 0) : 0 };
  o.name = name; o.n = (name || catName(base, out) || b.n + (u && u.ch ? '（' + u.ch + '）' : '')) + (lv ? '+' + lv : '') + (name === '固有能力' ? '' : a.map(x => '〔' + x.n + '〕').join(''));
  o.cost = (b.cost || 0) + (u ? u.cost : 0) + a.reduce((s, x) => s + x.cost, 0);
  const bl = JSON.parse(JSON.stringify(b.lines)); if (lv) bl.forEach(l => l.acts.forEach(c => { if (c[0] === 'gen' && c[5] !== 'fix') c[3] += lv; }));
  o.lines = bl.concat(JSON.parse(JSON.stringify([].concat(u ? u.lines : [], ...a.map(x => x.lines)))));
  o.own = []; o.lines.forEach(l => l.acts.forEach(c => { const t = c[0] === 'gen' && c[1] === 'self' ? c[2] : c[0] === 'turn' && c[1] === 'self' ? c[3] : null; if (t && !o.own.includes(t)) o.own.push(t); }));
  o.txt = [b.txt(o) || (base === 'node' ? '仅用于安装刻印' : base === 'sac' ? '不生成标签，释放全部标签' : ''), ...a.filter(x => !x.out).map(x => x.txt), u ? u.txt(o) : ''].filter(Boolean).join('。') + '。';
  return o;
}
// 强化有没有用：gen 生成会变多，cap 容量会变大
const canUp = b => ({ gen: BASE[b].lines.some(l => l.acts.some(c => c[0] === 'gen' && c[5] !== 'fix')), cap: !!BASE[b].cap });
const mk = x => x ? (typeof x === 'string' ? make(x) : make(x.base, x.out || undefined, x.add, x.lv, x.name)) : null;
const spec = o => o && !o.innate ? { base: o.base, out: o.out, add: o.add, lv: o.lv, name: o.name } : null;
// 牌也是句子：tg 用在哪（any 器官或身体 / organ 器官 / stock 有存量的器官 / hasfire 有火的器官 / none 不用选 / charged 我方有电荷 / cyst 菌囊 / armor 外壳有护甲 / aim 敌方或自己身体），acts 做什么
const CARDS = {
  go: { n: '催动', txt: '器官立即释放', tg: 'stock', acts: [['emit']] },
  fire: { n: '火焰', txt: '+' + CARD_N + ' 火焰', tg: 'any', acts: [['gen', 'self', 'fire', CARD_N]] },
  oil: { n: '油脂', txt: '+' + CARD_N + ' 油脂', tg: 'any', acts: [['gen', 'self', 'oil', CARD_N]] },
  hit: { n: '蓄力', txt: '+' + (CARD_N + 1) + ' 打击', tg: 'any', acts: [['gen', 'self', 'hit', CARD_N + 1]] },
  frost: { n: '寒气', txt: '+' + CARD_N + ' 寒气', tg: 'any', acts: [['gen', 'self', 'frost', CARD_N]] },
  water: { n: '水分', txt: '+' + CARD_N + ' 水分', tg: 'any', acts: [['gen', 'self', 'water', CARD_N]] },
  thaw: { n: '解冻', txt: '清除器官内的冰', tg: 'frozen', acts: [['del', 'self', 'ice']] },
  film: { n: '覆膜', txt: '外壳 +' + GREASE_N + ' 黏膜', tg: 'none', acts: [['gen', 'wall', 'film', GREASE_N]] },
  spore: { n: '孢子', txt: '+' + CARD_N + ' 孢子', tg: 'any', acts: [['gen', 'self', 'spore', CARD_N]] },
  pos: { n: '正电', txt: '+1 正电', tg: 'organ', acts: [['gen', 'self', 'pos', 1]] },
  neg: { n: '负电', txt: '+1 负电', tg: 'organ', acts: [['gen', 'self', 'neg', 1]] },
  armor: { n: '护甲', txt: '外壳 +' + ARMOR_N + ' 护甲', tg: 'none', acts: [['gen', 'wall', 'armor', ARMOR_N]] },
  kindle: { n: '引燃', txt: '器官内的火焰转化为余烬', tg: 'hasfire', acts: [['turn', 'self', 'fire', 'ember', 1]] },
  over: { n: '过载', txt: '器官释放，层数翻倍。下回合停用', tg: 'stock', acts: [['emit', 2], ['seal', 1]] },
  swap: { n: '换壳', txt: '和敌方交换外壳', tg: 'none', acts: [['swap']] },
  ram: { n: '冲撞', txt: '护甲转化为打击并释放', tg: 'armor', acts: [['turn', 'wall', 'armor', 'hit', 1], ['move', 'wall', 'hit', 'foe']] },
  quake: { n: '震击', txt: '击破敌方层数最多的器官', tg: 'none', acts: [['burst', 'foeorg']] },
  purge: { n: '净化', txt: '清除身体内的油脂、余烬、囊泡', tg: 'none', acts: [['del', 'body', 'oil'], ['del', 'body', 'ember'], ['del', 'body', 'mines']] },
  pour: { n: '灌注', txt: '身体内的油脂移入器官', tg: 'organ', acts: [['move', 'body', 'oil', 'self']] },
  bleed: { n: '献祭', txt: '失去 3 生命，器官 +4 火焰', tg: 'organ', acts: [['del', 'body', 'life', 3], ['gen', 'self', 'fire', 4]] },
  seed: { n: '封装', txt: '器官内的全部标签封入囊泡释放，穿透外壳，2 回合后破裂', tg: 'stock', acts: [['wrap', 'self', null, 2, 'foebody']] },
  shift: { n: '调换', txt: '和右侧器官交换位置，可以跨魔物。战后复原', tg: 'organ', acts: [['shift']] },
  flow: { n: '增流', txt: '本回合结束时，我方正电和负电多移动一格', tg: 'charged', acts: [['side', 'flow', 1]] },
  chill: { n: '寒潮', txt: '敌方前排器官内的寒气全部结冰', tg: 'none', acts: [['chill']] },
  ripen: { n: '催熟', txt: '双方的菌囊全部立即释放', tg: 'none', acts: [['ripen']] },
  graft: { n: '移植', txt: '我方一个菌囊移到敌方前排身上', tg: 'cyst', acts: [['graft']] },
  chain: { n: '连发', txt: '器官和右侧器官依次立即释放', tg: 'organ', acts: [['chain']] },
  boom: { n: '爆炸', txt: BOOM_N + ' 爆炸，目标为敌方前排或自身身体。消耗', tg: 'aim', once: true, acts: [['gen', 'self', 'boom', BOOM_N]] },
};
const FOE_CARD = { go: '挥砍', armor: '格挡' };
const CARD_COST = { go: 1, fire: 1, oil: 1, hit: 1, frost: 1, water: 1, thaw: 1, film: 1, spore: 1, pos: 1, neg: 1, armor: 1, kindle: 1, over: 2, swap: 2, ram: 2, quake: 2, purge: 1, pour: 1, bleed: 1, seed: 2, shift: 1, flow: 1, chill: 1, ripen: 1, graft: 2, chain: 2 };
// 魔物本体：生命、器官位、固有能力（和器官的附加句是同一批）
const MONS = [
  { n: '史莱姆', life: 34, slots: 3, add: ['slow'], route: 'burn' },
  { n: '石像鬼', life: 26, slots: 3, add: ['thorn'], route: 'shell' },
  { n: '炉魔', life: 24, slots: 4, add: ['core'], route: 'burn' },
  { n: '雪怪', life: 30, slots: 3, add: ['hardy'], route: 'frost' },
  { n: '水母', life: 28, slots: 3, add: ['wet'], route: 'frost' },
  { n: '电鳗', life: 26, slots: 3, add: ['surge'], route: 'volt' },
  { n: '雷鸟', life: 24, slots: 4, add: ['loop'], route: 'volt' },
  { n: '菌人', life: 30, slots: 3, add: ['bloom'], route: 'spore' },
  { n: '树精', life: 34, slots: 3, add: ['root'], route: 'spore' },
  { n: '甲虫', life: 28, slots: 3, add: ['plate'], route: 'shell' },
  { n: '牛头', life: 34, slots: 3, add: ['fury'], route: 'phys' },
  { n: '骷髅', life: 26, slots: 4, add: ['bone'], route: 'phys' },
];
const innate = add => add && add.length ? Object.assign(make('node', null, add, 0, '固有能力'), { innate: true }) : null;
const START = { organs: ['fire', 'oil', null], deck: ['go', 'go', 'go', 'fire', 'fire', 'oil', 'oil', 'armor'], life: 30, plays: 2 };
const FDECK = ['go', 'go', 'go', 'hit', 'hit', 'hit', 'armor', 'armor'];
const HOLY = { base: 'holy', add: ['clean'], name: '圣水' };
const GEAR = ['sword', 'dagger', 'great', 'shield', 'potion', 'torch', 'flask', 'holy', 'staff', 'vial', 'stove'], GEAR_POS = ['hammer', 'knife'];      // GEAR_POS 按位置击破我方器官，第 6 波起出现，一队各最多一把
const FOE_ADD = ['thorn', 'slow', 'clean', 'quake', 'rage', 'core', 'maw', 'feed', 'rime'];
const COUNTER = ['core', 'clean', 'thorn', 'slow', 'hardy'];
const FOE_OUT = ['back', 'all', 'pierce'];
const GEAR_DROP = { vial: 'frost', staff: 'frost', stove: 'life', torch: 'fire', flask: 'oil', shield: 'shell', potion: 'life', holy: 'life', sword: 'seal', great: 'seal', dagger: 'util', hammer: 'util', knife: 'util', rodp: 'volt', rodn: 'volt' };
const FRONT_GEAR = ['shield', 'sword', 'great', 'hammer', 'rodn'], ROLE = g => g.includes('rodp') ? '雷法师' : g.includes('hammer') ? '锤兵' : g.includes('knife') ? '刺客' : g.includes('staff') ? '冰法师' : g.includes('holy') ? '牧师' : g.includes('torch') ? '法师' : g.filter(x => x === 'shield').length > 1 ? '盾卫' : g.includes('great') ? '剑士' : g.includes('shield') ? '盾兵' : g.includes('dagger') ? '斥候' : g.includes('potion') ? '药师' : g.includes('flask') ? '学徒' : '新兵';
// 雷法队：正极杖在后，负极杖在前，正电和负电在大剑上相遇；水壶让余电生效。按 n 件装备排成几组，从前到后
function voltTeam(n, size) {
  const F = ['great', 'rodn'], B = ['vial', 'rodp'], C = ['staff', 'vial'], more = size === 2 ? [[F, 'shield'], [B, 'staff'], [B, 'potion']] : [[F, 'shield'], [C, 'potion'], [F, 'sword'], [C, 'dagger']];
  more.slice(0, Math.max(0, n - 2 * size)).forEach(([a, x]) => a === B ? a.unshift(x) : a.push(x));
  return size === 2 ? [F, B] : [F, B, C];
}
const isElite = w => w % 5 === 0;
// 第 w 波的一队冒险者（w 从 1 起）。asc 难度阶
function genTeam(w, rand, asc) {
  const pick = a => a[Math.floor(rand() * a.length)], elite = isElite(w), hero = w === 15;
  const f = { wave: w, elite, plays: w < 4 ? 0 : w < 8 ? 1 : w < 13 ? 2 : 3, ai: w < 4 ? 0 : w < 12 ? 1 : 2, gold: (5 + Math.floor(w / 2)) * (elite ? 2 : 1), units: [] };
  const n = Math.min(10, 1 + Math.ceil((w - 1) * .6)), volt = w >= 6 && rand() < .2, total = Math.round((10 + 5 * w) * Math.pow(1.08, Math.max(0, w - 15)) * (1 + .15 * (asc || 0)) * (elite ? 1.15 : 1));
  let g = [];
  g.push(pick(w < 4 ? ['sword', 'dagger'] : ['sword', 'great']));
  while (g.length < n) { const x = pick(w < 3 ? ['sword', 'dagger', 'shield'] : w < 6 ? GEAR : GEAR.concat(GEAR_POS)); if (GEAR_POS.includes(x) ? !g.includes(x) : x === 'holy' ? !g.includes('holy') && w >= 6 : g.filter(y => y === x).length < 2) g.push(x); }
  if (g.includes('torch') && !g.includes('flask')) g[g.length - 1] === 'torch' ? g.push('flask') : g[g.length - 1] = 'flask';
  if (g.includes('staff') && !g.includes('vial')) g[g.length - 1] === 'staff' ? g.push('vial') : g[g.length - 1] = 'vial';
  const size = w <= 5 ? 1 : w <= 10 ? 2 : 3, rest = g.filter(x => !FRONT_GEAR.includes(x));
  const groups = volt ? voltTeam(n, size) : size === 1 ? [g] : size === 2 ? [g.filter(x => FRONT_GEAR.includes(x)), rest] : [g.filter(x => FRONT_GEAR.includes(x)), rest.filter((x, i) => i % 2 === 0), rest.filter((x, i) => i % 2 === 1)];
  if (volt) g = groups.flat();
  groups.forEach((gg, k) => { if (!gg.length) gg.push(pick(k ? ['dagger', 'potion'] : ['sword'])); });
  const share = size === 1 ? [1] : size === 2 ? [.7, .45] : [.6, .4, .35], fire = g.includes('torch');
  groups.forEach((gg, k) => {
    const organs = gg.slice(0, 4).map(x => x === 'holy' ? HOLY : { base: x, add: [], name: BASE[x].n, out: k > 0 && BASE[x].cap && w >= 7 && rand() < .5 ? pick(FOE_OUT) : undefined });
    organs.forEach(o => { if (o.out) o.name = undefined; });
    while (organs.length < 3) organs.push(null);
    const inn = []; if (elite && (k === 0 || w >= 10)) inn.push(pick(COUNTER)); if (hero && k === 0) { const x = pick(COUNTER.filter(c => !inn.includes(c))); inn.push(x); }
    if (w > 15 && !inn.length && rand() < Math.min(1, (w - 15) * .2)) inn.push(pick(COUNTER));
    f.units.push({ name: hero && k === 0 ? '勇者' : (elite && k === 0 ? '精英' : '') + ROLE(gg), life: Math.round(total * share[k]), organs, innate: inn });
  });
  let adds = w < 6 ? 0 : w < 11 ? 1 : 2 + Math.floor(Math.max(0, w - 15) / 2);
  while (adds-- > 0) { const o = pick(f.units.flatMap(x => x.organs).filter(o => o && o !== HOLY)), a = pick(g.some(x => GEAR_POS.includes(x)) ? FOE_ADD.filter(x => x !== 'maw') : FOE_ADD);      // 吞噬配战锤、短匕会每次夺走一个器官
    if (o && !o.add.length && (BASE[o.base].cap || !ADD[a].cap)) o.add.push(a); }
  f.deck = f.plays ? (fire ? ['go', 'go', 'go', 'fire', 'fire', 'oil', 'oil', 'armor'] : FDECK) : [];
  f.name = f.units.map(x => x.name).join('、');
  const kinds = [...new Set(g.map(x => GEAR_DROP[x]))]; f.drop = volt ? 'volt' : pick(kinds);
  return f;
}
// 战后只掉操作牌；只生成标签的牌在开局牌堆和商店（设计者 2027-01-02：器官管规则，牌管时机）
const PRIZE_CARD = Object.keys(CARD_COST).filter(c => !CARDS[c].acts.every(a => a[0] === 'gen'));
const COST = { up: 4, maxLv: 2, life: 3, lifeN: 8, slot: 5, maxSlots: 5, plays: 9, maxPlays: 3, cut: 1, minDeck: 5, reroll: 1, fuse: 5, shelf: 4, dropGold: 5 };
// ================= 规则的执行 =================
const SIDE = ['我方', '敌方'];
const cardName = (c, s) => (s && FOE_CARD[c]) || CARDS[c].n;
const bag0 = () => { const b = {}; ALL.forEach(t => b[t] = 0); return b; };
const mkOrgan = x => { const o = mk(x); return o ? Object.assign(o, { bag: bag0(), off: 0 }) : null; };
const clone = x => JSON.parse(JSON.stringify(x));
function rnd(st) { st.seed = (st.seed + 0x6D2B79F5) | 0; let t = st.seed; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
function shuffle(st, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(st) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } }
function draw(st, s) {
  const d = st.sides[s]; let n = HAND;
  while (n-- > 0) { if (!d.deck.length) { if (!d.discard.length) break; d.deck = d.discard; d.discard = []; shuffle(st, d.deck); } d.hand.push(d.deck.pop()); }
}
// 一方 = 一队，units 从前到后
function newGame(seed, cfgs) {
  const st = { seed: seed | 0, turn: 1, over: null, sides: cfgs.map(c => ({
    mons: c.units.map(x => ({ name: x.name, alive: true, maxLife: x.life, wall: { armor: 0, grease: 0, thorn: 0, film: 0, ice: 0, held: bag0() }, body: Object.assign(bag0(), { life: x.life, armor: 0, mines: [] }),
      organs: x.organs.map(mkOrgan).concat(x.innate && x.innate.length ? [Object.assign(innate(x.innate), { bag: bag0(), off: 0 })] : []) })),
    maxPlays: c.plays, fuse: !!c.fuse, deck: c.deck.slice(), hand: [], discard: [], plays: 0 })) };
  st.sides.forEach((s, i) => { shuffle(st, s.deck); draw(st, i); });
  return st;
}
const newCtx = rec => ({ steps: [], fired: new Set(), spilt: new Set(), spreading: new Set(), n: 0, rec });
const key = (s, u, oi) => s + '-' + u + '-' + oi;
const sum = b => ALL.reduce((a, t) => a + b[t], 0);
const fmt = b => ALL.filter(t => b[t]).map(t => T[t] + b[t]).join(' ');
const fmtAny = b => Object.keys(T).filter(t => b[t]).map(t => T[t] + b[t]).join(' ');
const mon = (st, s, u) => st.sides[s].mons[u];
const front = (st, s) => st.sides[s].mons.findIndex(m => m.alive);
const back = (st, s) => { const a = st.sides[s].mons; for (let i = a.length - 1; i >= 0; i--) if (a[i].alive) return i; return -1; };
const behind = (st, s, u) => { const a = st.sides[s].mons; for (let i = u + 1; i < a.length; i++) if (a[i].alive) return i; return -1; };
// 一方的全部器官从左到右（后排在左，前排在右），不含固有能力
const rowOf = (st, s) => { const S = st.sides[s].mons, a = []; for (let u = S.length - 1; u >= 0; u--) if (S[u].alive) S[u].organs.forEach((o, i) => { if (o && !o.innate) a.push([u, i]); }); return a; };
const who = (st, s, u) => SIDE[s] + mon(st, s, u).name;
const where = (st, s, u, oi) => who(st, s, u) + (oi < 0 ? '' : '的' + mon(st, s, u).organs[oi].n);
function step(st, ctx, t, hl) { if (ctx.rec) ctx.steps.push({ t, hl: hl || [], snap: JSON.stringify(st.sides.map(s => s.mons)) }); }
// 倒下 = 容器破开：身体里剩的东西落到身后的队友
function checkDead(st, ctx, s, u) {
  const m = mon(st, s, u); if (!m.alive || m.body.life > 0) return false;
  if (!m.molted && m.wall.armor > 0 && m.organs.some(o => sealed(o, 'molt'))) { m.molted = true; m.body.life = m.wall.armor; m.wall.armor = 0; step(st, ctx, who(st, s, u) + '蜕壳，护甲转化为 ' + m.body.life + ' 生命', [key(s, u, -1)]); return false; }
  m.body.life = 0; m.alive = false; step(st, ctx, who(st, s, u) + '倒下', [key(s, u, -1)]);
  if (front(st, s) < 0) { if (!st.over) st.over = s === 0 ? 'lose' : 'win'; return true; }
  const nb = behind(st, s, u), load = {}; let any = m.body.mines.length; ALL.forEach(t => { if (m.body[t]) { load[t] = m.body[t]; m.body[t] = 0; any++; } });
  if (nb >= 0 && any) {
    const a = mon(st, s, nb); if (ctx.ending === s) m.body.mines.forEach(x => { if (x.t > 0) x.skip = 1; }); a.body.mines.push(...m.body.mines); m.body.mines = [];
    step(st, ctx, who(st, s, u) + '体内的 ' + (fmt(load) || '囊泡') + ' 移入' + who(st, s, nb), [key(s, nb, -1)]);
    ALL.forEach(t => a.body[t] += load[t] || 0); react(st, ctx, s, nb, -1, load.boom > 0);
  }
  return true;
}
const inn = (m, k) => m.organs.some(o => o && o.innate && o.add.includes(k));
const frozen = o => !!(o && o.bag && o.bag.ice > 0 && !(o.own || []).includes('ice'));
const ownTags = o => o.own && o.own.length ? o.own : ALL;
const stock = o => ownTags(o).reduce((a, t) => a + (o.bag[t] || 0), 0);
const linesOf = (o, w, f, at) => o && !o.off && (!frozen(o) || (w === 'turn' && BASE[o.base].brew)) ? o.lines.filter(l => l.w === w && (!f || l.f === f) && (!at || l.at === at)) : [];
function fullest(m, ok) { let t = -1; m.organs.forEach((o, i) => { if (o && o.cap && ok(o, i) && (t < 0 || sum(o.bag) > sum(m.organs[t].bag))) t = i; }); return t; }
// 一方有几件正在工作的某种器官
const has = (st, s, b) => st.sides[s].mons.reduce((a, m) => a + (m.alive ? m.organs.filter(o => o && o.base === b && !o.off && !frozen(o)).length : 0), 0);
// 右侧的器官，可以跨到前一只魔物；菌囊不算
function rightOf(st, s, u, oi) { const row = rowOf(st, s).filter(([a, i]) => !mon(st, s, a).organs[i].temp), k = row.findIndex(x => x[0] === u && x[1] === oi); return k < 0 ? null : row[k + 1] || null; }
// 菌囊。para：敌方放来的养分长成的，或移植来的，寄生在宿主身上
function newCyst(para) { const c = Object.assign(mkOrgan({ base: 'cyst', out: 'foe', add: [], name: '菌囊' }), { temp: true }); return para ? parasite(c) : c; }
function parasite(c) { return Object.assign(c, { para: true, n: '寄生菌囊', lines: BASE.cyst.lines.concat([{ w: 'turn', acts: [['drain', 2]] }, { w: 'out', acts: [['move', 'self', null, 'allybody']] }]), txt: '临时器官。每回合 +1 孢子，宿主失去 2 生命。存满 ' + c.cap + ' 层时释放给宿主的后一名队友，没有队友时移入宿主身体。' }); }
const cystFull = m => m.organs.filter(x => x && x.temp).length >= CYST_MAX + (inn(m, 'bloom') ? 2 : 0);
// 器官结了 n 层冰：失去生命，对方有寒核时再加冰
function iced(st, ctx, s, u, oi, n) { const m = mon(st, s, u), o = m.organs[oi], k = [key(s, u, oi)], more = has(st, 1 - s, 'cold'); m.body.life -= n; step(st, ctx, who(st, s, u) + '的' + o.n + '结冰，失去 ' + n + ' 生命', k); if (more) { o.bag.ice += more; step(st, ctx, '寒核：' + where(st, s, u, oi) + '的冰 +' + more, k); } tell(st, ctx, 1 - s, 'freeze'); }
// 一方的器官响应一件事。skip 是引起它的那个器官，max 是每次结算最多几次
function tell(st, ctx, s, w, skip) { st.sides[s].mons.forEach((m, u) => { for (let i = 0; i < m.organs.length; i++) { if (!m.alive || st.over) return; const k = key(s, u, i); if (k === skip) continue; linesOf(m.organs[i], w).forEach(l => { ctx.told = ctx.told || {}; const q = k + w; if (!l.max || (ctx.told[q] = (ctx.told[q] || 0) + 1) <= l.max) run(st, ctx, s, u, i, l); }); } }); }
const sealed = (o, k) => !!o && !o.off && !frozen(o) && o.add.includes(k);      // 这个器官带着某种刻印并且在工作
// 解冻以后：冻结时存满的冰窖囊释放
function thawed(st, ctx, s) { st.sides[s].mons.forEach((m, u) => m.organs.forEach((o, i) => { if (o && m.alive && !st.over && BASE[o.base].brew && stock(o) >= o.cap && !ctx.fired.has(key(s, u, i))) emit(st, ctx, s, u, i); })); }
// 战斗结束：调换过的器官回到原位
function restore(st, s) { const S = st.sides[s]; while ((S.moves || []).length) { const [[a, i], [b, j]] = S.moves.pop(), A = S.mons[a].organs, B = S.mons[b].organs; [A[i], B[j]] = [B[j], A[i]]; } }
// 执行一句。batch：pass 时是打过来的那批；foeshaken 时是被击破的器官在哪
function run(st, ctx, s, u, oi, line, batch) {
  const m = mon(st, s, u);
  if (++ctx.n > 120) return;
  for (let c of line.acts) {
    const o = oi >= 0 ? m.organs[oi] : null; if ((oi >= 0 && !o) || !m.alive || st.over) return;
    const bagOf = x => x === 'self' ? (o ? o.bag : m.body) : x === 'body' ? m.body : x === 'wall' ? m.wall : batch, me = where(st, s, u, oi), K = key(s, u, oi);
    if (c[0] === 'gen') {
      if (!c[3]) continue;
      if (c[4] === 'per') { c = c.slice(); c[3] *= batch.n; }
      if (line.w === 'turn' && o && o.bag.frost > 0 && c[2] !== 'frost') { c = c.slice(); c[3] = Math.max(0, c[3] - 1); if (!c[3]) continue; }
      if (c[1] === 'wall') { m.wall[c[2]] = Math.min(CAPS[c[2]], m.wall[c[2]] + c[3]); }
      else if (c[1] === 'foe') { const f = front(st, 1 - s); if (f >= 0) enter(st, ctx, 1 - s, f, { [c[2]]: c[3] }); }
      else if (c[1] === 'ally') { const a = behind(st, s, u); if (a < 0) continue; const am = mon(st, s, a); if (c[2] === 'life') am.body.life = Math.min(Math.max(am.maxLife, am.body.life), am.body.life + c[3]); else put(st, ctx, s, a, -1, { [c[2]]: c[3] }); }
      else if (c[1] === 'body') { if (c[2] === 'life') m.body.life = Math.min(Math.max(m.maxLife, m.body.life), m.body.life + c[3]); else put(st, ctx, s, u, -1, { [c[2]]: c[3] }); }
      else { if (line.w !== 'turn' && line.w !== 'play') step(st, ctx, me + ' +' + c[3] + ' ' + T[c[2]], [K]); put(st, ctx, s, u, oi, { [c[2]]: c[3] }); }
    } else if (c[0] === 'brood') { const n = st.sides[s].mons.reduce((a, x) => a + (x.alive ? x.organs.filter(y => y && y.temp && !y.para).length : 0), 0); if (n) { step(st, ctx, me + ' +' + n + ' 孢子', [K]); put(st, ctx, s, u, oi, { spore: n }); }
    } else if (c[0] === 'drain') { m.body.life -= c[1]; step(st, ctx, me + '使宿主失去 ' + c[1] + ' 生命', [K, key(s, u, -1)]); checkDead(st, ctx, s, u);
    } else if (c[0] === 'side') { st.sides[s][c[1]] = (st.sides[s][c[1]] || 0) + c[2];
    } else if (c[0] === 'shift') { const t = rightOf(st, s, u, oi); if (!t) continue; const B = mon(st, s, t[0]).organs, S = st.sides[s]; step(st, ctx, me + '和' + where(st, s, t[0], t[1]).slice(2) + '交换位置', [K, key(s, t[0], t[1])]); [m.organs[oi], B[t[1]]] = [B[t[1]], m.organs[oi]]; (S.moves = S.moves || []).push([[u, oi], t]);
    } else if (c[0] === 'chill') { const f = front(st, 1 - s), e = f >= 0 ? mon(st, 1 - s, f) : null; if (e) for (let i = 0; i < e.organs.length && e.alive; i++) { const x = e.organs[i], n = x ? x.bag.frost : 0; if (!n) continue; x.bag.frost = 0; x.bag.ice += n; iced(st, ctx, 1 - s, f, i, n); checkDead(st, ctx, 1 - s, f); }
    } else if (c[0] === 'chain') { const t = rightOf(st, s, u, oi); emit(st, ctx, s, u, oi); if (t) emit(st, ctx, s, t[0], t[1]);
    } else if (c[0] === 'ripen') { for (const x of [s, 1 - s]) st.sides[x].mons.forEach((e, v) => { for (let i = 0; i < e.organs.length; i++) if (e.alive && e.organs[i] && e.organs[i].temp) emit(st, ctx, x, v, i); });
    } else if (c[0] === 'bud') { if (!cystFull(m)) { m.organs.push(newCyst(false)); step(st, ctx, me + '长出菌囊', [key(s, u, m.organs.length - 1)]); }
    } else if (c[0] === 'graft') { const f = front(st, 1 - s); if (f < 0) continue; const e = mon(st, 1 - s, f); m.organs.splice(oi, 1); e.organs.push(parasite(o)); step(st, ctx, me + '移到' + who(st, 1 - s, f) + '身上', [key(1 - s, f, e.organs.length - 1)]); return;
    } else if (c[0] === 'del') {
      const b = bagOf(c[1]);
      if (c[2] === 'mines') { if (b.mines.length) { b.mines = []; step(st, ctx, me + '清除囊泡', [key(s, u, -1)]); } continue; }
      const n = c[3] ? Math.min(c[3], b[c[2]]) : b[c[2]]; if (!n) continue;
      if (c[2] === 'life' && b.life <= n) return;            // 付不起代价，这句后面的不做
      b[c[2]] -= n; step(st, ctx, me + '：' + (c[2] === 'life' ? '' : '清除 ') + (c[2] === 'life' ? '-' : '') + n + ' ' + T[c[2]], [K, key(s, u, -1)]);
    } else if (c[0] === 'turn') {
      const b = bagOf(c[1]), hk = 'half' + s + u, n = c[5] === 'half' ? (ctx[hk] ? 0 : Math.floor(b[c[2]] / 2)) : b[c[2]]; if (!n) continue; if (c[5] === 'half') ctx[hk] = 1; b[c[2]] -= n; b[c[3]] = (b[c[3]] || 0) + n * c[4];
      step(st, ctx, me + '：' + n + ' ' + T[c[2]] + '转化为 ' + n * c[4] + ' ' + T[c[3]], [K]);
      if (line.w === 'play' && c[1] === 'self') react(st, ctx, s, u, oi);
    } else if (c[0] === 'mul') { const b = bagOf(c[1]); b[c[2]] *= c[3]; }
    else if (c[0] === 'move' || c[0] === 'wrap') {
      const b = bagOf(c[1]), load = {}; let any = 0;
      (c[2] ? [c[2]] : c[1] === 'self' && o && line.w === 'out' ? ownTags(o) : ALL).forEach(t => { let n = b[t] || 0; if (c[0] === 'move' && c[4]) n = Math.min(n, c[4]); if (n) { load[t] = n; b[t] -= n; any += n; } });
      if (!any) continue;
      if (c[0] === 'wrap') {
        const ts = c[4] === 'body' ? s : 1 - s, tu = c[4] === 'body' ? u : front(st, 1 - s); if (tu < 0) continue;
        mon(st, ts, tu).body.mines.push({ t: c[3], load });
        step(st, ctx, me + '将 ' + fmtAny(load) + ' 封入囊泡，移入' + who(st, ts, tu) + '身体，持续 ' + c[3] + ' 回合', [K, key(ts, tu, -1)]);
      } else { const d = ctx.deep; if (o && c[1] === 'self' && o.add.includes('deep')) ctx.deep = 1 - s; give(st, ctx, s, u, oi, c[3], load, c[1]); ctx.deep = d; }
    } else if (c[0] === 'burst' && (c[1] === 'foefirst' || c[1] === 'foelast')) {      // 按位置击破：后排在左、前排在右连成一串，取最右或最左的一个，空器官也算
      const row = rowOf(st, 1 - s), t = row[c[1] === 'foefirst' ? row.length - 1 : 0]; if (t && !ctx.spilt.has(key(1 - s, t[0], t[1]))) spill(st, ctx, 1 - s, t[0], t[1]);
    } else if (c[0] === 'burst') { const f = front(st, 1 - s); if (f < 0) continue; const t = fullest(mon(st, 1 - s, f), (x, i) => sum(x.bag) > 0 && !ctx.spilt.has(key(1 - s, f, i))); if (t >= 0) spill(st, ctx, 1 - s, f, t); }
    else if (c[0] === 'emit') emit(st, ctx, s, u, oi, c[1]);
    else if (c[0] === 'thaw') { let n = 0; [m.body].concat(m.organs.filter(x => x).map(x => x.bag)).forEach(b => { const k = Math.min(c[1], b.ice || 0); b.ice -= k; n += k; }); if (n) step(st, ctx, me + '清除 ' + n + ' 冰', [K]); }
    else if (c[0] === 'seal') { if (m.organs[oi]) m.organs[oi].off = c[1]; }
    else if (c[0] === 'swap') { const f = front(st, 1 - s); if (f < 0) continue; const e = mon(st, 1 - s, f), w = m.wall; m.wall = e.wall; e.wall = w; step(st, ctx, who(st, s, u) + '和' + who(st, 1 - s, f) + '交换外壳', [key(s, u, -1), key(1 - s, f, -1)]); }
    else if (c[0] === 'grab') { const e = mon(st, 1 - s, batch.u), t = batch.oi; if (e.organs[t]) { step(st, ctx, me + '夺取' + who(st, 1 - s, batch.u) + '的' + e.organs[t].n, [K, key(1 - s, batch.u, t)]); const free = m.organs.findIndex(x => !x); m.organs[free >= 0 ? free : oi] = Object.assign(e.organs[t], { off: 0 }); e.organs[t] = null; } }
  }
}
// 把一批东西交到某个对象
function give(st, ctx, s, u, oi, dst, load, src) {
  const m = mon(st, s, u), me = where(st, s, u, oi), K = key(s, u, oi), e = 1 - s;
  if (dst === 'self') put(st, ctx, s, u, oi, load);
  else if (dst === 'body') put(st, ctx, s, u, -1, load);
  else if (dst === 'wall') { SHELL.forEach(t => { if (!load[t]) return; const over = m.wall[t] + load[t] - CAPS[t]; m.wall[t] = Math.min(CAPS[t], m.wall[t] + load[t]); if (over > 0) step(st, ctx, who(st, s, u) + '外壳的' + T[t] + '已满，溢出 ' + over + ' 层', [key(s, u, -1)]); }); }
  else if (dst === 'next') {
    let t = oi + 1; while (t < m.organs.length && !(m.organs[t] && m.organs[t].cap && !m.organs[t].off)) t++;
    if (t < m.organs.length) { step(st, ctx, me + '将 ' + fmt(load) + ' 移入' + m.organs[t].n, [K, key(s, u, t)]); put(st, ctx, s, u, t, load); }
    else { step(st, ctx, me + '右侧无可用器官，' + fmt(load) + ' 移入身体', [K, key(s, u, -1)]); put(st, ctx, s, u, -1, load); }
  }
  else if (dst === 'allybody') { const a = behind(st, s, u), t = a < 0 ? u : a; step(st, ctx, me + '释放 ' + fmt(load) + '，移入' + who(st, s, t) + '身体', [K, key(s, t, -1)]); put(st, ctx, s, t, -1, load); }
  else if (dst === 'ally') {
    const a = behind(st, s, u); if (a < 0) { step(st, ctx, me + '后方无队友，' + fmt(load) + ' 移入身体', [K, key(s, u, -1)]); put(st, ctx, s, u, -1, load); return; }
    const am = mon(st, s, a), t = am.organs.findIndex(x => x && x.cap && !x.off);
    step(st, ctx, me + '将 ' + fmt(load) + ' 移交' + who(st, s, a) + (t >= 0 ? '的' + am.organs[t].n : ''), [K, key(s, a, t)]); put(st, ctx, s, a, t, load);
  }
  else if (dst === 'foe' || dst === 'foeback') { const f = dst === 'foe' ? front(st, e) : back(st, e); if (f < 0) return; step(st, ctx, me + (src === 'batch' ? '反弹 ' : '释放 ') + fmt(load), [K]); enter(st, ctx, e, f, load, src === 'batch'); }
  else if (dst === 'foeall') {
    const alive = st.sides[e].mons.map((x, i) => x.alive ? i : -1).filter(i => i >= 0); if (!alive.length) return;
    step(st, ctx, me + '释放 ' + fmt(load) + '，敌方全体平分', [K]);
    alive.forEach((f, k) => { const part = {}; let any = 0; ALL.forEach(t => { const n = Math.floor((load[t] || 0) / alive.length) + (k === 0 ? (load[t] || 0) % alive.length : 0); if (n) { part[t] = n; any = 1; } }); if (any && mon(st, e, f).alive) enter(st, ctx, e, f, part); });
  }
  else if (dst === 'foebody') { const f = front(st, e); if (f < 0) return; step(st, ctx, me + '释放 ' + fmt(load) + '，穿透外壳', [K, key(e, f, -1)]); const x = mon(st, e, f); ALL.forEach(t => x.body[t] += load[t] || 0); react(st, ctx, e, f, -1, load.boom > 0); }
}
// 器官被击破：里面的东西落到身体
function spill(st, ctx, s, u, oi) {
  const m = mon(st, s, u), o = m.organs[oi], load = Object.assign({}, o.bag), name = where(st, s, u, oi);
  const bone = inn(m, 'bone') && load.hit > 0 && front(st, 1 - s) >= 0 ? load.hit : 0; if (bone) load.hit = 0;
  const husk = sealed(o, 'husk') && front(st, 1 - s) >= 0 ? stock(o) : 0; if (husk) ownTags(o).forEach(t => load[t] = 0);
  ctx.spilt.add(key(s, u, oi)); ALL.forEach(t => { o.bag[t] = 0; m.body[t] += load[t]; });
  step(st, ctx, name + '被击破，' + (fmt(load) ? fmt(load) + ' 移入身体' : '器官为空'), [key(s, u, oi), key(s, u, -1)]);
  if (bone) { step(st, ctx, name + '的 ' + bone + ' 打击释放给敌方前排', [key(s, u, oi)]); enter(st, ctx, 1 - s, front(st, 1 - s), { hit: bone }); }
  if (husk) { step(st, ctx, name + '的存量转化为 ' + husk + ' 孢子，释放给敌方前排', [key(s, u, oi)]); enter(st, ctx, 1 - s, front(st, 1 - s), { spore: husk }); }
  linesOf(o, 'shaken').forEach(l => run(st, ctx, s, u, oi, l));
  o.off = Math.max(o.off, 1);
  st.sides[1 - s].mons.forEach((e, eu) => { if (e.alive) for (let i = 0; i < e.organs.length && m.organs[oi]; i++) linesOf(e.organs[i], 'foeshaken').forEach(l => run(st, ctx, 1 - s, eu, i, l, { u, oi })); });
  react(st, ctx, s, u, -1);
}
function react(st, ctx, s, u, oi, shook) {
  const m = mon(st, s, u); if (!m.alive) return;
  const o = oi < 0 ? null : m.organs[oi], bag = o ? o.bag : m.body, k = [key(s, u, oi)], w = where(st, s, u, oi), life0 = m.body.life;
  const make = r => { const n = Math.min(bag[r.a], bag[r.b]); if (!r.keep) bag[r.a] -= n; bag[r.b] -= n; bag[r.out] += n * r.mul; step(st, ctx, (r.n ? r.n + '：' : '') + w + (r.n ? '的 ' : '：') + T[r.a] + '与' + T[r.b] + '反应，生成 ' + n * r.mul + ' ' + T[r.out], k); return n; };
  if (!o && bag.water > 0 && bag.spore > 0) make(PAIR.find(r => r.n === '滋长'));      // 水分移入器官之前先遇身体里的孢子
  if (!o && bag.hit > 0 && bag.spore > 0 && !ctx.spreading.has(k[0])) {      // 扩散：孢子不消耗，等量传给相邻的队友。传出途中不再传，否则两只都带着打击时会来回传个不停
    const a = Math.min(bag.hit, bag.spore) * (has(st, 1 - s, 'blast') ? 2 : 1); let t = behind(st, s, u); for (let i = u - 1; t < 0 && i >= 0; i--) if (mon(st, s, i).alive) t = i;
    if (t >= 0) { step(st, ctx, '扩散：' + who(st, s, u) + '带孢子受到打击，' + who(st, s, t) + ' +' + a + ' 孢子', k.concat(key(s, t, -1))); ctx.spreading.add(k[0]); put(st, ctx, s, t, -1, { spore: a }); ctx.spreading.delete(k[0]); if (!m.alive || st.over) return; }
  }
  if (!o) {      // 寒气、水分进身体：移入存量最多的器官。电荷进身体：正电移入最左侧器官，负电移入最右侧
    for (const f of ['frost', 'water']) { if (!(bag[f] > 0)) continue; let t = fullest(m, x => sum(x.bag) > 0 && !(x.bag.ice > 0)); if (t < 0) t = fullest(m, x => sum(x.bag) > 0); if (t < 0) break;
      const n = bag[f]; bag[f] = 0; step(st, ctx, who(st, s, u) + '：' + n + ' ' + T[f] + '移入' + m.organs[t].n, [key(s, u, t)]); m.organs[t].bag[f] += n; react(st, ctx, s, u, t); if (!m.alive) return; }
    for (const f of ['pos', 'neg']) { if (!(bag[f] > 0)) continue; const ids = m.organs.map((x, i) => x && !x.innate ? i : -1).filter(i => i >= 0), t = ids.length ? (f === 'pos' ? ids[0] : ids[ids.length - 1]) : -1;
      const n = bag[f]; bag[f] = 0; if (t < 0) continue; step(st, ctx, who(st, s, u) + '：' + n + ' ' + T[f] + '移入' + m.organs[t].n, [key(s, u, t)]); put(st, ctx, s, u, t, { [f]: n }); if (!m.alive) return; }
  }
  let lit = false; const once = new Set();
  let shakes = 0;
  const hooks = () => {           // 某容器里出现某标签
    for (const f of ALL) { if (!(bag[f] > 0)) continue;
      if (o) linesOf(o, 'rx', f, 'self').forEach(l => run(st, ctx, s, u, oi, l));
      else m.organs.forEach((x, i) => linesOf(x, 'rx', f, 'body').forEach(l => { if (bag[f] > 0) run(st, ctx, s, u, i, l); })); }
  };
  if (shook) { hooks(); if (bag.boom > 0) shakes++; }
  for (let g = 0; g < 16 && m.alive && !st.over; g++) {
    if (!shook || g) hooks();
    const ice = o && frozen(o), r = PAIR.find(r => (!r.body || !o) && (!r.organ || o) && (!ice || r.a === 'ice') && !once.has(r) && (r.kind !== 'zap' || stock(o) > 0) && Math.min(bag[r.a] || 0, bag[r.b] || 0) > 0); if (!r) break;
    if (r.keep) once.add(r);
    const n = r.kind === 'make' ? make(r) : Math.min(bag[r.a], bag[r.b]);
    if (r.kind !== 'make') { bag[r.a] -= n; bag[r.b] -= n; }
    if (r.kind === 'make') {
      if (r.out === 'boom') { lit = true; for (const x of [0, 1]) tell(st, ctx, x, 'boom'); if (!m.alive || st.over) return; }
      if (r.out === 'ice' && o) { if (ctx.deep === s) bag.ice += n; iced(st, ctx, s, u, oi, n); }
      hooks(); if (!o && bag.boom > 0) shakes++;
    } else if (r.kind === 'zap') {
      step(st, ctx, w + '：正电与负电相遇，放电 ' + n + ' 次', k);
      for (let i = 0; i < n + (sealed(o, 'supra') ? 1 : 0) && m.organs[oi] === o && !st.over; i++) { ctx.fired.delete(key(s, u, oi)); emit(st, ctx, s, u, oi, 0, true); ctx.fired.delete(key(s, u, oi)); }
      jolt(st, ctx, s, n + has(st, s, 'shock')); tell(st, ctx, s, 'zap');
    } else step(st, ctx, w + (r.b === 'life' ? '受到 ' + n + ' ' + T[r.a] + '，失去 ' + n + ' 生命' : '：' + n + ' ' + T[r.a] + '抵消 ' + n + ' ' + T[r.b]), k);
    if (checkDead(st, ctx, s, u)) return;
  }
  if (lit && m.alive && !st.over) spread(st, ctx, s, u, oi);
  if (!m.alive || st.over) return;
  if (o) {
    if (bag.boom > 0 && m.organs[oi] === o) { spill(st, ctx, s, u, oi); return; }
    return;
  }
  while (shakes-- > 0 && m.alive) { const t = fullest(m, (x, i) => sum(x.bag) > 0 && !ctx.spilt.has(key(s, u, i))); if (t < 0) break; spill(st, ctx, s, u, t); }
  while (bag.spore >= 1 && bag.food >= 1 && m.alive && !cystFull(m)) { bag.spore -= 1; bag.food -= 1; const c = newCyst(m.fed); m.organs.push(c); step(st, ctx, who(st, s, u) + '：1 孢子和 1 养分长成' + c.n, [key(s, u, m.organs.length - 1)]); }
  if (bag.ice > 0 && m.alive) { m.wall.ice += bag.ice; step(st, ctx, who(st, s, u) + '身体内的 ' + bag.ice + ' 冰移到外壳，结冰期间外壳无效', [key(s, u, -1)]); bag.ice = 0; }
  const lost = life0 - m.body.life;
  if (lost > 0 && m.alive && !st.over && inn(m, 'fury')) { const t = fullest(m, x => x.own.includes('hit') && !frozen(x)); if (t >= 0) { m.organs[t].bag.hit++; step(st, ctx, who(st, s, u) + '的' + m.organs[t].n + ' +1 打击', [key(s, u, t)]); } }
  if (lost > 0 && m.alive && !st.over) m.organs.forEach((x, i) => linesOf(x, 'hurt').forEach(l => run(st, ctx, s, u, i, l)));
}
// 余电：放电后敌方前排受到余电，按身上已有的标签各反应一次，不留存，不经过外壳
function jolt(st, ctx, s, n) {
  const e = 1 - s, f = front(st, e); if (f < 0 || st.over) return;
  const m = mon(st, e, f), b = m.body, q = JOLT * n, w = who(st, e, f), k = [key(e, f, -1)];
  const oil = Math.min(q, b.oil), spore = Math.min(q, b.spore), wet = Math.min(q, m.wall.ice + b.water + b.frost + m.organs.reduce((a, x) => a + (x ? (x.bag.water || 0) + (x.bag.frost || 0) + (x.bag.ice || 0) : 0), 0));
  const hit = (v, load, t) => { if (!v || !m.alive || st.over) return; step(st, ctx, '余电：' + w + t, k); put(st, ctx, e, f, -1, load); };
  hit(oil, { fire: oil }, '的油脂被点燃，生成 ' + oil + ' 火焰');
  hit(spore, { spore }, '的孢子 +' + spore);
  hit(wet, { hit: 2 * wet }, '身上有水分、寒气或冰，受到 ' + 2 * wet + ' 打击');
}
// 燃烧蔓延：一处发生爆炸后，相邻容器里有油脂的各得 1 层火焰。器官与身体相邻，身体与前后队友的身体相邻
function spread(st, ctx, s, u, oi) {
  if ((ctx.sparks = (ctx.sparks || 0) + 1) > 24) return;
  const m = mon(st, s, u), tg = [];
  if (oi >= 0) { if (m.body.oil > 0) tg.push([u, -1]); }
  else {
    m.organs.forEach((x, i) => { if (x && x.bag.oil > 0 && !frozen(x)) tg.push([u, i]); });
    let p = -1; for (let i = u - 1; i >= 0; i--) if (mon(st, s, i).alive) { p = i; break; }
    [p, behind(st, s, u)].forEach(v => { if (v >= 0 && mon(st, s, v).body.oil > 0) tg.push([v, -1]); });
  }
  for (const [v, i] of tg) { if (st.over) return; const x = mon(st, s, v); if (!x.alive || (i >= 0 && !x.organs[i])) continue;
    if ((i < 0 ? x.body.oil : x.organs[i].bag.oil) > 0) { step(st, ctx, '火焰蔓延至' + where(st, s, v, i), [key(s, v, i)]); put(st, ctx, s, v, i, { fire: 1 }); } }
}
// 打向某一只：先过外壳
function enter(st, ctx, s, u, load, bounced) {
  const m = mon(st, s, u); if (!m.alive || st.over) return;
  step(st, ctx, who(st, s, u) + '受到 ' + fmt(load), [key(s, u, -1)]);
  if (load.fire > 0 && inn(m, 'wet')) { step(st, ctx, who(st, s, u) + '：' + load.fire + ' 火焰转化为水分，释放给敌方前排', [key(s, u, -1)]); const n = load.fire, f = front(st, 1 - s); load = Object.assign({}, load, { fire: 0 }); if (f >= 0 && !bounced) enter(st, ctx, 1 - s, f, { water: n }, true); if (!m.alive || st.over) return; }
  load = Object.assign(bag0(), load); let splash = 0;
  if (load.hit > 0 && m.wall.ice > 0) { const a = Math.min(load.hit, m.wall.ice); m.wall.ice -= a; load.hit += SHATTER * a; step(st, ctx, '碎冰：' + who(st, s, u) + '外壳的冰 -' + a + '，打击 +' + SHATTER * a, [key(s, u, -1)]); }
  if (!(m.wall.ice > 0) && !bounced && load.hit > 0 && m.wall.thorn > 0 && !sum(m.wall.held)) { const a = Math.min(m.wall.thorn, load.hit), f = front(st, 1 - s); step(st, ctx, who(st, s, u) + '外壳：棘刺反击 ' + a + ' 打击', [key(s, u, -1)]); if (f >= 0) enter(st, ctx, 1 - s, f, { hit: a }, true); if (!m.alive || st.over) return; }
  if (!bounced) m.organs.forEach((x, i) => ALL.forEach(f => { if (load[f] > 0) linesOf(x, 'pass', f).forEach(l => run(st, ctx, s, u, i, l, load)); }));
  if (!m.alive || st.over) return;
  const W = m.wall, me = who(st, s, u), kk = [key(s, u, -1)];
  if (load.ice > 0) { W.ice += load.ice; step(st, ctx, me + '外壳结冰 ' + load.ice + ' 层，结冰期间外壳无效', kk); load.ice = 0; }
  if (!(W.ice > 0) && W.film > 0) { const got = {}; let any = 0; ALL.forEach(t => { const a = Math.min(load[t], W.film); if (a) { load[t] -= a; W.film -= a; W.held[t] += a; got[t] = a; any = 1; } }); if (any) step(st, ctx, me + '外壳：黏膜拦下 ' + fmt(got), kk); }
  for (const r of W.ice > 0 ? [] : WALLIN) {
    const a = Math.min(load[r.tag], m.wall[r.wall]); if (!a) continue;
    load[r.tag] -= a; m.wall[r.wall] -= a;
    if (r.kind === 'burn') { load.boom += a * r.mul; step(st, ctx, who(st, s, u) + '外壳：' + T[r.wall] + '与' + T[r.tag] + '反应，生成 ' + a * r.mul + ' ' + T.boom, [key(s, u, -1)]); }
    else step(st, ctx, who(st, s, u) + '外壳：' + a + ' ' + T[r.wall] + '抵消 ' + a + ' ' + T[r.tag], [key(s, u, -1)]);
    if (r.kind === 'splash') splash += a;
    if (r.wall === 'armor') m.organs.forEach((x, i) => linesOf(x, 'guard').forEach(l => { const q = key(s, u, i) + 'guard'; ctx.told = ctx.told || {}; if ((ctx.told[q] = (ctx.told[q] || 0) + 1) <= l.max) run(st, ctx, s, u, i, l); }));
    if (r.tag === 'hit' && r.wall === 'armor') m.organs.forEach((x, i) => linesOf(x, 'block').forEach(l => run(st, ctx, s, u, i, l, { n: a }))); if (!m.alive || st.over) return;
  }
  if (load.food > 0) m.fed = true;      // 这一批养分来自敌方，长出的菌囊寄生
  ALL.forEach(t => m.body[t] += load[t]);
  react(st, ctx, s, u, -1, load.boom > 0);
  const f = front(st, 1 - s);
  if (splash && f >= 0 && !st.over) { mon(st, 1 - s, f).body.oil += splash; step(st, ctx, who(st, s, u) + '的油甲向' + who(st, 1 - s, f) + '溅射 ' + splash + ' 油脂', [key(1 - s, f, -1)]); react(st, ctx, 1 - s, f, -1); }
}
function emit(st, ctx, s, u, oi, mul, keep) {
  const o = mon(st, s, u).organs[oi];
  if (!o || !stock(o) || st.over || o.off || frozen(o)) return;
  const ts = ownTags(o); ctx.fired.add(key(s, u, oi)); if (mul) ts.forEach(t => o.bag[t] *= mul);
  const struck = ts.includes('hit') && o.bag.hit > 0, save = keep ? ts.map(t => o.bag[t]) : null; if (keep && !inn(mon(st, s, u), 'surge')) ts.forEach(t => o.bag[t] = Math.ceil(o.bag[t] / 2));
  linesOf(o, 'out').forEach(l => run(st, ctx, s, u, oi, l));
  tell(st, ctx, s, 'release', key(s, u, oi)); if (struck) tell(st, ctx, s, 'strike'); if (o.temp) for (const x of [0, 1]) tell(st, ctx, x, 'cyst');
  if (save && mon(st, s, u).organs[oi] === o) ts.forEach((t, i) => o.bag[t] += save[i]);
}
function put(st, ctx, s, u, oi, load) {
  const m = mon(st, s, u); if (!m.alive) return;
  if (oi < 0) { ALL.forEach(t => m.body[t] += load[t] || 0); react(st, ctx, s, u, -1, load.boom > 0); return; }
  let o = m.organs[oi]; if (!o) return; ALL.forEach(t => o.bag[t] += load[t] || 0);
  ALL.forEach(f => { if (load[f]) linesOf(o, 'in', f).forEach(l => run(st, ctx, s, u, oi, l, { n: load[f] })); });
  react(st, ctx, s, u, oi);
  o = m.organs[oi];
  if (o && m.alive && !o.off && !frozen(o) && o.cap && stock(o) >= o.cap && !ctx.fired.has(key(s, u, oi))) emit(st, ctx, s, u, oi);
}
function startTurn(st, ctx, s) {
  if (st.over) return;
  const S = st.sides[s]; S.plays = 0;
  step(st, ctx, SIDE[s] + '回合开始', []);
  S.mons.forEach((m, u) => { if (!m.alive || st.over) return; const h = m.wall.held, n = Math.min(m.wall.thorn, sum(h)); if (!n) return;
    const load = {}; let k = n; ALL.forEach(t => { const a = Math.min(k, h[t]); if (a) { load[t] = a; h[t] -= a; k -= a; } }); m.wall.thorn -= n;
    step(st, ctx, who(st, s, u) + '的棘刺反弹 ' + fmt(load), [key(s, u, -1)]); const f = front(st, 1 - s); if (f >= 0) enter(st, ctx, 1 - s, f, load, true); });
  S.mons.forEach((m, u) => { if (!m.alive) return; m.organs.forEach(o => { if (o) o.was = o.off > 0 ? 1 : 0; });
    m.organs.forEach((o0, oi) => linesOf(m.organs[oi], 'turn').forEach(l => { if (m.alive && !st.over && m.organs[oi]) run(st, ctx, s, u, oi, l); })); });
}
function endTurn(st, ctx, s) {
  if (st.over) return;
  const S = st.sides[s]; ctx.ending = s;
  for (let u = 0; u < S.mons.length; u++) {
    const m = S.mons[u], b = m.body; if (!m.alive) continue;
    for (const r of END) { if (!(b[r.a] > 0)) continue; const n = b[r.a]; b[r.a] = u === front(st, s) && has(st, 1 - s, 'bellow') ? n - Math.ceil(n / 4) : Math.floor(n / 2); b[r.b] -= n; step(st, ctx, who(st, s, u) + '受到 ' + n + ' ' + T[r.a] + '，失去 ' + n + ' ' + T[r.b], [key(s, u, -1)]); checkDead(st, ctx, s, u); }
    if (st.over) return; if (!m.alive) continue;
    if (b.spore >= 1) { const n = inn(m, 'root') ? 0 : Math.floor(b.spore / 2); if (n) { b.life -= n; step(st, ctx, who(st, s, u) + '体内有 ' + b.spore + ' 孢子，失去 ' + n + ' 生命', [key(s, u, -1)]); } b.spore -= Math.ceil(b.spore / 2); if (checkDead(st, ctx, s, u)) { if (st.over) return; continue; } }
    if (b.food > 0) { const n = b.food; b.food = 0; m.fed = false; b.life = Math.min(Math.max(m.maxLife, b.life), b.life + n); step(st, ctx, who(st, s, u) + '消耗 ' + n + ' 养分，回复生命', [key(s, u, -1)]); }
    b.mines.forEach(x => { if (x.skip) delete x.skip; else x.t--; });
    for (let x; m.alive && (x = b.mines.find(y => y.t <= 0));) { b.mines.splice(b.mines.indexOf(x), 1); step(st, ctx, who(st, s, u) + '的囊泡破裂，释放 ' + fmt(x.load), [key(s, u, -1)]); ALL.forEach(t => b[t] += x.load[t] || 0); react(st, ctx, s, u, -1, x.load.boom > 0); if (st.over) return; }
    m.organs.forEach(o => { if (o && o.off && o.was) o.off--; if (o) o.was = 0; });
    const hardyAll = m.organs.some(o => o && o.innate && o.add.includes('hardy'));
    m.organs.forEach(o => { if (!o) return; const g = o.bag, mine = t => o.own.includes(t); if (g.ice > 0 && !mine('ice')) g.ice = Math.max(0, g.ice - Math.ceil(g.ice / 2) - (hardyAll || o.add.includes('hardy') ? 1 : 0)); if (g.frost > 0 && !mine('frost')) g.frost--; if (g.water > 0 && !mine('water')) g.water--; });
    ['frost', 'water'].forEach(t => { if (b[t] > 0) b[t]--; }); m.wall.ice -= Math.ceil(m.wall.ice / 2);
  }
  if (s === 1 && st.turn >= TIRED) { const n = st.turn - TIRED + 1; for (const x of [0, 1]) { const f = front(st, x); if (f < 0) continue; mon(st, x, f).body.life -= n; step(st, ctx, '久战力竭，' + who(st, x, f) + '失去 ' + n + ' 生命', [key(x, f, -1)]); checkDead(st, ctx, x, f); if (st.over) return; } }
  thawed(st, ctx, s); if (st.over) return;
  for (let k = 0; k <= (S.flow || 0); k++) { conduct(st, ctx, s); if (st.over) return; }
  S.flow = 0;
  ctx.ending = null;
  let keep = [];
  if (S.fuse) { let f = S.hand.filter(c => c === 'fire').length, o = S.hand.filter(c => c === 'oil').length, n = Math.min(f, o); if (n) { keep = Array(n).fill('boom'); step(st, ctx, SIDE[s] + '手牌反应，获得 ' + n + ' 张爆炸牌', []); } }
  S.discard.push(...S.hand.filter(c => c !== 'boom')); keep = keep.concat(S.hand.filter(c => c === 'boom')); S.hand = keep;
  draw(st, s);
}
// 传导：器官按画面从左到右连成一串（后排在左，前排在右）。回合结束时正电朝敌人移一格，负电朝后排移一格，可跨到前后队友。先移正电再移负电
function conduct(st, ctx, s) {
  const S = st.sides[s].mons, seat = rowOf(st, s);
  for (const [tag, dir] of [['pos', 1], ['neg', -1]]) {
    const order = seat.map((x, k) => k), hit = new Map(); if (dir > 0) order.reverse();
    for (const k of order) { const [u, i] = seat[k], o = S[u].organs[i]; if (!o || !(o.bag[tag] > 0) || frozen(o) || (BASE[o.base].hold && !o.off)) continue; const n = o.bag[tag], open = q => { while (seat[q] && sealed(S[seat[q][0]].organs[seat[q][1]], 'insul')) q += dir; return q; }, k1 = open(k + dir), mine = seat.map((x, q) => x[0] === u ? q : -1).filter(q => q >= 0), lp = inn(S[u], 'loop') && !(seat[k1] && seat[k1][0] === u), kk = lp ? open(dir > 0 ? mine[0] : mine[mine.length - 1]) : k1, t = kk === k ? null : seat[kk]; if (lp && kk === k) continue; o.bag[tag] = 0;
      if (t && S[t[0]].organs[t[1]]) { S[t[0]].organs[t[1]].bag[tag] += n; hit.set(kk, (hit.get(kk) || 0) + n); step(st, ctx, where(st, s, u, i) + '的 ' + n + ' ' + T[tag] + '移入' + where(st, s, t[0], t[1]).slice(2), [key(s, t[0], t[1])]); } }
    for (const [k, n] of hit) { if (st.over) return; const [u, i] = seat[k]; if (S[u].alive) linesOf(S[u].organs[i], 'in', tag).forEach(l => run(st, ctx, s, u, i, l, { n })); if (S[u].alive && S[u].organs[i]) react(st, ctx, s, u, i); }
  }
}
// 一张牌能用在哪：[第几只, 器官位]，器官位 -1 是身体，-2 是敌方最前面那只
function targets(st, s, card) {
  const out = [], tg = CARDS[card].tg;
  st.sides[s].mons.forEach((m, u) => {
    if (!m.alive) return;
    if (tg === 'charged' && !st.sides[s].mons.some(x => x.alive && x.organs.some(o => o && (o.bag.pos || o.bag.neg)))) return;
    if (tg === 'none' || tg === 'aim' || tg === 'charged') return out.push([u, -1]);
    if (tg === 'armor') { if (m.wall.armor) out.push([u, -1]); return; }
    m.organs.forEach((o, oi) => {
      if (tg === 'cyst') { const f = front(st, 1 - s); if (o && o.temp && !o.para && f >= 0 && !cystFull(mon(st, 1 - s, f))) out.push([u, oi]); return; }
      if (!o || o.innate || o.para || o.off || !o.cap && tg !== 'any' && tg !== 'organ') return;      // 牌能用在自己任何一个器官上，没有存量上限的（正极、负极、硬甲）也能选
      if (tg === 'stock' && (!stock(o) || frozen(o))) return;
      if (tg === 'frozen' && !(o.bag.ice > 0)) return;
      if (tg === 'hasfire' && !o.bag.fire) return;
      out.push([u, oi]);
    });
    if (tg === 'any' || card === 'pos' || card === 'neg') out.push([u, -1]);      // 正电、负电也能放在身体上，随后移入最左侧或最右侧器官
  });
  if (tg === 'aim' && front(st, 1 - s) >= 0) out.push([0, -2]);
  const hi = st.sides[s].hand.indexOf(card); if (hi < 0) return out;
  const shot = x => JSON.stringify(x.sides.map(S => [S.mons, S.flow])), b = shot(st);
  return out.filter(t => { const c = JSON.parse(JSON.stringify(st)); play(c, newCtx(false), s, hi, t[0], t[1]); return shot(c) !== b; });
}
function play(st, ctx, s, hi, u, oi) {
  const S = st.sides[s], card = S.hand.splice(hi, 1)[0], d = CARDS[card]; if (!d.once) S.discard.push(card); S.plays++;
  if (oi === -2) u = front(st, s);
  step(st, ctx, SIDE[s] + '打出「' + cardName(card, s) + '」，' + (oi === -2 ? '目标为敌方' : '目标为' + where(st, s, u, oi).slice(2)), [oi === -2 ? key(1 - s, front(st, 1 - s), -1) : key(s, u, oi)]);
  const acts = oi === -2 ? d.acts.map(c => c.map(x => x === 'self' ? 'foe' : x)) : d.acts;
  run(st, ctx, s, u, Math.max(oi, -1), { w: 'play', acts });
  thawed(st, ctx, s);
}
// ---------- 对手 ----------
function score(st, s) {
  const v = x => st.sides[x].mons.reduce((a, m) => { const b = m.body; return a + (m.alive ? 4 + b.life + m.wall.armor * .4 + m.wall.grease * .3 - b.ember * 1.5 - b.oil * 1 - b.spore * .5 - b.mines.reduce((a, x) => a + (x.load.fire || 0), 0) : 0); }, 0);
  let stk = 0; st.sides[s].mons.forEach(m => { if (m.alive) m.organs.forEach(o => { if (o && o.cap) stk += (stock(o) - (frozen(o) ? 4 + stock(o) : 0)) * .25; }); });
  return v(s) - v(1 - s) + stk;
}
const verdict = (c, s) => c.over ? (c.over === (s ? 'lose' : 'win') ? 999 : -999) : null;
function options(st, s) { const seen = new Set(), o = []; st.sides[s].hand.forEach((card, hi) => { if (seen.has(card)) return; seen.add(card); for (const [u, oi] of targets(st, s, card)) o.push({ hi, u, oi }); }); return o; }
function aiPick(st, s) {           // 看一步
  let best = null, bs = score(st, s) + .01;
  for (const p of options(st, s)) { const c = clone(st); play(c, newCtx(false), s, p.hi, p.u, p.oi); const v = verdict(c, s), sc = v === null ? score(c, s) : v; if (sc > bs) { bs = sc; best = p; } }
  return best;
}
function aiPlan(st, s) {           // 把这回合的几张牌连起来看，算到回合结束
  const ev = c => { let v = verdict(c, s); if (v !== null) return v; const d = clone(c); endTurn(d, newCtx(false), s); v = verdict(d, s); return v === null ? score(d, s) : v; };
  let best = [], bs = ev(st) + .01;
  const go = (c, path) => {
    if (c.over || c.sides[s].plays >= c.sides[s].maxPlays) return;
    for (const p of options(c, s)) { const n = clone(c); play(n, newCtx(false), s, p.hi, p.u, p.oi); const v = ev(n), np = path.concat([p]); if (v > bs) { bs = v; best = np; } go(n, np); }
  };
  go(st, []);
  return best;
}
function aiTurn(st, ctx, s, level) {
  startTurn(st, ctx, s);
  const S = st.sides[s];
  if (level === 2 && S.maxPlays <= 2) { for (const p of aiPlan(st, s)) { if (st.over) break; play(st, ctx, s, p.hi, p.u, p.oi); } }
  else while (!st.over && S.plays < S.maxPlays) {
    let p; if (level === 0) { const o = options(st, s); p = o.length ? o[Math.floor(rnd(st) * o.length)] : null; } else p = aiPick(st, s);
    if (!p) break; play(st, ctx, s, p.hi, p.u, p.oi);
  }
  endTurn(st, ctx, s);
}
if (typeof module !== 'undefined') module.exports = { restore, canUp, rollSeal, rollSeals, T, ALL, CAPS, SHATTER, JOLT, SPORE_N, CYST_MAX, stock, frozen, TIRED, front, newGame, newCtx, startTurn, endTurn, aiTurn, play, targets, score, make, mk, spec, START, BASE, OUT, ADD, CARDS, MONS, genTeam, isElite, CAT, SEALS, KIND, RAR, ROUTES, CARD_ROUTE, routeOf, mainRoute, routeCard, rollCat, catSpec, sealOk, sealCost, PRIZE_CARD, COST, CARD_COST, HAND };

