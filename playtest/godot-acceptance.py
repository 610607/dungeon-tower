"""在独立目录验收同一份嵌入式单牌构建。先取两版快照，重放后再交替测实战。"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('before', type=Path, help='已归档的 PixiJS 单文件')
parser.add_argument('out', type=Path, help='新的验收目录')
parser.add_argument('--diagnose-raster', action='store_true', help='额外复录固定合成的开箱与双牌，不替换默认结果')
parser.add_argument('--strict', action='store_true', help='严格比对全部 RGB，仍完成三组录屏与性能测试后统一返回结果')
parser.add_argument('--rounds', type=int, default=2)
parser.add_argument('--max-pixels', type=int, help='每帧明显差异像素数上限，默认只报告像素数')
args = parser.parse_args()
before = args.before.resolve()
out = args.out.resolve()
after = root / 'dist/embedded.html'
save = root / 'web/preview/late.save'
scenes = ['hand', 'pile', 'field', 'store', 'court', 'pair', 'bounty', 'loot']
if args.rounds < 1 or args.max_pixels is not None and args.max_pixels < 0:
    parser.error('轮次至少为一，像素上限不能小于零')
if not before.is_file() or not after.is_file() or after.samefile(before):
    parser.error('需要两个独立的构建文件，先生成嵌入版对照并保留原版')
if out.exists():
    parser.error('验收目录已存在，换一个目录以保留原始帧')
out.mkdir(parents=True)
files = {'before.html': before, 'godot.html': after, 'late.save': save}
for name, source in files.items():
    shutil.copyfile(source, out / name)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


hashes = {name: digest(out / name) for name in files}
(out / 'inputs.json').write_text(json.dumps(dict(hashes, recording='sync-field-v1'), indent=2))
env = {k: v for k, v in os.environ.items() if k not in
       ('ONLY', 'BUILD', 'PROFILE', 'PROFILE_CPU', 'FRAME_BASE', 'TABLE_URL', 'PROBE', 'SHOTS', 'ORIGINAL', 'DENSE', 'PLATE_BEFORE')}
env.update(BEFORE=str(out / 'before.html'), TABLE_HTML=str(out / 'godot.html'),
           ROUNDS=str(args.rounds))


differences = []


def run(script, *options, **settings):
    if digest(save) != hashes['late.save']:
        raise RuntimeError('录制期间后期档已改变')
    command = ['node' if script.endswith('.js') else sys.executable, 'playtest/' + script]
    review = script in ('renderer-review.py', 'renderer-density.py')
    result = subprocess.run(command + list(options), check=not review, cwd=root, env={**env, **settings})
    if review and result.returncode:
        # 只有完整报告中的逐帧差异允许延期汇总，录制或编码异常直接中止。
        if script == 'renderer-density.py':
            report = Path(options[0]) / 'probe/pair/density.json'
        else:
            report = Path(options[0]) / 'summary.json'
        if result.returncode != 1 or not report.exists() or (script == 'renderer-review.py' and not report.with_name('report.html').exists()):
            result.check_returncode()
        failures = json.loads(report.read_text())['failures']
        if not failures:
            result.check_returncode()
        differences.append(f'{report.parent.name} {len(failures)} 帧')


limit = [] if args.max_pixels is None else ['--max-pixels', str(args.max_pixels)]
if args.strict:
    limit.append('--strict')
base, table, runes, perf = (out / n for n in ('base', 'table', 'runes', 'perf'))
for component in ('card', 'layout'):
    subprocess.run(['godot', '--headless', '--path', 'godot', '-s', f'../playtest/native-{component}.gd'],
                   check=True, cwd=root, timeout=45, env=env)
run('ui-godot.js')
run('ui-godot-projection.js')
run('ui-godot-policy.js')
run('ui-table-motion.js')
run('ui-card-faces.js')
run('ui-godot-plates.js', PLATE_REPORT=str(out / 'plates.json'))
run('ui-godot-plates.js', PLATE_BEFORE=env['BEFORE'], PLATE_REPORT=str(out / 'plates-pixi.json'))
run('ui-pixi.js', '--godot')
run('renderer-matrix.js', *scenes, ONLY='pixi', BUILD=env['BEFORE'], SHOTS=str(base))
run('renderer-matrix.js', *scenes, ONLY='godot', SHOTS=str(table))
run('renderer-review.py', str(table), '--godot', '--pixi-baseline', str(base), '--layout', *limit)
run('pixi-review.js', '--godot', '--record', SHOTS=str(runes))
run('renderer-review.py', str(runes), '--runes', *limit)
exchange = out / 'exchange'
run('pixi-review.js', '--godot', '--record', '--exchange', SHOTS=str(exchange))
run('renderer-review.py', str(exchange), '--runes', *limit)
for version in ('pixi', 'godot'):
    run('renderer-matrix.js', 'pair', PROBE='1', DENSE='1', ONLY=version,
        BUILD=env['BEFORE'], SHOTS=str(out / 'dense'))
run('renderer-density.py', str(out / 'dense'), *limit)
if args.diagnose_raster:
    for scene, directory in [('loot', 'raster'), ('pair', 'pair-raster')]:
        for version, dest in [('pixi', directory+'-reference'), ('godot', directory)]:
            run('renderer-matrix.js', scene, '--diagnose-raster', ONLY=version, BUILD=env['BEFORE'], SHOTS=str(out / dest))
        run('renderer-review.py', str(out / directory), '--godot', '--layout', '--scene', scene,
            '--pixi-baseline', str(out / (directory+'-reference')), '--strict')
run('pixi-review.js', '--godot', SHOTS=str(perf))
run('renderer-perf.py', str(perf), '--godot')

# 探针改变主线程负担，单独采集，不能并入无探针的实战帧率。
trace = out / 'trace'
run('pixi-review.js', '--godot', PROFILE='1', ROUNDS='1', SHOTS=str(trace))
run('renderer-perf.py', str(trace), '--godot')

run('renderer-report.js', str(table), str(runes), str(exchange))
run('renderer-start.js', str(out))
run('renderer-bundle.py', str(out))
if differences:
    sys.exit('逐帧验收未通过，详见各目录的 summary.json 和双牌 density.json。' + '、'.join(differences))
