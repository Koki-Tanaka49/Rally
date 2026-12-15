import * as T from './three.module.js'

// 正面図の輪郭を中心面の前後へ押し出す。原点は設計した取付位置に残す。
export function plate(points, thickness, bevel) {
  const outline = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)))
  const depth = thickness - 2 * bevel
  return new T.ExtrudeGeometry(outline, {
    depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2,
  }).translate(0, 0, -depth / 2)
}
