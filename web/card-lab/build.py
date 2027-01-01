"""独立单文件，无旧版脚本、样式或存档。运行 python3 web/card-lab/build.py。"""
from pathlib import Path
import json,sys,base64,re
here=Path(__file__).resolve().parent
web=here.parent
sys.path.insert(0,str(web))
import stoneart

def data(name,mime):
    return 'data:'+mime+';base64,'+base64.b64encode((web/name).read_bytes()).decode()

tiles=json.loads((web/'portraits.json').read_text())
assets=dict(at=tiles['tiles']['snow_wolf.base']['at'],cols=tiles['cols'],size=tiles['size'],
            portrait=data('portraits.png','image/png'))
assets['treasury']=data('treasury.png','image/png')
assets['brazierAt']=json.loads((web/'company48/layout.json').read_text())['items'].index('brazier')
# 符文卡的图：十五个符文各一张，光晕用图标自己的颜色。
for key,sign in stoneart.RUNE_SIGNS.items():
    assets[key]=stoneart.rune_sign(*sign)[5:-2]
assets['runeGlow']={key:'#'+sign[0] for key,sign in stoneart.RUNE_SIGNS.items()}
# 只投影这些样例的基础形态，随机词条与战斗局面独立。
sample=json.loads((here/'sample.json').read_text())
content=json.loads((web.parent/'content/tower.json').read_text())
wolf=next(m for m in content['mobs'] if m['id']=='snow_wolf')
pot=next(i for i in content['items'] if i['id']=='brazier')
for card in sample:
    if card['id']=='fox':
        fox=next(m for m in content['mobs'] if m['id']=='fox')
        say,=fox['say']
        op,=say['do']
        if (say['at'],say['who'],say['if'],op['tag'])!=('attack','it','burn','burn'):
            raise ValueError('火狐固有能力已变，请核对样机')
        card['at']=tiles['tiles']['fox.base']['at']
        card['base']=[['onAttack'],['burning'],['burnStack',op['n']]]
    if card['id']=='wolf':
        say,=wolf['say']
        op,=say['do']
        if (say['at'],say['self'],say['who'],op['tag'])!=('attack',True,'it','ice'):
            raise ValueError('雪狼固有能力已变，请核对样机')
        card['base']=[['onAttack'],['attacked'],['iceStack',op['n']]]
    if card['id']=='brazier':
        op,=pot['fx']
        if op['hit']!='fire':
            raise ValueError('火盆固有能力已变，请核对样机')
        cd=pot.get('cd',content['balance']['item_cd_s'])
        card['base']=[['every',cd],['floorAll'],['fireHit']]
# 两个入口从同一份组件清单组装，组件不读取游戏局面。
def bundle(*pages):
    def join(*files):
        return '\n'.join((here/f).read_text() for f in files)
    # 物理实现只在组件闭包中可见，页面只能取得公开接口。
    kit="const {CardKit,createCardSession,createCardStack,createSpread,createCardArt}=(()=>{\n"+join('../ui/card-physics.js','../ui/card-layout.js','../ui/card-deck.js','../ui/card-presentation.js','../ui/card-rewards.js','../ui/card-kit.js','../ui/card-spread-layout.js','../ui/card-stack.js','../ui/card-session.js')
    if "--godot" in sys.argv:
        kit=join("../ui/godot-paper.js","../ui/godot-tracks.js","../ui/godot-timeline.js")+"\n"+kit
    art=join(*('../ui/card-kit/'+f+'.js' for f in ('marks','plate','stat-icons','face','leaves','detail','sockets')))
    # 命令编号只在 Godot 定义。显式值或重复枚举必须先核对协议。
    schema=(web.parent/'godot/card/plate.gd').read_text()
    tables={}
    for name, fields in re.findall(r'enum (\w+)\s*\{([^}]+)\}',schema):
        names=[v.strip() for v in fields.split(',')]
        if len(set(names))!=len(names) or not all(v.isidentifier() for v in names):
            raise ValueError(f'牌面指令表 {name} 无效')
        tables[name]={v:i for i,v in enumerate(names)}
    if set(tables)!={'Mode','Op','TextSlot','Paint'} or art.count('__PLATE_IDS__')!=1:
        raise ValueError('请检查 Godot 牌面指令接口')
    art=art.replace('__PLATE_IDS__',json.dumps(tables))

    return kit+'\nfunction createCardArt({txt,assets,images,reduced}){\nconst clamp=(x,a,b)=>Math.min(b,Math.max(a,x));\n'+art+'\nreturn {W,H,numberText,painter,tabFace,tabRatio:tabHeight/144,statusTop,statusCell,unlockOrder,makeStack,advanceStack,leafRestY,leafWidth,leafHeight,spacing,rimX,markGap,groupGap,createSocketInteraction,rimIndex,renderSocketPeek,fineSlot,cardDetail};}\nreturn Object.freeze({CardKit,createCardSession,createCardStack,createSpread,createCardArt});})();\n'+join('templates.js',*pages)
