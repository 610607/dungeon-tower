"""全视口单文件。宿主仅提供规则、资源和存档。"""
from pathlib import Path
import gzip
from PIL import Image
import base64, html, io, json, subprocess, types
from fontTools.ttLib import TTFont, woff2
import godot_build, stoneart, court

WEB = Path(__file__).parent

def font_bytes():
    if not woff2.haveBrotli:
        def decompress(source):
            code = "process.stdout.write(require('zlib').brotliDecompressSync(require('fs').readFileSync(0)))"
            return subprocess.run(['node', '-e', code], input=source, capture_output=True, check=True).stdout
        woff2.brotli = types.SimpleNamespace(decompress=decompress)
        woff2.haveBrotli = True
    font = TTFont(WEB/'fonts/fp12.woff2', recalcTimestamp=False)
    font.flavor = None
    buf = io.BytesIO()
    font.save(buf)
    return buf.getvalue()

def build(data, loc, engine, atlas=None):
    def read(name):
        return json.loads((WEB/name).read_text())
    def encode(b):
        return base64.b64encode(b).decode()
    tiles = read('portraits.json')['tiles']
    art = {m['id']: tiles[m['art']+'.base']['at'] for m in data['mobs']+data['bosses']
           if m.get('art','')+'.base' in tiles}
    assets = {key:encode((WEB/(key+'.png')).read_bytes())
              for key in ('portraits','treasury','faces48','hall','battle','scenes')}
    # Reuse the original court icons, including the recoloured exclusive drops.
    sheet, frames = atlas or court.build(data)
    ids = ['knight','priest','mage','hunter','novice','tower_shield','censer','prism']
    ids += ['item.chest','icon.t.rx_echo','icon.t.syn_when'] + [k for k in frames if k.startswith('boss.') and k.count('.')==1]
    ids += ['icon.t.'+k for k in court.TALENTS if 'icon.t.'+k not in ids]
    with Image.open(io.BytesIO(base64.b64decode(sheet.split(',',1)[1]))) as source:
        icons = Image.new('RGBA',(48*len(ids),48))
        for index,name in enumerate(ids):
            key = name if index>=8 else ('adv.' if index<5 else 'item.')+name
            x,y,w,h = frames.get(key+'.portrait', frames[key])[0]
            if (w,h)!=(48,48):
                raise ValueError(f'Unexpected court art size for {key}: {w}x{h}')
            icons.paste(source.crop((x,y,x+w,y+h)),(48*index,0))
        out=io.BytesIO()
        icons.save(out,'PNG')
        assets['court']=encode(out.getvalue())
    assets['font'] = encode(font_bytes())
    assets['extra'] = encode((WEB/'fonts/extra.ttf').read_bytes())
    signs = {k:stoneart.rune_sign(*v)[5:-2] for k,v in stoneart.RUNE_SIGNS.items()}
    graph = json.loads(subprocess.check_output(['node','-e',
        "const g=require('./card-lab/interaction-graph');process.stdout.write(JSON.stringify({machines:g.machines,timing:g.timing,back:g.back,tables:{pairTap:g.tables.pairTap,exchange:g.tables.exchange,runeDrop:g.tables.runeDrop}}))"], cwd=WEB))
    packet = [data,loc,assets,art,read('company48/layout.json')['items'],
              [p[0] for p in read('company48/people.json')],signs,graph,court.TALENTS]
    notices = [WEB/'fonts/OFL.txt', *sorted((WEB.parent/'godot/licenses').glob('*.txt'))]
    packet.append(read('scenes.json'))
    def pixels(name):
        with Image.open(WEB/(name+'.png')) as image:
            return encode(gzip.compress(image.convert('RGBA').tobytes(), mtime=0))
    packet.append([encode((WEB/'company48/library.json.gz').read_bytes()),read('company48/people.json'),
                   [pixels(name) for name in ('party48','faces48','wardrobe48')]])
    packet.append({key:int(sign[0],16) for key,sign in stoneart.RUNE_SIGNS.items()})
    parts = ('standard.js','skeleton.js','rig.js','adapter.js')
    source = '\n'.join((WEB/'company48'/part).read_text() for part in parts)
    dolls = '\n;const nativeDolls=(()=>{\n'+source+'\n'+(WEB/'party48.js').read_text()+'\n'+(WEB/'native-dolls.js').read_text()+'\nreturn nativeDolls})();'
    terms = (WEB/'card-lab/terms.js').read_text()
    host = (WEB/'native-host.js').read_text().replace('/* terms */',terms)
    host = host.replace('/* stat icons */', (WEB/'ui/card-kit/stat-icons.js').read_text())
    packet.append({card['id']:card['glow'] for card in read('card-lab/sample.json') if 'glow' in card})
    packet.append(ids)
    script = ''.join((engine, godot_build.inline_runtime(''), dolls,
                      '\n;', (WEB/'native-work.js').read_text(),
                      '\n;', (WEB/'native-city.js').read_text(),
                      '\n;(', host, ')(', json.dumps(packet, ensure_ascii=False), ');'))
    page = ('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            '<style>body{margin:0;background:#11101e}canvas{display:block;touch-action:none;outline:none}</style>'
            '<canvas id="game" tabindex="0"></canvas><template>' +
            html.escape('\n'.join(p.read_text() for p in notices)) + '</template><script>' +
            script.replace('</script',r'<\/script') + '</script>')
    target = WEB.parent/'dist/native.html'
    target.write_text(page)
    print(f"Built {target} ({target.stat().st_size} bytes)")
