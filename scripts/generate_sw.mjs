import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const files = (await readdir(dist, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) => relative(dist, join(entry.parentPath, entry.name)).split(sep).join('/'))
  .filter((path) => path !== 'sw.js').sort()

const hash = createHash('sha256')
for (const path of files) {
  const contents = await readFile(join(dist, path))
  hash.update(`${path}\0${contents.length}\0`).update(contents)
}
const manifest = JSON.parse(await readFile(join(dist, 'assets/atlas/manifest.json'), 'utf8'))
const versionByFile = new Map(
  manifest.structures.map((entry) => [
    entry.file,
    entry.sha256
      ? `?v=${entry.sha256}`
      : `?v=${entry.vertices}-${entry.faces}-${(entry.centroidRas ?? []).map((value) => Math.round(value * 10)).join('_')}`,
  ]),
)
const version = hash.digest('hex').slice(0, 12)
const shell = ['./', './index.html', './icon.png', './manifest.webmanifest',
  ...files.filter((path) => /^assets\/[^/]+\.(js|css)$/.test(path)).map((path) => `./${path}`)]
const atlas = files
  .filter((path) => /^assets\/atlas\/([^/]+\.glb|manifest\.json)$/i.test(path))
  .map((path) => {
    const file = path.split('/').pop()
    return `./${path}${versionByFile.get(file) ?? ''}`
  })

await writeFile(join(dist, 'sw.js'), `const CACHE_VERSION = ${JSON.stringify(version)}
const SHELL_ASSETS = ${JSON.stringify(shell, null, 2)}
const ATLAS_ASSETS = ${JSON.stringify(atlas, null, 2)}
const shellCache = 'neuroapproach-shell-' + CACHE_VERSION
const atlasCache = 'neuroapproach-atlas-' + CACHE_VERSION
const scope = self.registration.scope
const resolve = (path) => new URL(path, scope).href
const shellUrls = new Set(SHELL_ASSETS.map(resolve))
const pending = new Map()
let warming

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(shellCache)
    await cache.addAll(SHELL_ASSETS.map((path) => new Request(resolve(path), { cache: 'reload' })))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter((key) => key.startsWith('neuroapproach-shell-') && key !== shellCache)
      .map((key) => caches.delete(key)))
    await self.clients.claim()
    void warmAtlas().catch(() => undefined)
  })())
})

// Extend the worker lifetime during warming without delaying activation or fetches.
self.addEventListener('message', (event) => {
  if (event.data === 'warm-atlas') event.waitUntil(warmAtlas().catch(() => undefined))
})

function warmAtlas() {
  warming ??= (async () => {
    const previousAtlasCaches = (await caches.keys())
      .filter((key) => key.startsWith('neuroapproach-atlas-') && key !== atlasCache)
    const cache = await caches.open(atlasCache)
    let complete = true
    for (let i = 0; i < ATLAS_ASSETS.length; i += 4) {
      const results = await Promise.allSettled(ATLAS_ASSETS.slice(i, i + 4).map(async (path) => {
        const request = new Request(resolve(path), { cache: 'reload' })
        await cacheFirst(request, atlasCache, true)
        const cached = await cache.match(request)
        return cached?.ok === true && cached.status !== 206
      }))
      if (results.some((result) => result.status === 'rejected' || !result.value)) complete = false
    }
    if (complete) await Promise.all(previousAtlasCaches.map((key) => caches.delete(key)))
  })().finally(() => { warming = undefined })
  return warming
}

async function cacheFirst(request, name, warmOnly = false) {
  const cache = await caches.open(name)
  const cached = await cache.match(request)
  if (cached) return cached

  const url = request.url
  if (!pending.has(url)) {
    pending.set(url, (async () => {
      const response = await fetch(request)
      if (response.ok && response.status !== 206) {
        try { await cache.put(request, response.clone()) } catch { /* Serve the response if caching fails. */ }
      }
      return response
    })().finally(() => pending.delete(url)))
  }
  const response = await pending.get(url)
  if (!warmOnly) return response.clone()
}

async function networkFirst(request) {
  try {
    const response = await fetch(request)
    if (response.status < 500) return response
  } catch {
    // The shell was verified during installation.
  }
  const cache = await caches.open(shellCache)
  return (await cache.match(resolve('./index.html'))) ?? Response.error()
}

async function atlasCacheFirst(request) {
  let response
  try {
    response = await cacheFirst(request, atlasCache)
    if (response.ok) return response
  } catch {
    // Try the retained atlas caches when the network is unavailable.
  }
  const keys = await caches.keys()
  for (const key of keys.reverse()) {
    if (!key.startsWith('neuroapproach-atlas-') || key === atlasCache) continue
    const cached = await caches.match(request, { cacheName: key })
    if (cached?.ok && cached.status !== 206) return cached
  }
  return response ?? Response.error()
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || !request.url.startsWith(scope) || request.headers.has('range')) return
  if (request.mode === 'navigate') event.respondWith(networkFirst(request))
  else if (request.url.startsWith(resolve('./assets/atlas/'))) event.respondWith(atlasCacheFirst(request))
  else if (shellUrls.has(request.url) || request.url.startsWith(resolve('./assets/'))) {
    event.respondWith(cacheFirst(request, shellCache))
  }
})
`, 'utf8')

console.log(`Service worker ${version}: ${shell.length} shell entries, ${atlas.length} atlas entries`)
