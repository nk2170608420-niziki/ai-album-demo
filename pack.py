"""Build the portable, fully offline version from the demo directory."""
from pathlib import Path
from base64 import b64encode
import json

root = Path(__file__).resolve().parent

def uri(name):
    p = root / 'assets' / name
    return 'data:image/' + p.suffix[1:] + ';base64,' + b64encode(p.read_bytes()).decode('ascii')

html = (root / 'index.html').read_text(encoding='utf-8')
css = (root / 'album.css').read_text(encoding='utf-8')
js = (root / 'album.js').read_text(encoding='utf-8')
photos = [uri(f'{i:02}.webp') for i in range(96)]
js = js.replace("const src=i=>`assets/${String(i).padStart(2,'0')}.webp`;", 'const files='+json.dumps(photos)+';const src=i=>files[i];')
js = js.replace('assets/sweep.png', uri('sweep.png'))
html = html.replace('<link rel="stylesheet" href="album.css">','<style>'+css+'</style>').replace('<script src="album.js"></script>','<script>'+js+'</script>')
assert 'assets/' not in html
(root/'相册体验版.html').write_text(html,encoding='utf-8')
