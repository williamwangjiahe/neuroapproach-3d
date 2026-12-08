import { execFileSync } from 'node:child_process'
import { copyFile, cp, mkdir, realpath, rm, stat, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const cacheDir = fileURLToPath(new URL('../.cache/', import.meta.url))
const bundleName = 'NeuroApproach3D-Offline'
const bundle = join(cacheDir, bundleName)
const app = join(bundle, 'app')
const archive = `${bundle}.zip`

const buildFiles = await Promise.all(['index.html', 'sw.js'].map((file) => stat(join(dist, file)).catch(() => null)))
if (buildFiles.some((file) => !file?.isFile())) {
  console.error('找不到完整的 dist 构建产物，请先运行 npm run build。')
  process.exit(1)
}

await mkdir(bundle, { recursive: true })
const actualApp = await realpath(app).catch((error) => {
  if (error.code !== 'ENOENT') throw error
  return null
})
if (await realpath(bundle) !== bundle || (actualApp && actualApp !== app)) {
  throw new Error('The offline output directory resolves outside its expected path.')
}
await rm(app, { recursive: true, force: true })
await cp(dist, app, { recursive: true })
await copyFile(new URL('./serve_offline.mjs', import.meta.url), join(bundle, 'serve_offline.mjs'))

const launcher = `@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "app\\index.html" (
  echo 找不到应用文件。请先完整解压离线包。
  pause
  exit /b 1
)
where node >nul 2>&1
if not errorlevel 1 (
  node serve_offline.mjs app
  exit /b
)
python --version >nul 2>&1
if not errorlevel 1 (
  start "" /b cmd /c "timeout /t 1 /nobreak >nul & start http://127.0.0.1:4173/"
  python -m http.server 4173 --directory app --bind 127.0.0.1
  exit /b
)
echo 请安装 Node.js 或 Python 后重新启动。
pause
exit /b 1
`.replaceAll('\n', '\r\n')
await writeFile(join(bundle, '离线启动.bat'), launcher, 'utf8')
await writeFile(join(bundle, '使用说明.txt'), `NeuroApproach 3D 离线包

1. 完整解压压缩包，双击「离线启动.bat」。
2. 电脑需要已安装 Node.js 或 Python。启动后会自动打开浏览器，无需联网或安装 npm 依赖。
3. 三维图谱需要支持 WebGL 2 的浏览器。用完后按 Ctrl+C 关闭本地服务器。
`, 'utf8')

if (process.platform === 'win32') {
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    'Compress-Archive -LiteralPath $env:NEUROAPPROACH_BUNDLE -DestinationPath $env:NEUROAPPROACH_ARCHIVE -Force'], {
    env: { ...process.env, NEUROAPPROACH_BUNDLE: bundle, NEUROAPPROACH_ARCHIVE: archive }, stdio: 'inherit',
  })
} else {
  await rm(archive, { force: true })
  execFileSync('zip', ['-qr', basename(archive), bundleName], { cwd: cacheDir, stdio: 'inherit' })
}
console.log(`${archive} (${(await stat(archive)).size} bytes)`)
