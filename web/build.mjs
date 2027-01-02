import { build } from 'esbuild'
import { existsSync } from 'node:fs'
import { copyFile, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'

import { named, logoFile } from '../public/name.js'
import config from '../vercel.json' with { type: 'json' }

const cloudflare = process.argv.includes('--cloudflare')
const out = cloudflare ? 'dist-cloudflare' : 'dist'
await rm(out, { recursive: true, force: true })
await mkdir(out)
for (const file of [
  'name.js', 'safety.js', 'welcome.js', 'welcome.mp4', 'welcome.webp', 'i18n.js', 'english.js', 'style.css', 'game.js', 'phone.js', 'sound.js', 'motion.js',
  'guide.js', 'guide-grip.webp', 'guide-toss.webp', 'guide-fore.webp', 'guide-back.webp',
  'win.mp3', 'lose.mp3', 'p1.mp3', 'p2.mp3',
  'catalog.js', 'looks.js', 'confetti.js', 'emotes.js', 'poses.js', 'streamer.js', 'settle.js', 'skeleton.js', 'eyes.js', 'locker.js', 'trail.js',
  'stage.js', 'notices.js', 'slots.js', 'carriers.js', 'circuit.js', 'picture.js', 'models.js', 'models.bin', 'athlete.js', 'finale.js', 'practice.js', 'rhythm.js', 'songs.js', 'beat.js', 'lights.js', 'replay.js', 'duel.js', 'gimmicks.js', 'mayhem.js', 'tournament.js', 'equipment.js', 'physics.js',
  'stands.webp', 'stands-up.webp', 'stands-down.webp', 'surroundings.webp', 'light-court.webp', 'light-table.webp',
  'ui.woff2', 'display.woff2', 'share.jpg', 'title.webp', 'versus.webp', 'rally.webp', 'rubber.webp', 'grip.webp', 'venue-grid.webp', 'venue-arena.webp',
  'nature.js', 'venue-forest.webp', 'venue-sea.webp', 'venue-sky.webp', 'venue-space.webp', 'venue-tokyo.webp',
  ...['far', 'mid', 'near', 'floor', 'shade', 'env', 'leaves'].map(part => `forest-${part}.webp`),
  ...['sea', 'sky'].flatMap(name => ['back', 'floor', 'shade', 'env'].map(part => `${name}-${part}.webp`)),
  ...['galaxy', 'ground', 'lights', 'floor', 'shade', 'env'].map(part => `space-${part}.webp`), 'space-stars.bin',
  ...['back', 'wide', 'floor', 'shade', 'env', 'screens', 'people'].map(part => `tokyo-${part}.webp`), 'tokyo-city.bin', 'tokyo.js',
  'favicon.svg', 'icon-192.png', 'apple-touch-icon.png',
  'menu.mp3', 'rally.mp3', 'beat.mp3', 'beat-hype.mp3', 'result.mp3', 'cheer.mp3', 'contacts.wav',
]) await copyFile('public/' + file, out + '/' + file)
await cp('public/avatars', out + '/avatars', { recursive: true })
const painted = existsSync('public/' + logoFile)
if (painted) await copyFile('public/' + logoFile, out + '/' + logoFile)
for (const file of ['index.html', 'phone.html'])
  await writeFile(out + '/' + file, named(await readFile('public/' + file, 'utf8'), painted))
for (const file of ['three.module.js', 'three.core.js'])
  await copyFile('node_modules/three/build/' + file, out + '/' + file)
await build({
  define: { CLOUDFLARE: JSON.stringify(cloudflare) },
  entryPoints: ['web/connection.js'], outfile: out + '/connection.js',
  bundle: true, minify: true, format: 'esm',
  // 言語の状態は画面側と同じものを使う。
  external: ['/i18n.js'],
})

if (cloudflare) {
  await writeFile(out + '/_redirects', '/ /index.html 200\n')
  const [rule] = config.headers
  if (config.headers.length !== 1 || rule.source !== '/(.*)') throw new Error('Expected one global header rule')
  const headers = rule.headers.map(({ key, value }) => `  ${key}: ${value}`)
  await writeFile(out + '/_headers', ['/*', ...headers, ''].join('\n'))
}
