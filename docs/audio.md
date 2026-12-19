# 音源とクレジット

[READMEに戻る](../README.md)

メニュー・準備用の `public/menu.mp3` はこのゲーム用に合成したオリジナル曲です。

試合用の `public/rally.mp3` は「RUSH」（136 BPM）です。キック、スネア、ハイハットを含め、すべての音をこのゲーム用に合成しました。

Freesound の el_boss による[ラバー付きラケット](https://freesound.org/people/el_boss/sounds/628635/)と[台で跳ねる球](https://freesound.org/people/el_boss/sounds/628637/)の録音を使用しています。両方とも [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) です。

`public/contacts.wav` の先頭1.2秒は各高音質プレビューから、ラケット（0.249、1.186、2.268秒付近）と台（0.400、0.741、1.055秒付近）の順に3打ずつ切り出したものです。各打は約3ミリ秒前から0.2秒間で、低域と音量を調整し、余韻をフェードさせています。

末尾の0.42秒はスマッシュ音です。el_boss の[硬いラケットの録音](https://freesound.org/people/el_boss/sounds/628636/)（CC0 1.0）から3打を重ね、合成した打撃音、風切り音、反響を加えました。

得点時の `public/cheer.mp3` は、Freesound の tylermyers1992 による[球場の歓声](https://freesound.org/people/tylermyers1992/sounds/649156/)と Sadiquecat による[拍手](https://freesound.org/people/Sadiquecat/sounds/777709/)の高音質プレビューを切り出し、ミックスしてフェードをかけています。どちらも [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) です。

勝敗ボイス（`win.mp3`、`lose.mp3`、`p1.mp3`、`p2.mp3`）は、[Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M)（モデルは Apache 2.0）の男性音声 `am_michael` で生成し、テンポと音程を上げ、短いエコーを加えて音量を調整しました。ゲームには生成した音声のみを収録しています。
