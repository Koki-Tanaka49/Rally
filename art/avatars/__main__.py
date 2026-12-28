"""アバターを作り、public/avatars/<名前>.bin に書き出す。

  python art/avatars            すべて
  python art/avatars ace neon   名前を渡したものだけ
"""
import importlib
import sys
from pathlib import Path

names = ['ace', 'panda', 'comet', 'neon', 'kitsune', 'clock', 'magma', 'jinrai', 'hyoka', 'ryuga']
if __name__ == '__main__':
    from studio import make
    out = Path(__file__).parent.parent.parent / 'public/avatars'
    for name in sys.argv[1:] or names:
        make(importlib.import_module(name).avatar, out)
