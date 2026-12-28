# -*- coding: utf-8 -*-
"""混合人体模型 · 批量导出透明底 / 纯色底 PNG（静帧、多器官状态、负荷态、fly 转场序列）

用法（先启动 dev server: npm run dev，默认 http://127.0.0.1:5199/）:
  python scripts/export_plates.py --describe                           # 免开浏览器，输出 JSON 能力清单与可用 ID
  python scripts/export_plates.py                                      # 全身 + 18 器官透明底 1080×1920，focus 特写
  python scripts/export_plates.py --view full --out exports/plates     # 全身全景，只显示该器官
  python scripts/export_plates.py --sex female --view full --out exports/plates_female   # 女性身体层 + 20 器官
  python scripts/export_plates.py --organs heart,lungs --bg dark --body glass            # 兼容单数/中文别名，如 lung/肾/肝
  python scripts/export_plates.py --organs "" --states "liver:warn,lungs:warn,heart:ok" --dimOthers 0.12 --out exports/states
  python scripts/export_plates.py --organs liver --load 0.78 --out exports/load
  python scripts/export_plates.py --shot fly --organ heart --seq --dur 1.5 --fps 30 --out exports/fly
  python scripts/export_plates.py --shot fly --organ heart --t 0.5
可选参数：--frontRibs 0（隐藏前侧肋骨）、--time 0.6（冻结动画时间，保证确定性）、--size 1080x1920 / 2160x3840
"""
import argparse, difflib, json, os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CATALOG_PATH = ROOT.parent / 'catalog.json'
DEFAULT_URL = 'http://127.0.0.1:5199/'
ORGANS = ['all', 'brain', 'thyroid', 'carotids', 'lungs', 'heart', 'esophagus', 'liver', 'gallbladder',
          'stomach', 'spleen', 'pancreas', 'kidneys', 'intestine', 'spine', 'bladder', 'prostate', 'joint', 'bone']
ORGANS_FEMALE = ['all', 'brain', 'thyroid', 'carotids', 'breasts', 'lungs', 'heart', 'esophagus', 'liver', 'gallbladder',
                 'stomach', 'spleen', 'pancreas', 'kidneys', 'intestine', 'uterus', 'cervix', 'bladder', 'spine', 'joint', 'bone']
ZH = {'all': '全身', 'brain': '脑', 'thyroid': '甲状腺', 'carotids': '颈动脉', 'lungs': '肺', 'heart': '心脏',
      'esophagus': '食管', 'liver': '肝', 'gallbladder': '胆囊', 'stomach': '胃', 'spleen': '脾', 'pancreas': '胰',
      'kidneys': '双肾', 'intestine': '肠', 'bladder': '膀胱', 'prostate': '前列腺',
      'breasts': '乳腺', 'uterus': '子宫', 'cervix': '宫颈', 'spine': '脊柱', 'joint': '膝关节', 'bone': '股骨'}

BUILTIN_ALIASES = {
    'all': 'all', '全身': 'all',
    'brains': 'brain', '脑': 'brain', '大脑': 'brain',
    'thyroids': 'thyroid', '甲状腺': 'thyroid',
    'carotid': 'carotids', '颈动脉': 'carotids',
    'lung': 'lungs', '肺': 'lungs', '双肺': 'lungs',
    'hearts': 'heart', '心': 'heart', '心脏': 'heart',
    'esophagi': 'esophagus', '食管': 'esophagus', '食道': 'esophagus',
    'livers': 'liver', '肝': 'liver', '肝脏': 'liver',
    'gallbladders': 'gallbladder', '胆': 'gallbladder', '胆囊': 'gallbladder',
    'gastric': 'stomach', '胃': 'stomach',
    'spleens': 'spleen', '脾': 'spleen', '脾脏': 'spleen',
    'pancreases': 'pancreas', '胰': 'pancreas', '胰腺': 'pancreas',
    'kidney': 'kidneys', '肾': 'kidneys', '双肾': 'kidneys', '肾脏': 'kidneys',
    'intestines': 'intestine', '肠': 'intestine', '肠道': 'intestine', 'colon': 'intestine',
    'bladders': 'bladder', '膀胱': 'bladder',
    'prostates': 'prostate', '前列腺': 'prostate',
    'breast': 'breasts', '乳腺': 'breasts', '乳房': 'breasts',
    'uteruses': 'uterus', '子宫': 'uterus',
    'cervical': 'cervix', '宫颈': 'cervix',
    'spines': 'spine', '脊柱': 'spine', '脊椎': 'spine', '腰椎': 'spine',
    'joints': 'joint', '关节': 'joint', '膝关节': 'joint',
    'bones': 'bone', 'femur': 'bone', '股骨': 'bone', '股骨颈': 'bone', '骨密度': 'bone',
}


