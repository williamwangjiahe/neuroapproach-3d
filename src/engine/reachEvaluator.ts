import type { CoverageEvaluation, CustomLesion, LesionScenario, RasPoint3D, ReachRegionPrimitive, SurgicalApproach } from '../types/neuro'

type LesionSphere = Pick<CustomLesion, 'centerRas' | 'radiusMm'> | Pick<LesionScenario, 'lesionCenterRas' | 'lesionRadiusMm'>

const sampleCount = 240
const goldenAngle = Math.PI * (3 - Math.sqrt(5))
const sphereSamples = Array.from({ length: sampleCount }, (_, index): RasPoint3D => {
  const z = 1 - 2 * (index + 0.5) / sampleCount
  const azimuth = index * goldenAngle
  const transverse = Math.sqrt(1 - z * z)
  // Permute the equal-volume radii independently of latitude.
  const radius = Math.cbrt(((index * 67) % sampleCount + 0.5) / sampleCount)
  return [radius * transverse * Math.cos(azimuth), radius * transverse * Math.sin(azimuth), radius * z]
})

const boundaryProbes: RasPoint3D[] = (() => {
  const probes: RasPoint3D[] = []
  for (const x of [-1, 0, 1]) {
    for (const y of [-1, 0, 1]) {
      for (const z of [-1, 0, 1]) {
        const len = Math.hypot(x, y, z)
        if (len > 0) probes.push([x / len, y / len, z / len])
      }
    }
  }
  return probes
})()

function ellipsoidTest({ centerRas, radiiRasMm, rotationDeg = [0, 0, 0] }: ReachRegionPrimitive) {
  const angles = rotationDeg.map((degrees) => degrees * Math.PI / 180)
  const [cx, cy, cz] = angles.map(Math.cos)
  const [sx, sy, sz] = angles.map(Math.sin)
  return ([r, a, s]: RasPoint3D) => {
    const x = r - centerRas[0]
    const y = a - centerRas[1]
    const z = s - centerRas[2]
    // Undo the RAS Euler rotations in reverse order to obtain local coordinates.
    const r1 = cz * x + sz * y
    const a1 = -sz * x + cz * y
    const r2 = cy * r1 - sy * z
    const s2 = sy * r1 + cy * z
    const a3 = cx * a1 + sx * s2
    const s3 = -sx * a1 + cx * s2
    return (r2 / radiiRasMm[0]) ** 2 + (a3 / radiiRasMm[1]) ** 2 + (s3 / radiiRasMm[2]) ** 2 <= 1 + 1e-12
  }
}

const directionLabels = ['左侧', '右侧', '后方', '前方', '下方', '上方']
const statusLabels: Record<CoverageEvaluation['status'], string> = {
  full: '核心区完全覆盖', extended: '需扩展区才能完全覆盖', partial: '部分覆盖', uncovered: '无覆盖',
}

export function evaluateApproachCoverage(approach: SurgicalApproach, lesion: LesionSphere, reflected = false): CoverageEvaluation {
  const [center, radius] = 'centerRas' in lesion
    ? [lesion.centerRas, lesion.radiusMm]
    : [lesion.lesionCenterRas, lesion.lesionRadiusMm]
  if (!center.every(Number.isFinite) || !Number.isFinite(radius) || radius < 0) {
    throw new RangeError('Coverage requires a finite RAS center and a nonnegative lesion radius')
  }

  const core = approach.reachEnvelope.coreRegions.map(ellipsoidTest)
  const extended = approach.reachEnvelope.extendedRegions.map(ellipsoidTest)
  const samples: RasPoint3D[] = radius === 0 ? [[0, 0, 0]] : sphereSamples
  const side = reflected ? -1 : 1
  let coreCount = 0
  let totalCount = 0
  const misses = directionLabels.map(() => 0)
  for (const [r, a, s] of samples) {
    const point: RasPoint3D = [side * center[0] + r * radius, center[1] + a * radius, center[2] + s * radius]
    if (core.some((contains) => contains(point))) {
      coreCount++
      totalCount++
    } else if (extended.some((contains) => contains(point))) {
      totalCount++
    } else if (radius > 0) {
      const offsets = [side * r, a, s]
      const axis = offsets.reduce((best, value, index) => Math.abs(value) > Math.abs(offsets[best]) ? index : best, 0)
      misses[2 * axis + Number(offsets[axis] > 0)]++
    }
  }

  const boundaryCoreMisses = directionLabels.map(() => 0)
  const boundaryTotalMisses = directionLabels.map(() => 0)
  if (radius > 0) {
    for (const [r, a, s] of boundaryProbes) {
      const point: RasPoint3D = [side * center[0] + r * radius, center[1] + a * radius, center[2] + s * radius]
      const inCore = core.some((contains) => contains(point))
      const inTotal = inCore || extended.some((contains) => contains(point))
      if (!inCore) {
        const offsets = [side * r, a, s]
        const axis = offsets.reduce((best, value, index) => Math.abs(value) > Math.abs(offsets[best]) ? index : best, 0)
        boundaryCoreMisses[2 * axis + Number(offsets[axis] > 0)]++
        if (!inTotal) {
          boundaryTotalMisses[2 * axis + Number(offsets[axis] > 0)]++
          misses[2 * axis + Number(offsets[axis] > 0)]++
        }
      }
    }
  }

  const hasBoundaryCoreMiss = boundaryCoreMisses.some((count) => count > 0)
  const hasBoundaryTotalMiss = boundaryTotalMisses.some((count) => count > 0)
  const toPercent = (count: number) => Math.round(count * 1000 / samples.length) / 10
  const coreCoveragePct = coreCount === samples.length && hasBoundaryCoreMiss ? 99.6 : toPercent(coreCount)
  const totalCoveragePct = totalCount === samples.length && hasBoundaryTotalMiss ? 99.6 : toPercent(totalCount)
  const status = coreCount === samples.length && !hasBoundaryCoreMiss ? 'full'
    : totalCount === samples.length && !hasBoundaryTotalMiss ? 'extended'
      : totalCount > 0 ? 'partial' : 'uncovered'
  const uncoveredDirections = directionLabels.filter((_, index) => misses[index] > 0)
  const directions = uncoveredDirections.length ? `。未覆盖方向：${uncoveredDirections.join('、')}` : ''
  return {
    approachId: approach.id, coreCoveragePct, totalCoveragePct, status, uncoveredDirections,
    summary: `图谱示意${statusLabels[status]}，核心覆盖 ${coreCoveragePct}%，总覆盖 ${totalCoveragePct}%${directions}。`,
  }
}

export function compareApproachCoverage(approaches: readonly SurgicalApproach[], lesion: LesionSphere, reflected = false) {
  return approaches.map((approach) => evaluateApproachCoverage(approach, lesion, reflected))
    .sort((a, b) => b.totalCoveragePct - a.totalCoveragePct || b.coreCoveragePct - a.coreCoveragePct)
}
