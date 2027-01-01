"""Record the whole table, compare against Pixi, then time four independent builds."""
from collections import Counter
from candidate_motion import audit as audit_candidates
import argparse
import csv
import gzip
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from zipfile import ZipFile, ZIP_DEFLATED

ROOT=Path(__file__).resolve().parents[1]
BASE=('hand','pile','field','store','court','pair','bounty','loot')
FRAMES=dict(hand=91,pile=130,field=120,store=144,court=323,pair=220,bounty=181,loot=144,runes=412,exchange=236)
TRACKS={'field':{'mob:4366':120,'mob:3257':120},'runes':{'glyph:163':84},
        'exchange':{'glyph:163':84,'glyph:580':19}}
EXTRA=('source','socketRefine','ownership','singleFold','pairTap','runeInterrupt','pilecarry','organize','insert','restack','handpile','edgepan','repeat','prison',
       'actions','workshop','refine','search','guests','guestpan','bountyQueue','bountyWin','reportBook','reportData','talentBook','longhand','roster')
ENV={k:v for k,v in os.environ.items() if k not in {
    'ONLY','BUILD','PROFILE','PROFILE_CPU','FRAME_BASE','FRAME_TWIN','TABLE_URL','PROBE','SHOTS','ORIGINAL',
    'TABLE_DPR','COMBAT_FRAMES','COMBAT_HAND','MATCH_LAYOUT','COMBAT_DPR','DENSE','PLATE_BEFORE','SCENES','ROUNDS','NATIVE_ONLY','NATIVE_TRACE','REFERENCE_TABLE','SLOW','STABLE_RASTER','TABLE_HTML'}}


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def run(*command,**env):
    subprocess.run(command,cwd=ROOT,env={**ENV,**{k:str(v) for k,v in env.items()}},check=True)


def record(out,pixi,previous):
    sources={'before.html':pixi,'previous.html':previous,'embedded.html':ROOT/'dist/embedded.html',
             'index.html':ROOT/'dist/index.html','late.save':ROOT/'web/preview/late.save'}
    hashes={k:digest(v) for k,v in sources.items()}
    if hashes['index.html']!=digest(ROOT/'dist/native.html'):
        raise ValueError('默认入口和原生构建不同，请先跑无参数构建')
    if len(set(hashes.values()))!=len(hashes):
        raise ValueError('构建重复，无法进行四版对照')
    out.mkdir(parents=True,exist_ok=False)
    for k,v in sources.items():
        shutil.copyfile(v,out/k)
    (out/'inputs.json').write_text(json.dumps(hashes,indent=2))
    for test in ['card','layout']:
        run('godot','--headless','--path','godot','-s',f'../playtest/native-{test}.gd')
    run('node','--test','playtest/state-registry.test.js','playtest/late-save.test.js','playtest/battle-view.test.js')
    run('node','playtest/native-release.js')
    run('node','playtest/native-refresh.js',OUT=out,NATIVE=out/'index.html',COMBAT_FRAMES=1)
    run('node','playtest/native-touch.js',OUT=out/'touch',NATIVE=out/'index.html')
    run('node','playtest/native-table.js',OUT=out/'extra',SCENES=','.join(EXTRA),NATIVE=out/'index.html')
    run('node','playtest/renderer-matrix.js',*BASE,ONLY='pixi',BUILD=out/'before.html',SHOTS=out/'base')
    for scene,options in [('runes',[]),('exchange',['--exchange'])]:
        run('node','playtest/pixi-review.js','--godot','--record',*options,
            ONLY='before',BEFORE=out/'before.html',SHOTS=out/scene)
    run('node','playtest/native-table.js','--record',OUT=out/'record',NATIVE=out/'index.html')
    compare=out/'comparison'
    run(sys.executable,'playtest/native-delta.py',out,out/'record',compare,'--video')
    run(sys.executable,'playtest/single_motion.py',out,out/'record',compare/'single-motion.csv')
    run(sys.executable,'playtest/bounty_motion.py',out/'base/bounty/pixi/frames.json',
        out/'record/bounty/frames.json',compare/'bounty-motion.csv','--limit','.25')
    run(sys.executable,'playtest/report_motion.py',out/'base/court/pixi/frames.json',
        out/'record/court/frames.json',compare/'report-motion.csv')
    run(sys.executable,'playtest/report_motion.py',out/'base/court/pixi/frames.json',
        out/'record/court/frames.json',compare/'talent-motion.csv','--card','capture')
    run(sys.executable,'playtest/native-review.py',compare,out/'review.html')
    run('node','--test','playtest/native-review.test.js',REVIEW=out/'review.html')
    run('node','playtest/native-perf.js',PIXI=out/'before.html',NATIVE=out/'index.html',
        EMBEDDED=out/'embedded.html',PREVIOUS_NATIVE=out/'previous.html',OUTPUT=compare/'performance.json')
    run('node','playtest/native-perf.js',NATIVE=out/'index.html',NATIVE_ONLY=1,NATIVE_TRACE=1,OUTPUT=compare/'timing.json')
    if any(digest(v)!=hashes[k] for k,v in sources.items()):
        raise ValueError('运行期间存档或构建变化')


