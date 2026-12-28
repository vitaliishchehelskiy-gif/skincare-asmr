"""Builds the Playgama archive from the repository: python tools/playgama/build.py <out dir> -> <out>/game + <out>/skincare-asmr.zip"""
import os, re, sys, json, shutil, zipfile
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
out = os.path.abspath(sys.argv[1]); game = os.path.join(out, 'game')
if os.path.exists(game): shutil.rmtree(game)
os.makedirs(game)
for d in ('art', 'css', 'js', 'snd'): shutil.copytree(os.path.join(ROOT, d), os.path.join(game, d))
os.remove(os.path.join(game, 'js', 'sdk.js'))  # YouTube and dev fallback
for f in ('playgama-bridge.js', 'playgama-bridge.LICENSE.txt', 'playgama-bridge-config.json'): shutil.copy(os.path.join(HERE, f), game)
shutil.copy(os.path.join(HERE, 'boot.js'), os.path.join(game, 'js'))
html = open(os.path.join(ROOT, 'index.html'), encoding='utf-8').read()
js = [s.replace('js/sdk.js', 'js/sdk-playgama.js') for s in re.findall(r'<script src="(js/[^"]+)"></script>', html)]
css = re.search(r'<link rel="stylesheet" href="([^"]+)">', html)[1]; v = re.search(r'\?v=\d+', css)[0]
html = re.sub(r'\n *<script src="js/[^"]+"></script>', '', html)
html = re.sub(r'\n *<!-- YouTube.*?-->\n *<script[^>]*></script>\n *<link rel="stylesheet"[^>]*>', '\n  <style>.boot > #cv, .boot > #ui { display: none; }</style>', html, flags=re.S)
html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n  <script src="playgama-bridge.js"></script>').replace('<body>', '<body class="boot">')
html = html.replace('</body>', '  <script>const GAME = ' + json.dumps({'css': css, 'js': js}) + ';</script>\n  <script src="js/boot.js' + v + '"></script>\n</body>')
for bad in ('youtube', 'ytgame'): assert bad not in html.lower(), bad
open(os.path.join(game, 'index.html'), 'w', encoding='utf-8').write(html)
z = os.path.join(out, 'skincare-asmr.zip')
with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as f:
    for d, _, names in sorted(os.walk(game)):
        for n in sorted(names):
            p = os.path.join(d, n); r = os.path.relpath(p, game); assert re.fullmatch(r'[\w./-]+', r, re.A), r; f.write(p, r)
print(z, round(os.path.getsize(z) / 1e6, 2), 'MB')
