/**
 * 奥行き z で、画面に収まる左端と右端。サーブの構えとラリーの両方の画角に入る範囲を、画面の縦横比から求める。
 * 数字は game.js の overlook() の、寄りきったときと引ききったときのカメラに合わせてある。
 */
export function span(z, aspect) {
  const wide = Math.min(aspect, 2.2)
  const rally = (10.8 - z) * Math.max(0.268 * wide, 0.3)
  const ready = (12.45 - z) * Math.max(0.231 * wide, 0.216), middle = 1.48 * z / 12.45
  return [Math.max(-rally, middle - ready), Math.min(rally, middle + ready)]
}

/**
 * 画面の端から端まで飛び、向きを変えて戻る周回路。手前を右から左へ、奥を左から右へ進む。
 * (道のり) => { x, z, dx, dz } を返す。dx、dz は進む向き、whole は1周の長さ。
 */
export function circuit(left, right, z, radius) {
  const r = Math.min(radius, (right - left) / 4), a = left + r, b = right - r, leg = b - a, bend = Math.PI * r, whole = 2 * (leg + bend)
  return Object.assign(travel => {
    const d = (travel % whole + whole) % whole
    if (d < leg) return { x: b - d, z: z + r, dx: -1, dz: 0 }
    if (d < leg + bend) {
      const t = (d - leg) / r
      return { x: a - r * Math.sin(t), z: z + r * Math.cos(t), dx: -Math.cos(t), dz: -Math.sin(t) }
    }
    if (d < 2 * leg + bend) return { x: a + d - leg - bend, z: z - r, dx: 1, dz: 0 }
    const t = (d - 2 * leg - bend) / r
    return { x: b + r * Math.sin(t), z: z - r * Math.cos(t), dx: Math.cos(t), dz: Math.sin(t) }
  }, { whole })
}