scripts=bundle('model.js','rims.js','lanes.js','glyphs.js','piles.js','table.js')
out=web.parent/'dist/card-lab.html'
out.parent.mkdir(exist_ok=True)
txt=json.loads((web.parent/'locales/zh.json').read_text())['cardLab']
balance=content['balance']
assets['groups']=balance['line_n']
assets['opened']=balance['line_open']
locale=json.loads((web.parent/'locales/zh.json').read_text())
txt['ranks']=locale['rar']
txt['runeAncient']=locale['ui']['rune_ancient']
txt['traits']=[locale['ui'][f'trait_name_{i}'] for i in range(3)]
txt['affixes']={a['id']:a for a in content['affixes'] if a['id'] in ('ice','burn')}
txt['tierStep']=balance['tier_step']
html=(here/'index.html').read_text().replace('</style>',(web/'ui/card-motion.css').read_text()+'</style>',1)
for key in ('title','out','cancel'):
    html=html.replace('@'+key,txt[key])
embedded='--table' in sys.argv
if not embedded:
    out.write_text(html.replace('/*txt*/',json.dumps(txt)).replace('/*sample*/',json.dumps(sample))
      .replace('@fontdata',data('fonts/fp12.woff2','font/woff2'))
      .replace('/*assets*/',json.dumps(assets)).replace('/*scripts*/',scripts))
    print(out)

