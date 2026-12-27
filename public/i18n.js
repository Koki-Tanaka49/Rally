import { english } from './english.js'

const key = 'rally.lang'
const known = value => value === 'ja' || value === 'en'
function initial() {
  // スマホはQRに書かれたPCの言語で始める。
  const linked = new URLSearchParams(location.hash.slice(1)).get('lang')
  if (known(linked)) return linked
  try {
    const saved = localStorage.getItem(key)
    if (known(saved)) return saved
  } catch {
    // 保存できない環境では、毎回ブラウザの言語から決める。
  }
  return navigator.languages.some(name => /^ja\b/i.test(name)) ? 'ja' : 'en'
}

export let language = initial()
const listeners = []
export const onLanguage = listener => { listeners.push(listener) }

/** 日本語の原文を今の言語にする。値に [原文, ...値] を渡すと、その部分も訳す。文字列の値はそのまま入れる。 */
export function t(source, ...values) {
  const line = language === 'en' ? english[source] ?? source : source.replace(/\|.*$/s, '')
  return line.replace(/\{(\d)\}/g, (_, i) => Array.isArray(values[i]) ? t(...values[i]) : values[i])
}

// 書いた文言を節ごとに覚え、言語を切り替えたときに同じ値のまま書き直す。
const lines = new WeakMap()
function write(node, place, line) {
  const text = t(...line)
  if (place !== 'textContent') node.setAttribute(place, text)
  else if (node.textContent !== text) node.textContent = text
}
/** 属性に書く。 */
export function label(node, place, ...line) {
  if (!lines.has(node)) lines.set(node, new Map())
  lines.get(node).set(place, line)
  write(node, place, line)
}
/** 本文に書く。名前などの訳さない文字は '{0}' の値として渡す。 */
export const say = (node, ...line) => label(node, 'textContent', ...line)

/** HTMLに直接書いた日本語を、切り替えられるようにする。 */
export function localize(root) {
  const nodes = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT)
  for (let node = root; node; node = nodes.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) {
      const source = node.data.trim()
      if (source in english) say(node, source)
    } else for (const place of ['aria-label', 'title', 'alt', 'placeholder']) {
      const source = node.getAttribute(place)
      if (source in english) label(node, place, source)
    }
  }
}

export function setLanguage(next) {
  if (!known(next)) return
  try {
    localStorage.setItem(key, next)
  } catch {
    // 保存できなくても、この画面の間は切り替わる。
  }
  if (next === language) return
  language = next
  document.documentElement.lang = language
  const nodes = document.createTreeWalker(document, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT)
  while (nodes.nextNode())
    for (const [place, line] of lines.get(nodes.currentNode) ?? []) write(nodes.currentNode, place, line)
  for (const listener of listeners) listener(language)
}

document.documentElement.lang = language
localize(document.documentElement)
// スマホの画面は、言語が決まるまで隠してある。
if (document.body.classList.contains('phone')) document.body.hidden = false
