const safety = document.querySelector('#safety')
safety.showModal()
safety.addEventListener('animationend', () => safety.close(), { once: true })