if '--warehouse' in sys.argv or embedded:
    import subprocess
    root=web.parent
    # Pin the standalone engine module like the Cargo dependency. Use an
    # explicit checkout only when testing a new engine revision.
    import os
    module=web/'vendor/engine-machine.rs'
    if os.environ.get('TOWER_ENGINE_DIR'):
        module=Path(os.environ['TOWER_ENGINE_DIR']).resolve()/'src/kernel/machine.rs'
    bridge=out.parent/'interaction.wasm'
    source='#[path='+json.dumps(str(module))+'] mod machine;'
    subprocess.run(['rustc','--edition=2021','--crate-type=cdylib','--crate-name=interaction',
                    '--target=wasm32-unknown-unknown','-Copt-level=s','-Cstrip=symbols',
                    '-o',bridge,'-'],input=(here/'machine.rs').read_text()+source,text=True,check=True)
    runtime="const graphBinary='"+base64.b64encode(bridge.read_bytes()).decode()+"';"
    if not embedded:
        subprocess.run(['cargo','build','--target','wasm32-unknown-unknown',
                        '--profile','fast','--features','card-lab'],cwd=root/'core',check=True)
        wasm=(root/'core/target/wasm32-unknown-unknown/fast/tower.wasm').read_bytes()
    assets['spikesAt']=json.loads((web/'company48/layout.json').read_text())['items'].index('spikes')
    assets['bossArt']={b['id']:tiles['tiles'][b['art']+'.base']['at'] for b in content['bosses'] if b['art']+'.base' in tiles['tiles']}
    txt['domains']=locale['boss_domain']
    assets['mobArt']={m['id']:tiles['tiles'][m['art']+'.base']['at'] for m in content['mobs'] if m.get('art','')+'.base' in tiles['tiles']}
    assets['itemArt']=json.loads((web/'company48/layout.json').read_text())['items']
    assets['skeletonAt']=tiles['tiles']['skeleton.base']['at']
    assets['scenes']=json.loads((web/'scenes.json').read_text())
    missing=[k for r in content['regions'] for k in ['map:'+r['id']]+['camp:'+c['id'] for c in r.get('camps',[])] if k not in assets['scenes']['tiles']]
    if missing:
        raise SystemExit('美术包缺地区牌、营地牌的图：'+'、'.join(missing)+'（在 art-tools 的 barista/ 补，见 docs/art.md）')
    assets['sceneSheet']=data('scenes.png','image/png')
    assets['party']=data('party48.png','image/png')
    assets['faces']=data('faces48.png','image/png')
    assets['court']=data('wardrobe48.png','image/png')
    assets['roster']=json.loads((web/'company48/people.json').read_text())
    txt.update(kinds=locale['kind'],people=locale['adv_names'],persona=locale['persona'])
    txt['labels']=locale['warehouseLab']
    txt['names']={**locale['boss'],**locale['item'],**locale['mob'],**locale['affix_name'],**locale['rare_def']}
    # 符文名 = 时机类·效果类；核心给的编号是“时机类-效果类”。
    txt['names'].update({f'{w}-{e}':f'{a}·{b}' for w,a in locale['wc'].items() for e,b in locale['ec'].items()})
    txt.update(aim=locale['aim_brief'],aimFull=locale['aim'],whenEv=locale['when_ev'],cond=locale['cond'])
    txt.update(areas=locale['region'],reaction=locale['reaction'],skills=locale['skill'])
    txt['brief']=locale['brief']
    txt['line']=locale['line']
    txt['say']=locale['say']
    txt['fx']=locale['fx']
    txt['lineText']=locale['line']
    txt['events']=locale['ev']
    txt['elements']=locale['tag']
    txt['courtLoc']={k:locale[k] for k in ('ladder','camp','form','rec','boss','mob','rune','reaction','cond')}
    styles={p.stem:p.read_text() for p in (here/'court').glob('*.css')}
    styles['shared']+=(web/'ui/card-court-motion.css').read_text()
    txt['statusNote']={k[3:]:v for k,v in locale['kw_desc'].items() if k.startswith('st_')}
    scripts=(web/'party48.js').read_text()+'\n'+('' if embedded else (web/'core.js').read_text())+'\n'+runtime+(here/'registry.js').read_text()+(web/'ui/interaction-policy.js').read_text()+(here/'interaction-graph.js').read_text()+(here/'machines.js').read_text()+'\nconst courtStyles='+json.dumps(styles)+';\n'+bundle('../ui/card-focus.js','../ui/card-browse.js','../ui/card-viewport.js','library.js','catalog.js','recovery.js','campaign.js','systems.js','court/folio.js','court/talents.js','court/route.js','court/bounty.js','court/ledger.js','court/roster.js','court/spec.js','court/stage.js','court/overview.js','court/host.js','city-models.js','deck-models.js','folding-deck.js','encounter.js','battle.js','rune-vfx.js','terms.js','warehouse.js','flow.js','hand.js','socket-host.js','formation.js','favorites.js','workshop.js','references.js','../ui/card-selection.js','multi.js','plans.js','actions.js','hand-rest.js','loot.js','status.js','unread.js','offer.js','rail.js','views.js')
    head=html.split('</style>')[0]
    body=(here/'warehouse.html').read_text()
    code='const host=parent.cardHost,DATA=host.game.DATA;assets.rail=host.rail;' if embedded else 'const host=null;const DATA='+json.dumps(content)+';const binary="'+base64.b64encode(wasm).decode()+'";'
    page=((head+(here/'warehouse.css').read_text()+(here/'catalog.css').read_text()+(here/'actions.css').read_text()+(here/'menu.css').read_text()+(here/'folding-deck.css').read_text()+(here/'rail.css').read_text().replace('HALL_IMAGE',data('hall.png','image/png'))+'</style>'+body)
        .replace('@title',txt['labels']['title']).replace('@fontdata',data('fonts/fp12.woff2','font/woff2'))
        .replace('/*txt*/',json.dumps(txt))
        .replace('/*sample*/',json.dumps(sample)).replace('/*assets*/',json.dumps(assets))
        .replace('/*scripts*/',code+scripts))
    if embedded and ("--pixi" in sys.argv or "--godot" in sys.argv):
        surface=(web/"ui/card-surface.js").read_text()
        if "--godot" in sys.argv:
            addon=surface+(web/"godot-cards.js").read_text()
        else:
            pkg=web/"pixi/node_modules/pixi.js"
            if not pkg.is_dir():
                raise SystemExit("请先运行 npm ci --prefix web/pixi --ignore-scripts")
            lib=(pkg/"dist/pixi.min.js").read_text().split("//# sourceMappingURL=")[0]
            lib=lib.replace("</script",r"<\/script")
            addon="/*! "+(pkg/"LICENSE").read_text()+" */\n"+lib+"\n;"+surface+(web/"pixi/cards.js").read_text()
        page=page.replace("<script>const txt=", "<script>"+addon+"</script>\n<script>const txt=",1)
    if embedded:
        sys.stdout.write(page)
    else:
        (out.parent/'warehouse.html').write_text(page)
