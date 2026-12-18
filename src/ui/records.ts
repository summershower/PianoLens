import catalog from 'virtual:pianolens-catalog'
import {
  backup,
  importPlan,
  resetPlan,
  applyPlan,
} from '../storage/preferences'

export function recordsPanel(
  panel: HTMLElement,
  suspend: () => void,
  notify: (text: string) => void,
) {
  const section = document.createElement('section')
  section.className = 'records'
  section.innerHTML =
    '<h3>练习记录</h3><div class="group"><button>导出</button><button>导入</button><button>重置</button></div><input type="file" accept=".json,application/json" hidden>'
  panel.append(section)
  const [download, upload, reset] = section.querySelectorAll('button')
  const file = section.querySelector('input')!
  download.onclick = () => {
    const a = document.createElement('a')
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(backup(catalog), null, 2)], {
        type: 'application/json',
      }),
    )
    a.download = 'PianoLens-' + new Date().toISOString().slice(0, 10) + '.json'
    a.href = url
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
  upload.onclick = () => file.click()
  function apply(changes: Map<string, unknown>) {
    applyPlan(changes)
    suspend()
    // A pagehide write from this tab would overwrite the restored song.
    history.replaceState(null, '', location.pathname + location.search)
    location.reload()
  }
  file.onchange = async () => {
    const f = file.files?.[0]
    file.value = ''
    if (!f) return
    try {
      if (f.size > 5 * 1024 * 1024) throw Error()
      const { changes, records, added } = importPlan(await f.text(), catalog)
      if (!records && !added) return notify('没有可导入的记录或新收藏')
      if (
        confirm(
          `将写入 ${records} 首曲目的记录，覆盖同曲记录，新增 ${added} 首收藏。继续吗？`,
        )
      )
        apply(changes)
    } catch {
      notify('导入失败，请检查备份版本、格式和存储空间')
    }
  }
  reset.onclick = () => {
    if (!confirm('清除当前曲库的练习记录、偏好和收藏？此操作无法撤销。')) return
    try {
      apply(resetPlan(catalog))
    } catch {
      notify('重置失败，请检查存储权限')
    }
  }
}
