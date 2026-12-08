import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFile, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, isAbsolute, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const host = '127.0.0.1'
const args = process.argv.slice(2)
const root = resolve(args.find((arg) => !arg.startsWith('--')) ?? fileURLToPath(new URL('../dist/', import.meta.url)))
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
}

try {
  if (!(await stat(resolve(root, 'index.html'))).isFile()) throw new Error('Missing index.html')
} catch {
  console.error(`找不到构建产物 ${resolve(root, 'index.html')}`)
  process.exit(1)
}

const server = createServer(async (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end('Method not allowed')
    return
  }

  let pathname
  try {
    pathname = decodeURIComponent(new URL(request.url, `http://${host}`).pathname)
    if (pathname.includes('\\') || pathname.includes('\0')) throw new Error('Invalid path')
  } catch {
    response.writeHead(400).end('Bad request')
    return
  }

  const path = resolve(root, `.${pathname === '/' ? '/index.html' : pathname}`)
  const fromRoot = relative(root, path)
  if (isAbsolute(fromRoot) || fromRoot === '..' || fromRoot.startsWith(`..${sep}`)) {
    response.writeHead(403).end('Forbidden')
    return
  }

  try {
    const contents = await readFile(path)
    response.writeHead(200, {
      'Content-Type': types[extname(path).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': contents.byteLength,
      'Cache-Control': 'no-cache',
    }).end(request.method === 'HEAD' ? undefined : contents)
  } catch (error) {
    if (['ENOENT', 'ENOTDIR', 'EISDIR'].includes(error.code)) response.writeHead(404).end('Not found')
    else response.writeHead(500).end('Unable to read file')
  }
})

for (let port = 4173; port <= 4190; port++) {
  try {
    await once(server.listen(port, host), 'listening')
    break
  } catch (error) {
    if (error.code !== 'EADDRINUSE') throw error
    if (port === 4190) {
      console.error('端口 4173–4190 均已被占用。')
      process.exit(1)
    }
  }
}

const url = `http://${host}:${server.address().port}/`
console.log(`NeuroApproach 3D ${url}  (Ctrl+C 停止)`)
if (!args.includes('--no-open')) {
  const [command, ...parameters] = process.platform === 'win32'
    ? ['rundll32.exe', 'url.dll,FileProtocolHandler', url]
    : [process.platform === 'darwin' ? 'open' : 'xdg-open', url]
  const browser = spawn(command, parameters, { detached: true, stdio: 'ignore', windowsHide: true })
  browser.on('error', () => console.error(`请在浏览器中打开 ${url}`))
  browser.unref()
}

function stop() {
  server.close()
  server.closeAllConnections?.()
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
