# -*- coding: utf-8 -*-
"""Organ Lab 视觉评审与量化对比截图工具（Builder + Critic 闭环基础设施）。

功能：
  1) 固定确定性时间 t=0，抓取 4 经典视角（front / left34 / back / top）+ 1 微距特写（close）
     + 可选 Clay 灰模（检查轮廓/穿模/法线）+ 可选 Clinical 写实风格；
  2) 自动计算主体像素量化指标（对比度、高光占比、暗部压死率、饱和度、边缘密度、构图占比）；
  3) 生成单器官评审拼图（sheet_<organ>.jpg）；支持 --compare <baseline_tag> 生成 Before/After 对比图板。

用法：
  python scripts/review_organ.py --tag baseline --organs heart liver brain lungs
  python scripts/review_organ.py --tag wave1 --compare baseline --organs heart liver brain lungs --clay --clinical
"""
import os, sys, json, time, math, argparse, subprocess, urllib.request
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REVIEW_ROOT = os.path.join(ROOT, 'exports', 'review')
DEFAULT_PORT = 5173
W, H = 1280, 800


def load_font(sz=18):
    for fp in [
        'C:/Windows/Fonts/msyh.ttc',
        'C:/Windows/Fonts/simhei.ttf',
        'C:/Windows/Fonts/segoeui.ttf',
        '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    ]:
        try:
            return ImageFont.truetype(fp, sz)
        except Exception:
            pass
    return ImageFont.load_default()


def server_alive(url):
    try:
        with urllib.request.urlopen(url, timeout=1.5) as r:
            return r.status == 200
    except Exception:
        return False


def ensure_dev_server(port=DEFAULT_PORT):
    url = f'http://127.0.0.1:{port}/'
    if server_alive(url):
        return None, url
    proc = subprocess.Popen(
        ['npx', 'vite', '--host', '127.0.0.1', '--port', str(port), '--strictPort'],
        cwd=ROOT,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        shell=(os.name == 'nt'),
    )
    for _ in range(60):
        if server_alive(url):
            return proc, url
        time.sleep(0.25)
    proc.terminate()
    raise RuntimeError(f'Vite dev server failed to start on {url}')


def compute_image_metrics(path):
    """计算主体（前景非背景像素）的亮暗、对比度、饱和度与边缘细节密度。"""
    im = Image.open(path).convert('RGB')
    # 降采样到 320x200 加速统计
    sm = im.resize((320, 200), Image.BILINEAR)
    px = list(sm.get_flattened_data()) if hasattr(sm, 'get_flattened_data') else list(sm.getdata())
    # 背景色取四角均值
    corners = [sm.getpixel((4, 4)), sm.getpixel((315, 4)), sm.getpixel((4, 195)), sm.getpixel((315, 195))]
    bg_r = sum(c[0] for c in corners) / 4.0
    bg_g = sum(c[1] for c in corners) / 4.0
    bg_b = sum(c[2] for c in corners) / 4.0

    lumas = []
    sats = []
    hi = 0
    lo = 0
    fg_mask = []
    for (r, g, b) in px:
        dist = abs(r - bg_r) + abs(g - bg_g) + abs(b - bg_b)
        is_fg = dist > 38
        fg_mask.append(is_fg)
        if not is_fg:
            continue
        luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
        lumas.append(luma)
        mx, mn = max(r, g, b), min(r, g, b)
        sats.append((mx - mn) / mx if mx > 0 else 0.0)
        if luma > 235:
            hi += 1
        if luma < 32:
            lo += 1

    # 边缘梯度密度（仅前景）
    edge_img = sm.convert('L').filter(ImageFilter.FIND_EDGES)
    edges = list(edge_img.get_flattened_data()) if hasattr(edge_img, 'get_flattened_data') else list(edge_img.getdata())
    fg_edges = [e for e, m in zip(edges, fg_mask) if m]
    n = max(1, len(lumas))
    mean_l = sum(lumas) / n
    var_l = sum((v - mean_l) ** 2 for v in lumas) / n
    std_l = math.sqrt(var_l)
    s_lumas = sorted(lumas)
    p05 = s_lumas[int(0.05 * (n - 1))] if lumas else 0.0
    p95 = s_lumas[int(0.95 * (n - 1))] if lumas else 0.0
    edge_density = sum(1 for e in fg_edges if e > 18) / max(1, len(fg_edges))
    return {
        'coverage': round(len(lumas) / len(px), 4),
        'meanLuma': round(mean_l, 1),
        'contrastStd': round(std_l, 1),
        'dynamicRange': round(p95 - p05, 1),
        'highlightShare': round(hi / n, 4),
        'shadowCrushShare': round(lo / n, 4),
        'meanSat': round(sum(sats) / n, 3),
        'edgeDensity': round(edge_density, 4),
    }


def make_contact_sheet(out_dir, oid, shots_list, title_prefix=''):
    F = load_font(18)
    cw, ch = 640, 400
    cols = 3 if len(shots_list) >= 5 else 2
    rows = (len(shots_list) + cols - 1) // cols
    board = Image.new('RGB', (cw * cols, ch * rows), (248, 242, 232))
    d = ImageDraw.Draw(board)
    for idx, (label, fp) in enumerate(shots_list):
        if not os.path.exists(fp):
            continue
        im = Image.open(fp).convert('RGB').resize((cw, ch), Image.LANCZOS)
        x = (idx % cols) * cw
        y = (idx // cols) * ch
        board.paste(im, (x, y))
        tag_txt = f'{title_prefix}{oid} · {label}'
        d.rectangle([x + 10, y + 10, x + 18 + len(tag_txt) * 10, y + 38], fill=(32, 24, 20))
        d.text((x + 16, y + 13), tag_txt, fill=(255, 248, 238), font=F)
    out_path = os.path.join(out_dir, f'sheet_{oid}.jpg')
    board.save(out_path, quality=92)
    return out_path


def make_compare_sheet(before_dir, after_dir, out_dir, oid, views):
    F = load_font(20)
    cw, ch = 640, 400
    rows = len(views)
    board = Image.new('RGB', (cw * 2, ch * rows), (30, 24, 20))
    d = ImageDraw.Draw(board)
    for r, v in enumerate(views):
        bp = os.path.join(before_dir, f'{oid}_{v}.png')
        ap = os.path.join(after_dir, f'{oid}_{v}.png')
        for c, (prefix, fp) in enumerate([('BEFORE', bp), ('AFTER', ap)]):
            if not os.path.exists(fp):
                continue
            im = Image.open(fp).convert('RGB').resize((cw, ch), Image.LANCZOS)
            x, y = c * cw, r * ch
            board.paste(im, (x, y))
            txt = f'{prefix} · {oid} · {v}'
            d.rectangle([x + 10, y + 10, x + 20 + len(txt) * 11, y + 40], fill=(28, 22, 18))
            d.text((x + 16, y + 13), txt, fill=(255, 246, 232), font=F)
    out_path = os.path.join(out_dir, f'compare_{oid}.jpg')
    board.save(out_path, quality=93)
    return out_path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--tag', default='latest')
    ap.add_argument('--organs', nargs='+', default=['heart', 'liver', 'brain', 'lungs'])
    ap.add_argument('--views', nargs='+', default=['front', 'left34', 'back', 'top', 'close'])
    ap.add_argument('--clay', action='store_true', help='额外输出 left34 + close 的 Clay 素模图')
    ap.add_argument('--clinical', action='store_true', help='额外输出 left34 + close 的 Clinical PBR 写实图')
    ap.add_argument('--compare', default=None, help='对比的基线 tag 名（如 baseline）')
    ap.add_argument('--quality', default='high')
    ap.add_argument('--port', type=int, default=DEFAULT_PORT)
    args = ap.parse_args()

    out_dir = os.path.join(REVIEW_ROOT, args.tag)
    os.makedirs(out_dir, exist_ok=True)

    proc, base_url = ensure_dev_server(args.port)
    all_metrics = {}
    errs = []
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(args=['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'])
            pg = b.new_page(viewport={'width': W, 'height': H}, device_scale_factor=1)
            pg.on('console', lambda m: errs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
            pg.on('pageerror', lambda e: errs.append(f'[pageerror] {e}'))
            url = f'{base_url}?ui=0&quality={args.quality}&organ={args.organs[0]}&t=0'
            pg.goto(url, wait_until='domcontentloaded')
            pg.wait_for_function('window.__ready === true', timeout=90000)
            pg.wait_for_timeout(400)

            has_style = pg.evaluate('typeof window.__organLab.setStyle === "function"')
            has_debug = pg.evaluate('typeof window.__organLab.setDebugMode === "function"')

            for oid in args.organs:
                organ_shots = []
                organ_metrics = {}
                pg.evaluate(f'window.__organLab.setOrganAsync("{oid}", "front")')
                pg.wait_for_timeout(350)
                if has_debug:
                    pg.evaluate('window.__organLab.setDebugMode("off")')
                if has_style:
                    pg.evaluate('window.__organLab.setStyle("vinyl")')

                for v in args.views:
                    pg.evaluate(f'window.__organLab.setView("{v}"); window.__organLab.seek(0);')
                    pg.wait_for_timeout(200)
                    fp = os.path.join(out_dir, f'{oid}_{v}.png')
                    pg.screenshot(path=fp)
                    organ_shots.append((v, fp))
                    organ_metrics[v] = compute_image_metrics(fp)

                if args.clay and has_debug:
                    pg.evaluate('window.__organLab.setDebugMode("clay")')
                    for v in ['left34', 'close']:
                        pg.evaluate(f'window.__organLab.setView("{v}"); window.__organLab.seek(0);')
                        pg.wait_for_timeout(180)
                        fp = os.path.join(out_dir, f'{oid}_{v}_clay.png')
                        pg.screenshot(path=fp)
                        organ_shots.append((f'{v} (clay)', fp))
                    pg.evaluate('window.__organLab.setDebugMode("off")')

                if args.clinical and has_style:
                    pg.evaluate('window.__organLab.setStyle("clinical")')
                    for v in ['left34', 'close']:
                        pg.evaluate(f'window.__organLab.setView("{v}"); window.__organLab.seek(0);')
                        pg.wait_for_timeout(180)
                        fp = os.path.join(out_dir, f'{oid}_{v}_clinical.png')
                        pg.screenshot(path=fp)
                        organ_shots.append((f'{v} (clinical)', fp))
                        organ_metrics[f'{v}_clinical'] = compute_image_metrics(fp)
                    pg.evaluate('window.__organLab.setStyle("vinyl")')

                st = pg.evaluate('window.__organLab.stats()')
                organ_metrics['_stats'] = {
                    'tris': st.get('organTris'),
                    'calls': st.get('calls'),
                    'buildMs': st.get('organBuildMs'),
                }
                all_metrics[oid] = organ_metrics
                sheet = make_contact_sheet(out_dir, oid, organ_shots, title_prefix=f'[{args.tag}] ')
                print(f'[{args.tag}] {oid:10s} tris={st.get("organTris")} calls={st.get("calls")} -> {os.path.relpath(sheet, ROOT)}')

                if args.compare:
                    bdir = os.path.join(REVIEW_ROOT, args.compare)
                    cmp_views = [v for v in ['front', 'left34', 'close'] if v in args.views]
                    cs = make_compare_sheet(bdir, out_dir, out_dir, oid, cmp_views)
                    print(f'  compare -> {os.path.relpath(cs, ROOT)}')

            b.close()
    finally:
        if proc is not None:
            proc.terminate()

    metrics_path = os.path.join(out_dir, 'metrics.json')
    with open(metrics_path, 'w', encoding='utf-8') as f:
        json.dump({'tag': args.tag, 'errors': errs, 'organs': all_metrics}, f, ensure_ascii=False, indent=2)
    print(f'metrics saved -> {os.path.relpath(metrics_path, ROOT)}')
    if errs:
        print(f'CONSOLE ERRORS ({len(errs)}):')
        for e in errs[:20]:
            print(' ', e[:300])
        sys.exit(1)


if __name__ == '__main__':
    main()
