// Mirror layouts::file_for. Different labels can map to the same saved file.
export function layoutKey(name) {
  return name.trim().replace(/[^\p{L}\p{N}_-]/gu, '-').replace(/^-+|-+$/g, '').toLowerCase()
}

export function readFavorites() {
  try {
    const stored = JSON.parse(localStorage.getItem('strider.layoutStars') || '[]')
    return Array.isArray(stored) ? stored.filter(value => typeof value === 'string') : []
  } catch { return [] }
}

export function orderedLayouts(items, stars) {
  return [...items].sort((a, b) => Number(stars.includes(b.name)) - Number(stars.includes(a.name)))
}

export function matches(text, query) {
  const haystack = text.toLowerCase()
  return query.toLowerCase().trim().split(/\s+/).every(token => haystack.includes(token))
}

export function appName(exe) {
  return exe?.replace(/\.exe$/i, '') || 'Window'
}

export function displayName(strip, index) {
  return strip.primary ? 'Main display' : strip.display?.replace(/^\\\\\.\\/, '') || 'Display ' + (index + 1)
}

export function focusedId(strip) {
  const column = strip.columns[strip.focused] ?? strip.columns[0]
  return (column?.windows.find(w => w.active) ?? column?.windows[0])?.id
}

// Limit presets to visual preferences. They never replace keyboard mappings,
// application rules, autostart, display exclusions or the saved desktop.
export const profiles = [
  { name: 'Compact', detail: 'More screen space', patch: { innerGap: 4, outerGap: 4, dimInactive: false, focusBorder: true, indicator: true, animMs: 120 } },
  { name: 'Deep work', detail: 'Dim distractions', patch: { innerGap: 12, outerGap: 12, dimInactive: true, dimAmount: 35, focusBorder: true, indicator: false, animMs: 180 } },
  { name: 'Present', detail: 'Clean screen sharing', patch: { innerGap: 8, outerGap: 8, dimInactive: false, focusBorder: false, indicator: false, animMs: 0 } },
]
const profileKeys = [...new Set(profiles.flatMap(profile => Object.keys(profile.patch)))]
export function appearance(settings) {
  return Object.fromEntries(profileKeys.map(key => [key, settings[key]]))
}

export function activeProfile(settings) {
  return profiles.find(profile => Object.entries(profile.patch).every(([key, value]) => settings[key] === value))?.name
}
