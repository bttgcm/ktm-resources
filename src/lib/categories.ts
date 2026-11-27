// Category → colour mapping.
// Categories are free-form text typed by users, so unknown ones get a stable
// colour picked from the fallback palette by hashing the name.

// Cycling tracks are rendered as map lines in this colour, and the
// 'cycling' category uses it too.
export const CYCLING_COLOR = '#1d4ed8'

const CATEGORY_COLORS: Record<string, string> = {
  // food & drink
  cafe: '#f77f00',
  coffee: '#f77f00',
  bakery: '#fb8500',
  restaurant: '#e63946',
  food: '#e63946',
  khaja: '#e63946',
  bar: '#b5179e',
  beer: '#b5179e',
  drink: '#b5179e',

  // culture
  music: '#8338ec',
  concert: '#8338ec',
  art: '#5e60ce',
  gallery: '#5e60ce',
  museum: '#3f37c9',
  temple: '#fca311',
  stupa: '#fca311',
  landmark: '#ffd60a',
  heritage: '#ffd60a',

  // outdoors
  hike: '#2a9d8f',
  trek: '#2a9d8f',
  nature: '#2a9d8f',
  park: '#57cc99',
  garden: '#57cc99',
  sport: '#38b000',
  cycling: CYCLING_COLOR,
  climbing: '#38b000',
  gym: '#38b000',
  swimming: '#00b4d8',

  // daily life
  shopping: '#ff70a6',
  market: '#ff70a6',
  coworking: '#0077b6',
  office: '#0077b6',
  school: '#4895ef',
  library: '#4895ef',
  book: '#4895ef',
  health: '#06d6a0',

  // stay
  hotel: '#4cc9f0',
  guesthouse: '#4cc9f0',
  accommodation: '#4cc9f0',

  other: '#6b7280',
  misc: '#6b7280',
}

// Fallback palette for unknown categories.
const FALLBACK = [
  '#e63946',
  '#f77f00',
  '#fca311',
  '#2a9d8f',
  '#00b4d8',
  '#0077b6',
  '#8338ec',
  '#b5179e',
  '#57cc99',
  '#5e60ce',
]

function hash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}

/** Colour for a category name, stable across sessions. */
export function categoryColor(category?: string): string {
  if (!category) return '#6b7280'
  const key = category.trim().toLowerCase()
  // exact match first…
  if (CATEGORY_COLORS[key]) return CATEGORY_COLORS[key]
  // …then substring match on either side ('hiking spot' → hike)
  for (const [k, c] of Object.entries(CATEGORY_COLORS)) {
    if (key.includes(k) || k.includes(key)) return c
  }
  return FALLBACK[hash(key) % FALLBACK.length]
}
