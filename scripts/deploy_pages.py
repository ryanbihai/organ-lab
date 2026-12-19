# -*- coding: utf-8 -*-
"""构建并把 dist/ 发布到当前仓库的 gh-pages 分支（GitHub Pages 源）。

用法（在仓库根目录）:
  python scripts/deploy_pages.py            # 先 npm run prebake + npm run build，再把 dist/ 推到 origin/gh-pages

说明：预烘焙包（~31 MB）不入 main 分支，而是在部署时现场生成并随构建产物进入 gh-pages 分支。
"""
import os, shutil, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def run(args, cwd=ROOT):
    print('+', ' '.join(args))
    subprocess.run(args, cwd=cwd, check=True, shell=(os.name == 'nt'))

def main():
    remote = subprocess.run(['git', 'remote', 'get-url', 'origin'], cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()
    run(['npm', 'run', 'prebake'])
    run(['npm', 'run', 'build'])
    dist = os.path.join(ROOT, 'dist')
    tmp = tempfile.mkdtemp(prefix='organ-lab-pages-')
    try:
        work = os.path.join(tmp, 'site')
        shutil.copytree(dist, work)
        open(os.path.join(work, '.nojekyll'), 'a').close()
        run(['git', 'init', '-q', '-b', 'gh-pages'], cwd=work)
        run(['git', 'config', 'user.name', 'organ-lab-deploy'], cwd=work)
        run(['git', 'config', 'user.email', 'organ-lab-deploy@users.noreply.github.com'], cwd=work)
        run(['git', 'add', '-A'], cwd=work)
        run(['git', 'commit', '-q', '-m', 'Deploy Organ Lab site'], cwd=work)
        run(['git', 'push', '-f', remote, 'HEAD:gh-pages'], cwd=work)
        print('Deployed dist/ to', remote, 'branch gh-pages')
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

if __name__ == '__main__':
    main()
