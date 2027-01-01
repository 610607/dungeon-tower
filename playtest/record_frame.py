"""读取独立 PNG 或可校验的逐像素无损差分。"""
import hashlib
import json
import zlib
from PIL import Image


def frame_rgb(path):
    delta = path.with_suffix('.png.delta')
    if not delta.is_file():
        with Image.open(path) as image:
            return image.convert('RGB')
    if path.exists():
        raise ValueError(f'{path} 有两份录制')
    with delta.open('rb') as file:
        header = json.loads(file.readline())
        diff = zlib.decompress(file.read())
    size = (header['width'], header['height'])
    with Image.open(path.parent / header['base']) as image:
        if image.size != size or len(diff) != 4 * size[0] * size[1]:
            raise ValueError(f'{path} 尺寸不同')
        base = image.convert('RGBA').tobytes()
    rgba = (int.from_bytes(base, 'little') ^ int.from_bytes(diff, 'little')).to_bytes(len(diff), 'little')
    if hashlib.sha256(rgba).hexdigest() != header['sha256']:
        raise ValueError(f'{path} 还原帧像素摘要错误')
    return Image.frombytes('RGBA', size, rgba).convert('RGB')
