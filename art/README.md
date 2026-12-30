# 画づくりの素材

ゲーム画面の会場、選手、用具はすべてこのフォルダーのスクリプトから作っています。外部の3Dモデル、写真、テクスチャは、次の2つのほかは使っていません。宇宙のステージの街明かり、雲、陸の色、星の位置は観測データです（[出典](#宇宙)）。アバターの服の下の体は、CC0で公開されている人体の形を土台にしています（[出典](#アバター)）。

| 出力（`public/`） | 作るもの | スクリプト |
| --- | --- | --- |
| `models.bin` | 選手ロボット、台、ネット支柱、ラケットの柄 | `robot.py`（造形の道具は `sdf.py`） |
| `stands.webp` / `stands-up.webp` / `stands-down.webp` | 客席。静かなとき、歓声の2コマ | `crowd.py` で観客を造形し、`stadium.py` でレンダリング |
| `surroundings.webp` | 選手と用具に映り込む会場の全天球画像 | `stadium.py env` |
| `light-court.webp` / `light-table.webp` | 床と天板のライトマップ | `stadium.py court` / `table` |
| `title.webp` / `versus.webp` / `share.jpg` | トップと対人戦の背景、リンクを共有したときの画像 | `poses.json` の構図を `pose.mjs` で姿勢に直し、`keyart.py` でレンダリング |
| `logo-*.svg` | ロゴ。レコードの溝を刻んだラケットの記号と、線で描いた文字 | SVG を直接編集する。書体は使っていない |
| `rubber.webp` / `grip.webp` | スマホ画面にするラケットの赤い面と、下端の柄 | `face.py` |
| `rally.webp` | ラリーチャレンジの背景 | 以前のトップ画像 `docs/images/matchpoint.jpg` を縮小 |
| `sky-*.webp` / `sea-*.webp` / `forest-*.webp` | 空・海・森のステージ。遠景、足元、日陰の濃さ、全天球 | `nature.py`（雲と山は `clouds.py`、足元と木立は `nature_sets.py`、草木は `woods.py`） |
| `space-*.webp` / `space-stars.bin` | 宇宙のステージ。天の川、地表と雲、街明かり、足元、日陰の濃さ、全天球、星の一覧 | `space.py`（足元は `nature_sets.py`） |
| `tokyo-*.webp` / `tokyo-city.bin` | 東京のステージ。街の正面と広角、大型ビジョンの絵、歩く人、足元、日陰の濃さ、全天球、建物の形 | `tokyo.py`（看板とビジョンの絵は `signs.py`、足元は `nature_sets.py`） |
| `welcome.mp4` / `welcome.webp` | スマホだけで開いた人への案内。試合画面と、同じ動きのスマホを重ねた10秒の繰り返しと、その最初のコマ | 試合画面をコマ送りで撮影し、Three.js製のスマホとモニターに合成。ゲーム名は会場とスマホの面に写るだけで、文字は入れていない。撮影の道具はここにはない |
| `beat.mp3` / `beat-hype.mp3` | リズムスマッシュの曲と、連続で決めている間だけ重ねる音 | `beat.py`。拍と和音は `public/rhythm.js` から読む |
| `venue-*.webp` | ステージ選択の見本 | 試合画面のスクリーンショット |
| `ui.woff2` / `display.woff2` | 見出しと得点の書体 | `fonts.py` で使う文字だけを抜き出す |
| `apple-touch-icon.png` / `icon-192.png` | スマホのホーム画面のアイコン | `icon.svg` を `icon.mjs` で書き出す。タブ用の `favicon.svg` は、小さくても見えるように溝を省いて別に描いている |
| `guide-*.webp` | スマホの握り、トス、フォア、バック | 制作時のThree.js製の右手モデル（ゲーム本体とは別）を正投影。打球は動作の0・50・100%を並べ、端末の先端軌道を矢印にして1208×604で出力。握りとトスの端末画面は、文字のない球の絵に描き直している |

## 作り直す

Python 3.13 と、Blender 本体を Python から呼べる `bpy` を使います。

```sh
python3.13 -m venv .venv
.venv/bin/pip install bpy==5.3.1 scikit-image fast-simplification scipy pillow fonttools brotli
.venv/bin/python art/robot.py
.venv/bin/python art/crowd.py
sh art/render.sh
```

`stadium.py` は小さく速く試せます。例: `python art/stadium.py idle /tmp/preview 0.35 12`（出力先、解像度の倍率、サンプル数）。

- 会場の寸法、光の強さ、撮影位置は `layout.json` にまとめています。`stand`、`court`、`view` を変えたら `public/stage.js` の冒頭の値もそろえてください。背景の画像は撮影位置から3Dの客席へ投影しています。
- 明るさは8bitに圧縮しています。シェーダーでは、客席は `16·c³`、全天球は `64·c⁴`、ライトマップは `4·c^2.2` で戻します。
- 電光表示の文字は Inter Bold（SIL Open Font License 1.1）です。
- 見出しは LINE Seed JP、得点と英字は Barlow Condensed です。どちらも SIL Open Font License 1.1 で、全文は `OFL-*.txt` にあります。画面の文言に新しい漢字を加えたら `fonts.py` で作り直してください。含まれない字は端末の書体で表示されます。

### 森・海・空

雲はレイマーチング、山と島は高さの場、足元と草木は Blender の Cycles で描きます。写真は使っていません。

```sh
.venv/bin/pip install numba
.venv/bin/python art/nature.py sky all art/render/sky
.venv/bin/python art/nature.py sea all art/render/sea
.venv/bin/python art/nature.py forest all art/render/forest 1 48
cp art/render/sky/sky-*.webp art/render/sea/sea-*.webp art/render/forest/forest-*.webp public/
```

4コアのCPUで、空と海は1つ10分前後、森は1時間前後です。出力先の後ろに解像度の倍率とサンプル数を付けると、小さく速く試せます。例: `python art/nature.py sea all /tmp/sea 0.35 16`。

- 太陽の向き、雲、山、もやは `nature.json` にまとめています。撮影位置、画角、太陽の向きと色を変えたら `public/nature.js` の冒頭の値もそろえてください。もやだけなら `nature.py forest grade <出力先>` で描き直さずに変えられます。
- 足元の画は台の影を抜いて描き、台と選手の影はゲーム側で重ねます。`*-shade.webp` は、日なたの画に対する日陰の明るさの比です。
- `forest-leaves.webp` は、葉のすき間から日が当たる場所を真上から焼き付けた画です。選手、台、球に落ちる木漏れ日に使います。
- 明るさは、遠景と足元が `16·c³`、全天球が `64·c⁴` です。
- 海面は画像ではなく、`public/nature.js` のシェーダーが描いています。

### 宇宙

```sh
.venv/bin/pip install numba rasterio h5py fsspec aiohttp
.venv/bin/python art/space.py all art/render/space 1 64
cp art/render/space/space-*.webp art/render/space/space-stars.bin public/
```

最初に観測データを1GBほど取りに行きます。4コアのCPUで、データの取得が数分、描画が15分ほどです。

使っているデータはどれも商用で使えます。

| 使う所 | データ | 提供元 | 利用条件 |
| --- | --- | --- | --- |
| 街明かり | VIIRS 夜間光（2014年11月と12月の月のない夜、`globalnightlight`） | NOAA の観測、Light Every Night（AWS Open Data） | カタログの表記は MIT |
| 雲 | GOES-16 ABI バンド2（2024年10月26日 16時 UTC、`noaa-goes16`） | NOAA | 米国政府の公開データ |
| 陸の色 | Natural Earth II（1:50m） | Natural Earth | パブリックドメイン |
| 8等までの星の位置、明るさ、色 | d3-celestial 0.7.35 の `stars.8.json`（元は XHIP 星表） | Olaf Frohn | BSD 3-Clause（全文は `BSD-d3-celestial.txt`） |

- 雲は大西洋で撮影された実際の雲で、経度をずらして日本の東に置いています。
- 天の川は写真ではなく、銀河の円盤にある星と塵を計算で積み上げた画です。8等より暗い星は、その濃さに合わせて散らしています。
- 地球の丸みと大気、大気光、夜明けの光は `public/nature.js` のシェーダーが描きます。地球の向き、地図の範囲、天の川の傾きを `nature.json` で変えたら、`public/nature.js` の `earth` と `chart` もそろえてください。

### 東京

```sh
.venv/bin/pip install numba
.venv/bin/python art/tokyo.py fonts art/render/tokyo
node art/logo.mjs art/render/tokyo/logo.png
.venv/bin/python art/tokyo.py slides,city,people,env,floor art/render/tokyo 1 36
cp art/render/tokyo/tokyo-*.webp art/render/tokyo/tokyo-city.bin public/
```

4コアのCPUで30分ほどです。`logo.mjs` には Playwright（Chromium）が要ります。

- 街並み、看板、広告、店はすべて架空です。看板には業種の言葉と地名だけを使い、実在の店名、企業名、ロゴ、特定のビルの形は入れていません。言葉を足すときも同じ決まりにしてください。広告に出るのはこのゲームのアバターとロゴです。
- 看板の書体は Dela Gothic One、RocknRoll One、Reggae One、Yusei Magic、Mochiy Pop One、Kaisei Decol、Zen Kaku Gothic New、Shippori Mincho、LINE Seed JP、Bungee、Barlow Condensed、Monoton です。どれも SIL Open Font License 1.1 で、`fonts` が npm の `@fontsource` から取ります。
- 街は撮影位置から1枚に描き、`tokyo-city.bin` の建物の形へ投影します。ビジョン、人、車、信号、電車は `public/tokyo.js` が動かします。横断歩道（`nature.json` の `crossings`）と、ビジョンの絵の並び（`signs.py` の `sheet`）を変えたら、`public/tokyo.js` の `crossings` と `sheets` もそろえてください。
- 球が通る中央の看板は、`tokyo.py` の `calm` が寒色で暗めのものに替え、仕上げの `dim` でさらに少し沈めます。オレンジの球を見失わないためです。
- もや、にじみ、中央の暗さは、`tokyo.py grade <出力先>` で描き直さずに変えられます。

### アバター

`avatars/` の1ファイルが1体です。人の顔はどのアバターでも、面、ヘルメット、フードの影などで隠します。

1. **体**: `human.py` が、筋肉の付き方や太さを指定した人の体を、ゲームの骨格（`rig.py`）の姿勢に合わせます。胴と手足は継ぎ目のない1つの形です。
2. **服**: `garments.py` が体より少し大きく裁った布を着せ、`drape.py` が重力で垂らして、しわを作ります。計算した布は `render/drape/` に残り、形を変えなければ次から使い回します。
3. **硬い部品、手、靴、髪**: `kit.py` と `../sdf.py`、`hands.py`、`shoes.py`、`hair.py`。
4. **素材**: `cloths.py` に、布、革、うろこ、岩、織り柄などの凹凸と塗り分けがあります。
5. **書き出し**: `studio.py` が、細かな形を三角形に減らして展開し、色、凹凸、影、粗さを2048×2048の画像3枚に焼き込みます。`detail` で三角形の多さ、`quality` で画像の画質を変えられます。
6. **体型**: 焼き終えた形を、`physique.py` が胴の幅と厚み、手足の長さと太さ、頭の大きさごと、そのアバターの体型へ移します。骨の長さは `public/looks.js` の `form` と同じ値にそろえます。打つ位置と届く範囲は、体型にかかわらず全員同じです。

服や手足がひじやひざで曲がる重みは `rig.py` と `public/skeleton.js`、布と髪の揺れは `public/streamer.js`、毛並みは `public/models.js` の `fluff`、顔の光は `public/looks.js` にあります。姿勢の急な飛びは `public/settle.js` がならします。

```sh
.venv/bin/pip install numba xatlas embreex
```

```sh
cd art/avatars
../../.venv/bin/python . ace panda     # 名前を省くと10体すべて
node portraits.mjs ace panda           # 選ぶ画面の絵。名前を省くとアニメーションと球も含めてすべて
```

できたファイルは `public/avatars/` に入ります。`portraits.mjs` には Playwright（Chromium）が要ります。名前、希少さ、並び順は `public/catalog.js`、動きは `public/emotes.js`、球のエフェクトは `public/trail.js` で変えます。1体1〜2分です。

体の土台の `human.npz` は、MakeHuman / MPFB2 の標準の体（[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)、商用可、表示不要）から、頂点、体形の差、骨の重みだけを抜き出したものです。服、鎧、頭などの見える形は、このゲームのために作りました。

### キービジュアル

`pose.mjs` には Playwright（Chromium）が要ります。ゲームと同じ骨格で姿勢を決めるので、画面の選手と形がそろいます。

```sh
.venv/bin/python art/robot.py --full
node art/pose.mjs
.venv/bin/python art/stadium.py title art/render 0.93 60
.venv/bin/python art/stadium.py versus art/render 0.93 60
```

4コアのCPUで1枚5〜10分です。できた `art/render/*.png` を品質80前後の WebP にして `public/` に置きます。

`share.jpg` は `title.png` にロゴを重ね、1200×630に切り抜いた画像です。

### ゲーム名を変える

`public/name.js` の `gameName` を変えると、題名、日英の文言、共有の表示、試合中の会場と用具の文字がすべて変わります。ロゴは、新しい名前の `logo-*.svg` を置くまで得点の書体の文字になります。画像に写る名前は次の手順で描き直します。

1. `pose.mjs` と、`stadium.py` の `title` / `versus` を上の手順で実行し、`public/` に置く。
2. `sh art/render.sh` で客席と映り込みを描き直す。
3. `venue-*.webp` と `welcome.mp4` / `welcome.webp` を撮り直す。

### スマホのラケット面

```sh
.venv/bin/python art/face.py art/render 48
cp art/render/rubber.webp art/render/grip.webp public/
```

4コアのCPUで約3分です。`public/style.css` の `--grip` が、画面の下端に見せる柄の高さです。
