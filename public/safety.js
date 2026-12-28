const isPhone = navigator.userAgentData?.mobile ?? /iPhone|iPod|Android.*Mobile/i.test(navigator.userAgent)
if (isPhone) {
  const { showWelcome } = await import('./welcome.js')
  showWelcome()
} else {
  document.querySelector('#welcome').remove()
  document.body.hidden = false
  showSafety()
  await import('./game.js')
}

function showSafety() {
  const safety = document.querySelector('#safety')
  const fadeDuration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1000
  const safetyDuration = 5000 + 2 * fadeDuration

  safety.style.setProperty('--safety-duration', safetyDuration + 'ms')
  safety.style.setProperty('--safety-fade', fadeDuration + 'ms')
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
    safety.classList.add('leaving')
    const fade = safety.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: fadeDuration, easing: 'ease-in-out', fill: 'forwards',
    })
    fade.onfinish = () => safety.close()
  }
}
