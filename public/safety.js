const safety = document.querySelector('#safety')
const safetyDuration = 7000
const fadeDuration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 450

safety.style.setProperty('--safety-duration', safetyDuration + 'ms')
safety.showModal()
const safetyTimer = setTimeout(dismissSafety, safetyDuration - fadeDuration)
safety.addEventListener('click', dismissSafety)
safety.addEventListener('close', stopSafetyTriggers, { once: true })

function stopSafetyTriggers() {
  clearTimeout(safetyTimer)
  safety.removeEventListener('click', dismissSafety)
}

function dismissSafety() {
  stopSafetyTriggers()
  if (!fadeDuration) return safety.close()
  const fade = safety.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: fadeDuration, easing: 'ease-in-out', fill: 'forwards',
  })
  fade.onfinish = () => safety.close()
}
