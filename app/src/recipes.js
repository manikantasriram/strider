// Suggestions only. The user always sees both live windows before a pair moves.
export const templates = [
  ['Development', 67, /code|studio|idea|cursor/i, /chrome|edge|firefox|terminal/i, 'Editor + preview'],
  ['Editing', 72, /premiere|resolve|afterfx|capcut/i, /explorer|vlc|spotify/i, 'Timeline + media'],
  ['Study', 58, /reader|acrobat|edge|chrome/i, /notion|onenote|notepad|obsidian/i, 'Reading + notes'],
  ['Work', 50, /outlook|olk|teams|slack/i, /word|excel|powerpnt|chrome/i, 'Messages + tasks'],
  ['Design', 70, /figma|photoshop|illustrator/i, /edge|chrome|firefox/i, 'Canvas + reference'],
  ['Personal', 60, /chrome|edge|firefox/i, /spotify|vlc|discord/i, 'Browser + media'],
]

export function suggest(strip, template) {
  const candidates = strip?.mode === 'strip' ? strip.columns.filter(c => !c.pinned).flatMap(c => c.windows) : []
  const second = candidates.find(w => template[3].test(w.exe))
  const left = candidates.find(w => w !== second && template[2].test(w.exe)) ?? candidates.find(w => w !== second)
  const right = second ?? candidates.find(w => w !== left)
  return left && right && left.id !== right.id ? [left.id, right.id] : null
}

// Portable recipes carry only sizing preferences. No executable paths, titles or handles.
export function parseRecipe(raw) {
  if (typeof raw !== 'string' || raw.length > 800) throw Error('Choose a Strider layout under 800 characters.')
  const data = JSON.parse(raw)
  if (!data || data.format !== 'strider-layout-1' || !Number.isInteger(data.split) || data.split < 25 || data.split > 75 ||
      Object.keys(data).some(key => !['format', 'split'].includes(key))) throw Error('Invalid layout. Use a split from 25 to 75%.')
  return data.split
}
export function recipe(split) {
  return JSON.stringify({ format: 'strider-layout-1', split })
}

export function readLocal(key, fallback = '') {
  try { return localStorage.getItem('strider.' + key) ?? fallback } catch { return fallback }
}
export function saveLocal(key, value) {
  try { localStorage.setItem('strider.' + key, value); return true } catch { return false }
}

export function clockText(seconds) {
  const s = Math.max(0, Math.ceil(seconds))
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}
