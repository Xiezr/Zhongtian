#!/usr/bin/env python3
"""Forma 资产流水线：assets_src/forma/*.forma -> assets/forma/*.glb(+.glb.js).

用法：
  python scripts/build_forma_assets.py
  python scripts/build_forma_assets.py --only waystone

Forma 是 GPL-3.0-or-later 的离线建模工具；本脚本只调用它的 CLI，
不把 Forma 二进制/代码打进运行期。产出 GLB 走现有 three.js 管线。
"""
import argparse
import base64
import hashlib
import json
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets_src' / 'forma'
OUT = ROOT / 'assets' / 'forma'


def forma_cmd():
    exe = shutil.which('forma')
    if exe:
        return [exe]
    npx = shutil.which('npx') or shutil.which('npx.cmd')
    if not npx:
        raise SystemExit('找不到 forma / npx；先安装 Node，或把 forma 放进 PATH')
    return [npx, '-y', 'forma-3d']


def build_one(cmd, src, out_dir):
    name = src.stem
    glb = out_dir / (name + '.glb')
    js = out_dir / (name + '.glb.js')
    print(f'[forma] {src.name} -> {glb.relative_to(ROOT).as_posix()}')
    p = subprocess.run(cmd + ['eval', '--strict', '--out', str(glb), str(src)], cwd=str(ROOT))
    if p.returncode != 0:
        raise SystemExit(f'forma eval 失败：{src} (exit {p.returncode})')
    raw = glb.read_bytes()
    if len(raw) < 12 or raw[:4] != b'glTF':
        raise SystemExit(f'不是 GLB：{glb}')
    b64 = base64.b64encode(raw).decode('ascii')
    js.write_text(
        '(function(g){g.__FORMA_GLB=g.__FORMA_GLB||{};g.__FORMA_GLB['
        + json.dumps(name, ensure_ascii=False) + ']="' + b64 + '";})(window);\n',
        encoding='utf-8', newline='\n')
    return {
        'name': name,
        'source': src.relative_to(ROOT).as_posix(),
        'glb': glb.relative_to(ROOT).as_posix(),
        'js': js.relative_to(ROOT).as_posix(),
        'bytes': len(raw),
        'sha256': hashlib.sha256(raw).hexdigest(),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', default='', help='只构建某个 stem')
    args = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    sources = sorted(SRC.glob('*.forma'))
    if args.only:
        sources = [s for s in sources if s.stem == args.only]
    if not sources:
        raise SystemExit(f'没有 .forma 源：{SRC}')
    cmd = forma_cmd()
    manifest = OUT / 'manifest.json'
    rows_by = {}
    if manifest.exists():
        try:
            for r in json.loads(manifest.read_text(encoding='utf-8')).get('assets', []):
                rows_by[r.get('name', '')] = r
        except Exception:
            rows_by = {}
    for s in sources:
        r = build_one(cmd, s, OUT)
        rows_by[r['name']] = r
    rows = [rows_by[k] for k in sorted(rows_by) if k]
    manifest.write_text(json.dumps({'generator': 'forma', 'assets': rows}, ensure_ascii=False, indent=2) + '\n',
                        encoding='utf-8', newline='\n')
    print(f'[forma] OK {len(rows)} 件 -> {manifest.relative_to(ROOT).as_posix()}')
    for r in rows:
        print('  %-12s %6d B  %s' % (r['name'], r['bytes'], r['glb']))


if __name__ == '__main__':
    main()
