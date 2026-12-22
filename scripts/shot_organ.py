# -*- coding: utf-8 -*-
"""Organ Lab 图鉴截图（front / left34 等视角 + 总览）。

用法（先启动 dev server: npm run dev）:
  python scripts/shot_organ.py                       # 全部 18 器官 front+left34 + 重拼总览
  python scripts/shot_organ.py --organs liver stomach
  python scripts/shot_organ.py --views front back left34
  python scripts/shot_organ.py --ui                  # 额外截界面图
输出: exports/shots/
"""
import sys, os, json, argparse
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, 'exports', 'shots')
os.makedirs(SHOTS, exist_ok=True)
URL = 'http://127.0.0.1:5173/'
W, H = 1664, 928
ORGANS = ['brain', 'eye', 'ear', 'nasopharynx', 'oral', 'thyroid', 'carotid', 'heart', 'lungs', 'breast', 'esophagus',
          'stomach', 'liver', 'gallbladder', 'pancreas', 'spleen', 'lymph', 'intestine', 'kidney', 'uterus', 'cervix',
          'bladder', 'prostate', 'spine', 'joint', 'bone']


def font(sz=18):
    from PIL import ImageFont
    for fp in ['C:/Windows/Fonts/msyh.ttc', 'C:/Windows/Fonts/simhei.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf']:
        try:
            return ImageFont.truetype(fp, sz)
        except Exception:
            pass
    return ImageFont.load_default()


def make_sheets():
    try:
        from PIL import Image, ImageDraw
    except Exception:
        return
    F = font(18)
    def grid(ids, view, out, cols=5, cw=480, ch=268):
        rows = (len(ids) + cols - 1) // cols
        board = Image.new('RGB', (cw * cols, ch * rows), (250, 246, 238))
        d = ImageDraw.Draw(board)
        for i, oid in enumerate(ids):
            p = os.path.join(SHOTS, f'{oid}_{view}.png')
            if not os.path.exists(p):
                continue
            im = Image.open(p).convert('RGB').resize((cw, ch), Image.LANCZOS)
            x = (i % cols) * cw; y = (i // cols) * ch
            board.paste(im, (x, y))
            d.rectangle([x + 8, y + 8, x + 150, y + 36], fill=(255, 251, 243))
            d.text((x + 14, y + 11), oid, fill=(60, 40, 30), font=F)
        board.save(os.path.join(SHOTS, out), quality=90)
        print('sheet:', os.path.join(SHOTS, out))
    grid(ORGANS, 'front', 'sheet_organs_front.jpg')
    grid(ORGANS, 'left34', 'sheet_organs_left34.jpg')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--organs', nargs='*', default=None)
    ap.add_argument('--views', nargs='*', default=None)
    ap.add_argument('--ui', action='store_true')
    ap.add_argument('--wait', type=float, default=0.5)
    ap.add_argument('--no-sheets', action='store_true')
    args = ap.parse_args()

    organs = args.organs if args.organs else ORGANS
    views = args.views or ['front', 'left34']

    with sync_playwright() as p:
        b = p.chromium.launch(args=['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'])
        pg = b.new_page(viewport={'width': W, 'height': H}, device_scale_factor=1)
        errs = []
        pg.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type in ('error',) else None)
        pg.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
        pg.goto(URL, wait_until='domcontentloaded')
        pg.wait_for_function('window.__ready === true', timeout=90000)
        pg.wait_for_timeout(500)
        pg.evaluate('window.__organLab.hideUI()')
        pg.wait_for_timeout(300)

        for oid in organs:
            for v in views:
                pg.evaluate(f'window.__organLab.setOrganAsync("{oid}", "{v}")')
                pg.wait_for_timeout(int(args.wait * 1000))
                out = os.path.join(SHOTS, f'{oid}_{v}.png')
                pg.screenshot(path=out)
                st = pg.evaluate('window.__organLab.stats()')
                print('saved', os.path.basename(out), f"tris={st.get('organTris')} calls={st.get('calls')}")

        if args.ui:
            pg.evaluate('window.__organLab.showUI()')
            for oid, v, fn in [('heart', 'front', 'ui_gallery_heart.png'), ('liver', 'left34', 'ui_gallery_liver.png')]:
                pg.evaluate(f'window.__organLab.setOrganAsync("{oid}", "{v}")')
                pg.wait_for_timeout(600)
                pg.screenshot(path=os.path.join(SHOTS, fn))
                print('saved', fn)
            pg.evaluate('window.__organLab.hideUI()')

        st = pg.evaluate('window.__organLab.stats()')
        print('stats:', json.dumps(st, ensure_ascii=False))
        if errs:
            print('console errors:')
            for e in errs[:25]:
                print('  ', e[:400])
        b.close()
    if not args.no_sheets:
        make_sheets()


if __name__ == '__main__':
    main()