def audit(out,strict):
    if (out/'inputs.json').exists():
        for name,expected in json.loads((out/'inputs.json').read_text()).items():
            if digest(out/name)!=expected:
                raise ValueError(f'{name} 与录制时不同')
    compare=out/'comparison'
    report=json.loads((compare/'summary.json').read_text())
    if {k:r['frames'] for k,r in report.items()}!=FRAMES:
        raise ValueError('逐帧矩阵与后期存档基线不符')
    for folder,scenes in [('record',report),('extra',EXTRA)]:
        result=json.loads((out/folder/'results.json').read_text())
        if result['errors'] or result['failures'] or any(result['counts'].get(k)
                for k in ('readPixels','drawImage','putImageData','getImageData','fillText','stage')):
            raise ValueError(f'{folder} 操作或画布检查失败')
        for scene in scenes:
            path=out/folder/scene/'frames.json'
            frames=json.loads(path.read_text())
            if not frames or (folder=='record' and len(frames)!=FRAMES[scene]):
                raise ValueError(f'{scene} 录制不完整')
            if folder=='record':
                with gzip.open(compare/(scene+'-frames.json.gz'),'rt',encoding='utf-8') as f:
                    if json.load(f)!=frames:
                        raise ValueError(f'{scene} 复核页状态与录制不同')
                with (compare/(scene+'-meters.csv')).open(encoding='utf-8-sig') as f:
                    issues=list(csv.reader(f))[1:]
                totals=Counter(row[3] for row in issues)
                expected={label:report[scene]['meters_'+key] for key,label in
                          [('changed','读条差异'),('missing','整桌缺值'),('unavailable','原版缺值')]}
                if totals!=Counter(expected) or any(
                        not 0<=int(row[0])<len(frames) or frames[int(row[0])]['label']!=row[1]
                        for row in issues):
                    raise ValueError(f'{scene} 读条明细与汇总或动作不符')
    for scene,expected in TRACKS.items():
        with (compare/(scene+'-motion.csv')).open(encoding='utf-8-sig') as f:
            rows=list(csv.reader(f))[1:]
        if Counter(row[2] for row in rows)!=expected or any(not 0<=int(row[0])<FRAMES[scene] for row in rows):
            raise ValueError(f'{scene} 轨迹样本缺失')
        if any(not 0 <= float(row[7]) <= .25 for row in rows):
            raise ValueError(f'{scene} 中心误差超过 0.25 像素')
        if scene in ('runes','exchange'):
            from rune_motion import audit_roles
            audit_roles(scene,rows)
    text=subprocess.check_output([sys.executable,'playtest/native-summary.py',compare],cwd=ROOT,text=True)
    court=json.loads((out/'record/court/frames.json').read_text())
    text+='\n### 城务提牌与归位\n\n'
    for name,key,title,count in [('talent','capture','降服',63),('report','gold0','赏金',100)]:
        with (compare/(name+'-motion.csv')).open(encoding='utf-8-sig') as f:
            rows=list(csv.reader(f))[1:]
        samples=[int(r[0]) for r in rows]
        if len(samples)!=count or samples!=sorted(set(samples)):
            raise ValueError(f'{title} 运动样本缺失或重复')
        for i,row in zip(samples,rows):
            if not 0<=i<len(court) or row[1]!=court[i]['label'] or row[2]!=key:
                raise ValueError(f'{title} 轨迹动作不符 {i}')
            face=court[i]['folio']
            delta=max(abs(float(x)-y) for x,y in zip(row[3:7],face['bounds'],strict=True))
            if face['card']!='city:'+key or not delta<=.25 or not abs(delta-float(row[11]))<.00001:
                raise ValueError(f'{title} 轨迹超限或与记录不符 {i}')
            if key=='capture' and abs(face['blend']-min(1,max(0,(float(row[5])-80)/200.8)))>.001:
                raise ValueError(f'{title} 混合权重不符 {i}')
        peak=max(float(row[11]) for row in rows)
        text+=f'{title}核对 {count} 帧，外框四项最大差 {peak:.5f} 像素。\n\n'
    tracks=audit_candidates(compare)
    text+='\n### 来源小牌与详情牌中心轨迹\n\n'
    for key,label in [('candidate','来源小牌'),('pair','双牌详情')]:
        samples,peak=tracks[key]
        text+=f'{label}核对 {samples} 个位置，最大中心距离 {peak:.4f} 像素。\n\n'
    samples,peak=tracks['rail']
    text+=f"普通候选核对 {samples} 个位置，最大中心距离 {peak:.4f} 像素，旋转后外框宽高最大差 {tracks['extent'][1]:.4f} 像素。\n\n"
    if (compare/'timing.json').exists():
        timing=subprocess.check_output(['node','playtest/native-trace.js',compare/'timing.json'],cwd=ROOT,text=True)
        text+='\n### 独立采样的平均同步调用耗时（毫秒）\n\n'
        text+='本表记录相邻浏览器动画回调内各类同步调用，不代表异步 GPU 时间。各分组可能重叠。\n\n'+timing
    if (compare/'bridge.json').exists():
        split=subprocess.check_output(['node','playtest/native-trace.js',compare/'bridge.json'],cwd=ROOT,text=True)
        text+='\n以下为追加的两轮独立采样，解码前包含请求准备、Wasm 执行和返回数据准备。\n\n'
        text+=split[split.index('### 浏览器端规则步分项'):]
    combat=out/'combat.csv'
    if combat.exists():
        with combat.open() as stream:
            rows=list(csv.DictReader(stream))
        if [int(r['frame']) for r in rows]!=list(range(100)):
            raise ValueError('战斗间帧记录不完整')
        if any(int(r[key])<0 for r in rows for key in ('reference','current')):
            raise ValueError('绘制次数不能为负')
        if any(r['equal']!='1' for r in rows):
            raise ValueError('强制重排和正常刷新画面不同')
        text+='\n### 实战逐帧重排对照\n\n20 个战斗步与随后各 4 个间帧，同版强制重排与正常刷新共 100 帧状态和画面一致。\n'
    refresh=out/'refresh.csv'
    if refresh.exists():
        with refresh.open() as stream:
            requests=list(csv.DictReader(stream))
        if [int(r['frame']) for r in requests]!=list(range(100)):
            raise ValueError('缺少缓存请求记录')
        if any(int(r['combatStep'])!=int(i%5==0) for i,r in enumerate(requests)):
            raise ValueError('缓存请求和战斗步不同步')
        if any(r['currentStock']!='0' for r in requests[40:]):
            raise ValueError('战场提牌、取消和归位不应刷新静止仓库')
        text+='\n战场提牌至归位结束共 60 帧，仓库刷新 0 次。\n'
        if 'currentReuse' in requests[0]:
            if any(r['referenceReuse']!='0' for r in requests):
                raise ValueError('强制重排误用仓库布局')
            if any(r['currentReuse']!=r['currentLayout'] for r in requests[40:]):
                raise ValueError('本段静止仓库应在每次整桌布局时复用且只在这些帧计数')
            count=sum(int(r['currentReuse']) for r in requests[40:])
            if not count:
                raise ValueError('未覆盖战位操作中的仓库布局复用')
            text+=f'\n其中整桌布局 {count} 次，均复用静止仓库的命中区和分组。强制重排路径复用 0 次。\n'

    (out/'summary.md').write_text(text)
    print(text)
    if any(row['fields_equal']!=row['frames'] or row['meters_changed'] or row['meters_missing']
           for row in report.values()):
        raise SystemExit('状态或读条检查失败')
    if strict and any(row['identical']!=row['frames'] or row['meters_unavailable'] for row in report.values()):
        raise SystemExit('严格验收失败，检查原始 RGB 差异和原版缺值')


