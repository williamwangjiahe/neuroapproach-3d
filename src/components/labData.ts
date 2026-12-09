import { ANATOMY_CATALOG } from '../data/anatomyCatalog'
import { SURGICAL_APPROACHES } from '../data/approaches'
import { CORRIDOR_DEPTH_RATIOS } from '../data/scenarios'
import type { BilingualText, CorridorStep, LesionCategory, RasPoint3D, SurgicalApproach } from '../types/neuro'

export const structuresById = new Map(ANATOMY_CATALOG.map((structure) => [structure.id, structure]))
export const approachesById = new Map(SURGICAL_APPROACHES.map((approach) => [approach.id, approach]))

export function getIncisionVariant(approach: SurgicalApproach, selectedId: string | null) {
  return approach.incisionVariants.find(({ id }) => id === selectedId)
    ?? approach.incisionVariants.find(({ isDefault }) => isDefault)
}

export const lesionCategories: Record<LesionCategory, BilingualText> = {
  tumor: { zh: '肿瘤', en: 'Tumor' },
  hemorrhage: { zh: '出血', en: 'Hemorrhage' },
  aneurysm: { zh: '动脉瘤', en: 'Aneurysm' },
  avm: { zh: '动静脉畸形', en: 'Arteriovenous malformation' },
  trauma: { zh: '创伤', en: 'Trauma' },
  functional: { zh: '功能性病变', en: 'Functional disorder' },
}

export const categoryLabels = Object.entries(lesionCategories) as [LesionCategory, BilingualText][]
export const rasLimits = [[-80, 80], [-110, 85], [-85, 90]] as const

export function reflectRas([x, y, z]: RasPoint3D, reflected: boolean): RasPoint3D {
  return [reflected ? -x : x, y, z]
}

export function mirrorStructureId(id: string, reflected: boolean): string {
  if (!reflected) return id
  if (id.endsWith('_right')) return id.slice(0, -6) + '_left'
  if (id.endsWith('_left')) return id.slice(0, -5) + '_right'
  return id
}

const schematicPhases = [
  [{ zh: '骨窗与硬膜', en: 'Bone window and dura' }, '查看所选入路的图谱入口与表面标志。'],
  [{ zh: '浅层通道', en: 'Superficial corridor' }, '沿示意轴线观察浅层的图谱结构。'],
  [{ zh: '深层解剖', en: 'Deep anatomy' }, '对照病灶附近的图谱结构及代表点距离。'],
  [{ zh: '靶区界面', en: 'Target interface' }, '观察病灶与通道末端的空间关系。'],
] as const

export function freeCorridorSteps(nearestIds: string[]): CorridorStep[] {
  return schematicPhases.map(([phase, description], index) => ({
    stepNumber: index + 1, depthRatio: CORRIDOR_DEPTH_RATIOS[index], phase, description,
    visibleStructures: index > 1 ? nearestIds : [],
    structuresAtRisk: [], pearls: [], pitfalls: [],
  }))
}
