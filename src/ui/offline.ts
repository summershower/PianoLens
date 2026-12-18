export function offlinePanel(panel: HTMLElement) {
  const section = document.createElement('section')
  section.className = 'records'
  section.innerHTML = '<h3>离线练习</h3><p role="status"></p>'
  panel.append(section)
  const status = section.querySelector('p')!
  if (
    !import.meta.env.PROD ||
    !window.isSecureContext ||
    !('serviceWorker' in navigator)
  ) {
    status.textContent = '离线下载需要通过 HTTPS 或本机 localhost 打开构建版。'
    return
  }
  const button = document.createElement('button')
  button.className = 'wide'
  section.append(button)
  const worker = new URL('./sw.js', document.baseURI)
  function show(reg?: ServiceWorkerRegistration) {
    const active = reg?.active?.scriptURL === worker.href
    status.textContent = reg?.waiting
      ? '更新已下载，关闭所有 PianoLens 标签页后重新打开即可使用。'
      : active
        ? '播放器、曲库和钢琴音源已下载。'
        : '下载播放器、全部曲谱和钢琴音源，断网也能练习。'
    button.textContent = active ? '检查更新' : '下载离线曲库'
  }
  show()
  navigator.serviceWorker
    .getRegistration()
    .then((reg) => {
      if (!button.disabled) show(reg)
    })
    .catch(() => {})
  button.onclick = async () => {
    button.disabled = true
    status.textContent = '正在检查并下载资源…'
    try {
      const reg = await navigator.serviceWorker.register(worker, {
        scope: './',
        updateViaCache: 'none',
      })
      if (reg.active && !reg.installing && !reg.waiting) await reg.update()
      const next = reg.installing
      if (next)
        await new Promise<void>((resolve, reject) => {
          const check = () => {
            if (next.state === 'redundant') reject(Error())
            else if (
              next.state === 'activated' ||
              (reg.active && next.state === 'installed')
            )
              resolve()
          }
          next.addEventListener('statechange', check)
          check()
        })
      show(reg)
    } catch {
      status.textContent = '下载失败，请检查网络和可用空间后重试。'
    } finally {
      button.disabled = false
    }
  }
}
