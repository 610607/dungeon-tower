"""Run from repository root with the Fusion Pixel 12px proportional zh_hans directory."""
import gzip,io,json,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import native_build
from fontTools.ttLib import TTFont
from fontTools import subset
from fontTools.merge import Merger
font=TTFont(io.BytesIO(native_build.font_bytes()))
with gzip.open('web/company48/library.json.gz') as f:
 cast=json.load(f)['cast']
text=json.dumps(cast,ensure_ascii=False)+''.join(Path(p).read_text() for p in ['locales/zh.json','web/company48/people.json','content/tower.json'])
chars=set(ord(c) for c in text if '\u4e00'<=c<='\u9fff')-font.getBestCmap().keys()
print(len(chars),''.join(map(chr,chars)),flush=True)
import tempfile
tmp=tempfile.TemporaryDirectory()
parts=[]
for p in sorted(Path(sys.argv[1]).glob('Fusion*Ideographs-0*.woff2')):
 f=TTFont(p)
 valid=chars.intersection(f.getBestCmap())
 if not valid:continue
 chars-=valid
 s=subset.Subsetter()
 s.populate(unicodes=valid)
 s.subset(f); f.flavor=None
 dest=Path(tmp.name)/(p.stem+'.ttf')
 f.save(dest)
 parts.append(str(dest))
if chars: print("Missing glyphs:", sorted(chars))
o=Merger().merge(parts)
for rec in o['name'].names:
 if rec.nameID in (1,2,3,4,6,16,17):
  rec.string=rec.toUnicode().replace('Fusion Pixel','Tower Pixel Extra').replace('FusionPixel','TowerPixelExtra').replace('Fusion-Pixel','Tower-Pixel-Extra').encode(rec.getEncoding())
tmp.cleanup()
o.recalcTimestamp=False
o.save('web/fonts/extra.ttf')
print(len(o.getBestCmap()))
