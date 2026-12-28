import { destinations } from './search-index.mjs'

export function normalize(text) {
  return text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim()
}

// Keep the raw planning report out of the client. The generator checks
// for collisions across the supported queries before writing the index.
export function lookupKey(text) {
  let a = 2166136261, b = 5381
  for (const c of normalize(text)) {
    a = Math.imul(a ^ c.charCodeAt(0), 16777619)
    b = Math.imul(b, 33) ^ c.charCodeAt(0)
  }
  return (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36)
}

const paths = new Map(Object.entries(destinations).flatMap(([path, keys]) =>
  keys.split(' ').map(key => [key, path])))
export function destination(query) {
  return paths.get(lookupKey(query))
}
