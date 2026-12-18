export function $<T extends HTMLElement = HTMLElement>(selector: string) {
  const node = document.querySelector<T>(selector)
  if (!node) throw Error('找不到控件 ' + selector)
  return node
}
