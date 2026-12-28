// 選べる見た目と動きの一覧。並び順は画面の順番、rank は希少さ。
export const ranks = ['ノーマル', 'レア', 'エピック', 'レジェンド']
export const avatars = [
  { id: 'robot', name: 'ロボット', rank: 0, line: '表情がバイザーに映る、いつもの相棒' },
  { id: 'ace', name: 'エース', rank: 0, line: 'フードの奥で目を光らせる熱血選手' },
  { id: 'panda', name: 'パンパン', rank: 1, line: 'はっぴ姿の、もふもふのパンダ' },
  { id: 'comet', name: 'コメット', rank: 1, line: '金色のバイザーが輝く宇宙飛行士' },
  { id: 'neon', name: 'ネオン', rank: 1, line: 'ネコ耳のヘルメットに表情を映す、夜の街のプレイヤー' },
  { id: 'kitsune', name: '白狐', rank: 2, line: '狐の面で素顔を隠した、三つの尾の使い手' },
  { id: 'clock', name: 'クロック卿', rank: 2, line: '文字盤の顔を持つ、時計仕掛けの紳士' },
  { id: 'magma', name: 'マグマ', rank: 2, line: '岩の割れ目から溶岩がのぞく巨人' },
  { id: 'jinrai', name: '迅雷', rank: 3, line: '稲妻の前立てを掲げた漆黒の鎧武者' },
  { id: 'hyoka', name: '氷華', rank: 3, line: '砕けない氷をまとう、極北の騎士' },
  { id: 'ryuga', name: '龍牙', rank: 3, line: '翡翠のうろこと黄金の角を持つ龍人' },
]
export const emotes = [
  { id: 'beckon', name: 'かかってこい', rank: 0, line: '半身に構え、指先で相手を誘う' },
  { id: 'bow', name: '一礼', rank: 0, line: '腕を大きく払い、紳士のように頭を下げる' },
  { id: 'shuffle', name: 'シャッフル', rank: 1, line: '床を滑るステップを踏み、ぴたりと止まる' },
  { id: 'spin', name: '指先スピン', rank: 1, line: '指の上でラケットを高速で回し、つかみ取る' },
  { id: 'skycatch', name: 'スカイキャッチ', rank: 1, line: 'ラケットを投げ上げ、一回転して頭上でつかむ' },
  { id: 'freeze', name: '逆立ちフリーズ', rank: 2, line: '片手で逆さに立ち、足を開いて止まる' },
  { id: 'levitate', name: '浮遊瞑想', rank: 2, line: '足を組んで宙に浮き、ラケットが周りを回る' },
  { id: 'flash', name: '居合一閃', rank: 3, line: '腰に構えて間を取り、光の軌跡を残して抜ける' },
  { id: 'thunder', name: '雷鳴着地', rank: 3, line: '高く跳び、雷とともに床を打つ' },
  { id: 'throne', name: '玉座', rank: 3, line: '指を鳴らすと光の玉座が現れ、足を組んで座る' },
]
// 球のエフェクト。avatar は、「アバターに合わせる」を選んだときに使う組み合わせ。
export const balls = [
  { id: 'gale', name: '疾風', rank: 0, avatar: 'ace', line: '風を切る青い筋が、球の後ろに走る' },
  { id: 'bamboo', name: '笹舞', rank: 1, avatar: 'panda', line: '笹の葉が、つるの間を舞い落ちる' },
  { id: 'stardust', name: '星くず', rank: 1, avatar: 'comet', line: '紫の星雲に、金色の星がまたたく' },
  { id: 'neon', name: 'ネオンライン', rank: 1, avatar: 'neon', line: '桃色と水色の光の線路を描く' },
  { id: 'foxfire', name: '狐火', rank: 2, avatar: 'kitsune', line: '青い炎がゆらめき、火の玉が昇る' },
  { id: 'gears', name: '黄金の歯車', rank: 2, avatar: 'clock', line: '金の目盛りを刻み、歯車をこぼす' },
  { id: 'lava', name: '溶岩', rank: 2, avatar: 'magma', line: '割れた岩から、火の粉が降る' },
  { id: 'rainbow', name: '虹色', rank: 3, line: '七色の帯をかけ、球の縁も虹色に変わる' },
  { id: 'bolt', name: '稲妻', rank: 3, avatar: 'jinrai', line: '金と青の稲妻が、球を追って走る' },
  { id: 'ice', name: '氷晶', rank: 3, avatar: 'hyoka', line: '砕けた氷の帯から、結晶が散る' },
  { id: 'dragon', name: '双龍', rank: 3, avatar: 'ryuga', line: '翡翠と黄金の龍が、絡み合って飛ぶ' },
]
// 動きを見せる3つの場面。auto は毎回違う動き、none は見せない。
export const scenes = { intro: '登場', point: '得点', win: '勝利' }
export const plain = { avatar: 'robot', intro: 'auto', point: 'auto', win: 'auto', ball: 'auto' }

// 体型から作り直している間、選べなくしておくアバター。
export const remaking = new Set(['ace', 'comet', 'kitsune', 'clock', 'jinrai', 'hyoka', 'ryuga'])
/** 持っているか。作り直し中のもの以外は、全部を開放している。販売を始めるときは、ここで持ち物と照らし合わせる。 */
export const owned = id => !remaking.has(id)

const motions = new Set(['auto', 'none', ...emotes.map(emote => emote.id)])
const trails = new Set(['auto', 'none', ...balls.map(ball => ball.id)])
const bodies = new Set(avatars.map(avatar => avatar.id))
/** 選んだ組み合わせを、保存と通信に使う短い文字にする。 */
export const pack = style => [style.avatar, style.intro, style.point, style.win, style.ball].join()
/** 知らない名前や持っていないものは、標準に戻して読む。 */
export function unpack(text) {
  const [avatar, ...picks] = String(text ?? '').split(',')
  const style = { ...plain }
  if (bodies.has(avatar) && owned(avatar)) style.avatar = avatar
  Object.keys(scenes).forEach((scene, i) => {
    if (motions.has(picks[i]) && owned(picks[i])) style[scene] = picks[i]
  })
  if (style.win === 'none') style.win = 'auto'
  const ball = picks[3]
  if (trails.has(ball) && owned(ball)) style.ball = ball
  return style
}
/** その場面で見せる動き。おまかせは seed から決めるので、遠隔対戦の両画面でそろう。 */
export function motionFor(style, scene, seed) {
  const pick = style[scene]
  if (pick === 'none') return
  return pick === 'auto' ? emotes[(seed * 7 + Object.keys(scenes).indexOf(scene) * 3) % emotes.length].id : pick
}
/** 球に付けるエフェクト。標準の球では undefined を返す。 */
export function ballFor({ avatar, ball }) {
  if (ball === 'none') return
  return ball === 'auto' ? balls.find(item => item.avatar === avatar)?.id : ball
}
