// 会場の広告面。広告のSDKや協賛の絵は、place() で名前を指定して入れる。何も入っていない面には募集の文字を出す。
// size は絵を置く所の縦横の比。球が見えにくくなるので、地の色はオレンジと白を避けて暗くする。
export const slots = {
  arena: { size: [1024, 128], ground: '#122a63', mark: '#8fe3ee' },
  'tokyo-left': { size: [1024, 602], ground: '#122a63', mark: '#8fe3ee' },
  'tokyo-right': { size: [682, 438], ground: '#0c4a45', mark: '#a5f0cf' },
  'tokyo-center': { size: [406, 628], ground: '#17405e', mark: '#ffe08a' },
  'forest-left': { size: [660, 320], ground: '#6d4c2e', mark: '#e2cfa4' },
  'forest-right': { size: [660, 320], ground: '#6d4c2e', mark: '#e2cfa4' },
  'sea-left': { size: [370, 388], ground: '#9c1c27', mark: '#fbf8f0' },
  'sea-right': { size: [370, 388], ground: '#14508f', mark: '#fbf8f0' },
  'sea-buoy': { size: [320, 168], ground: '#0c4a45', mark: '#a5f0cf' },
  'sky-plane': { size: [1680, 270], ground: '#5c1230', mark: '#ffc2cf' },
  'sky-airship': { size: [360, 100], ground: '#3a1c66', mark: '#d9c2ff' },
  'space-ufo': { size: [1024, 544], ground: '#122a63', mark: '#8fe3ee' },
  'space-cargo': { size: [900, 270], ground: '#5c1230', mark: '#ffc2cf' },
}
export const vacant = { title: '広告募集中！', line: 'あなたの広告をここに' }

const placed = new Map()
/**
 * 広告面に絵を入れる。image は canvas に描ける画像（img、canvas、ImageBitmap）で、読み込みを終えてから渡す。
 * 外部の画像は CORS の許可が要る。絵には「広告」の札が付く。image を省くと募集の文字へ戻る。
 * 画面が替わるのは、次に点が入ってから球が出るまでの間。
 */
export function place(name, image) {
  if (!(name in slots)) throw new Error('Unknown slot: ' + name)
  if (image) placed.set(name, image)
  else placed.delete(name)
}
export const imageIn = name => placed.get(name)

/** 縦横の比を保って、w × h の中央に収める。 */
export function fit(image, w, h) {
  const wide = image.naturalWidth || image.width, high = image.naturalHeight || image.height
  const scale = Math.min(w / wide, h / high)
  return { x: (w - wide * scale) / 2, y: (h - high * scale) / 2, w: wide * scale, h: high * scale }
}
