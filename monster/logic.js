// ================= 数据：改这里就是改游戏 =================
const T = { fire: '火焰', oil: '油脂', hit: '打击', ember: '余烬', boom: '爆炸', frost: '寒气', water: '水分', ice: '冰', pos: '正电', neg: '负电', spore: '孢子', food: '养分', life: '生命', armor: '护甲', grease: '油甲', thorn: '棘刺', film: '黏膜', exc: '兴奋' };
const ALL = ['fire', 'oil', 'hit', 'ember', 'boom', 'frost', 'water', 'ice', 'pos', 'neg', 'spore', 'food', 'exc'];      // 会在容器之间流动的标签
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
const CARD_N = 2, THICK_N = 3, ARMOR_N = 3, FILM_N = 2, HAND = 4;      // 材料牌的层数：THICK_N 是油脂和孢子，ARMOR_N、FILM_N 加在外壳上
const GUARD = 3;      // 敌方装备被击破后几个回合内不能用材料牌选，含击破的那一回合
const EXC = 4;      // 身体内每满几层兴奋抽 1 张牌
const NERVES = 2;      // 同一次释放，本体最多几件运动神经生效
const CHAIN = 600;      // 程序保护：一次结算最多执行多少句。到了会在战斗记录里写明并标 st.cut，不静默丢弃
// ---- 器官的句子 ----
// 一句 = 时机 w + 动作 acts。时机：turn 每回合 / out 存满或被催动 / in 有某标签进到里面 / pass 某标签要穿过外壳 /
// rx 某容器里出现某标签 / shaken 自己被击破 / foeshaken 敌方器官被击破 / hurt 身体掉生命 /
// block 护甲抵消打击 / release 我方其他器官释放 / strike 我方器官释放打击 / cyst 菌囊释放 / zap 我方放电 /
// boom 任意一方爆炸 / freeze 敌方器官结冰 / guard 护甲抵消打击、火焰或爆炸。句子的 max：每次结算最多几次；per：每发生一次，同一只身上最多几件同种器官响应
// gen 的第 5 项 per：按触发的层数乘；第 6 项 fix：强化不加。没有句子的器官（风箱骨、寒核、导电囊、爆孢骨的后半句）在 has 处读；hold 电荷不移出，brew 冻结时照常生成
// 动作：side 这一方本回合的规则（增流）/ chill 敌方前排的寒气结冰/ brood 按菌囊数生成孢子 / drain 宿主失去生命 / gen 生成 / move 搬 / turn 变 / mul 倍 / del 除 / wrap 包 / burst 破 / grab 吞
// 对象：self 自己里面 / body 身体 / wall 外壳 / foe 对面 / foebody 对面身体（不过外壳）/ next 右边的器官 / batch 触发的那批
// 基础件：决定叫什么、能存多少
const BASE = {
  fire: { n: '火腺', cap: 3, lines: [{ w: 'turn', acts: [['gen', 'self', 'fire', 1]] }], txt: o => '每回合 +' + o.k + ' 火焰' },
  oil: { n: '油腺', cap: 2, lines: [{ w: 'turn', acts: [['gen', 'self', 'oil', 1]] }], txt: o => '每回合 +' + o.k + ' 油脂' },
  oil2: { n: '重油腺', cap: 5, lines: [{ w: 'turn', acts: [['gen', 'self', 'oil', 2], ['gen', 'body', 'oil', 1, null, 'fix']] }], txt: o => '每回合 +' + o.k + ' 油脂，身体 +1 油脂' },
  ember: { n: '炭腺', cap: 3, lines: [{ w: 'turn', acts: [['gen', 'self', 'ember', 1]] }], txt: o => '每回合 +' + o.k + ' 余烬' },
  frost: { n: '霜腺', cap: 4, lines: [{ w: 'turn', acts: [['gen', 'self', 'frost', 2]] }], txt: o => '每回合 +' + o.k + ' 寒气' },
  frost1: { n: '霜管', cap: 1, lines: [{ w: 'turn', acts: [['gen', 'self', 'frost', 1]] }], txt: o => '每回合 +' + o.k + ' 寒气' },
  spike: { n: '骨刺', cap: 4, lines: [{ w: 'turn', acts: [['gen', 'self', 'hit', 1]] }], txt: o => '每回合 +' + o.k + ' 打击' },
  spike2: { n: '重骨刺', cap: 8, lines: [{ w: 'turn', acts: [['gen', 'self', 'hit', 3]] }], txt: o => '每回合 +' + o.k + ' 打击' },
  staff: { n: '霜杖', cap: 2, lines: [{ w: 'turn', acts: [['gen', 'self', 'frost', 1]] }], txt: o => '每回合 +' + o.k + ' 寒气' },
  stove: { n: '暖炉', cap: 0, lines: [{ w: 'turn', acts: [['thaw', 1]] }], txt: () => '每回合身体和各器官的冰减少 1 层' },
  sac: { n: '储囊', cap: 8, lines: [], txt: () => '' },
  shell: { n: '硬甲', cap: 0, lines: [{ w: 'turn', acts: [['gen', 'wall', 'armor', 1]] }], txt: o => '每回合外壳 +' + o.k + ' 护甲' },
  grease: { n: '脂腺', cap: 0, lines: [{ w: 'turn', acts: [['gen', 'wall', 'grease', 1]] }], txt: o => '每回合外壳 +' + o.k + ' 油甲' },
  heart: { n: '血囊', cap: 0, lines: [{ w: 'turn', acts: [['gen', 'body', 'life', 1]] }], txt: o => '每回合回复 ' + o.k + ' 生命' },
  water: { n: '露腺', cap: 2, lines: [{ w: 'turn', acts: [['gen', 'self', 'water', 1]] }], txt: o => '每回合 +' + o.k + ' 水分' },
  ice: { n: '冰腺', cap: 2, lines: [{ w: 'turn', acts: [['gen', 'self', 'ice', 1]] }], txt: o => '每回合 +' + o.k + ' 冰，自身不会冻结' },
  anode: { n: '正极', cap: 0, lines: [{ w: 'turn', acts: [['gen', 'self', 'pos', 1]] }], txt: o => '每回合 +' + o.k + ' 正电' },
  cathode: { n: '负极', cap: 0, lines: [{ w: 'turn', acts: [['gen', 'self', 'neg', 1]] }], txt: o => '每回合 +' + o.k + ' 负电' },
  bed: { n: '菌床', cap: 0, lines: [{ w: 'turn', acts: [['gen', 'body', 'spore', 1]] }], txt: o => '每回合身体 +' + o.k + ' 孢子' },
  spore: { n: '孢腺', cap: 3, lines: [{ w: 'turn', acts: [['gen', 'self', 'spore', 2]] }], txt: o => '每回合 +' + o.k + ' 孢子' },
  food: { n: '养腺', cap: 0, lines: [{ w: 'turn', acts: [['gen', 'body', 'food', 1]] }], txt: o => '每回合身体 +' + o.k + ' 养分' },
  film: { n: '膜腺', cap: 0, lines: [{ w: 'turn', acts: [['gen', 'wall', 'film', 1]] }], txt: o => '每回合外壳 +' + o.k + ' 黏膜' },
  thornw: { n: '棘腺', cap: 0, lines: [{ w: 'turn', acts: [['gen', 'wall', 'thorn', 1]] }], txt: o => '每回合外壳 +' + o.k + ' 棘刺' },
  cyst: { n: '菌囊', cap: 3, lines: [{ w: 'turn', acts: [['gen', 'self', 'spore', 1]] }], txt: o => '临时器官。每回合 +' + o.k + ' 孢子' },
  vial: { n: '水壶', cap: 2, lines: [{ w: 'turn', acts: [['gen', 'self', 'water', 1]] }], txt: o => '每回合 +' + o.k + ' 水分' },
  node: { n: '结节', cap: 0, lines: [], txt: () => '' },
  // 高频、负担和利用负担、神经（issue 368）
  prick: { n: '快刺', cap: 1, lines: [{ w: 'turn', acts: [['gen', 'self', 'hit', 1]] }], txt: o => '每回合 +' + o.k + ' 打击' },
  tongue: { n: '火舌', cap: 1, lines: [{ w: 'turn', acts: [['gen', 'self', 'fire', 1]] }, { w: 'freed', acts: [['gen', 'body', 'oil', 1]] }], txt: o => '每回合 +' + o.k + ' 火焰。释放后，身体 +1 油脂' },
  sponge: { n: '吸油囊', cap: 3, own: ['oil'], lines: [{ w: 'turn', acts: [['soak', 'oil', 2]] }], txt: () => '每回合吸收身体内的油脂，转化为 2 倍油脂存入此器官' },
  nerve: { n: '运动神经', cap: 0, lines: [{ w: 'release', mine: 1, per: NERVES, acts: [['gen', 'body', 'exc', 1]] }], txt: () => '本体其他器官每次释放时，身体 +1 兴奋，同一次释放最多 ' + NERVES + ' 件运动神经生效' },
  pain: { n: '痛觉腺', cap: 0, lines: [{ w: 'ouch', acts: [['gen', 'body', 'exc', 1]] }], txt: () => '本体每次失去生命时，身体 +1 兴奋' },
  // 流派的核心器官（设计者 2027-01-02）
  bellow: { n: '风箱骨', cap: 0, lines: [], txt: () => '敌方前排的余烬每回合只减少四分之一。多件不叠加' },
  forge: { n: '熔炉腺', cap: 4, lines: [{ w: 'turn', acts: [['gen', 'self', 'oil', 1]] }, { w: 'rx', at: 'self', f: 'boom', acts: [['mul', 'self', 'boom', 2], ['move', 'self', 'boom', 'foe'], ['del', 'body', 'life', 3]] }], txt: o => '每回合 +' + o.k + ' 油脂。器官内产生爆炸时不会被击破，爆炸翻倍后释放，自身失去 3 生命' },
  cold: { n: '寒核', cap: 0, lines: [], txt: () => '敌方器官结冰时，冰额外 +1' },
  cellar: { n: '冰窖囊', cap: 4, brew: true, lines: [{ w: 'turn', acts: [['gen', 'self', 'hit', 2]] }], txt: o => '每回合 +' + o.k + ' 打击。冻结时照常生成，不受容量限制，解冻后释放' },
  rod: { n: '避雷骨', cap: 8, hold: true, lines: [{ w: 'turn', acts: [['gen', 'self', 'hit', 2]] }], txt: o => '每回合 +' + o.k + ' 打击。移入的正电和负电不再移出' },
  coil: { n: '线圈骨', cap: 6, lines: ['pos', 'neg'].map(f => ({ w: 'in', f, acts: [['gen', 'self', 'hit', 1, 'per']] })), txt: o => '每移入 1 层正电或负电，+' + o.k + ' 打击' },
  shock: { n: '导电囊', cap: 0, lines: [], txt: () => '我方放电时，余电额外 +' + JOLT + ' 层' },
  mother: { n: '菌母', cap: 6, lines: [{ w: 'turn', acts: [['brood'], ['gen', 'self', 'spore', 0]] }], txt: () => '每回合我方每有 1 个菌囊，+1 孢子' },
  blast: { n: '爆孢骨', cap: 3, lines: [{ w: 'turn', acts: [['gen', 'self', 'hit', 1]] }], txt: o => '每回合 +' + o.k + ' 打击。敌方发生扩散时，传出的孢子翻倍。多件不叠加' },
  para: { n: '寄生腺', cap: 3, lines: [{ w: 'turn', acts: [['gen', 'self', 'food', 1]] }], txt: o => '每回合 +' + o.k + ' 养分' },
  horn: { n: '撞角', cap: 6, lines: [{ w: 'block', acts: [['gen', 'self', 'hit', 1, 'per', 'fix']] }], txt: () => '护甲抵消打击时，+等量打击' },
  flail: { n: '连枷骨', cap: 6, lines: [{ w: 'release', max: 3, acts: [['gen', 'self', 'hit', 1]] }], txt: o => '我方其他器官释放时，+' + o.k + ' 打击，每次结算最多 3 次' },
  jaw: { n: '碎颚', cap: 6, lines: [{ w: 'turn', acts: [['gen', 'self', 'hit', 1]] }, { w: 'foeshaken', acts: [['gen', 'self', 'hit', 3, null, 'fix']] }], txt: o => '每回合 +' + o.k + ' 打击。敌方器官被击破时，+3 打击' },
  // 联动器官：一条路线的事件生成另一条路线的标签
  heater: { n: '电热腺', cap: 4, lines: [{ w: 'zap', max: 3, acts: [['gen', 'self', 'fire', 1]] }], txt: o => '我方放电时，+' + o.k + ' 火焰，每次结算最多 3 次' },
  humus: { n: '腐殖腺', cap: 3, lines: [{ w: 'boom', max: 3, acts: [['gen', 'self', 'spore', 2]] }], txt: o => '任意一方发生爆炸时，+' + o.k + ' 孢子，每次结算最多 3 次' },
  hypha: { n: '菌丝', cap: 0, lines: [{ w: 'cyst', max: 3, acts: [['gen', 'self', 'pos', 1]] }], txt: o => '任意菌囊释放时，+' + o.k + ' 正电，每次结算最多 3 次' },
  rimer: { n: '霜甲腺', cap: 3, lines: [{ w: 'guard', max: 3, acts: [['gen', 'self', 'frost', 2]] }], txt: o => '护甲抵消攻击时，+' + o.k + ' 寒气，每次结算最多 3 次' },
  crack: { n: '裂冰骨', cap: 5, lines: [{ w: 'freeze', max: 3, acts: [['gen', 'self', 'hit', 4]] }], txt: o => '敌方器官结冰时，+' + o.k + ' 打击，每次结算最多 3 次' },
  tough: { n: '硬骨', cap: 0, lines: [{ w: 'strike', max: 3, acts: [['gen', 'wall', 'armor', 1]] }], txt: o => '我方器官释放打击时，外壳 +' + o.k + ' 护甲，每次结算最多 3 次' },
  sword: { n: '剑', cap: 3, lines: [{ w: 'turn', acts: [['gen', 'self', 'hit', 1]] }], txt: o => '每回合 +' + o.k + ' 打击' },
  great: { n: '大剑', cap: 6, lines: [{ w: 'turn', acts: [['gen', 'self', 'hit', 2]] }], txt: o => '每回合 +' + o.k + ' 打击' },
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
  foe: { lines: [{ w: 'out', acts: [['move', 'self', null, 'foe']] }], txt: o => '存满 ' + o.cap + ' 层时释放' },
  pierce: { ch: '针', lines: [{ w: 'out', acts: [['move', 'self', null, 'foebody']] }], txt: o => '存满 ' + o.cap + ' 层时释放，穿透外壳' },
  mine: { ch: '泡', lines: [{ w: 'out', acts: [['wrap', 'self', null, 2, 'foebody']] }], txt: o => '存满 ' + o.cap + ' 层时封入囊泡释放，穿透外壳，2 回合后破裂' },
  back: { ch: '炮', lines: [{ w: 'out', acts: [['move', 'self', null, 'foeback']] }], txt: o => '存满 ' + o.cap + ' 层时释放，目标为敌方后排' },
  all: { ch: '雾', lines: [{ w: 'out', acts: [['move', 'self', null, 'foeall']] }], txt: o => '存满 ' + o.cap + ' 层时释放，敌方全体平分' },
  hand: { ch: '脉', lines: [{ w: 'out', acts: [['move', 'self', null, 'ally']] }], txt: o => '存满 ' + o.cap + ' 层时移交后一名队友' },
  pipe: { ch: '管', lines: [{ w: 'out', acts: [['move', 'self', null, 'next']] }], txt: o => '存满 ' + o.cap + ' 层时移入右侧器官' },
};
// 附加句：名字加在前面。cap 1 表示要有容量才能带
const ADD = {
  // 通用刻印：改变释放到哪里。out 指向上面的出口
  pierce: { n: '穿透', cap: 1, out: 'pierce', lines: [], txt: '释放时穿透外壳' },
  back: { n: '后排', cap: 1, out: 'back', lines: [], txt: '释放目标改为敌方后排' },
  all: { n: '平分', cap: 1, out: 'all', lines: [], txt: '释放目标改为敌方全体，平分层数' },
  mine: { n: '囊泡', cap: 1, out: 'mine', lines: [], txt: '释放时封入囊泡，穿透外壳，2 回合后破裂' },
  hand: { n: '移交', cap: 1, out: 'hand', lines: [], txt: '释放时移入后一名队友' },
  pipe: { n: '输送', cap: 1, out: 'pipe', lines: [], txt: '释放时移入右侧器官' },
  sense: { n: '感知', cap: 1, lines: [{ w: 'freed', acts: [['gen', 'body', 'exc', 1]] }], txt: '此器官释放时，身体 +1 兴奋' },
  // 路线刻印里没有句子的几种，在 sealed 处读
  deep: { n: '深寒', cap: 1, lines: [], txt: '释放的寒气遇到水分时，生成 2 倍冰' },
  insul: { n: '绝缘', lines: [], txt: '电荷越过此器官，移入下一个器官' },
  supra: { n: '超导', cap: 1, lines: [], txt: '在此器官内放电时，额外释放 1 次' },
  bud: { n: '分株', lines: [{ w: 'shaken', acts: [['bud']] }], txt: '被击破时，长出 1 个菌囊' },
  husk: { n: '孢壁', cap: 1, lines: [], txt: '被击破时，存量转化为孢子，释放给敌方前排' },
  molt: { n: '蜕壳', lines: [], txt: '每场战斗 1 次，生命归零时，外壳的护甲转化为生命' },
  absorb: { n: '吸油', cap: 1, lines: [{ w: 'turn', acts: [['move', 'body', 'oil', 'self']] }], txt: '每回合将身体内的油脂移入此器官' },
  clean: { n: '净化', lines: [{ w: 'turn', acts: [['del', 'body', 'oil'], ['del', 'body', 'ember'], ['del', 'body', 'mines']] }], txt: '每回合清除身体内的油脂、余烬、囊泡' },
  kiln: { n: '煨烧', cap: 1, lines: [{ w: 'in', f: 'fire', acts: [['turn', 'self', 'fire', 'ember', 2]] }], txt: '进入此器官的火焰转化为 2 倍余烬' },
  engine: { n: '闷燃', cap: 1, lines: [{ w: 'rx', at: 'self', f: 'boom', acts: [['mul', 'self', 'boom', 2], ['move', 'self', 'boom', 'foe'], ['del', 'body', 'life', 3]] }], txt: '器官内产生爆炸时不会被击破。爆炸翻倍后释放，自身失去 3 生命' },
  core: { n: '炉心', lines: [{ w: 'rx', at: 'body', f: 'boom', acts: [['turn', 'body', 'boom', 'armor', 1, 'half'], ['move', 'body', 'armor', 'wall']] }], txt: '身体内的爆炸有一半转化为护甲' },
  maw: { n: '吞噬', lines: [{ w: 'foeshaken', acts: [['grab']] }], txt: '敌方器官被击破时夺取该器官。无空位时替换此器官' },
  thorn: { n: '反刺', lines: [{ w: 'pass', f: 'hit', acts: [['move', 'batch', 'hit', 'foe', 1]] }], txt: '受到打击时，反弹 1 层' },
  slow: { n: '缓燃', lines: [{ w: 'pass', f: 'fire', acts: [['wrap', 'batch', 'fire', 2, 'body']] }], txt: '受到火焰时，将其封入囊泡，2 回合后破裂' },
  rage: { n: '暴怒', cap: 1, lines: [{ w: 'hurt', acts: [['gen', 'self', 'fire', 1]] }], txt: '失去生命时，+1 火焰' },
  quake: { n: '震荡', cap: 1, lines: [{ w: 'shaken', acts: [['burst', 'foeorg']] }], txt: '被击破时，击破敌方层数最多的器官' },
  feed: { n: '哺育', lines: [{ w: 'turn', acts: [['gen', 'ally', 'life', 1]] }], txt: '每回合后一名队友回复 1 生命' },
  hardy: { n: '耐寒', lines: [], txt: '冰每回合额外减少 1 层' },
  wet: { n: '化水', lines: [], txt: '受到火焰时，将其转化为水分，释放给敌方前排' },
  surge: { n: '强放', lines: [], txt: '放电时释放全部存量' },
  loop: { n: '回路', lines: [], txt: '电荷移出最右侧或最左侧时回到另一端，不移入队友' },
  bloom: { n: '繁茂', lines: [], txt: '菌囊上限 +2' },
  root: { n: '共生', lines: [], txt: '身体内的孢子不使自己失去生命' },
  plate: { n: '生甲', lines: [{ w: 'turn', acts: [['gen', 'wall', 'armor', 1]] }], txt: '每回合外壳 +1 护甲' },
  fury: { n: '蛮力', lines: [], txt: '失去生命时，层数最多的打击器官 +1 打击' },
  bone: { n: '碎骨', lines: [], txt: '器官被击破时，其中的打击释放给敌方前排' },
  rime: { n: '凝霜', lines: [{ w: 'pass', f: 'hit', acts: [['gen', 'foe', 'frost', 1]] }], txt: '受到打击时，对敌方前排施加 1 层寒气' },
  blood: { n: '燃血', cap: 1, lines: [{ w: 'turn', acts: [['del', 'body', 'life', 2], ['gen', 'self', 'fire', 3]] }], txt: '每回合失去 2 生命，+3 火焰' },
};
// 器官图鉴：固定的名字和句子。kind 掉落类别，rar 0 普通 1 稀有 2 史诗，lock 打到第几波后解锁
const KIND = { fire: '火焰类器官', oil: '油脂类器官', frost: '冻结类器官', volt: '传导类器官', spore: '增殖类器官', shell: '外壳类器官', life: '生命类器官', util: '通用器官', nerve: '神经类器官', seal: '刻印' };
const RAR = ['普通', '稀有', '史诗'];
const CAT = [
  { base: 'fire', out: 'foe', name: '火腺', kind: 'fire', rar: 0 },
  { base: 'ember', out: 'foe', name: '炭腺', kind: 'fire', rar: 1 },
  { base: 'oil', out: 'foe', name: '油腺', kind: 'oil', rar: 0 }, { base: 'oil2', out: 'foe', name: '重油腺', kind: 'oil', rar: 1 },
  { base: 'frost', out: 'foe', name: '霜腺', kind: 'frost', rar: 0 },
  { base: 'spike', out: 'foe', name: '骨刺', kind: 'util', rar: 0 }, { base: 'spike2', out: 'foe', name: '重骨刺', kind: 'util', rar: 1 }, { base: 'prick', out: 'foe', name: '快刺', kind: 'util', route: 'phys', rar: 0 },
  { base: 'frost1', out: 'foe', name: '霜管', kind: 'frost', rar: 0 }, { base: 'tongue', out: 'foe', name: '火舌', kind: 'fire', rar: 0 }, { base: 'sponge', out: 'foe', name: '吸油囊', kind: 'oil', rar: 1 },
  { base: 'nerve', name: '运动神经', kind: 'nerve', rar: 1 }, { base: 'pain', name: '痛觉腺', kind: 'nerve', rar: 1 },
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
const catSpec = c => ({ base: c.base, out: c.out, add: [], name: c.name });
// 通用刻印在商店，路线刻印由精英掉落（设计者 2027-01-02：刻印重做）
const SEAL_GEN = ['pierce', 'back', 'all', 'mine', 'hand', 'pipe', 'clean', 'feed', 'sense'];
const SEAL_ROUTE = { kiln: 'burn', core: 'burn', rime: 'frost', deep: 'frost', insul: 'volt', supra: 'volt', bud: 'spore', husk: 'spore', thorn: 'shell', molt: 'shell', quake: 'phys', maw: 'phys' };
const SEALS = SEAL_GEN.concat(Object.keys(SEAL_ROUTE));
// 商店卖一个通用刻印，只有一只魔物时不出要队友的；精英掉三个路线刻印，第一个是主路线的
const rollSeal = (rand, solo) => { const p = SEAL_GEN.filter(k => !solo || (k !== 'hand' && k !== 'feed')); return p[Math.floor(rand() * p.length)]; };
function rollSeals(rand, route) { const all = Object.keys(SEAL_ROUTE), out = []; while (out.length < 3) { const p = all.filter(k => !out.includes(k) && (out.length || SEAL_ROUTE[k] === route)); out.push(p[Math.floor(rand() * p.length)]); } return out; }
const sealOk = (o, a) => BASE[o.base].cap || !ADD[a].cap;
// 价格（issue 368 首轮）。器官按稀有度；牌按普通和特殊
const PRICE = { organ: [3, 5, 7], seal: [4, 6], card: [2, 3], slot: [5, 8] };
const organCost = b => { const c = CAT.find(c => c.base === b); return c ? PRICE.organ[c.rar] : 0; };
const sealCost = a => PRICE.seal[SEAL_ROUTE[a] ? 1 : 0];
const slotCost = n => PRICE.slot[n <= 3 ? 0 : 1];      // 现在有 n 格，再开一格
// 从图鉴里出一件。kind 限定类别，w 波次（越往后稀有的越多），best 历史最高波次（解锁用）
// 路线：开局魔物决定起手器官和牌堆；掉落和商店偏向主路线
// 起手 8 张：两种主材料各 2、两种补充材料各 1，催动和刺激各 1（#368 实验组 C）
const kit = (a, b, c, d) => [a, a, b, b, c, d, 'go', 'stim'];
const ROUTES = {
  burn: { n: '燃烧', organs: ['oil', 'fire', 'prick'], join: ['oil', 'fire'], deck: kit('fire', 'oil', 'spore', 'hit') },
  frost: { n: '冻结', organs: ['frost', 'water', 'prick'], join: ['frost', 'water'], deck: kit('frost', 'water', 'hit', 'armor') },
  volt: { n: '传导', organs: ['anode', 'spike', 'cathode'], join: ['anode', 'spike', 'cathode'], deck: kit('pos', 'neg', 'water', 'hit') },
  spore: { n: '增殖', organs: ['bed', 'food', 'spore'], join: ['bed', 'food'], deck: kit('spore', 'food', 'water', 'fire') },
  shell: { n: '甲壳', organs: ['thornw', 'film', 'spike'], join: ['film', 'thornw'], deck: kit('armor', 'film', 'frost', 'hit') },
  phys: { n: '物理', organs: ['spike', 'spike', 'prick'], join: ['spike', 'prick'], deck: kit('hit', 'armor', 'fire', 'frost') },
};
const CARD_ROUTE = { fire: 'burn', oil: 'burn', kindle: 'burn', pour: 'burn', bleed: 'burn', frost: 'frost', water: 'frost', thaw: 'frost', chill: 'frost', pos: 'volt', neg: 'volt', shift: 'volt', flow: 'volt', spore: 'spore', food: 'spore', ripen: 'spore', graft: 'spore', armor: 'shell', film: 'shell', swap: 'shell', ram: 'shell', spit: 'shell', polar: 'volt', store: 'frost', squeeze: 'burn', tap: 'phys', snap: 'phys', hit: 'phys', over: 'phys', quake: 'phys', chain: 'phys' };
const routeOf = c => !c ? null : c.route ? c.route : c.kind === 'fire' || c.kind === 'oil' ? 'burn' : ROUTES[c.kind] ? c.kind : c.base === 'spike' || c.base === 'spike2' ? 'phys' : null;
const routeOfBase = b => routeOf(CAT.find(c => c.base === b));
// 主路线：已装备器官最多的那条，仓库里的不算，相同时取第一只魔物的路线
function mainRoute(run) {
  const n = {}, home = MONS[run.units[0].mon].route;
  run.units.forEach(u => u.organs.forEach(o => { const r = o && routeOfBase(o.base); if (r) n[r] = (n[r] || 0) + 1; }));
  let best = home; Object.keys(n).forEach(r => { if (n[r] > (n[best] || 0)) best = r; }); return best;
}
const routeCard = (rand, route, skip, wide) => { const pool = PRIZE_CARD.filter(c => (CARD_ROUTE[c] === route || (wide && !CARD_ROUTE[c])) && !(skip || []).includes(c)); return pool.length ? pool[Math.floor(rand() * pool.length)] : null; };
function rollCat(rand, kind, w, best, skip) {
  const wt = w < 5 ? [6, 3, 1] : w < 10 ? [4, 4, 2] : [3, 4, 3];
  const pool = CAT.filter(c => (!kind || (typeof kind === 'function' ? kind(c) : c.kind === kind)) && (!c.lock || best >= c.lock) && !(skip || []).includes(c.name));
  const wOf = c => wt[c.rar] / pool.filter(x => x.base === c.base).length;      // 同一器官的不同出口合计只算一份
  let t = pool.reduce((a, c) => a + wOf(c), 0) * rand();
  for (const c of pool) { t -= wOf(c); if (t <= 0) return c; }
  return pool[0] || CAT[0];
}
// 组装：base 基础件，out 出口，add 附加句
// q：冒险者装备的等级，每级每回合生成 +1，容量随之增加。法杖的电荷和圣水不受影响
const NO_Q = ['rodp', 'rodn', 'holy'], capUp = (base, q) => q * (base === 'hammer' ? 2 : 1);
function make(base, out, add, name, q) {
  const b = BASE[base], a = (add || []).map(x => ADD[x]), by = a.find(x => x.out), u = b.cap ? OUT[by ? by.out : out || 'foe'] : null; out = b.cap ? (out || 'foe') : null;
  const g0 = b.lines.flatMap(l => l.acts).find(c => c[0] === 'gen' && c[3]), o = { base, out, add: add || [], k: g0 ? g0[3] + (q || 0) : 1, cap: b.cap ? b.cap + capUp(base, q || 0) : 0 };
  o.name = name; o.n = (name || catName(base, out) || b.n + (u && u.ch ? '（' + u.ch + '）' : '')) + (q ? '+' + q : '') + (name === '固有能力' ? '' : a.map(x => '〔' + x.n + '〕').join(''));
  o.cost = organCost(base);
  o.lines = JSON.parse(JSON.stringify([].concat(b.lines, u ? u.lines : [], ...a.map(x => x.lines))));
  if (q) { o.q = q; o.lines[0].acts.forEach(c => { if (c[0] === 'gen') c[3] += q; }); }
  o.own = (b.own || []).slice(); o.lines.forEach(l => l.acts.forEach(c => { const t = c[0] === 'gen' && c[1] === 'self' ? c[2] : c[0] === 'turn' && c[1] === 'self' ? c[3] : null; if (t && !o.own.includes(t)) o.own.push(t); }));
  o.txt = [b.txt(o) || (base === 'node' ? '仅用于安装刻印' : base === 'sac' ? '不生成标签，释放全部标签' : ''), ...a.filter(x => !x.out).map(x => x.txt), u ? u.txt(o) : ''].filter(Boolean).join('。') + '。';
  return o;
}
const mk = x => x ? (typeof x === 'string' ? make(x) : make(x.base, x.out || undefined, x.add, x.name, x.q)) : null;
const spec = o => o && !o.innate ? { base: o.base, out: o.out, add: o.add, name: o.name, ...(o.q ? { q: o.q } : {}) } : null;
// 牌也是句子：tg 用在哪（mat 双方身体、我方器官、敌方装备 / shell 双方外壳 / organ 器官 / stock 有存量的器官 / hasfire 有火的器官 / none 不用选 / charged 我方有电荷 / cyst 菌囊 / armor 外壳有护甲 / aim 敌方或自己身体），acts 做什么
// 材料牌只有两种：mat 加在双方的身体、我方器官或敌方装备里，直接进去，不过外壳；coat 加在双方外壳上
const mat = (n, t, k) => ({ n, txt: '双方身体、我方器官或敌方装备 +' + k + ' ' + T[t], tg: 'mat', acts: [['gen', 'self', t, k]] });
const coat = (n, t, k) => ({ n, txt: '双方外壳 +' + k + ' ' + T[t], tg: 'shell', acts: [['gen', 'wall', t, k]] });
const CARDS = {
  go: { n: '催动', txt: '器官立即释放', tg: 'stock', acts: [['emit']] },
  fire: mat('火焰', 'fire', CARD_N),
  oil: mat('油脂', 'oil', THICK_N),
  hit: mat('蓄力', 'hit', CARD_N),
  frost: mat('寒气', 'frost', CARD_N),
  water: mat('水分', 'water', CARD_N),
  thaw: { n: '解冻', txt: '清除器官内的冰', tg: 'frozen', acts: [['del', 'self', 'ice']] },
  film: coat('覆膜', 'film', FILM_N),
  spore: mat('孢子', 'spore', THICK_N),
  food: mat('养分', 'food', CARD_N),
  pos: mat('正电', 'pos', CARD_N),
  neg: mat('负电', 'neg', CARD_N),
  armor: coat('护甲', 'armor', ARMOR_N),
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
  stim: { n: '刺激', txt: '器官额外生成 1 次，副作用同样生效', tg: 'maker', acts: [['work']] },
  move: { n: '转移', txt: '选择器官内一种标签，将至多 2 层移入右侧器官，可以跨魔物', tg: 'bagged', acts: [['shove', 2]] },
  hold: { n: '压住', txt: '器官存满时不自动释放，持续到我方下回合开始', tg: 'holdable', acts: [['pin']] },
  snap: { n: '折断', txt: '击破我方一个器官', tg: 'snap', acts: [['break']] },
  store: { n: '冷藏', txt: '器官 +3 冰', tg: 'organ', acts: [['gen', 'self', 'ice', 3]] },
  tap: { n: '轻敲', txt: '消耗器官 1 层存量，对敌方前排造成 1 打击', tg: 'stock', acts: [['pay', 1], ['gen', 'foe', 'hit', 1]] },
  squeeze: { n: '榨油', txt: '身体 +2 油脂，器官 +4 油脂', tg: 'organ', acts: [['gen', 'body', 'oil', 2], ['gen', 'self', 'oil', 4]] },
  polar: { n: '极化', txt: '一只魔物各器官内的正电和负电互换', tg: 'polar', acts: [['polar']] },
  spit: { n: '反吐', txt: '黏膜拦下的标签全部释放给敌方前排', tg: 'held', acts: [['move', 'held', null, 'foe']] },
};
// 会卖、会掉的牌：只有操作牌和付代价的牌，1 普通 2 特殊。只生成标签的牌留着定义，给旧存档用
const CARD_RANK = { go: 1, stim: 1, move: 1, shift: 1, hold: 1, tap: 1, thaw: 1, store: 1, kindle: 1, purge: 1, pour: 1, bleed: 1, squeeze: 1, flow: 1, polar: 1, chill: 1, ripen: 1, spit: 1, snap: 1, over: 2, swap: 2, ram: 2, quake: 2, seed: 2, graft: 2, chain: 2 };
const cardCost = c => PRICE.card[(CARD_RANK[c] || 1) - 1];
const PRIZE_CARD = Object.keys(CARD_RANK);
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
const innate = add => add && add.length ? Object.assign(make('node', null, add, '固有能力'), { innate: true }) : null;
const HOLY = { base: 'holy', add: ['clean'], name: '圣水' };
const FOE_ADD = ['thorn', 'slow', 'clean', 'quake', 'rage', 'core', 'maw', 'feed', 'rime'];
const COUNTER = ['core', 'clean', 'thorn', 'slow', 'hardy'];
const FOE_OUT = ['back', 'all', 'pierce'];
// 战利品体现击杀对象：每种装备对应哪些器官
const GEAR_ORG = { sword: ['spike', 'tough'], great: ['spike2', 'jaw'], dagger: ['prick', 'flail'], shield: ['shell', 'horn', 'rimer'], potion: ['heart', 'food', 'pain'], torch: ['fire', 'tongue', 'ember'], flask: ['oil', 'oil2', 'sponge'], holy: ['heart', 'film'], staff: ['frost', 'frost1', 'cold'], vial: ['water', 'crack'], stove: ['ember'], hammer: ['spike2', 'jaw', 'nerve'], knife: ['prick', 'nerve'], rodp: ['anode', 'heater', 'shock'], rodn: ['cathode', 'coil', 'rod'] };
// 冒险者：名字和装备，越靠前越先带上。一支队伍只突出一种打法
const FOE = {
  新兵: ['sword', 'dagger', 'shield', 'sword'], 斥候: ['dagger', 'dagger', 'sword', 'potion'], 剑士: ['great', 'sword', 'shield', 'sword'], 锤兵: ['hammer', 'sword', 'shield', 'great'], 刺客: ['knife', 'dagger', 'potion', 'dagger'],
  盾卫: ['shield', 'sword', 'shield', 'great'], 药师: ['potion', 'dagger', 'potion', 'sword'], 牧师: ['holy', 'potion', 'dagger', 'shield'], 学徒: ['flask', 'dagger', 'flask', 'sword'], 法师: ['torch', 'flask', 'torch', 'potion'], 冰法师: ['staff', 'vial', 'staff', 'dagger'],
  雷剑士: ['great', 'rodn', 'shield', 'sword'], 雷法师: ['rodp', 'vial', 'staff', 'potion'], 勇者: ['great', 'sword', 'shield', 'shield'],
};
// 打法：1 人、2 人、3 人时各是谁，从前到后。from 从第几波起出现，min 每人至少几件才成立
const THEME = {
  rush: { n: '快攻', from: 1, min: 1, t: [['斥候'], ['斥候', '刺客'], ['斥候', '刺客', '药师']] },
  heavy: { n: '蓄力', from: 1, min: 1, t: [['新兵'], ['剑士', '锤兵'], ['剑士', '锤兵', '药师']] },
  guard: { n: '保护', from: 2, min: 2, t: [['盾卫'], ['盾卫', '剑士'], ['盾卫', '剑士', '牧师']] },
  fire: { n: '点火', from: 3, min: 2, t: [['法师'], ['盾卫', '法师'], ['盾卫', '法师', '学徒']] },
  ice: { n: '冻结', from: 3, min: 2, t: [['冰法师'], ['剑士', '冰法师'], ['盾卫', '冰法师', '斥候']] },
  volt: { n: '传导', from: 6, min: 2, t: [null, ['雷剑士', '雷法师'], ['雷剑士', '雷法师', '药师']] },
};
// 每一波：可能的人数、每人几件装备、装备等级 q、全队生命。第 5、10 波固定精英，第 15 波勇者
const WAVES = [null,
  { size: [1], gear: 1, q: 0, life: 14 }, { size: [1], gear: 2, q: 0, life: 18 }, { size: [1, 2], gear: 2, q: 0, life: 24 }, { size: [1, 2], gear: 2, q: 1, life: 38 }, { size: [2], gear: 2, q: 1, life: 70 },
  { size: [1, 2], gear: 3, q: 1, life: 70 }, { size: [2], gear: 2, q: 1, life: 84 }, { size: [2], gear: 3, q: 1, life: 92 }, { size: [2, 3], gear: 3, q: 2, life: 108 }, { size: [3], gear: 3, q: 2, life: 170 },
  { size: [1, 2, 3], gear: 3, q: 2, life: 145 }, { size: [2, 3], gear: 3, q: 2, life: 160 }, { size: [2, 3], gear: 4, q: 2, life: 172 }, { size: [3], gear: 3, q: 2, life: 186 }, { size: [3], gear: 4, q: 2, life: 370 }];
// 勇者小队：开局就公布。第 5、10 波的精英先演示其中一部分
const HEROES = [
  { n: '护卫和点火', e5: ['盾卫', '学徒'], e10: ['盾卫', '法师', '学徒'], t: ['勇者', '盾卫', '法师'] },
  { n: '刺杀和治疗', e5: ['新兵', '刺客'], e10: ['剑士', '刺客', '牧师'], t: ['勇者', '刺客', '牧师'] },
  { n: '冻结和传导', e5: ['新兵', '冰法师'], e10: ['雷剑士', '雷法师', '冰法师'], t: ['勇者', '雷法师', '冰法师'] },
];
const isElite = w => w % 5 === 0;
const income = w => 4 + Math.floor(w / 4);
// 第 w 波的一队冒险者（w 从 1 起）。opt：asc 难度阶；hero 第几支勇者小队；vet 精锐；skip 不要的打法（两队不同）
function genTeam(w, rand, opt) {
  opt = opt || {}; const pick = a => a[Math.floor(rand() * a.length)], vet = !!opt.vet, elite = isElite(w), hero = HEROES[opt.hero || 0], W = WAVES[Math.min(w, 15)], more = Math.max(0, w - 15);
  let names, theme = null, size;
  if (elite && w <= 15) names = w === 15 ? hero.t : w === 10 ? hero.e10 : hero.e5;
  else { size = pick(W.size); const ok = Object.keys(THEME).filter(k => THEME[k].from <= w && THEME[k].min <= W.gear && THEME[k].t[size - 1] && !(opt.skip || []).includes(k)); theme = pick(ok); names = THEME[theme].t[size - 1]; }
  size = names.length;
  const share = size === 1 ? [1] : size === 2 ? [.6, .45] : [.5, .35, .3], total = W.life * Math.pow(1.08, more) * (1 + .15 * (opt.asc || 0)) * (vet ? 1.2 : 1) * (elite ? 1 : size === 1 ? .9 : 1);
  const volt = names.includes('雷法师'), rank = w === 15 ? 'hero' : elite ? 'elite' : vet ? 'vet' : 'normal';
  const units = names.map((n, k) => {
    const g = FOE[n].slice(); if (n === '勇者' && volt) g[1] = 'rodn';
    const num = Math.min(4, W.gear + (vet ? 1 : 0)), organs = g.slice(0, num).map(x => x === 'holy' ? clone(HOLY) : { base: x, add: [], name: BASE[x].n });
    organs.forEach(o => { if (k > 0 && w >= 7 && !elite && BASE[o.base].cap && !['hammer', 'knife'].includes(o.base) && rand() < .3) { o.out = pick(FOE_OUT); o.name = undefined; } });
    while (organs.length < 3) organs.push(null);
    const q = (W.q || 0) + Math.floor(more / 5); if (q) organs.forEach(o => { if (o && !NO_Q.includes(o.base)) o.q = q; });
    const inn = k === 0 && elite ? [pick(COUNTER)] : []; if (k === 0 && w >= 15) inn.push(pick(COUNTER.filter(c => !inn.includes(c))));
    return { name: (rank === 'elite' ? '精英' : vet ? '精锐' : '') + (n === '雷剑士' ? '剑士' : n), life: Math.round(total * share[k]), organs, innate: inn };
  });
  let adds = w < 6 ? 0 : rank === 'normal' ? (w >= 11 ? 1 : 0) : w < 11 ? 1 : 2 + Math.floor(more / 2);
  while (adds-- > 0) { const o = pick(units.flatMap(x => x.organs).filter(o => o && o.base !== 'holy')), a = pick(FOE_ADD.filter(x => x !== 'maw' || !units.some(u => u.organs.some(o => o && (o.base === 'hammer' || o.base === 'knife')))));      // 吞噬配战锤、短匕会每次夺走一个器官
    if (!o.add.length && (BASE[o.base].cap || !ADD[a].cap)) o.add.push(a); }
  const gear = [...new Set(units.flatMap(u => u.organs).filter(Boolean).map(o => o.base))];
  return { wave: w, rank, elite: elite, theme, title: theme ? THEME[theme].n : hero.n, units, gear, plays: 0, deck: [], ai: 1, gold: income(w) * (elite ? 2 : 1), name: units.map(x => x.name).join('、') };
}
// 没人干预时，一队冒险者前几回合会释放什么：[{ turn, u, i, load }]。给战前预告用
function omen(team, turns) {
  const st = newGame(1, [{ units: [{ name: '靶', life: 9999, organs: [null], innate: [] }], deck: [], plays: 0 }, team]), out = [];
  for (let t = 1; t <= (turns || 2); t++) {
    for (const f of [startTurn, endTurn]) { const ctx = newCtx(false); ctx.onEmit = (s, u, i, load) => { if (s === 1) out.push({ turn: t, u, i, load }); }; f(st, ctx, 1); }
    st.sides[0].mons[0].wall.armor = 0; }
  return out;
}
const COST = { life: 3, lifeN: 8, maxSlots: 5, cut: 1, reroll: 1, redrop: 2, skipCard: 1, skipOrgan: 2 };
// ================= 规则的执行 =================
const SIDE = ['我方', '敌方'];
const bag0 = () => { const b = {}; ALL.forEach(t => b[t] = 0); return b; };
const mkOrgan = x => { const o = mk(x); return o ? Object.assign(o, { bag: bag0(), off: 0 }) : null; };
const clone = x => JSON.parse(JSON.stringify(x));
function rnd(st) { st.seed = (st.seed + 0x6D2B79F5) | 0; let t = st.seed; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
function shuffle(st, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(st) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } }
// 抽牌堆空时立即洗回弃牌堆，包括本回合刚打出的；两边都空就停
function draw(st, s, n) {
  const d = st.sides[s];
  while (n-- > 0) { if (!d.deck.length) { if (!d.discard.length) break; d.deck = d.discard; d.discard = []; shuffle(st, d.deck); } d.hand.push(d.deck.pop()); }
}
// 一方 = 一队，units 从前到后
function newGame(seed, cfgs) {
  const st = { seed: seed | 0, turn: 1, over: null, sides: cfgs.map(c => ({
    mons: c.units.map(x => ({ name: x.name, alive: true, maxLife: x.life, wall: { armor: 0, grease: 0, thorn: 0, film: 0, ice: 0, held: bag0() }, lost: 0, body: Object.assign(bag0(), { life: x.life, armor: 0, mines: [] }),
      organs: x.organs.map(mkOrgan).concat(x.innate && x.innate.length ? [Object.assign(innate(x.innate), { bag: bag0(), off: 0 })] : []) })),
    free: c.plays === undefined, maxPlays: c.plays || 0, deck: c.deck.slice(), hand: [], discard: [], plays: 0 })) };
  st.sides.forEach((s, i) => { shuffle(st, s.deck); draw(st, i, HAND); });
  return st;
}
// 我方不限出牌张数（不写 plays）
const canPlay = (st, s) => st.sides[s].free || st.sides[s].plays < st.sides[s].maxPlays;
// 兴奋：每只魔物身体内每满 4 层，抽 1 张。没有牌可抽时留着，下一次结算再看
function thrill(st, ctx, s) {
  const S = st.sides[s]; if (st.over) return;
  S.mons.forEach((m, u) => { let n = 0; while (m.alive && m.body.exc >= EXC && S.deck.length + S.discard.length) { m.body.exc -= EXC; draw(st, s, 1); n++; }
    if (n) step(st, ctx, who(st, s, u) + '消耗 ' + n * EXC + ' 兴奋，抽 ' + n + ' 张牌', [key(s, u, -1)]); });
}
// 失去生命以后：同一次结算里扣的合成一次
function ouch(st, ctx, s, u) { const m = mon(st, s, u), n = m.lost; m.lost = 0; if (n > 0 && m.alive && !st.over) m.organs.forEach((x, i) => linesOf(x, 'ouch').forEach(l => run(st, ctx, s, u, i, l))); }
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
function iced(st, ctx, s, u, oi, n) { const m = mon(st, s, u), o = m.organs[oi], k = [key(s, u, oi)], more = has(st, 1 - s, 'cold'); m.body.life -= n; m.lost += n; step(st, ctx, who(st, s, u) + '的' + o.n + '结冰，失去 ' + n + ' 生命', k); ouch(st, ctx, s, u); if (more) { o.bag.ice += more; step(st, ctx, '寒核：' + where(st, s, u, oi) + '的冰 +' + more, k); } tell(st, ctx, 1 - s, 'freeze'); }
// 一方的器官响应一件事。skip 是引起它的那个器官，from 是它在哪只身上（mine 的句子只认本体），max 是每次结算最多几次
function tell(st, ctx, s, w, skip, from) { const did = {}; st.sides[s].mons.forEach((m, u) => { for (let i = 0; i < m.organs.length; i++) { if (!m.alive || st.over) return; const k = key(s, u, i); if (k === skip) continue; linesOf(m.organs[i], w).forEach(l => { if (l.mine && u !== from) return; if (l.per) { const d = u + m.organs[i].base; if ((did[d] = (did[d] || 0) + 1) > l.per) return; } ctx.told = ctx.told || {}; const q = k + w; if (!l.max || (ctx.told[q] = (ctx.told[q] || 0) + 1) <= l.max) run(st, ctx, s, u, i, l); }); } }); }
const sealed = (o, k) => !!o && !o.off && !frozen(o) && o.add.includes(k);      // 这个器官带着某种刻印并且在工作
// 解冻以后：冻结时存满的冰窖囊释放
function thawed(st, ctx, s) { st.sides[s].mons.forEach((m, u) => m.organs.forEach((o, i) => { if (o && m.alive && !st.over && BASE[o.base].brew && !o.pin && stock(o) >= o.cap && !ctx.fired.has(key(s, u, i))) emit(st, ctx, s, u, i); })); }
// 战斗结束：调换过的器官回到原位
function restore(st, s) { const S = st.sides[s]; while ((S.moves || []).length) { const [[a, i], [b, j]] = S.moves.pop(), A = S.mons[a].organs, B = S.mons[b].organs; [A[i], B[j]] = [B[j], A[i]]; } }
// 执行一句。batch：pass 时是打过来的那批；foeshaken 时是被击破的器官在哪
function run(st, ctx, s, u, oi, line, batch) {
  const m = mon(st, s, u);
  if (++ctx.n > CHAIN) { if (!st.cut) { st.cut = true; step(st, ctx, '连锁过长，结算中止', []); } return; }
  for (let c of line.acts) {
    const o = oi >= 0 ? m.organs[oi] : null; if ((oi >= 0 && !o) || !m.alive || st.over) return;
    const bagOf = x => x === 'self' ? (o ? o.bag : m.body) : x === 'body' ? m.body : x === 'wall' ? m.wall : x === 'held' ? m.wall.held : batch, me = where(st, s, u, oi), K = key(s, u, oi);
    if (c[0] === 'gen') {
      if (!c[3]) continue;
      if (c[4] === 'per') { c = c.slice(); c[3] *= batch.n; }
      if (line.w === 'turn' && o && o.bag.frost > 0 && c[2] !== 'frost') { c = c.slice(); c[3] = Math.max(0, c[3] - 1); if (!c[3]) continue; }
      if (c[1] === 'wall') { m.wall[c[2]] = Math.min(CAPS[c[2]], m.wall[c[2]] + c[3]); }
      else if (c[1] === 'foe') { const f = front(st, 1 - s); if (f >= 0) enter(st, ctx, 1 - s, f, { [c[2]]: c[3] }); }
      else if (c[1] === 'ally') { const a = behind(st, s, u); if (a < 0) continue; const am = mon(st, s, a); if (c[2] === 'life') am.body.life = Math.min(Math.max(am.maxLife, am.body.life), am.body.life + c[3]); else put(st, ctx, s, a, -1, { [c[2]]: c[3] }); }
      else if (c[1] === 'body') { if (c[2] === 'life') m.body.life = Math.min(Math.max(m.maxLife, m.body.life), m.body.life + c[3]); else { if (c[2] === 'exc') step(st, ctx, me + '：身体 +' + c[3] + ' ' + T.exc, [K, key(s, u, -1)]); put(st, ctx, s, u, -1, { [c[2]]: c[3] }); } }
      else { if (line.w !== 'turn' && line.w !== 'play') step(st, ctx, me + ' +' + c[3] + ' ' + T[c[2]], [K]); put(st, ctx, s, u, oi, { [c[2]]: c[3] }); }
    } else if (c[0] === 'brood') { const n = st.sides[s].mons.reduce((a, x) => a + (x.alive ? x.organs.filter(y => y && y.temp && !y.para).length : 0), 0); if (n) { step(st, ctx, me + ' +' + n + ' 孢子', [K]); put(st, ctx, s, u, oi, { spore: n }); }
    } else if (c[0] === 'drain') { m.body.life -= c[1]; m.lost += c[1]; step(st, ctx, me + '使宿主失去 ' + c[1] + ' 生命', [K, key(s, u, -1)]); if (!checkDead(st, ctx, s, u)) ouch(st, ctx, s, u);
    } else if (c[0] === 'work') { linesOf(o, 'turn').forEach(l => { if (m.organs[oi] === o) run(st, ctx, s, u, oi, l); });
    } else if (c[0] === 'soak') { const n = m.body[c[1]]; if (!n) continue; m.body[c[1]] = 0; step(st, ctx, me + '吸收身体内 ' + n + ' ' + T[c[1]] + '，生成 ' + n * c[2] + ' ' + T[c[1]], [K]); put(st, ctx, s, u, oi, { [c[1]]: n * c[2] });
    } else if (c[0] === 'shove') { const t = rightOf(st, s, u, oi), g = line.tag && o.bag[line.tag] > 0 ? line.tag : ALL.reduce((a, t) => o.bag[t] > (a ? o.bag[a] : 0) ? t : a, null); if (!t || !g) continue;
      const n = Math.min(c[1], o.bag[g]); o.bag[g] -= n; step(st, ctx, me + '的 ' + n + ' ' + T[g] + '移入' + where(st, s, t[0], t[1]).slice(2), [K, key(s, t[0], t[1])]); put(st, ctx, s, t[0], t[1], { [g]: n });
    } else if (c[0] === 'pin') { o.pin = 1; step(st, ctx, me + '被压住，存满时不自动释放', [K]);
    } else if (c[0] === 'break') { spill(st, ctx, s, u, oi); return;
    } else if (c[0] === 'pay') { const g = ownTags(o).reduce((a, t) => (o.bag[t] || 0) > (a ? o.bag[a] : 0) ? t : a, null); if (!g) return; o.bag[g] -= c[1]; step(st, ctx, me + '消耗 ' + c[1] + ' ' + T[g], [K]);
    } else if (c[0] === 'polar') { m.organs.forEach(x => { if (x) [x.bag.pos, x.bag.neg] = [x.bag.neg, x.bag.pos]; }); step(st, ctx, who(st, s, u) + '各器官内的正电和负电互换', m.organs.map((x, i) => key(s, u, i)));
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
      b[c[2]] -= n; step(st, ctx, me + '：' + (c[2] === 'life' ? '' : '清除 ') + (c[2] === 'life' ? '-' : '') + n + ' ' + T[c[2]], [K, key(s, u, -1)]); if (c[2] === 'life') { m.lost += n; ouch(st, ctx, s, u); }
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
    else if (c[0] === 'grab') { const e = mon(st, 1 - s, batch.u), t = batch.oi; if (e.organs[t]) { step(st, ctx, me + '夺取' + who(st, 1 - s, batch.u) + '的' + e.organs[t].n, [K, key(1 - s, batch.u, t)]); const free = m.organs.findIndex(x => !x); m.organs[free >= 0 ? free : oi] = Object.assign(e.organs[t], { off: 0 }); delete e.organs[t].brk; e.organs[t] = null; } }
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
  if (husk && front(st, 1 - s) >= 0) { step(st, ctx, name + '的存量转化为 ' + husk + ' 孢子，释放给敌方前排', [key(s, u, oi)]); enter(st, ctx, 1 - s, front(st, 1 - s), { spore: husk }); }
  linesOf(o, 'shaken').forEach(l => run(st, ctx, s, u, oi, l));
  o.off = Math.max(o.off, 1); o.pin = 0; if (s === 1 && !o.innate && !o.temp) o.brk = st.turn;      // 击破保护从这一回合算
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
    if (r.kind !== 'make') { bag[r.a] -= n; bag[r.b] -= n; if (r.b === 'life') m.lost += n; }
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
  ouch(st, ctx, s, u);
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
  if (ctx.onEmit) ctx.onEmit(s, u, oi, Object.fromEntries(ts.filter(t => o.bag[t] > 0).map(t => [t, o.bag[t]])));
  const struck = ts.includes('hit') && o.bag.hit > 0, save = keep ? ts.map(t => o.bag[t]) : null; if (keep && !inn(mon(st, s, u), 'surge')) ts.forEach(t => o.bag[t] = Math.ceil(o.bag[t] / 2));
  linesOf(o, 'out').forEach(l => run(st, ctx, s, u, oi, l));
  linesOf(o, 'freed').forEach(l => { if (mon(st, s, u).organs[oi] === o) run(st, ctx, s, u, oi, l); }); tell(st, ctx, s, 'release', key(s, u, oi), u); if (struck) tell(st, ctx, s, 'strike'); if (o.temp) for (const x of [0, 1]) tell(st, ctx, x, 'cyst');
  if (save && mon(st, s, u).organs[oi] === o) ts.forEach((t, i) => o.bag[t] += save[i]);
}
function put(st, ctx, s, u, oi, load) {
  const m = mon(st, s, u); if (!m.alive) return;
  if (oi < 0) { ALL.forEach(t => m.body[t] += load[t] || 0); react(st, ctx, s, u, -1, load.boom > 0); return; }
  let o = m.organs[oi]; if (!o) return; ALL.forEach(t => o.bag[t] += load[t] || 0);
  ALL.forEach(f => { if (load[f]) linesOf(o, 'in', f).forEach(l => run(st, ctx, s, u, oi, l, { n: load[f] })); });
  react(st, ctx, s, u, oi);
  o = m.organs[oi];
  if (o && m.alive && !o.off && !o.pin && !frozen(o) && o.cap && stock(o) >= o.cap && !ctx.fired.has(key(s, u, oi))) emit(st, ctx, s, u, oi);
}
function startTurn(st, ctx, s) {
  if (st.over) return;
  const S = st.sides[s]; S.plays = 0;
  step(st, ctx, SIDE[s] + '回合开始', []);
  S.mons.forEach((m, u) => { if (!m.alive || st.over) return; const h = m.wall.held, n = Math.min(m.wall.thorn, sum(h)); if (!n) return;
    const load = {}; let k = n; ALL.forEach(t => { const a = Math.min(k, h[t]); if (a) { load[t] = a; h[t] -= a; k -= a; } }); m.wall.thorn -= n;
    step(st, ctx, who(st, s, u) + '的棘刺反弹 ' + fmt(load), [key(s, u, -1)]); const f = front(st, 1 - s); if (f >= 0) enter(st, ctx, 1 - s, f, load, true); });
  const pins = []; S.mons.forEach((m, u) => m.organs.forEach((o, i) => { if (o && o.pin) { o.pin = 0; pins.push([u, i, o]); } }));
  S.mons.forEach((m, u) => { if (!m.alive) return; m.organs.forEach(o => { if (o) o.was = o.off > 0 ? 1 : 0; });
    m.organs.forEach((o0, oi) => linesOf(m.organs[oi], 'turn').forEach(l => { if (m.alive && !st.over && m.organs[oi]) run(st, ctx, s, u, oi, l); })); });
  pins.forEach(([u, i, o]) => { const m = mon(st, s, u); if (m.alive && m.organs[i] === o && o.cap && stock(o) >= o.cap && !ctx.fired.has(key(s, u, i))) emit(st, ctx, s, u, i); });      // 压住的器官解除后仍存满，这时释放
  thrill(st, ctx, s);
}
function endTurn(st, ctx, s) {
  if (st.over) return;
  const S = st.sides[s]; ctx.ending = s;
  S.discard.push(...S.hand); S.hand = [];      // 先弃掉没打出的牌，后面因兴奋抽到的留到下一手
  for (let u = 0; u < S.mons.length; u++) {
    const m = S.mons[u], b = m.body; if (!m.alive) continue;
    for (const r of END) { if (!(b[r.a] > 0)) continue; const n = b[r.a]; b[r.a] = u === front(st, s) && has(st, 1 - s, 'bellow') ? n - Math.ceil(n / 4) : Math.floor(n / 2); b[r.b] -= n; m.lost += n; step(st, ctx, who(st, s, u) + '受到 ' + n + ' ' + T[r.a] + '，失去 ' + n + ' ' + T[r.b], [key(s, u, -1)]); if (!checkDead(st, ctx, s, u)) ouch(st, ctx, s, u); }
    if (st.over) return; if (!m.alive) continue;
    if (b.spore >= 1) { const n = inn(m, 'root') ? 0 : Math.floor(b.spore / 2); if (n) { b.life -= n; m.lost += n; step(st, ctx, who(st, s, u) + '体内有 ' + b.spore + ' 孢子，失去 ' + n + ' 生命', [key(s, u, -1)]); } b.spore -= Math.ceil(b.spore / 2); if (checkDead(st, ctx, s, u)) { if (st.over) return; continue; } ouch(st, ctx, s, u); }
    if (b.food > 0) { const n = b.food; b.food = 0; m.fed = false; b.life = Math.min(Math.max(m.maxLife, b.life), b.life + n); step(st, ctx, who(st, s, u) + '消耗 ' + n + ' 养分，回复生命', [key(s, u, -1)]); }
    b.mines.forEach(x => { if (x.skip) delete x.skip; else x.t--; });
    for (let x; m.alive && (x = b.mines.find(y => y.t <= 0));) { b.mines.splice(b.mines.indexOf(x), 1); step(st, ctx, who(st, s, u) + '的囊泡破裂，释放 ' + fmt(x.load), [key(s, u, -1)]); ALL.forEach(t => b[t] += x.load[t] || 0); react(st, ctx, s, u, -1, x.load.boom > 0); if (st.over) return; }
    m.organs.forEach(o => { if (o && o.off && o.was) o.off--; if (o) o.was = 0; });
    const hardyAll = m.organs.some(o => o && o.innate && o.add.includes('hardy'));
    m.organs.forEach(o => { if (!o) return; const g = o.bag, mine = t => o.own.includes(t); if (g.ice > 0 && !mine('ice')) g.ice = Math.max(0, g.ice - Math.ceil(g.ice / 2) - (hardyAll || o.add.includes('hardy') ? 1 : 0)); if (g.frost > 0 && !mine('frost')) g.frost--; if (g.water > 0 && !mine('water')) g.water--; });
    ['frost', 'water'].forEach(t => { if (b[t] > 0) b[t]--; }); m.wall.ice -= Math.ceil(m.wall.ice / 2);
  }
  if (s === 1 && st.turn >= TIRED) { const n = st.turn - TIRED + 1; for (const x of [0, 1]) { const f = front(st, x); if (f < 0) continue; mon(st, x, f).body.life -= n; mon(st, x, f).lost += n; step(st, ctx, '久战力竭，' + who(st, x, f) + '失去 ' + n + ' 生命', [key(x, f, -1)]); if (!checkDead(st, ctx, x, f)) ouch(st, ctx, x, f); if (st.over) return; } }
  thawed(st, ctx, s); if (st.over) return;
  for (let k = 0; k <= (S.flow || 0); k++) { conduct(st, ctx, s); if (st.over) return; }
  S.flow = 0;
  ctx.ending = null;
  draw(st, s, HAND); thrill(st, ctx, s);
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
// 材料牌不能选这个器官或装备的原因，能选时返回 null：none 没有这只 / dead 已倒下 / empty 空位 / innate 固有能力 / para 寄生 / guard 击破保护 / off 停用
const guarded = (st, t, o) => t === 1 && !!o && o.brk !== undefined && st.turn < o.brk + GUARD;
function barred(st, t, u, oi) { const m = st.sides[t].mons[u]; if (!m) return 'none'; if (!m.alive) return 'dead'; if (oi < 0) return null; const o = m.organs[oi]; return !o ? 'empty' : o.innate ? 'innate' : o.para ? 'para' : guarded(st, t, o) ? 'guard' : o.off ? 'off' : null; }
// 一张牌按规则能用在哪，不管有没有收益：[第几只, 器官位]，器官位 -1 是身体（外壳牌是外壳）。用在对方身上时有第三项，是哪一方。st 要带 turn
function aims(st, s, card) {
  const out = [], tg = CARDS[card].tg;
  if (tg === 'mat' || tg === 'shell') { for (const t of [s, 1 - s]) st.sides[t].mons.forEach((m, u) => { if (!m.alive) return; if (tg === 'mat') m.organs.forEach((o, oi) => { if (!barred(st, t, u, oi)) out.push(t === s ? [u, oi] : [u, oi, t]); }); out.push(t === s ? [u, -1] : [u, -1, t]); }); return out; }
  st.sides[s].mons.forEach((m, u) => {
    if (!m.alive) return;
    if (tg === 'charged' && !st.sides[s].mons.some(x => x.alive && x.organs.some(o => o && (o.bag.pos || o.bag.neg)))) return;
    if (tg === 'none' || tg === 'charged') return out.push([u, -1]);
    if (tg === 'polar') { if (m.organs.some(o => o && (o.bag.pos || o.bag.neg))) out.push([u, -1]); return; }
    if (tg === 'held') { if (sum(m.wall.held)) out.push([u, -1]); return; }
    if (tg === 'armor') { if (m.wall.armor) out.push([u, -1]); return; }
    m.organs.forEach((o, oi) => {
      if (tg === 'cyst') { const f = front(st, 1 - s); if (o && o.temp && !o.para && f >= 0 && !cystFull(mon(st, 1 - s, f))) out.push([u, oi]); return; }
      if (!o || o.innate || o.para || o.off || !o.cap && !['organ', 'maker', 'bagged', 'snap'].includes(tg)) return;      // 牌能用在自己任何一个器官上，没有存量上限的（正极、负极、硬甲）也能选
      if (tg === 'stock' && (!stock(o) || frozen(o))) return;
      if (tg === 'maker' && !linesOf(o, 'turn').length) return;
      if (tg === 'bagged' && (!sum(o.bag) || !rightOf(st, s, u, oi))) return;
      if (tg === 'snap' && o.temp) return;
      if (tg === 'holdable' && o.pin) return;
      if (tg === 'frozen' && !(o.bag.ice > 0)) return;
      if (tg === 'hasfire' && !o.bag.fire) return;
      out.push([u, oi]);
    });
  });
  return out;
}
const canAim = (st, s, card, u, oi, t) => aims(st, s, card).some(a => a[0] === u && a[1] === oi && (a[2] === undefined ? s : a[2]) === (t === undefined ? s : t));
// 能选的目标。材料牌按规则全给；别的牌去掉打出后局面不变的
function targets(st, s, card) {
  const out = aims(st, s, card), tg = CARDS[card].tg, hi = st.sides[s].hand.indexOf(card); if (hi < 0 || tg === 'mat' || tg === 'shell') return out;
  const shot = x => JSON.stringify(x.sides.map(S => [S.mons, S.flow])), b = shot(st);
  return out.filter(t => { const c = JSON.parse(JSON.stringify(st)); play(c, newCtx(false), s, hi, t[0], t[1]); return shot(c) !== b; });
}
// tag：转移牌移哪一种标签，不写时移层数最多的。t：目标在哪一方，不写是自己。目标不合规则时返回 false，局面不变
function play(st, ctx, s, hi, u, oi, tag, t) {
  if (t === undefined) t = s; const S = st.sides[s]; if (st.over || !S.hand[hi] || !canAim(st, s, S.hand[hi], u, oi, t)) return false;
  const card = S.hand.splice(hi, 1)[0], d = CARDS[card]; if (!d.once) S.discard.push(card); S.plays++;
  step(st, ctx, SIDE[s] + '打出「' + d.n + '」，目标为' + (t === s ? where(st, t, u, oi).slice(2) : where(st, t, u, oi)) + (d.tg === 'shell' ? '的外壳' : ''), [key(t, u, oi)]);
  if (t !== s && card === 'food') mon(st, t, u).fed = true;      // 我方给的养分，在敌方身上长出的菌囊是寄生的
  run(st, ctx, t, u, oi, { w: 'play', acts: d.acts, tag });
  thawed(st, ctx, s); thrill(st, ctx, s); return true;
}
// ---------- 对手 ----------
function score(st, s) {
  const v = x => st.sides[x].mons.reduce((a, m) => { const b = m.body; return a + (m.alive ? 4 + b.life + m.wall.armor * .4 + m.wall.grease * .3 - b.ember * 1.5 - b.oil * 1 - b.spore * .5 - b.mines.reduce((a, x) => a + (x.load.fire || 0), 0) : 0); }, 0);
  let stk = 0; st.sides[s].mons.forEach(m => { if (m.alive) m.organs.forEach(o => { if (o && o.cap) stk += (stock(o) - (frozen(o) ? 4 + stock(o) : 0)) * .25; }); });
  return v(s) - v(1 - s) + stk;
}
const verdict = (c, s) => c.over ? (c.over === (s ? 'lose' : 'win') ? 999 : -999) : null;
function options(st, s) { const seen = new Set(), o = []; st.sides[s].hand.forEach((card, hi) => { if (seen.has(card)) return; seen.add(card); for (const [u, oi, t] of targets(st, s, card)) o.push({ hi, u, oi, t }); }); return o; }
function aiPick(st, s) {           // 看一步
  let best = null, bs = score(st, s) + .01;
  for (const p of options(st, s)) { const c = clone(st); play(c, newCtx(false), s, p.hi, p.u, p.oi, undefined, p.t); const v = verdict(c, s), sc = v === null ? score(c, s) : v; if (sc > bs) { bs = sc; best = p; } }
  return best;
}
function aiPlan(st, s) {           // 把这回合的几张牌连起来看，算到回合结束
  const ev = c => { let v = verdict(c, s); if (v !== null) return v; const d = clone(c); endTurn(d, newCtx(false), s); v = verdict(d, s); return v === null ? score(d, s) : v; };
  let best = [], bs = ev(st) + .01;
  const go = (c, path) => {
    if (c.over || !canPlay(c, s)) return;
    for (const p of options(c, s)) { const n = clone(c); play(n, newCtx(false), s, p.hi, p.u, p.oi, undefined, p.t); const v = ev(n), np = path.concat([p]); if (v > bs) { bs = v; best = np; } go(n, np); }
  };
  go(st, []);
  return best;
}
function aiTurn(st, ctx, s, level) {
  startTurn(st, ctx, s);
  const S = st.sides[s];
  if (level === 2 && !S.free && S.maxPlays <= 2) { for (const p of aiPlan(st, s)) { if (st.over) break; play(st, ctx, s, p.hi, p.u, p.oi, undefined, p.t); } }
  else while (!st.over && canPlay(st, s)) {
    let p; if (level === 0) { const o = options(st, s); p = o.length ? o[Math.floor(rnd(st) * o.length)] : null; } else p = aiPick(st, s);
    if (!p) break; play(st, ctx, s, p.hi, p.u, p.oi, undefined, p.t);
  }
  endTurn(st, ctx, s);
}
if (typeof module !== 'undefined') module.exports = { restore, rollSeal, rollSeals, rightOf, draw, emit, react, enter, put, spill, canPlay, omen, EXC, PRICE, organCost, slotCost, cardCost, CARD_RANK, GEAR_ORG, SEAL_GEN, SEAL_ROUTE, WAVES, HEROES, mkOrgan, aims, canAim, barred, guarded, GUARD, NERVES, newCyst, bag0, SHELL, clone, T, ALL, CAPS, SHATTER, JOLT, SPORE_N, CYST_MAX, stock, frozen, TIRED, front, newGame, newCtx, startTurn, endTurn, aiTurn, play, targets, score, make, mk, spec, BASE, OUT, ADD, CARDS, MONS, genTeam, isElite, CAT, SEALS, KIND, RAR, ROUTES, CARD_ROUTE, routeOf, mainRoute, routeCard, rollCat, catSpec, sealOk, sealCost, PRIZE_CARD, COST, HAND };