def load_alias_map():
    aliases = dict(BUILTIN_ALIASES)
    if CATALOG_PATH.exists():
        try:
            cat = json.loads(CATALOG_PATH.read_text(encoding='utf-8'))
            for a in cat.get('assets', []):
                hid = a.get('hybrid_id')
                if not hid:
                    continue
                aliases[a['id'].lower()] = hid
                aliases[hid.lower()] = hid
                if a.get('zh'):
                    aliases[a['zh'].lower()] = hid
                for al in a.get('aliases', []):
                    aliases[str(al).strip().lower()] = hid
        except Exception:
            pass
    return aliases


ALIASES = load_alias_map()


def resolve_organ_id(raw, valid_list, sex, allow_all=True):
    key = (raw or '').strip()
    low = key.lower()
    if allow_all and low in ('all', '全身'):
        return 'all'
    valid = [x for x in valid_list if allow_all or x != 'all']
    valid_set = set(valid)
    if low in valid_set:
        return low
    mapped = ALIASES.get(low) or ALIASES.get(key)
    if mapped and mapped in valid_set:
        return mapped
    other_sex = 'female' if sex == 'male' else 'male'
    other_valid = set((ORGANS_FEMALE if other_sex == 'female' else ORGANS))
    if mapped and mapped in other_valid:
        raise SystemExit(f"Organ '{raw}' (resolved to '{mapped}') is only available for --sex {other_sex}, not sex={sex}. Retry with --sex {other_sex}.")
    candidates = sorted(set(valid) | {k for k, v in ALIASES.items() if v in valid_set and k.isascii()})
    hint = difflib.get_close_matches(low, candidates, n=3, cutoff=0.5)
    msg = f"Unknown organ '{raw}' for sex={sex}."
    if hint:
        msg += f" Did you mean: {', '.join(hint)}?"
    msg += f" Valid IDs: {', '.join(valid)}"
    raise SystemExit(msg)


def resolve_states(states_str, valid_list, sex):
    if not states_str:
        return None
    out = []
    for seg in states_str.split(','):
        if ':' not in seg:
            raise SystemExit(f"Invalid --states entry '{seg}'. Expected format: id:ok|warn|alert")
        raw_k, st = (x.strip() for x in seg.split(':', 1))
        st_l = st.lower()
        if st_l not in ('ok', 'warn', 'alert'):
            raise SystemExit(f"Invalid state '{st}' for '{raw_k}'. Allowed: ok, warn, alert")
        cid = resolve_organ_id(raw_k, valid_list, sex, allow_all=False)
        out.append(f'{cid}:{st_l}')
    return ','.join(out)


ATTRIBUTION_MALE = ('人体解剖模型：BodyParts3D 4.0 © The Database Center for Life Science（DBCLS）（CC BY 4.0），'
                    '经 Anatomy Studio（MIT，基于 Human-Atlas）处理；器官模型：Haola Organ Lab（北京好啦科技有限公司，https://www.ihaola.com.cn/，MIT / CC BY 4.0）。仅供科普，不构成医疗建议。')
