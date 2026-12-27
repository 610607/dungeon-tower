// Single source for the WASM registry, input routing and generated diagrams.
const interactionGraph=(()=>{
  const machines={};
  function define(name,edges){
    if(Object.hasOwn(machines,name))throw Error(name);
    machines[name]=edges;
  }
  define("browse",{idle:{peek:"peek",pin:"single"},peek:{leave:"idle",pin:"single"},
    single:{compare:"pair",clear:"idle"},pair:{anchor:"pair",replace:"pair",drop:"single",clear:"idle"}});
  define("tableFlight",{idle:{commit:"landing",cancel:"returning"},
    landing:{settle:"idle",interrupt:"idle"},returning:{settle:"idle",interrupt:"idle"}});
  define("pileMotion",{closed:{open:"opening"},opening:{arrive:"open",close:"closing"},
    open:{close:"closing"},closing:{settle:"closed"}});
  define("runeMotion",{
    idle:{lift:"held",commit:"landing"},
    held:{aim:"preview",commit:"landing",cancel:"returning"},
    preview:{leave:"held",commit:"landing",cancel:"returning"},
    landing:{lift:"held",commit:"landing",settle:"idle"},
    returning:{lift:"held",commit:"landing",settle:"idle"}
  });
  define("face",{front:{flip:"back"},back:{flip:"front"}});
  define("fold",{closed:{open:"open"},open:{close:"closed"}});
  // 展开来自桌面，借用后归还。临时候选随浏览会话释放。
  define("pile",{
    closed:{hover:"warm",open:"open",project:"projected"},
    warm:{close:"closed",open:"open",project:"projected"},
    open:{close:"closed",borrow:"borrowed",project:"projected"},
    borrowed:{release:"open",close:"closed"},
    projected:{release:"closed",close:"closed"}
  });
  // Keep the source ownership separate from the currently hovered destination.
  define("carry",{idle:{take:"plain",open:"open",projected:"projected",borrowed:"borrowed"},
    plain:{cancel:"idle",commit:"idle"},open:{cancel:"idle",commit:"idle"},
    projected:{cancel:"idle",commit:"idle"},borrowed:{cancel:"idle",commit:"idle"}});
  define("choice",{idle:{select:"selected"},selected:{select:"selected",clear:"idle",park:"parked"},
    parked:{restore:"selected",clear:"idle"}});
  define("input",{idle:{press:"pressed"},pressed:{arm:"armed",lift:"held",pan:"pan",end:"ending"},armed:{lift:"held",end:"ending"},
    held:{end:"ending"},pan:{end:"ending"},ending:{release:"idle"}});
  define("target",{none:{reject:"blocked",accept:"ready",confirm:"confirm"},
    blocked:{leave:"none"},ready:{leave:"none"},confirm:{leave:"none"}});
  define("trade",{idle:{submit:"writing",ask:"confirm"},confirm:{submit:"writing",cancel:"result"},
    writing:{finish:"result",fail:"failed"},failed:{ack:"idle"},result:{ack:"idle"}});
  define("deck",{closed:{open:"opening"},opening:{arrive:"open",close:"closing"},
    carrying:{release:"open"},open:{lift:"carrying",choose:"open",ask:"confirm",close:"closing"},confirm:{resolve:"open"},closing:{arrive:"closed"}});
  define("surface",{table:{open:"system"},system:{back:"table"}});
  define("battle",{paused:{start:"running"},running:{stop:"paused"}});
  // 就地开箱：翻牌、摊在桌上、收进仓库。箱子数是事实，不是状态。
  define("loot",{idle:{open:"revealing"},revealing:{land:"shown"},shown:{collect:"stowing"},stowing:{settle:"idle"}});
  // 状态详情：指在战场牌的状态图标上抽出，离开收回。换一张、换一个图标是 shown --show--> shown。
  define("leaf",{hidden:{show:"shown"},shown:{show:"shown",hide:"hidden"}});
  // 桌上有没有没看过的牌。看过一张还剩就是 see，看完是 clear。
  define("unread",{none:{arrive:"some"},some:{arrive:"some",see:"some",clear:"none"}});
  // 符文提升稀有度后新出的目标：waiting 时等玩家换上或保留，一次问一枚。
  define("offer",{none:{roll:"waiting"},waiting:{roll:"waiting",settle:"none"}});
  // 来客到在押，盯防的那位和每个在押的各一台。lose：盯的人没抓到。
  define("captive",{free:{mark:"marked",seize:"held"},marked:{unmark:"free",lose:"free",seize:"held"},held:{leave:"free"}});
  // 桌上看哪一页：仓库、预设、城务。
  define("page",{store:{plans:"plans",city:"city"},plans:{store:"store",city:"city"},city:{store:"store",plans:"plans"}});
  define("position",{idle:{choose:"awaiting"},awaiting:{choose:"awaiting",clear:"idle"}});
  define("focus",{out:{enter:"in"},in:{leave:"out"}});
  define("layout",{stable:{invalidate:"dirty",hide:"hidden"},dirty:{measure:"measuring",hide:"hidden"},
    measuring:{publish:"stable",hide:"hidden",invalidate:"dirty"},hidden:{show:"dirty"}});
  // 界面更新的许可：每类会动的东西一台机，只在写明的状态里更新。连续的数（血量、冷却、坐标）不进状态机。
  // 战场挂件（血条、冷却条、状态字、战斗冲量）：战场收起或在系统页时 hidden，暂停时 frozen，只有 live 跟着局面刷。
  define("gauges",{hidden:{show:"frozen"},frozen:{resume:"live",hide:"hidden"},live:{freeze:"frozen",hide:"hidden"}});
  // 卡牌物理：有牌在动才有帧循环，全部停稳回到 rest。
  define("motion",{rest:{wake:"moving"},moving:{settle:"rest"}});
  // 工具共用一个操作区，只有合成可转入产物状态。
  const tools={idle:"idle",merge:"merge",scrap:"scrap",sort:"sort"};
  define("shelfTools",{closed:{open:"open"},open:{close:"closed"}});
  define("rail",{idle:tools,merge:{...tools,made:"result"},scrap:tools,sort:tools,result:tools});
  define("dock",{raised:{lower:"low",hide:"away"},low:{raise:"raised",hide:"away"},away:{raise:"raised",lower:"low"}});
  define("actions",{closed:{hold:"pressed",open:"open"},pressed:{release:"open",close:"closed"},
    open:{more:"more",close:"closed",run:"closed",choose:"choosing"},more:{back:"open",choose:"choosing",close:"closed",run:"closed"},
    choosing:{back:"open",close:"closed",run:"closed"}});
  define("selection",{idle:{select:"picking"},picking:{edit:"picking",lift:"carrying",clear:"idle"},
    carrying:{resume:"picking",ask:"reviewing",edit:"picking",clear:"idle"},
    reviewing:{resume:"picking",edit:"picking",clear:"idle"}});
  // Ordered, first match wins. The adapter supplies facts, never routing policy.
  const routes={
    folio:["leafSocket","collection"],
    socket:["socket"],
    field:["work","formation","collection"],
    hand:["work","socket","shelf","formation","unselect","return","collection"],
    inventory:["work","socket","shelf","formation","unselect","collection"]
  };
  const extensions={favorites:["inventory","hand","field"],selection:["inventory","hand"]};
  const capabilities={
    visitor:["inspect","mark"],captive:["inspect","release","recruit"],
    boss:["lead"],mob:["host","fight","lock","junk","merge","scrap"],
    item:["host","equip","lock","junk","merge","scrap"],glyph:["attach","lock","scrap"]
  };
  const lanes={mob:"fight",item:"equip",boss:"lead"};
  const timing={arm:195,menu:500,scrub:190,aim:155,reveal:520,settle:240,slop:7,cardSlop:6,runeSlop:6,pull:16,cycle:38,floorSwipe:28,pinch:32};
  const tables={
    // 理牌时手里的功能牌也可以收回。工坊不把预设或工具当成耗材。
    // 中途停过别的堆，最终仍放到手牌空位时，恢复抽牌来源。
    resumePile:[["formation","skip"],["!fromRow","skip"],["!revealed","reopen"],["placed","reopen"],["*","skip"]],
    railTap:[["!active","pass"],["sort manual","split"],["pile","spread"],["sort pinned","pick"],
      ["work","switch"],["ref","leave"],["receipt","pass"],["*","pick"]],
    encounter:[["live marked","unmark"],["live !open","inspect"],["live !allowed","closed"],["live full","full"],
      ["live","mark"],["!priced","release"],["!unlocked","locked"],["!enough","poor"],["duplicate leader","soul"],["leader","boss"],["*","mob"]],
    source:[["folio","folio"],["pull","socket"],["field","field"],["path","hand"],["*","inventory"]],
    background:[["cancelled","pass"],["detail","dismiss"],["loot","collect"],["pile","back"],["*","pass"]],
    // 点宝箱：翻到一半先落定，有箱就开，没箱看上一批。
    packTap:[["all packs","all"],["revealing packs","next"],["revealing","settle"],["auto !shown","review"],["shown packs","next"],["packs","open"],["shown","collect"],["loot","review"],["*","empty"]],
    // 对比时有没有“换上”：基准在场、候选不在场、同类，换进来的总是候选，和写出来的差别同一个方向。
    exchange:[["pair kind placed stored","deploy"],["*","none"]],
    // 工具牌拿起来又放下、没落到能放的地方：手抖了一下算点；宝箱放回原处或拖进仓库都算开。
    letGo:[["self near","tap"],["chest self","tap"],["chest shelf","tap"],["*","pass"]],
    anchor:[["pair body !grab","anchor"],["*","pass"]],
    unselect:[["background single","subtract"],["background batch","empty"],["*","pass"]],
    hold:[["folio","none"],["!touch","none"],["rim !rows","scrub"],["!full !rail","arm"],["*","none"]],
    context:[["folio","none"],["touch !batch !extract !temporary !rim","menu"],["touch pull","menu"],["*","none"]],
    material:[["!supported","blocked"],["locked","blocked"],["protected","blocked"],["!stored","blocked"],["*","eligible"]],
    hover:[["gauge","status"],["rim","socket"],["row","preview"],["temporary","ignore"],["pile","warm"],["*","preview"]],
    // 拖着牌停在别的牌堆上，停够 timing.reveal 那一堆才摊开。所有牌都一样。
    dwell:[["!pile","none"],["own","none"],["rested","reveal"],["*","wait"]],
    // 点战场上的牌：手指点在状态图标上看状态，鼠标悬停就看得到，点下去照旧打开详情。
    fieldTap:[["gauge touch","status"],["*","open"]],
    // 新牌怎样算看过：打开详情，在摊开的牌堆里摆出来过，或者已经上场。
    unread:[["detail","see"],["spread","see"],["placed","see"],["*","keep"]],
    floorSwipe:[["short","ignore"],["vertical","floor"],["*","stage"]],
    layoutGesture:[["held","ignore"],["small","pending"],["apart","grid"],["*","stacks"]],
    workTap:[["reference","pass"],["field","pass"],["single fits","deploy"],["working","process"],["*","pass"]],
    gesture:[
      ["folio touch strip horizontal","strip"],["folio","lift"],
      ["armed","lift"],["rim !pull !full","rim"],["rail !pull","rail"],
      ["title !pull","lift"],["full !pull !horizontal bottom pages !back","fold"],["full !pull horizontal body !back","cycle"],
      ["pull","lift"],["full","lift"],["field","lift"],["temporary","lift"],
      ["row touch horizontal !pile track","track"],["row touch pannable","row"],
      ["touch !indexed !horizontal verticalScroll","shelf"],["touch indexed horizontal horizontalScroll","dock"],
      ["*","lift"]
    ],
    pairTap:[["!pages","anchor"],["expanded title","collapse"],["expanded bottom","collapse"],
      ["expanded","read"],["portrait !base","anchor"],["*","expand"]],
    detail:[["full back","flip"],["full corner","flip"],["full bottom !grab expanded","collapse"],
      ["full bottom !grab","expand"],["*","normal"]],
    runeDrop:[["invalid","cancel"],["pull release","remove"],["pull occupied","swap"],["pull","move"],["occupied","replace"],["*","insert"]],
    runeGesture:[["touch horizontal","scroll"],["*","lift"]],
    socketTap:[["!hit !glyph","normal"],["hit !open","blocked"],["same","clear"],["complement","attach"],["*","select"]],
    leafSocket:[["compatible","insert"],["*","blocked"]],
    // 拔出的符文：松在仓库、手牌任何地方，或战场的空白处，都回仓库。
    release:[["store","release"],["field !card","release"],["*","pass"]],
    socket:[["!attach","pass"],["pile","blocked"],["!open","blocked"],["same","blocked"],["*","socket"]],
    formation:[["slot fits","deploy"],["slot","blocked"],["!field","pass"],["bag","withdraw"],
      ["!shelf","pass"],["same","withdraw"],["peer compatible","swap"],["peer","blocked"],["*","withdraw"]],
    // 手牌抬不抬：碰到、正在多选、手牌里的堆或菜单开着、键盘停在上面才抬；一张都没有就收起，拖着牌时露出来接。
    dock:[["picking","raise"],["empty carrying","lower"],["empty","hide"],["near","raise"],["opened","raise"],["menu","raise"],["focus","raise"],["*","lower"]],
    // 牌用整张还是名签：手牌压低时用名签，拿起来就是整张。变的过程是连续的数，不进状态机。
    form:[["lifted","full"],["hand low","tab"],["*","full"]],
    // 新目标什么时候问：手上没有别的事、没开着别的窗才问；关掉不算选，再点“升阶”时问。
    offer:[["!waiting","none"],["busy","wait"],["asked !again","none"],["*","ask"]],
    // 停出来的那一堆：松在一张上就和它成堆，松在空隙就和整堆成堆；手牌里的堆插进松手的位置。
    collection:[["rim","blocked"],["chest !dock","pass"],["member nested","inside"],["member !batch !path !same","compose"],
      ["gap nested","inside"],["gap !batch !path","compose"],["other !batch !path !same","compose"],["!dock","pass"],
      ["center selected","blocked"],["center single","pair"],["center pile","inside"],["*","place"]],
    work:[["peer other","reorder"],["peer","blocked"],["parent back","extractPlan"],
      ["excluded","pass"],["plan usable","appendPlan"],["plan","blocked"],["ref create live","snapshot"],
      ["create usable","allocate"],["ref battle !create saved","applyPlan"],["ref battle !create floor","visit"],
      ["ref battle !create","blocked"],["ref path shelf","pass"],
      ["ref target","blocked"],["!target","pass"],
      ["operation","check"],["*","blocked"]],
    favorites:[["batch","blocked"],["!inside !origin","pass"],["!inside rim","blocked"],["!inside","unfavorite"],
      ["duplicate","blocked"],["*","favorite"]],
    selection:[["available !batch !extract eligible !selected","collect"],["*","pass"]],
    shelf:[["manual entity !duplicate","bookmark"],["*","blocked"]],
    return:[["!path","pass"],["!title !shelf","pass"],["rim","blocked"],["*","remove"]]
  };
  // Unlisted actions are refused on both pointer and command paths.
  const accepts={
    leafSocket:["insert"],unselect:["subtract","empty"],socket:["socket","release"],formation:["deploy","withdraw","swap"],collection:["compose","pair","inside","place"],
    work:["appendPlan","extractPlan","reorder","visit","applyPlan","snapshot","consume","allocate"],
    shelf:["bookmark"],return:["remove"],favorites:["favorite","unfavorite"],selection:["collect"]
  };
  const targetStates={direct:"ready",review:"confirm"};
  const deferred=["applyPlan","snapshot","consume","allocate"];
  const back=["drag","socket","face","fold","detail","loot","spread","shelfTools","rail","seat","work","plans","selection","battle","favorites","branch","collection"];
  const tap=[
    ["socket","normal"],["temporary","open"],["member","open"],["outside","normal"],
    ["shortcut","toggle"],["idle","normal"],["corner","toggle"],["pile","open"],["otherwise","toggle"]
  ];
  const drop=[
    ["rejected","resume"],["review","ask"],["processed","complete"],["single","remove"],["otherwise","clear"]
  ];
  // 状态和画面一一对应。每个状态写明此刻看得到什么；转换是原子的：状态变了，画面在同一帧里跟着变。
  // views.js 在每次转换后的下一帧核对，对不上当场报错。没列的机器不直接管画面。
  const views={
    shelfTools:{closed:"!toolsPanel",open:"toolsPanel"},
    rail:{idle:"!railPanel !sorting !receipt",sort:"railPanel sorting storePage",merge:"railPanel !sorting storePage",scrap:"railPanel !sorting storePage",result:"railPanel receipt storePage"},
    browse:{idle:"!detail",peek:"!detail",single:"detail !pair",pair:"detail pair"},
    pile:{closed:"!row",warm:"!row",open:"row",borrowed:"row",projected:"row"},
    loot:{idle:"!tray !held",revealing:"tray",shown:"tray",stowing:"!tray !held"},
    dock:{raised:"handRaised",low:"handLow",away:"handAway"},
    leaf:{hidden:"!leaf",shown:"leaf"},
    unread:{none:"!freshMark",some:"freshLeft"},
    page:{store:"storePage",plans:"plansPage",city:"cityPage"},
    trade:{confirm:"asking"},
    carry:{idle:"!lifted",plain:"lifted",open:"lifted",projected:"lifted",borrowed:"lifted"}
  };
  // 过场状态：只在一次提交里经过，不会停到下一帧。
  const fleeting={trade:["writing","failed","result"],input:["ending"],layout:["measuring"]};
  const transactions={
    compareProjection:[["browse","compare"],["pile","project"]],
    inspectProjection:[["browse","pin"],["pile","project"]],
    inspectPile:[["browse","pin"],["pile","borrow"]],
    leaveInspection:[["browse","clear"],["pile","release"]],
    liftSelection:[["input","lift"],["selection","lift"]],
    askReview:[["trade","ask"],["selection","ask"]],
    cancelReview:[["trade","cancel"],["trade","ack"],["selection","resume"]]
  };
  function transact(registry,bindings,id){
    return registry.dispatch(...transactions[id].map(([key,event])=>[bindings[key],event]));
  }
  // Opening/closing a view and acquiring/releasing its candidates are one
  // registry commit. Cutting a pair down to one never releases the row.
  function inspect(registry,bindings,event){
    const {browse,pile}=bindings;
    if(event==="compareRow")return transact(registry,bindings,"compareProjection");
    if(event==="project")return transact(registry,bindings,"inspectProjection");
    if(event==="pin"&&pile.state==="open")return transact(registry,bindings,"inspectPile");
    if(event==="remove")event=browse.state==="pair"?"drop":"clear";
    if(event==="clear"&&["projected","borrowed"].includes(pile.state))
      return transact(registry,bindings,"leaveInspection");
    return browse.send(event);
  }
  function take(registry,m,multiple){
    const source=["open","projected","borrowed"].includes(m.pile.state)?m.pile.state:"take";
    const steps=[[m.input,"lift"],[m.carry,source]];
    if(multiple)steps.push([m.selection,"lift"]);
    if(m.choice.state==="selected")steps.push([m.choice,"park"]);
    return registry.dispatch(...steps);
  }
  function settleCarry(registry,m,committed,canRestore,canSelect){
    const source=m.carry.state;
    const steps=[[m.carry,committed?"commit":"cancel"]];
    if(m.choice.state==="parked")steps.push([m.choice,!committed&&canSelect?"restore":"clear"]);
    const restore=!committed&&canRestore&&source!=="plain"&&source!=="idle"&&m.pile.state==="closed";
    if(restore){
      steps.push([m.pile,source==="projected"?"project":"open"]);
      if(source==="borrowed")steps.push([m.pile,"borrow"]);
    }
    if(!registry.dispatch(...steps))return null;
    // 从摊开的牌堆里抽走一张并落位，那一堆回到抽之前的 open。
    return {restore,reopen:committed&&source==="open",selected:m.choice.state==="selected"};
  }
  const reviewTargets=["allocate","consume"];
  function decide(rules,facts){
    return rules.find(([key])=>key==="otherwise"||facts[key])[1];
  }
  function registerBack(layers){
    for(const id of back)if(!layers[id])throw Error("Missing back handler "+id);
    return ()=>{
      const id=back.find(key=>layers[key][0]());
      if(id)layers[id][1]();
      return id;
    };
  }
  return {views,fleeting,take,settleCarry,inspect,targetStates,routes,extensions,capabilities,lanes,timing,tables,accepts,deferred,machines,back,tap,drop,reviewTargets,registerBack,transactions,transact,
    onTap:facts=>decide(tap,facts),
    onDrop:(type,single,processed)=>decide(drop,{processed,rejected:!type,review:reviewTargets.includes(type),single})};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=interactionGraph;
