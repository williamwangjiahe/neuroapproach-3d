import { readdir, realpath, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Logger, NodeIO } from '@gltf-transform/core'
import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions'
import { quantize, reorder } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'

const atlasDir = fileURLToPath(new URL('../dist/assets/atlas/', import.meta.url))
const sourceDir = fileURLToPath(new URL('../public/assets/atlas/', import.meta.url))
const maxBytes = 4_500_000

function printSize(label, before, after) {
  const format = (bytes) => `${(bytes / 1_000_000).toFixed(3)} MB (${bytes} bytes)`
  const saved = before ? ((1 - after / before) * 100).toFixed(1) : '0.0'
  console.log(`${label}: ${format(before)} → ${format(after)} (${saved}% saved)`)
}

const atlasPath = await realpath(atlasDir)
const sourcePath = await realpath(sourceDir)
if (atlasPath.toLowerCase() === sourcePath.toLowerCase()) {
  throw new Error('The build atlas resolves to the source atlas directory.')
}

const files = (await readdir(atlasPath, { withFileTypes: true }))
  .filter(({ name }) => name.toLowerCase().endsWith('.glb'))
  .sort((a, b) => a.name.localeCompare(b.name))

await MeshoptEncoder.ready
const io = new NodeIO()
  .setLogger(new Logger(Logger.Verbosity.WARN))
  .registerExtensions([KHRMeshQuantization, EXTMeshoptCompression])
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder })

let rawBytes = 0
let compressedBytes = 0
for (const file of files) {
  try {
    if (!file.isFile()) throw new Error('Expected a regular build file.')
    const path = join(atlasPath, file.name)
    const { size, nlink } = await stat(path)
    if (nlink > 1) throw new Error('Expected a separate copy of the source file.')
    rawBytes += size

    const document = await io.read(path)
    await document.transform(
      quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8 }),
      reorder({ encoder: MeshoptEncoder }),
    )
    document.createExtension(EXTMeshoptCompression).setRequired(true)
      .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER })

    const bytes = await io.writeBinary(document)
    await writeFile(path, bytes)
    compressedBytes += bytes.byteLength
    printSize(file.name, size, bytes.byteLength)
  } catch (error) {
    console.error(`${file.name}:`, error)
    process.exitCode = 1
  }
}

printSize(`Total (${files.length} GLBs)`, rawBytes, compressedBytes)
if (compressedBytes >= rawBytes || compressedBytes > maxBytes) {
  console.error('The compressed atlas must be smaller than the raw atlas and at most 4.5 MB.')
  process.exitCode = 1
}
