import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = path.join(root, 'dist');
const work = path.join(root, '.cache', 'exe-build');
const zip = path.join(work, 'dist.zip');
const log = path.join(work, 'self-test.log');
const release = path.join(root, 'release');
const exe = path.join(release, 'NeuroApproach3D.exe');

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${path.basename(command)} failed (${result.signal ?? `exit ${result.status}`})`);
  }
}

function build() {
  if (process.platform !== 'win32') throw new Error('The EXE builder requires Windows.');

  const windows = process.env.SystemRoot || 'C:\\Windows';
  const csc = ['Framework64', 'Framework']
    .map((framework) => path.join(windows, 'Microsoft.NET', framework, 'v4.0.30319', 'csc.exe'))
    .find(existsSync);
  if (!csc) throw new Error('Could not find the Windows .NET Framework 4.x C# compiler.');

  const atlas = path.join(dist, 'assets', 'atlas');
  for (const file of ['index.html', 'sw.js']) {
    if (!statSync(path.join(dist, file), { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`Missing dist/${file}. Run npm run build first.`);
    }
  }
  const manifestPath = path.join(atlas, 'manifest.json');
  if (!statSync(manifestPath, { throwIfNoEntry: false })?.isFile()) {
    throw new Error('Missing dist/assets/atlas/manifest.json. Run npm run build first.');
  }
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const expectedFiles = manifest.structures.map((entry) => entry.file).sort();
  const modelFiles = existsSync(atlas)
    ? readdirSync(atlas, { withFileTypes: true }).filter((file) => file.isFile() && /\.glb$/i.test(file.name)).map((f) => f.name).sort()
    : [];
  if (modelFiles.length !== expectedFiles.length || modelFiles.some((name, idx) => name !== expectedFiles[idx])) {
    throw new Error(`Expected ${expectedFiles.length} atlas models matching manifest in dist/assets/atlas, found ${modelFiles.length}. Run npm run build first.`);
  }

  mkdirSync(work, { recursive: true });
  mkdirSync(release, { recursive: true });
  rmSync(zip, { force: true });
  run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', [
    "$ErrorActionPreference = 'Stop'",
    'Add-Type -AssemblyName System.IO.Compression.FileSystem',
    '[System.IO.Compression.ZipFile]::CreateFromDirectory($env:NEURO_EXE_DIST, $env:NEURO_EXE_ZIP)',
  ].join('\n')], { env: { ...process.env, NEURO_EXE_DIST: dist, NEURO_EXE_ZIP: zip } });

  run(csc, [
    '/nologo', '/target:winexe', '/optimize+', '/platform:anycpu', '/langversion:5', '/codepage:65001', '/utf8output',
    '/r:System.dll', '/r:System.IO.Compression.dll', '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll',
    `/win32icon:${path.join('scripts', 'desktop', 'neuroapproach.ico')}`,
    `/resource:${path.relative(root, zip)},dist.zip`, `/out:${path.relative(root, exe)}`,
    path.join('scripts', 'desktop', 'NeuroApproachLauncher.cs'),
  ]);

  rmSync(log, { force: true });
  const test = spawnSync(exe, ['--self-test', '--self-test-log', log], { cwd: root, encoding: 'utf8' });
  const hasLog = existsSync(log);
  if (hasLog) process.stdout.write(readFileSync(log, 'utf8'));
  else if (test.stdout) process.stdout.write(test.stdout);
  if (test.stderr) process.stderr.write(test.stderr);
  if (test.error || test.status !== 0 || !hasLog) {
    rmSync(exe, { force: true });
    throw test.error ?? new Error(`EXE self-test failed (${test.signal ?? `exit ${test.status}`})${hasLog ? '' : ': missing log'}`);
  }

  const bytes = statSync(exe).size;
  console.log(`${exe} (${(bytes / 1_000_000).toFixed(2)} MB, ${bytes} bytes)`);
}

try {
  build();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
