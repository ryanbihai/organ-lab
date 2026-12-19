# -*- coding: utf-8 -*-
"""organ-lab 视频底图 / 序列帧批量导出（hero/close 竖屏机位 · 2160×3840 · 透明底 · 确定性逐帧）

用法（先启动 dev server: npm run dev）:
  python scripts/export_plates.py                               # HRA 病种主器官 hero 底图 1080×1920 (#fef7e4) → exports/plates/
  python scripts/export_plates.py --size 2160x3840             # 2× 高清（deviceScaleFactor=2）
  python scripts/export_plates.py --bg transparent             # 透明底 PNG（RGBA）
  python scripts/export_plates.py --organs carotid heart --views hero close
  python scripts/export_plates.py --organs heart --load 0.7 --labels lad,lv --t 0.8
  python scripts/export_plates.py --organs brain --seq --shot orbit --dur 4 --fps 30   # 逐帧序列（seek(t) 确定性）
说明：
  - 走 ?ui=0&portrait=1 直达视频机位；等待 __ready 后 seek(t) 冻结时间再截图，同一 t 两次导出逐字节一致。
  - 底色默认 #fef7e4（与人体工厂总览同色）；--bg transparent 输出 RGBA；--bg default 为 Lab 奶油渐变。
  - 序列帧：第 i 帧 t = t0 + i / fps，输出到 <out>/<organ>_<view>_seq/frame_0000.png
"""
import sys, os, json, argparse, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HRA_MAP = os.path.join(ROOT, 'public', 'organ-lab', 'hra-map.json')
DEFAULT_OUT = os.path.join(ROOT, 'exports', 'plates')
URL = 'http://127.0.0.1:5173/'

def hra_primary_organs():
    p = HRA_MAP
    try:
        hra = json.load(open(p, encoding='utf-8'))
        out = []
        for d in hra['diseases']:
            for o in d['organs']:
                if o['organ'] not in out:
                    out.append(o['organ'])
        return out
    except Exception:
        return ['brain', 'carotid', 'heart', 'lungs', 'breast', 'esophagus', 'stomach', 'liver', 'intestine',
                'thyroid', 'cervix', 'prostate', 'bladder', 'kidney', 'bone']

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--organs', nargs='*', default=None, help='器官 id 列表；缺省=HRA 病种覆盖的器官')
    ap.add_argument('--views', nargs='*', default=['hero'], help='hero | close | front | back | left34 | right34 | top')
    ap.add_argument('--size', default='1080x1920', help='1080x1920（默认）或 2160x3840')
    ap.add_argument('--bg', default='fef7e4', help='fef7e4（默认）| transparent | default | RRGGBB')
    ap.add_argument('--load', type=float, default=None, help='负荷 0–1（暖黄预警层）')
    ap.add_argument('--labels', default=None, help='1=全部中文标注；或锚点 id 逗号分隔（如 lad,lv）')
    ap.add_argument('--t', type=float, default=0.6, help='seek 时间（秒，默认 0.6）')
    ap.add_argument('--shot', default=None, help='运镜：pushIn | orbit | tiltUp')
    ap.add_argument('--amp', type=float, default=None)
    ap.add_argument('--seq', action='store_true', help='导出逐帧序列（配合 --shot / --fps / --dur）')
    ap.add_argument('--fps', type=int, default=30)
    ap.add_argument('--dur', type=float, default=4.0)
    ap.add_argument('--out', default=DEFAULT_OUT)
    ap.add_argument('--url', default=URL)
    ap.add_argument('--wait', type=float, default=0.15)
    args = ap.parse_args()

    W, H = [int(x) for x in args.size.lower().split('x')]
    dsf = H / 1920.0
    vw, vh = 1080, 1920
    organs = args.organs if args.organs else hra_primary_organs()
    os.makedirs(args.out, exist_ok=True)
    omit = args.bg.lower() == 'transparent'
    total = 0
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'])
        pg = b.new_page(viewport={'width': vw, 'height': vh}, device_scale_factor=dsf)
        errs = []
        pg.on('console', lambda m: errs.append(f'[{m.type}] {m.text[:200]}') if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        first = organs[0]
        v0 = args.views[0]
        q = f'?ui=0&portrait=1&organ={first}&view={v0}&bg={args.bg}'
        if args.labels: q += f'&labels={args.labels}'
        if args.load is not None: q += f'&load={args.load}'
        if args.shot: q += f'&shot={args.shot}&t0=0&dur={args.dur}' + (f'&amp={args.amp}' if args.amp is not None else '')
        pg.goto(args.url + q, wait_until='domcontentloaded')
        pg.wait_for_function('window.__ready === true', timeout=90000)
        for oid in organs:
            for v in args.views:
                pg.evaluate(f'void window.__organLab.setOrganAsync("{oid}", "{v}")')
                pg.wait_for_function(f'window.__organLab.state().organ === "{oid}" && window.__organLab.state().view === "{v}"', timeout=60000)
                if args.seq:
                    outdir = os.path.join(args.out, f'{oid}_{v}_seq')
                    os.makedirs(outdir, exist_ok=True)
                    n = int(round(args.fps * args.dur))
                    for i in range(n):
                        t = args.t + i / args.fps
                        pg.evaluate(f'window.__organLab.seek({t})')
                        pg.wait_for_timeout(int(args.wait * 1000))
                        out = os.path.join(outdir, f'frame_{i:04d}.png')
                        pg.screenshot(path=out, omit_background=omit)
                        total += 1
                    print(f'seq {oid} {v}: {n} frames → {outdir}')
                else:
                    pg.evaluate(f'window.__organLab.seek({args.t})')
                    pg.wait_for_timeout(int(args.wait * 1000))
                    pg.evaluate(f'window.__organLab.seek({args.t})')
                    pg.wait_for_timeout(60)
                    out = os.path.join(args.out, f'{oid}_{v}.png')
                    pg.screenshot(path=out, omit_background=omit)
                    total += 1
                    st = pg.evaluate('window.__organLab.state()')
                    print(f'saved {os.path.basename(out)}  ({W}x{H}, bg={args.bg}, fit={json.dumps(st.get("fit"))})')
        if errs:
            print('console errors:')
            for e in errs[:12]: print('  ', e)
        b.close()
    print(f'done: {total} files → {args.out}')

if __name__ == '__main__':
    main()
