import * as T from './three.module.js'
import { paddleRadius } from './physics.js'

export const gripLength = 0.5
export const gripHeight = 0.46
export const paddleHeight = 0.37
export const rubberOffset = 0.035
export const rubberDepth = 0.047

// 表はローカルの−Z。芯板と両面のラバーを平らな楕円盤で重ねる。
const face = new T.CylinderGeometry(1, 1, 2, 64).rotateX(Math.PI / 2)
const graphite = 0x152031
function piece(parent, geometry, color, z = 0) {
  const obj = new T.Mesh(geometry, new T.MeshStandardMaterial({ color, roughness: 0.66 }))
  obj.castShadow = true
  obj.position.z = z
  parent.add(obj)
  return obj
}
const grip = new T.Shape()
grip.moveTo(-0.059, -0.695)
grip.bezierCurveTo(-0.042, -0.52, -0.057, -0.39, -0.059, -0.325)
grip.quadraticCurveTo(0, -0.287, 0.059, -0.325)
grip.bezierCurveTo(0.057, -0.39, 0.042, -0.52, 0.059, -0.695)
grip.quadraticCurveTo(0, -0.709, -0.059, -0.695)
const handle = new T.ExtrudeGeometry(grip, {
  depth: 0.08, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 4, curveSegments: 8,
}).center()
const stripe = new T.BoxGeometry(0.014, 0.373, 0.105)
function addHandle(group) {
  piece(group, handle, 0x142132).position.y = -0.505
  for (const s of [-1, 1])
    piece(group, stripe, 0xe9ae75).position.set(s * 0.029, -0.505, 0)
}

export function paddle(z) {
  const pivot = new T.Group()
  const group = new T.Group()
  pivot.add(group)
  pivot.position.set(0, 1.55, z)
  if (z > 0) group.position.y = gripHeight
  addHandle(group)
  piece(group, face, 0xffc886).scale.set(paddleRadius, paddleHeight, rubberOffset)
  for (const side of [-1, 1]) {
    const rubber = piece(group, face, side < 0 ? 0xdd1324 : graphite, side * (rubberOffset + rubberDepth / 2))
    rubber.material.roughness = 0.58
    rubber.scale.set(0.321, 0.365, rubberDepth / 2)
  }
  return pivot
}