def bundle(out,target):
    """No save or source sprites. Videos are already embedded in review.html."""
    files=[out/name for name in ['index.html','summary.md','review.html','extra/results.json','record/results.json']]
    for name in ['combat.csv','refresh.csv']:
        if (out/name).exists():files.append(out/name)
    for pattern in ['*.csv','*.json','*.json.gz']:
        files.extend(sorted((out/'comparison').glob(pattern)))
    files.extend(out/'extra'/scene/'frames.json' for scene in EXTRA)
    hashes={str(p.relative_to(out)):digest(p) for p in files}
    with ZipFile(target,'x',compression=ZIP_DEFLATED,compresslevel=5) as archive:
        for p in files:
            archive.write(p,str(p.relative_to(out)))
        archive.writestr('sha256.json',json.dumps(hashes,indent=2))
    with ZipFile(target) as archive:
        for name,h in hashes.items():
            if hashlib.sha256(archive.read(name)).hexdigest()!=h:
                raise ValueError(f'归档校验失败 {name}')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('--pixi',type=Path)
    parser.add_argument('--previous',type=Path)
    parser.add_argument('--audit',action='store_true',help='只核查已录制证据，不重新运行游戏')
    parser.add_argument('--strict',action='store_true',help='全部记录落盘后再检查逐像素一致和缺失读条')
    parser.add_argument('--bundle',type=Path,help='核查后将构建、离线复核页和测量明细写入新的 ZIP')
    args=parser.parse_args()
    if not args.audit:
        if not args.pixi or not args.previous:
            parser.error('录制需要 --pixi 和 --previous')
        record(args.out.resolve(),args.pixi.resolve(),args.previous.resolve())
    audit(args.out.resolve(),args.strict)
    if args.bundle:
        bundle(args.out.resolve(),args.bundle)