ATTRIBUTION_FEMALE = ('女性人体模型：HuBMAP Human Reference Atlas（CC BY 4.0）与 BoneHub Educational Atlas / '
                      'Visible Human Female（CC BY 4.0），经 Anatomy Studio（MIT，基于 Human-Atlas）处理；器官模型：Haola Organ Lab（北京好啦科技有限公司，https://www.ihaola.com.cn/，MIT / CC BY 4.0）。'
                      'Courtesy of the U.S. National Library of Medicine; NLM does not endorse this work. 仅供科普，不构成医疗建议。')
ATTRIBUTION = ATTRIBUTION_MALE


def add_png_metadata(path, sex='male'):
    """给 Chromium 截出的 PNG 补写署名元数据（Pillow 缺失时跳过）"""
    try:
        from PIL import Image, PngImagePlugin
    except Exception:
        return
    im = Image.open(path)
    info = PngImagePlugin.PngInfo()
    info.add_text('Software', 'anatomy-hybrid export_plates.py')
    cr = 'HuBMAP HRA & BoneHub/VHF (CC BY 4.0); Haola Organ Lab (北京好啦科技有限公司)' if sex == 'female' else 'BodyParts3D (c) DBCLS, CC BY 4.0; Haola Organ Lab (北京好啦科技有限公司)'
    attr = ATTRIBUTION_FEMALE if sex == 'female' else ATTRIBUTION_MALE
    info.add_text('Copyright', cr)
    info.add_text('License', 'CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)')
    info.add_text('Attribution', attr)
    im.save(path, pnginfo=info)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--describe', action='store_true', help='输出 JSON 能力清单与可用器官 ID（不启动浏览器）')
    ap.add_argument('--url', default=DEFAULT_URL)
    ap.add_argument('--organs', default='all', help="逗号分隔（支持单复数/中文别名）；all=全身+全部器官；空串 '' 表示不单独导出器官")
    ap.add_argument('--sex', default='male', choices=['male', 'female'], help='female=女性身体层与器官集')
    ap.add_argument('--size', default='1080x1920')
    ap.add_argument('--body', default='both', choices=['both', 'skeleton', 'glass', 'none'])
    ap.add_argument('--bg', default='transparent', choices=['transparent', 'dark', 'light'])
    ap.add_argument('--view', default='focus', choices=['focus', 'full'])
    ap.add_argument('--states', default=None, help='多器官状态：liver:warn,lungs:warn,heart:ok')
    ap.add_argument('--dimOthers', type=float, default=None, help='未列出器官的透明度（默认 0.12）')
    ap.add_argument('--load', type=float, default=None, help='P1 负荷 0..1（脂肪肝 / 心肺联动）')
    ap.add_argument('--frontRibs', type=float, default=None, help='前侧肋骨不透明度系数 0..1（0=隐藏）')
    ap.add_argument('--time', type=float, default=0.6, help='冻结时间 t（秒），保证确定性')
    ap.add_argument('--shot', default=None, choices=[None, 'fly'], help='fly=全身→器官转场机位')
    ap.add_argument('--organ', default=None, help='配合 --shot fly 的单个器官 id（支持别名）')
    ap.add_argument('--seq', action='store_true', help='逐帧序列（配合 --shot fly --dur --fps）')
    ap.add_argument('--dur', type=float, default=1.5)
    ap.add_argument('--fps', type=int, default=30)
    ap.add_argument('--t', type=float, default=0.5, help='fly 单帧的 t 值（0..1）')
    ap.add_argument('--out', default=str(ROOT / 'exports' / 'plates'))
    ap.add_argument('--prefix', default='')
    args = ap.parse_args()
    if args.describe:
        payload = {
            'tool': 'anatomy-hybrid/scripts/export_plates.py',
            'catalog': str(CATALOG_PATH) if CATALOG_PATH.exists() else None,
            'sexes': {
                'male': [x for x in ORGANS if x != 'all'],
                'female': [x for x in ORGANS_FEMALE if x != 'all'],
            },
            'load_supported': ['liver', 'heart', 'lungs'],
            'states_allowed': ['ok', 'warn', 'alert'],
            'body_modes': ['both', 'skeleton', 'glass', 'none'],
            'bg_modes': ['transparent', 'dark', 'light'],
            'alias_tolerance': True,
            'attributions': {
                'male': ATTRIBUTION_MALE,
                'female': ATTRIBUTION_FEMALE,
            },
        }
        print(json.dumps(payload, ensure_ascii=False, indent=2))
        return

    all_list = ORGANS_FEMALE if args.sex == 'female' else ORGANS
    resolved_states = resolve_states(args.states, all_list, args.sex)
    if args.shot == 'fly':
        if not args.organ or args.organ.strip().lower() in ('all', '全身'):
            raise SystemExit('--shot fly 需要 --organ <id>')
        fly_oid = resolve_organ_id(args.organ, all_list, args.sex, allow_all=False)
        ids = []
    else:
        fly_oid = None
        if args.organs.strip() == '':
            ids = ['']
        elif args.organs.strip().lower() in ('all', '全身'):
            ids = all_list
        else:
            ids = [resolve_organ_id(x, all_list, args.sex) for x in args.organs.split(',') if x.strip()]

    w, h = (int(x) for x in args.size.lower().split('x'))
    out = Path(args.out); out.mkdir(parents=True, exist_ok=True)

    common = f'ui=0&bg={args.bg}&body={args.body}&time={args.time}' + ('&sex=female' if args.sex == 'female' else '')
    if resolved_states: common += f'&states={resolved_states}'
    if args.dimOthers is not None: common += f'&dimOthers={args.dimOthers}'
    if args.load is not None: common += f'&load={args.load}'
    if args.frontRibs is not None: common += f'&frontRibs={args.frontRibs}'
    omit = args.bg == 'transparent'

    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser = p.chromium.launch(args=['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'])
        ctx = browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1)
        page = ctx.new_page()
        if args.shot == 'fly':
            oid = fly_oid
            page.goto(f'{args.url}?{common}', wait_until='domcontentloaded')
            page.wait_for_function('window.__ready === true', timeout=120000)
            if args.seq:
                n = max(2, int(round(args.fps * args.dur)))
                d = out / f'{oid}_fly'
                d.mkdir(parents=True, exist_ok=True)
                for i in range(n):
                    tt = i / (n - 1)
                    page.evaluate(f'window.__hybrid.setFly("{oid}", {tt})')
                    page.wait_for_timeout(40)
                    f = d / f'frame_{i:04d}.png'
                    page.screenshot(path=str(f), omit_background=omit)
                    add_png_metadata(str(f), args.sex)
                print(f'fly seq {oid}: {n} frames ({args.fps}fps {args.dur}s, t=0..1) → {d}')
            else:
                page.evaluate(f'window.__hybrid.setFly("{oid}", {args.t})')
                page.wait_for_timeout(60)
                f = out / f'{args.prefix}{ZH.get(oid, oid)}_fly_{oid}_t{args.t:.2f}.png'
                page.screenshot(path=str(f), omit_background=omit)
                add_png_metadata(str(f), args.sex)
                print('saved', f)
        else:
            for oid in ids:
                if oid == '':
                    q = f'?{common}'
                elif oid == 'all':
                    q = f'?{common}&_=all'
                else:
                    sel = f'solo={oid}' if args.view == 'full' else f'organ={oid}'
                    q = f'?{common}&{sel}'
                page.goto(args.url + q, wait_until='domcontentloaded')
                page.wait_for_function('window.__ready === true', timeout=120000)
                page.wait_for_timeout(1200 if (args.view == 'focus' and oid not in ('all', '')) else 500)
                if oid == 'all':
                    name = f'{args.prefix}全身_all.png'
                elif oid == '':
                    name = f'{args.prefix}状态图_states.png' if resolved_states else f'{args.prefix}export.png'
                else:
                    name = f'{args.prefix}{ZH.get(oid, oid)}_{oid}.png'
                path = str(out / name)
                page.screenshot(path=path, omit_background=omit)
                add_png_metadata(path, args.sex)
                print('saved', path, f'(bg={args.bg}, view={args.view}, body={args.body})')
        browser.close()


if __name__ == '__main__':
    main()
