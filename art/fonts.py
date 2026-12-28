"""画面で使う文字だけを抜き出した書体を public/ に書き出す。

  npm pack @fontsource/line-seed-jp @fontsource/barlow-condensed @fontsource/racing-sans-one を展開したフォルダーを渡す:
  python art/fonts.py <line-seed-jp/package> <barlow-condensed/package> <racing-sans-one/package>

いずれも SIL Open Font License 1.1。大会に登録した名前など、含まれない漢字は端末の書体で表示される。
"""
import re
import sys
from pathlib import Path

from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont

root = Path(__file__).parent.parent
seed, barlow, racing = map(Path, sys.argv[1:4])
text = ''
for name in ('public/index.html', 'public/phone.html', 'public/game.js', 'public/practice.js', 'public/guide.js', 'public/phone.js', 'public/welcome.js', 'public/english.js', 'web/connection.js'):
    source = (root / name).read_text()
    text += re.sub(r'^\s*//[^\n]*|<!--.*?-->', '', source, flags=re.M | re.S)
chars = {ord(c) for c in text if ord(c) > 0x7e}
chars |= set(range(0x3041, 0x3097)) | set(range(0x30a1, 0x30ff)) | set(range(0x20, 0x7f))
chars |= {ord(c) for c in '、。・「」（）！？…％：＋－×〜ー'}


def cut(sources, target, codes, features=('kern',), rename=None):
    font = Merger().merge([str(s) for s in sources]) if len(sources) > 1 else TTFont(sources[0])
    options = subset.Options(flavor='woff2', layout_features=list(features), hinting=False, name_IDs=['*'])
    tool = subset.Subsetter(options)
    tool.populate(unicodes=codes)
    tool.subset(font)
    for record in font['name'].names if rename else ():
        if record.nameID in (1, 3, 4, 6, 16):
            record.string = rename
    font.flavor = 'woff2'
    font.save(root / 'public' / target)
    have = set(font.getBestCmap())
    print(target, len(have), (root / 'public' / target).stat().st_size)
    return have


# 配布元は文字の種類ごとにファイルを分けている。欧文と記号は latin と extra に入っている。
have = cut([seed / f'files/line-seed-jp-{part}-800-normal.woff2' for part in ('japanese', 'latin', 'extra')], 'ui.woff2', chars)
print('含まれない文字:', ''.join(chr(c) for c in sorted(chars - have)))
cut([barlow / 'files/barlow-condensed-latin-800-italic.woff2'], 'display.woff2', set(range(0x20, 0x7f)) | {0x2013, 0xd7}, ('kern',))
# 元の書体名は予約されていて、加工したものには使えない。
cut([racing / 'files/racing-sans-one-latin-400-normal.woff2'], 'logo.woff2', set(range(0x20, 0x7f)), rename='Logo')
