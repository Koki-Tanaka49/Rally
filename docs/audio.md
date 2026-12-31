# 音源とクレジット

[READMEに戻る](../README.md)

メニュー・準備用の `public/menu.mp3` はこのゲーム用に合成したオリジナル曲です。

試合用の `public/rally.mp3` は「BURST — Playful Mix」（176 BPM、135拍で繰り返し）です。元の音源に、調から外れた低音とラッパ風の音の音程、フレーズだけのイントロ、曲が頭に戻るつなぎ目の修正を加えています。

リズムスマッシュの `public/beat.mp3` と `public/beat-hype.mp3` は、このゲーム用に作ったオリジナル曲（150 BPM）です。[art/beat.py](../art/beat.py) がすべての音を計算で合成していて、録音や既存の曲は使っていません。前者がいつも鳴る土台、後者がコンボに応じて重なる主旋律と金物です。速さ、和音、主旋律は [songs.js](../public/songs.js) の `bounce` にまとめてあり、球の弾む拍も同じ値から決まります。曲を変えたら `beat.py` を実行し直します。

リズムスマッシュの「BURST」は `rally.mp3` をそのまま使います。131拍目で67拍目に戻し、静かな所と盛り上がりをもう一度通してから終えます。譜面は [songs.js](../public/songs.js) の `scores` に、1小節を16に分けて書いてあります。`rally.mp3` を差し替えて拍の位置や構成が変わったら、`head`、`cuts`、`parts`、`scores` を直してください。

通常打球は Freesound の el_boss による[ラバー付きラケットの録音](https://freesound.org/people/el_boss/sounds/628635/)（[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)）です。0.249、1.186、2.268秒付近の3打を加工した既存の音を `public/contacts.wav` の先頭0.6秒にそのまま収録しています。

続く台のバウンド3音、強打、空振り（各0.2秒）と末尾のスマッシュ（0.42秒）は、OpenAIのSoundプラグインで生成し、切り出しと音量調整、フェード処理を行いました。プレイヤーの打球はスマッシュ判定を優先し、それ以外は球種を問わずスイングのパワーが90%以上なら強打音を使います。

得点時の `public/cheer.mp3` は、Freesound の tylermyers1992 による[球場の歓声](https://freesound.org/people/tylermyers1992/sounds/649156/)と Sadiquecat による[拍手](https://freesound.org/people/Sadiquecat/sounds/777709/)の高音質プレビューを切り出し、ミックスしてフェードをかけています。どちらも [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) です。

勝敗ボイス（`win.mp3`、`lose.mp3`、`p1.mp3`、`p2.mp3`）は、[Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M)（モデルは Apache 2.0）の男性音声 `am_michael` で生成し、テンポと音程を上げ、短いエコーを加えて音量を調整しました。ゲームには生成した音声のみを収録しています。
