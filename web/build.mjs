import { build } from 'esbuild'
import { copyFile, mkdir, rm } from 'node:fs/promises'

await rm('dist', { recursive: true, force: true })
await mkdir('dist')
for (const file of [
  'index.html', 'safety.js', 'phone.html', 'style.css', 'game.js', 'phone.js', 'sound.js', 'motion.js',
  'arena.js', 'athlete.js', 'duel.js', 'equipment.js', 'model.js', 'physics.js',
  'matchpoint.jpg', 'spectator.js', 'rally.mp3', 'cheer.mp3', 'contacts.wav',
]) await copyFile('public/' + file, 'dist/' + file)
for (const file of ['three.module.js', 'three.core.js'])
  await copyFile('node_modules/three/build/' + file, 'dist/' + file)
await build({
  entryPoints: ['web/connection.js'], outfile: 'dist/connection.js',
  bundle: true, minify: true, format: 'esm',
})
