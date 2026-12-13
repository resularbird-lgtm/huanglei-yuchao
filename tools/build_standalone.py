#!/usr/bin/env python3
"""把整个游戏压成单文件 standalone.html（CSS/JS/图片/音频全部内联）。

用法：python3 tools/build_standalone.py
输出：standalone.html（约 3.5MB，双击即玩，可单独发给别人）
"""
import base64, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

def b64(path):
    ext = os.path.splitext(path)[1].lower()
    mime = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
            '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.svg': 'image/svg+xml'}[ext]
    with open(path, 'rb') as f:
        return f'data:{mime};base64,' + base64.b64encode(f.read()).decode()

html = open('index.html', encoding='utf-8').read()
css = open('css/style.css', encoding='utf-8').read()

# CSS 里的相对路径换成 data URI；同一张图只内联一次（用 CSS 变量复用）
vars_css = []
seen = {}
def css_url(m):
    rel = m.group(1).strip('\'"')
    if rel.startswith('data:'):
        return m.group(0)
    path = os.path.normpath(os.path.join('css', rel))
    if not os.path.exists(path):
        return m.group(0)
    if path not in seen:
        var = f'--inl-{len(seen)+1}'
        seen[path] = var
        vars_css.append(f'{var}:url({b64(path)})')
    return f'url(var({seen[path]}))'

css = re.sub(r'url\(([^)]+)\)', css_url, css)
if vars_css:
    css = ':root{' + ';'.join(vars_css) + '}\n' + css

# 素材映射：名字 -> data URI（与 js/main.js 里的名字一致）
assets = {}
for p in ['assets/bg/title_hall.jpg', 'assets/bg/battlefield.jpg']:
    assets[os.path.splitext(os.path.basename(p))[0]] = b64(p)
for p in sorted(os.listdir('assets/units')):
    if p.endswith('.png'):
        assets[os.path.splitext(p)[0]] = b64('assets/units/' + p)
for p in sorted(os.listdir('assets/icons')):
    if p.endswith('.png'):
        assets[os.path.splitext(p)[0]] = b64('assets/icons/' + p)

js_files = ['js/data.js', 'js/audio.js', 'js/map.js', 'js/game.js',
            'js/render.js', 'js/ui.js', 'js/main.js']
js = '\n'.join(f'/* ==== {f} ==== */\n' + open(f, encoding='utf-8').read() for f in js_files)

inline_script = '<script>window.__INLINE_ASSETS = ' + json.dumps(assets, ensure_ascii=False) + ';</script>'

# 去掉原来的样式表 / 脚本，换成内联
html = re.sub(r'<link rel="stylesheet" href="css/style.css">', '<style>\n' + css + '\n</style>', html)
html = re.sub(r'<script src="js/[a-z]+\.js"></script>\s*', '', html)
html = html.replace('</body>', inline_script + '\n<script>\n' + js + '\n</script>\n</body>')
# 背景音乐
bgm = b64('assets/audio/bgm.mp3')
html = html.replace('src="assets/audio/bgm.mp3"', 'src="' + bgm + '"')

open('standalone.html', 'w', encoding='utf-8').write(html)
size = os.path.getsize('standalone.html')
print(f'standalone.html {size/1024/1024:.2f} MB, {len(assets)} images inlined')
