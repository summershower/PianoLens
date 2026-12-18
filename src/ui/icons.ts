import {
  createElement,
  Library,
  ChevronDown,
  BookOpen,
  ChartNoAxesColumn,
  CircleHelp,
  Minus,
  Plus,
  Settings2,
  Maximize,
  SlidersVertical,
  KeyboardMusic,
  Music,
  Hand,
  ChevronUp,
  SkipBack,
  ChevronLeft,
  Play,
  ChevronRight,
  SkipForward,
  Repeat2,
  Metronome,
  X,
} from 'lucide'
const icons: Record<string, typeof Play> = {
  Library,
  ChevronDown,
  BookOpen,
  ChartNoAxesColumn,
  CircleHelp,
  Minus,
  Plus,
  Settings2,
  Maximize,
  SlidersVertical,
  KeyboardMusic,
  Music,
  Hand,
  ChevronUp,
  SkipBack,
  ChevronLeft,
  Play,
  ChevronRight,
  SkipForward,
  Repeat2,
  Metronome,
  X,
}

export const icon = (v: typeof Play) =>
  createElement(v, { 'aria-hidden': 'true' })
document
  .querySelectorAll<HTMLElement>('[data-i]')
  .forEach((i) => i.replaceWith(icon(icons[i.dataset.i!])))
for (const b of document.querySelectorAll<HTMLButtonElement>(
  'button[aria-label]',
))
  b.title = b.ariaLabel!
