# 画づくりの素材

ゲーム画面の会場、選手、用具はすべてこのフォルダーのスクリプトから作っています。外部の3Dモデル、写真、テクスチャは使っていません。

| 出力（`public/`） | 作るもの | スクリプト |
| --- | --- | --- |
| `models.bin` | 選手ロボット、台、ネット支柱、ラケットの柄 | `robot.py`（造形の道具は `sdf.py`） |
| `stands.webp` / `stands-up.webp` / `stands-down.webp` | 客席。静かなとき、歓声の2コマ | `crowd.py` で観客を造形し、`stadium.py` でレンダリング |
| `surroundings.webp` | 選手と用具に映り込む会場の全天球画像 | `stadium.py env` |
| `light-court.webp` / `light-table.webp` | 床と天板のライトマップ | `stadium.py court` / `table` |
| `title.webp` / `versus.webp` | トップ、対人戦の背景 | `poses.json` の構図を `pose.mjs` で姿勢に直し、`keyart.py` でレンダリング |
| `rubber.webp` / `grip.webp` | スマホ画面にするラケットの赤い面と、下端の柄 | `face.py` |
| `rally.webp` | ラリーチャレンジの背景 | 以前のトップ画像 `docs/images/matchpoint.jpg` を縮小 |
| `venue-*.webp` | ステージ選択の見本 | 試合画面のスクリーンショット |
| `ui.woff2` / `display.woff2` | 見出しと得点の書体 | `fonts.py` で使う文字だけを抜き出す |
| `guide-*.webp` | スマホの握り、トス、フォア、バック | 制作時のThree.js製の右手モデル（ゲーム本体とは別）を正投影。打球は動作の0・50・100%を並べ、端末の先端軌道を矢印にして1208×604で出力。握りとトスの端末画面は、文字のない球の絵に描き直している |

## 作り直す

Python 3.13 と、Blender 本体を Python から呼べる `bpy` を使います。

```sh
python3.13 -m venv .venv
.venv/bin/pip install bpy==5.3.1 scikit-image fast-simplification scipy pillow
.venv/bin/python art/robot.py
.venv/bin/python art/crowd.py
sh art/render.sh
```

`stadium.py` は小さく速く試せます。例: `python art/stadium.py idle /tmp/preview 0.35 12`（出力先、解像度の倍率、サンプル数）。

- 会場の寸法、光の強さ、撮影位置は `layout.json` にまとめています。`stand`、`court`、`view` を変えたら `public/stage.js` の冒頭の値もそろえてください。背景の画像は撮影位置から3Dの客席へ投影しています。
- 明るさは8bitに圧縮しています。シェーダーでは、客席は `16·c³`、全天球は `64·c⁴`、ライトマップは `4·c^2.2` で戻します。
- 電光表示の文字は Inter Bold（SIL Open Font License 1.1）です。
- 見出しは LINE Seed JP、得点と英字は Barlow Condensed です。どちらも SIL Open Font License 1.1 で、全文は `OFL-*.txt` にあります。画面の文言に新しい漢字を加えたら `fonts.py` で作り直してください。含まれない字は端末の書体で表示されます。

### キービジュアル

`pose.mjs` には Playwright（Chromium）が要ります。ゲームと同じ骨格で姿勢を決めるので、画面の選手と形がそろいます。

```sh
.venv/bin/python art/robot.py --full
node art/pose.mjs
.venv/bin/python art/stadium.py title art/render 0.93 60
.venv/bin/python art/stadium.py versus art/render 0.93 60
```

4コアのCPUで1枚5〜10分です。できた `art/render/*.png` を品質80前後の WebP にして `public/` に置きます。

### スマホのラケット面

```sh
.venv/bin/python art/face.py art/render 48
cp art/render/rubber.webp art/render/grip.webp public/
```

4コアのCPUで約3分です。`public/style.css` の `--grip` が、画面の下端に見せる柄の高さです。
