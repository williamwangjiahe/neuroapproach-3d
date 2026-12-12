import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import App from './App'
import { TriPlanarMiniView } from './components/viewport/TriPlanarMiniView'
import { MVD_PROFILES } from './components/viewport/mvdDeformation'
import { evaluateFreeLesion } from './engine/spatialAdvisor'
import { CHALLENGE_STORAGE_KEY, createEmptyPersistedState } from './engine/challengeEngine'
import { CHALLENGE_QUESTIONS, challengeQuestionsById } from './data/challengeQuestions'
import { getDailyQuestion, getLocalDateKey } from './engine/challengeEngine'
import { useAppStore } from './store/useAppStore'
import { useChallengeStore } from './store/useChallengeStore'

afterEach(() => {
  cleanup()
  window.history.replaceState(null, '', window.location.pathname)
  window.localStorage.removeItem(CHALLENGE_STORAGE_KEY)
  vi.unstubAllGlobals()
  useAppStore.setState(useAppStore.getInitialState(), true)
  useChallengeStore.setState({
    ...createEmptyPersistedState(),
    activeTab: 'daily',
    endless: {
      status: 'idle',
      currentQuestionId: null,
      selectedOptionId: null,
      streak: 0,
      bestBeforeRun: 0,
      newRecord: false,
      seenIds: [],
      deckResets: 0,
      lastWrongQuestionId: null,
    },
  })
})

it('renders the lab shell and toggles bilingual terminology', () => {
  const { container } = render(<App />)
  expect(screen.getByRole('heading', { name: 'NeuroApproach 3D' })).toBeDefined()
  expect(screen.getByRole('main', { name: '三维解剖视窗' })).toBeDefined()
  fireEvent.click(screen.getByRole('checkbox', { name: '双语术语' }))
  expect(container.querySelector('.lab-app')?.getAttribute('data-bilingual')).toBe('off')
})

it('searches English case terms and synchronizes the clinical and viewport depth controls', () => {
  render(<App />)
  const search = screen.getByRole('searchbox', { name: '搜索病例' })
  fireEvent.change(search, { target: { value: 'tuberculum' } })
  const left = screen.getByRole('complementary', { name: '病例与图层' })
  fireEvent.click(within(left).getByRole('button', { name: /Tuberculum/i }))
  expect(useAppStore.getState().selectedScenarioId).toBe('sellar-tuberculum')
  fireEvent.click(screen.getByRole('tab', { name: '术野解剖' }))
  fireEvent.click(screen.getByRole('button', { name: /靶区界面 Target interface/ }))
  expect(screen.getByRole('button', { name: '阶段 4 靶区界面' }).getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(screen.getByRole('button', { name: '上一深度阶段' }))
  expect(screen.getByRole('button', { name: /深层解剖 Deep anatomy/ }).getAttribute('aria-pressed')).toBe('true')
})

it('moves the free lesion in RAS and hides the clinical answers until a self-test submission', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: '自由定位' }))
  fireEvent.change(screen.getByRole('slider', { name: 'X 坐标' }), { target: { value: '-22' } })
  expect(useAppStore.getState().customLesion.centerRas[0]).toBe(-22)
  fireEvent.click(screen.getByRole('button', { name: '自测考核' }))
  expect(screen.queryByRole('tab', { name: '入路对比' })).toBeNull()
  expect(screen.queryByRole('button', { name: '术者视角' })).toBeNull()
  expect(screen.queryByRole('button', { name: '覆盖范围' })).toBeNull()
  fireEvent.click(screen.getByRole('radio', { name: /^翼点入路/ }))
  fireEvent.click(screen.getByRole('checkbox', { name: /^大脑动脉环前部/ }))
  fireEvent.click(screen.getByRole('checkbox', { name: /^视神经与视交叉/ }))
  fireEvent.click(screen.getByRole('button', { name: '提交答案' }))
  expect(screen.getByText('本题正确')).toBeDefined()
  expect(screen.getByRole('tab', { name: '入路对比' })).toBeDefined()
  expect(useAppStore.getState().selfTest.correctCount).toBe(1)
})

it('synchronizes head positioning, live adjustments and the viewport corridor controls', () => {
  render(<App />)
  const viewport = within(screen.getByRole('main', { name: '三维解剖视窗' }))
  const surgical = viewport.getByRole('button', { name: '手术体位' })
  expect(surgical.getAttribute('aria-pressed')).toBe('false')
  expect(viewport.queryByText(/对侧转头 30°/)).toBeNull()
  fireEvent.click(surgical)
  expect(viewport.getByText(/仰卧位 · 对侧转头 30°/)).toBeDefined()

  fireEvent.click(screen.getByRole('tab', { name: '体位·切口·开颅' }))
  const panel = within(screen.getByRole('tabpanel'))
  expect(panel.getByRole('button', { name: '手术体位' }).getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(panel.getByRole('button', { name: '标准解剖位' }))
  expect(surgical.getAttribute('aria-pressed')).toBe('false')
  fireEvent.change(panel.getByRole('slider', { name: '转头' }), { target: { value: '25' } })
  fireEvent.change(panel.getByRole('slider', { name: '仰俯' }), { target: { value: '-10' } })
  fireEvent.change(panel.getByRole('slider', { name: '侧倾' }), { target: { value: '5' } })
  expect(surgical.getAttribute('aria-pressed')).toBe('true')
  expect(useAppStore.getState().poseAdjust).toEqual({ turnDeg: 25, extensionDeg: -10, tiltDeg: 5 })
  fireEvent.click(panel.getByRole('button', { name: '重置微调' }))
  expect(useAppStore.getState().poseAdjust).toEqual({ turnDeg: 0, extensionDeg: 0, tiltDeg: 0 })

  const corridor = viewport.getByRole('button', { name: '走廊' })
  expect(corridor.getAttribute('aria-pressed')).toBe('false')
  fireEvent.click(corridor)
  expect(corridor.getAttribute('aria-pressed')).toBe('true')
  expect(useAppStore.getState().showCorridor).toBe(true)
  fireEvent.click(corridor)
  expect(corridor.getAttribute('aria-pressed')).toBe('false')
  expect(useAppStore.getState().showCorridor).toBe(false)
  expect(viewport.queryByRole('button', { name: '回正轴线' })).toBeNull()
  const surgeonButton = viewport.getByRole('button', { name: '术者视角' })
  expect(surgeonButton.getAttribute('aria-pressed')).toBe('false')
  fireEvent.click(viewport.getByRole('button', { name: '侧位' }))
  fireEvent.click(surgeonButton)
  expect(surgeonButton.getAttribute('aria-pressed')).toBe('true')
  expect(viewport.getByRole('button', { name: '回正轴线' })).toBeDefined()
  fireEvent.click(surgeonButton)
  expect(surgeonButton.getAttribute('aria-pressed')).toBe('false')
  expect(viewport.queryByRole('button', { name: '回正轴线' })).toBeNull()
  expect(useAppStore.getState().cameraPreset).toBe('lateral')
})

it('applies the surface incision layer preset', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: '体表切口' }))
  expect(useAppStore.getState().layerOpacity).toEqual({
    skin: 0.78, skull: 0.92, cervical_spine: 1, cortex: 0.25, arteries: 0.45,
    veins: 0.45, cranial_nerves: 0.45, dura: 0, deep: 0, posterior_fossa: 0,
  })
  expect(useAppStore.getState().layerVisibility).toMatchObject({ skin: true, dura: false, deep: false, posterior_fossa: false })
})

it('changes the retrosigmoid incision variant and displays its clinical details', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: /^桥小脑角前庭神经鞘瘤/ }))
  fireEvent.click(screen.getByRole('tab', { name: '体位·切口·开颅' }))
  const panel = within(screen.getByRole('tabpanel'))
  const linear = panel.getByRole('button', { name: /^经典直切口/ })
  const curved = panel.getByRole('button', { name: /^C 形切口/ })
  expect(linear.getAttribute('aria-pressed')).toBe('true')
  expect(panel.getByText('沿乳突后近纵向布置，以星点或更低靶点为中心。')).toBeDefined()

  fireEvent.click(curved)
  expect(curved.getAttribute('aria-pressed')).toBe('true')
  expect(linear.getAttribute('aria-pressed')).toBe('false')
  expect(useAppStore.getState().selectedIncisionVariantId).toBe('retrosigmoid-c')
  const guideToggle = panel.getByRole('checkbox', { name: '辅助虚线' }) as HTMLInputElement
  expect(guideToggle.checked).toBe(false)
  fireEvent.click(guideToggle)
  expect(useAppStore.getState().showGuideLines).toBe(true)
  fireEvent.click(guideToggle)
  expect(useAppStore.getState().showGuideLines).toBe(false)
  expect(panel.getByText('由乳突尖附近向后凸出，回弯至耳廓上方。')).toBeDefined()
  expect(panel.getByText('便于分层牵开。')).toBeDefined()
  expect(panel.queryByText('分离集中且易上下延长。')).toBeNull()
})

it('changes the free-location incision without overwriting the study selection', () => {
  useAppStore.getState().setCustomLesion({ centerRas: [-35, -37, -39], radiusMm: 7, category: 'functional' })
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: '自由定位' }))
  fireEvent.click(screen.getByRole('tab', { name: '体位·切口·开颅' }))
  const panel = within(screen.getByRole('tabpanel'))
  const curved = panel.getByRole('button', { name: /^C 形切口/ })
  fireEvent.click(curved)
  expect(curved.getAttribute('aria-pressed')).toBe('true')
  expect(useAppStore.getState()).toMatchObject({
    freeIncisionVariantId: 'retrosigmoid-c',
    selectedIncisionVariantId: 'pterional-standard',
  })
})

it('toggles the reach envelope and compares the active and selected approaches side by side', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: /^桥小脑角前庭神经鞘瘤/ }))
  const reach = screen.getByRole('button', { name: '覆盖范围' })
  expect(reach.getAttribute('aria-pressed')).toBe('false')
  fireEvent.click(reach)
  expect(reach.getAttribute('aria-pressed')).toBe('true')
  expect(useAppStore.getState().showReachEnvelope).toBe(true)
  fireEvent.click(reach)
  expect(reach.getAttribute('aria-pressed')).toBe('false')

  const compare = screen.getByRole('combobox', { name: /^叠加对比入路范围/ })
  expect(within(compare).getAllByRole('option')).toHaveLength(17)
  expect(within(compare).getByRole('option', { name: /^眶上外侧入路/ })).toBeDefined()
  expect(within(compare).getByRole('option', { name: /^改良眶上外侧入路/ })).toBeDefined()
  expect(within(compare).queryByRole('option', { name: /^乙状窦后入路/ })).toBeNull()
  fireEvent.change(compare, { target: { value: 'pterional' } })
  expect(useAppStore.getState().compareApproachId).toBe('pterional')
  expect(reach.getAttribute('aria-pressed')).toBe('true')
  const table = within(screen.getByRole('table', { name: '入路范围对比' }))
  expect(table.getByRole('columnheader', { name: /入路 A.*乙状窦后/ })).toBeDefined()
  expect(table.getByRole('columnheader', { name: /入路 B.*翼点/ })).toBeDefined()
  const totalRow = within(table.getByRole('row', { name: /^总覆盖/ }))
  expect(totalRow.getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['100%', '0%'])

  fireEvent.change(compare, { target: { value: '' } })
  expect(screen.queryByRole('table', { name: '入路范围对比' })).toBeNull()
  expect(reach.getAttribute('aria-pressed')).toBe('false')

  fireEvent.change(compare, { target: { value: 'pterional' } })
  fireEvent.click(reach)
  expect(useAppStore.getState().compareApproachId).toBeNull()
  expect(screen.queryByRole('table', { name: '入路范围对比' })).toBeNull()
  expect(reach.getAttribute('aria-pressed')).toBe('false')
})

it('supports side mirroring, structure isolation focus, MVD subtypes, and comparative target switching', () => {
  render(<App />)
  const viewport = within(screen.getByRole('main', { name: '三维解剖视窗' }))
  fireEvent.click(viewport.getByRole('button', { name: '左侧镜像' }))
  expect(useAppStore.getState().mirrorSide).toBe(true)
  expect(viewport.getByText(/MNI152 RAS\+ · 左侧镜像/)).toBeDefined()

  const finder = screen.getByRole('combobox', { name: '定位解剖结构' })
  fireEvent.change(finder, { target: { value: 'hippocampus_left' } })
  expect(useAppStore.getState().focusedStructureId).toBe('hippocampus_left')
  const slider = viewport.getByRole('slider', { name: '结构孤立度' })
  fireEvent.change(slider, { target: { value: '0.85' } })
  expect(useAppStore.getState().isolationLevel).toBe(0.85)
  fireEvent.click(viewport.getByRole('button', { name: '退出结构聚焦' }))
  expect(useAppStore.getState().focusedStructureId).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: /^三叉神经痛与面肌痉挛微血管减压/ }))
  expect(screen.getByText(/SCA 压迫 V 根 REZ/)).toBeDefined()
  expect(screen.getByRole('button', { name: '面神经 VII 根' })).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: '面神经 VII 根' }))
  expect(useAppStore.getState().mvdSubtype).toBe('hfs')
  expect(screen.getByText(/AICA 压迫 VII 根 REZ/)).toBeDefined()

  fireEvent.click(screen.getByRole('button', { name: /^侧脑室三角区病变与第三脑室胶样囊肿/ }))
  fireEvent.click(screen.getByRole('button', { name: /前半球间入路/ }))
  expect(screen.getByText(/室间孔胶样囊肿对照靶点/)).toBeDefined()
})

it('supports click-to-hide layer stripping and multi-select comparison trays', () => {
  render(<App />)
  const viewport = within(screen.getByRole('main', { name: '三维解剖视窗' }))
  const finder = screen.getByRole('combobox', { name: '定位解剖结构' })

  const hideBtn = viewport.getByRole('button', { name: /^隐藏/ })
  const multiBtn = viewport.getByRole('button', { name: /^多选/ })
  fireEvent.click(hideBtn)
  expect(useAppStore.getState().interactionMode).toBe('hide')
  fireEvent.click(multiBtn)
  expect(useAppStore.getState().interactionMode).toBe('multi')

  fireEvent.change(finder, { target: { value: 'arteries_willis_anterior::right-ica-c6-ophthalmic' } })
  fireEvent.click(screen.getByRole('button', { name: '加入对比' }))
  fireEvent.change(finder, { target: { value: 'brainstem' } })
  fireEvent.click(screen.getByRole('button', { name: '加入对比' }))
  expect(viewport.getByRole('region', { name: '多选结构对比' })).toBeDefined()
  fireEvent.click(viewport.getByRole('button', { name: '仅显已选' }))
  expect(useAppStore.getState().isolationLevel).toBe(1)

  fireEvent.click(viewport.getByRole('button', { name: '隐藏此解剖结构' }))
  expect(viewport.getByRole('region', { name: '已隐藏结构管理' })).toBeDefined()
  expect(useAppStore.getState().multiSelectedTargets).toHaveLength(1)
  fireEvent.click(viewport.getByRole('button', { name: /全部恢复/ }))
  expect(useAppStore.getState().hiddenTargets).toEqual([])
  fireEvent.click(viewport.getByRole('button', { name: '清空' }))
  expect(useAppStore.getState().multiSelectedTargets).toEqual([])
})

it('navigates continuous ICA C1-C7 segments, toggles depth cueing, and operates clipping plane controls', () => {
  render(<App />)
  const viewport = within(screen.getByRole('main', { name: '三维解剖视窗' }))
  const finder = screen.getByRole('combobox', { name: '定位解剖结构' })

  fireEvent.change(finder, { target: { value: 'arteries_willis_anterior::right-ica-c4-cavernous' } })
  const icaSegGroup = viewport.getByRole('group', { name: '颈内动脉分段切换' })
  expect(within(icaSegGroup).getAllByRole('button')).toHaveLength(7)
  expect(within(icaSegGroup).getByRole('button', { name: 'C4' }).getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(within(icaSegGroup).getByRole('button', { name: 'C6' }))
  expect(useAppStore.getState().focusedTarget).toEqual({
    kind: 'part',
    structureId: 'arteries_willis_anterior',
    partId: 'arteries_willis_anterior::right-ica-c6-ophthalmic',
  })
  fireEvent.click(viewport.getByRole('button', { name: '整条颈内动脉' }))
  expect(useAppStore.getState().multiSelectedTargets).toHaveLength(7)

  const multiCard = viewport.getByRole('region', { name: '多选结构对比' })
  expect(within(multiCard).getByText('基准')).toBeDefined()
  expect(within(multiCard).getByLabelText('多选结构相对方位差')).toBeDefined()
  expect(within(multiCard).getAllByText('坐标加载中')).toHaveLength(6)
  expect(within(multiCard).queryByText(/0\.0 mm/)).toBeNull()

  const depthCueBtn = viewport.getByRole('button', { name: '景深着色' })
  expect(depthCueBtn.getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(depthCueBtn)
  expect(useAppStore.getState().depthCueEnabled).toBe(false)
  fireEvent.click(depthCueBtn)
  expect(useAppStore.getState().depthCueEnabled).toBe(true)

  const rulerBtn = within(multiCard).getByRole('button', { name: /标尺/ })
  expect(rulerBtn.getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(rulerBtn)
  expect(useAppStore.getState().showMultiSelectRulers).toBe(false)

  const clipToggle = viewport.getByRole('button', { name: '剖面切片' })
  expect(clipToggle.getAttribute('aria-pressed')).toBe('false')
  fireEvent.click(clipToggle)
  const clipCard = viewport.getByRole('region', { name: '交互式剖面切片控制' })
  expect(within(clipCard).getByText(/轴位 Z/)).toBeDefined()
  fireEvent.click(within(clipCard).getByRole('button', { name: '沿走廊' }))
  expect(useAppStore.getState().clipPlaneMode).toBe('corridor')
  expect(within(clipCard).getByText(/沿走廊 深度/)).toBeDefined()
  fireEvent.click(within(clipCard).getByRole('button', { name: '反转' }))
  expect(useAppStore.getState().clipPlaneFlipped).toBe(true)
  fireEvent.click(within(clipCard).getByRole('button', { name: '关闭剖面切片' }))
  expect(useAppStore.getState().clipPlaneMode).toBe('off')
})

it('preserves WYSIWYG camera position on single selection, switches ACA/MCA/lobes/brainstem/cerebellum, and isolates with one click', () => {
  render(<App />)
  const viewport = within(screen.getByRole('main', { name: '三维解剖视窗' }))
  const left = screen.getByRole('complementary', { name: '病例与图层' })
  const finder = within(left).getByRole('combobox', { name: '定位解剖结构' })

  // Selecting Heubner, lenticulostriates, ACA, cortical lobes, brainstem subdivisions, and cerebellum must NOT trigger cameraFocusTarget
  fireEvent.change(finder, { target: { value: 'arteries_willis_anterior::right-recurrent-artery-of-heubner' } })
  expect(useAppStore.getState().focusedTarget).toEqual({
    kind: 'part',
    structureId: 'arteries_willis_anterior',
    partId: 'arteries_willis_anterior::right-recurrent-artery-of-heubner',
  })
  expect(useAppStore.getState().cameraFocusTarget).toBeNull()

  fireEvent.change(finder, { target: { value: 'arteries_mca_right::right-lateral-lenticulostriate-artery' } })
  expect(useAppStore.getState().cameraFocusTarget).toBeNull()
  const mcaGroup = viewport.getByRole('group', { name: '大脑中动脉分段切换' })
  expect(within(mcaGroup).getAllByRole('button')).toHaveLength(11)

  fireEvent.change(finder, { target: { value: 'arteries_willis_anterior::right-aca-a1' } })
  const acaGroup = viewport.getByRole('group', { name: '大脑前动脉分段切换' })
  expect(within(acaGroup).getAllByRole('button')).toHaveLength(3)
  fireEvent.click(within(acaGroup).getByRole('button', { name: 'A3' }))
  expect(useAppStore.getState().focusedTarget).toEqual({
    kind: 'part',
    structureId: 'arteries_willis_anterior',
    partId: 'arteries_willis_anterior::right-aca-a3-pericallosal',
  })
  expect(useAppStore.getState().cameraFocusTarget).toBeNull()

  // Cortical lobe quick-select + one-click isolation
  const lobeQuickGroup = within(left).getByRole('group', { name: '大脑脑叶快速选择' })
  fireEvent.click(within(lobeQuickGroup).getByRole('button', { name: '颞叶' }))
  expect(useAppStore.getState().focusedTarget).toEqual({
    kind: 'part',
    structureId: 'cortex_right',
    partId: 'cortex_right::right-temporal-lobe',
  })
  expect(useAppStore.getState().cameraFocusTarget).toBeNull()

  const isolateBtn = viewport.getByRole('button', { name: '独立显示' })
  fireEvent.click(isolateBtn)
  expect(useAppStore.getState().isolationLevel).toBe(1)
  fireEvent.click(isolateBtn)
  expect(useAppStore.getState().isolationLevel).toBe(0)

  // Brainstem subdivisions (Midbrain/Pons/Medulla) + Cerebellum quick-select without camera auto-jump
  const pfQuickGroup = within(left).getByRole('group', { name: '脑干分段与小脑快速选择' })
  fireEvent.click(within(pfQuickGroup).getByRole('button', { name: '脑桥' }))
  expect(useAppStore.getState().focusedTarget).toEqual({
    kind: 'part',
    structureId: 'brainstem',
    partId: 'brainstem::pons',
  })
  expect(useAppStore.getState().cameraFocusTarget).toBeNull()

  fireEvent.click(within(pfQuickGroup).getByRole('button', { name: '小脑' }))
  expect(useAppStore.getState().focusedTarget).toEqual({
    kind: 'structure',
    structureId: 'cerebellum',
  })
  expect(useAppStore.getState().cameraFocusTarget).toBeNull()

  // Explicit crosshair focus button DOES focus camera on user demand
  fireEvent.click(viewport.getByRole('button', { name: '镜头聚焦到此结构' }))
  expect(useAppStore.getState().cameraFocusTarget).not.toBeNull()
})

it('applies the deep-anatomy preset and supports deep subpart quick-selection and solo isolation without moving camera', () => {
  render(<App />)
  const viewport = within(screen.getByRole('main', { name: '三维解剖视窗' }))
  const left = screen.getByRole('complementary', { name: '病例与图层' })

  fireEvent.click(within(left).getByRole('button', { name: '深部解剖' }))
  expect(useAppStore.getState().layerVisibility).toMatchObject({
    skin: false,
    skull: false,
    dura: false,
    cortex: true,
    deep: true,
  })
  expect(useAppStore.getState().layerOpacity.deep).toBe(1)

  const deepQuick = within(left).getByRole('group', { name: '深部结构快速选择' })
  fireEvent.click(within(deepQuick).getByRole('button', { name: '壳核' }))
  expect(useAppStore.getState().focusedTarget).toEqual({
    kind: 'part',
    structureId: 'basal_ganglia_right',
    partId: 'basal_ganglia_right::putamen',
  })
  expect(useAppStore.getState().cameraFocusTarget).toBeNull()

  const bgSwitch = viewport.getByRole('group', { name: '基底节核团切换' })
  expect(within(bgSwitch).getAllByRole('button')).toHaveLength(3)

  fireEvent.click(within(deepQuick).getByRole('button', { name: '第三脑室' }))
  expect(useAppStore.getState().focusedTarget).toEqual({
    kind: 'part',
    structureId: 'ventricles',
    partId: 'ventricles::third-ventricle',
  })
  expect(viewport.getByRole('group', { name: '脑室系统分部切换' })).toBeDefined()

  fireEvent.click(within(deepQuick).getByRole('button', { name: '杏仁核' }))
  expect(useAppStore.getState().focusedTarget).toEqual({
    kind: 'part',
    structureId: 'hippocampus_right',
    partId: 'hippocampus_right::amygdala',
  })

  fireEvent.click(within(deepQuick).getByRole('button', { name: '垂体柄' }))
  expect(useAppStore.getState().focusedTarget).toEqual({
    kind: 'part',
    structureId: 'pituitary_sella',
    partId: 'pituitary_sella::infundibulum',
  })

  fireEvent.click(within(left).getByRole('button', { name: '小脑蚓部' }))
  expect(useAppStore.getState().focusedTarget).toEqual({
    kind: 'part',
    structureId: 'cerebellum',
    partId: 'cerebellum::vermis-cerebellum',
  })
  expect(useAppStore.getState().cameraFocusTarget).toBeNull()

  const isolateBtn = viewport.getByRole('button', { name: '独立显示' })
  fireEvent.click(isolateBtn)
  expect(useAppStore.getState().isolationLevel).toBe(1)
  expect(isolateBtn.className).toContain('is-solo-active')
})

it('starts with overlays hidden and keeps them off across variant changes, presets, and surgeon eye', () => {
  render(<App />)
  expect(useAppStore.getState()).toMatchObject({
    showIncision: false, craniotomyOpen: false, showCorridor: false, showLandmarks: false,
  })
  fireEvent.click(screen.getByRole('button', { name: '体表切口' }))
  fireEvent.click(screen.getByRole('tab', { name: '体位·切口·开颅' }))
  const panel = within(screen.getByRole('tabpanel'))
  fireEvent.click(panel.getByRole('button', { name: /^微创迷你翼点/ }))
  fireEvent.click(within(screen.getByRole('main', { name: '三维解剖视窗' })).getByRole('button', { name: '术者视角' }))
  expect(useAppStore.getState()).toMatchObject({
    showIncision: false, craniotomyOpen: false, showCorridor: false, showLandmarks: false,
  })
})

it('searches classic skull-base approaches, routes insular cases to subtemporal, and restores part/overlay hashes', () => {
  window.history.replaceState(null, '', '#scenario=insular-medial-temporal&approach=subtemporal-kawase&focus=cn2_optic&part=cn2_optic::left-cn-ii-optic-nerve&overlays=incision,corridor')
  render(<App />)
  expect(useAppStore.getState()).toMatchObject({
    selectedScenarioId: 'insular-medial-temporal',
    selectedApproachId: 'subtemporal',
    focusedTarget: { kind: 'part', structureId: 'cn2_optic', partId: 'cn2_optic::left-cn-ii-optic-nerve' },
    showIncision: true,
    showCorridor: true,
    craniotomyOpen: false,
    showLandmarks: false,
  })

  const search = screen.getByRole('searchbox', { name: '搜索病例' })
  const left = screen.getByRole('complementary', { name: '病例与图层' })
  fireEvent.change(search, { target: { value: '远外侧入路' } })
  fireEvent.click(within(left).getAllByRole('button', { name: /腹侧枕骨大孔脑膜瘤/ })[0])
  expect(useAppStore.getState()).toMatchObject({
    selectedScenarioId: 'foramen-magnum-ventral',
    selectedApproachId: 'far-lateral',
  })
})

it('opens a fresh self-test from a same-page link and copies only its question', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  window.history.replaceState(null, '', '#mode=study&scenario=acoma-aneurysm&side=left&cm=corridor')
  render(<App />)
  expect(useAppStore.getState()).toMatchObject({ mirrorSide: true, clipPlaneMode: 'corridor' })
  expect(screen.getByText('当前三维标本与手术通道已镜像至左侧，下方文字病例模板仍以右侧示例表述。')).toBeDefined()

  window.history.replaceState(null, '', '#mode=selftest&scenario=acoma-aneurysm&approach=orbitozygomatic&side=left&cm=corridor&cam=surgeon-eye&overlays=corridor')
  fireEvent(window, new HashChangeEvent('hashchange'))
  expect(useAppStore.getState()).toMatchObject({
    mode: 'selftest', selectedApproachId: 'pterional', mirrorSide: false, clipPlaneMode: 'off',
    cameraPreset: 'overview', showCorridor: false, selfTest: { submitted: false },
  })
  const viewport = within(screen.getByRole('main', { name: '三维解剖视窗' }))
  fireEvent.click(viewport.getByRole('button', { name: '剖面切片' }))
  const corridor = viewport.getByRole<HTMLButtonElement>('button', { name: '沿走廊' })
  expect(corridor.disabled).toBe(true)
  expect(corridor.title).toBe('答题揭晓后开放沿走廊剖切')
  fireEvent.click(viewport.getByRole('button', { name: '分享' }))
  await viewport.findByText('已复制')
  expect(new URL(writeText.mock.calls[0][0]).hash).toBe('#mode=selftest&scenario=acoma-aneurysm')
})

it('round-trips free-mode selection, camera and clipping and clears invalid same-page state', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  const centerRas = [-33, 0, -7] as const
  const freeEvaluation = evaluateFreeLesion([...centerRas], 7, 'aneurysm')
  const selectedFreeApproach = freeEvaluation.recommendations[1]
  const freeHash = `#mode=free&scenario=acoma-aneurysm&lx=-33&ly=0&lz=-7&lr=7&lc=aneurysm&fa=${selectedFreeApproach.approachId}&cam=basal&cm=sagittal&cp=0.72&cf=1&ck=0`
  window.history.replaceState(null, '', freeHash)
  render(<App />)
  const clinical = within(screen.getByRole('complementary', { name: '临床决策' }))
  expect(clinical.getByRole('button', { name: new RegExp(selectedFreeApproach.name.zh) }).getAttribute('aria-pressed')).toBe('true')
  expect(useAppStore.getState()).toMatchObject({
    mode: 'free', customLesion: { centerRas, radiusMm: 7, category: 'aneurysm' },
    cameraPreset: 'basal', clipPlaneMode: 'sagittal', clipPlanePosition: 0.72, clipPlaneFlipped: true, clipKeepNeurovascular: false,
  })
  const left = within(screen.getByRole('complementary', { name: '病例与图层' }))
  fireEvent.click(within(left.getByRole('group', { name: '深部结构快速选择' })).getByRole('button', { name: '壳核' }))
  expect(useAppStore.getState().focusedTarget).toMatchObject({ structureId: 'basal_ganglia_left' })

  const share = screen.getByRole('button', { name: '分享' })
  fireEvent.click(share)
  await screen.findByText('已复制')
  const copied = new URLSearchParams(new URL(writeText.mock.calls[0][0]).hash.slice(1))
  for (const [key, value] of new URLSearchParams(freeHash.slice(1))) expect(copied.get(key)).toBe(value)
  if (window.location.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(window.location.hostname)) {
    expect(writeText.mock.calls[0][0]).toMatch(/^https:\/\/williamwangjiahe\.github\.io\/neuroapproach-3d\/#/)
  }

  fireEvent.click(clinical.getByRole('tab', { name: '术野解剖' }))
  fireEvent.click(clinical.getByRole('button', { name: /靶区界面/ }))
  fireEvent.click(clinical.getByRole('button', { name: /^左大脑中动脉/ }))
  expect(useAppStore.getState().focusedTarget?.structureId).toBe('arteries_mca_left')

  window.history.replaceState(null, '', '#mode=study&scenario=acoma-aneurysm&approach=far-lateral&variant=trauma-rqm&focus=unknown&cam=unknown&cm=unknown&cp=NaN')
  fireEvent(window, new HashChangeEvent('hashchange'))
  expect(useAppStore.getState()).toMatchObject({
    mode: 'study', selectedApproachId: 'pterional', selectedIncisionVariantId: 'pterional-standard',
    depthStepIndex: 0, focusedTarget: null, cameraPreset: 'overview',
    clipPlaneMode: 'off', clipPlanePosition: 0.5, clipPlaneFlipped: false, clipKeepNeurovascular: true,
  })
})

it('reports clipboard rejection as a copy failure', async () => {
  vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('clipboard blocked')) } })
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: '分享' }))
  expect(await screen.findByText('复制失败')).toBeDefined()
  expect(screen.queryByText('已复制')).toBeNull()
})

it('keeps the far-lateral MVD controls on the mirrored HFS target', () => {
  window.history.replaceState(null, '', '#mode=study&scenario=mvd-tn-hfs&approach=far-lateral&side=left')
  render(<App />)
  const tn = screen.getByRole<HTMLButtonElement>('button', { name: '三叉神经 V 根' })
  expect(tn.disabled).toBe(true)
  expect(tn.title).toBe('远外侧条件分支仅适用于低位 VA/PICA 型面肌痉挛')
  expect(screen.getByRole('button', { name: '面神经 VII 根' }).getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(screen.getByRole('button', { name: '聚焦压迫区' }))
  const [x, y, z] = MVD_PROFILES.hfs.rezRightRas
  expect(useAppStore.getState().cameraFocusTarget?.ras).toEqual([-x, y, z])
  expect(useAppStore.getState().mvdSubtype).toBe('tn')
})

it('omits the TriPlanarMiniView corridor vector when entry is null', () => {
  const strokes: string[] = []
  const fakeContext = {
    scale: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    ellipse: vi.fn(),
    bezierCurveTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    fillText: vi.fn(),
    fillStyle: '',
    lineWidth: 1,
    font: '',
    set strokeStyle(value: string) { strokes.push(value) },
    get strokeStyle() { return strokes[strokes.length - 1] ?? '' },
    stroke: vi.fn(),
  } as unknown as CanvasRenderingContext2D
  vi.stubGlobal('CanvasRenderingContext2D', function CanvasRenderingContext2D() {})
  const getContextSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    ((contextId: string) => (contextId === '2d' ? fakeContext : null)) as unknown as typeof HTMLCanvasElement.prototype.getContext,
  )
  try {
    const { rerender } = render(<TriPlanarMiniView center={[0, -14, -15]} entry={null} />)
    expect(strokes).not.toContain('#5FB3B3')
    strokes.length = 0
    rerender(<TriPlanarMiniView center={[0, -14, -15]} entry={[70, 32, -18]} />)
    expect(strokes).toContain('#5FB3B3')
  } finally {
    getContextSpy.mockRestore()
    vi.unstubAllGlobals()
  }
})

it('selects new thalamus, upper cervical cord, and C1-C2 atlas/axis subdivisions with dedicated segment bars', () => {
  render(<App />)
  fireEvent.click(screen.getByText('图谱图层与结构检索'))

  fireEvent.click(screen.getByRole('button', { name: '丘脑枕' }))
  expect(useAppStore.getState().focusedTarget).toEqual({
    kind: 'part',
    structureId: 'thalamus_right',
    partId: 'thalamus_right::pulvinar',
  })
  const focusCard = screen.getByRole('region', { name: '解剖结构聚焦控制' })
  expect(within(focusCard).getByText('丘脑解剖亚区')).toBeTruthy()
  fireEvent.click(within(focusCard).getByRole('button', { name: '整组对比' }))
  expect(useAppStore.getState().multiSelectedTargets).toHaveLength(3)

  fireEvent.click(screen.getByRole('button', { name: '寰椎 C1' }))
  expect(useAppStore.getState().focusedTarget).toEqual({
    kind: 'part',
    structureId: 'cervical_spine',
    partId: 'cervical_spine::c1-atlas',
  })
  expect(within(screen.getByRole('region', { name: '解剖结构聚焦控制' })).getByText('上颈椎与椎间盘分段')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: '上颈髓' }))
  expect(useAppStore.getState().focusedTarget).toEqual({
    kind: 'part',
    structureId: 'brainstem',
    partId: 'brainstem::upper-cervical-spinal-cord',
  })
})

it('opens, toggles bilingual terms inside, and closes the lightweight user guide modal via button, backdrop, and keyboard', () => {
  const { container } = render(<App />)
  expect(screen.queryByRole('dialog')).toBeNull()

  const search = screen.getByRole('searchbox', { name: '搜索病例' })
  fireEvent.keyDown(search, { key: '?' })
  expect(screen.queryByRole('dialog')).toBeNull()

  const guideButton = screen.getByRole('button', { name: '使用说明' })
  fireEvent.click(guideButton)
  const dialog = screen.getByRole('dialog', { name: /使用说明/ })
  expect(dialog).toBeDefined()
  expect(within(dialog).getByText('场景学习')).toBeDefined()
  expect(within(dialog).getByText('三维视口与交互工具')).toBeDefined()
  expect(within(dialog).getByText('入路对比')).toBeDefined()
  expect(within(dialog).getByText('自测考核')).toBeDefined()

  fireEvent.click(screen.getByRole('checkbox', { name: '双语术语' }))
  expect(container.querySelector('.lab-app')?.getAttribute('data-bilingual')).toBe('off')

  fireEvent.click(within(dialog).getByRole('button', { name: '关闭使用说明' }))
  expect(screen.queryByRole('dialog')).toBeNull()

  fireEvent.keyDown(window, { key: '?' })
  expect(screen.getByRole('dialog', { name: /使用说明/ })).toBeDefined()
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(screen.queryByRole('dialog')).toBeNull()

  fireEvent.click(guideButton)
  fireEvent.click(screen.getByRole('button', { name: '我知道了' }))
  expect(screen.queryByRole('dialog')).toBeNull()

  fireEvent.click(guideButton)
  const reopened = screen.getByRole('dialog', { name: /使用说明/ })
  fireEvent.click(reopened.parentElement!)
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('runs the Rhoton daily challenge, endless streak, 3D anatomy jump, and selftest lock guard from the top bar', async () => {
  const { container } = render(<App />)
  const trigger = screen.getByRole('button', { name: 'Rhoton 每日一题与连击闯关' })
  expect(trigger.querySelector('.challenge-pending-dot')).not.toBeNull()

  fireEvent.click(trigger)
  const dialog = await screen.findByRole('dialog', { name: /Rhoton 每日一题/ })
  expect(within(dialog).getByText('今日待作答')).toBeDefined()

  const todayQ = getDailyQuestion(CHALLENGE_QUESTIONS, getLocalDateKey())
  const correctOpt = todayQ.options.find((opt) => opt.id === todayQ.correctOptionId)!
  fireEvent.click(within(dialog).getByRole('button', { name: new RegExp(correctOpt.label.zh) }))

  expect(within(dialog).getByText('回答正确')).toBeDefined()
  expect(within(dialog).getByText('今日已打卡 · 正确')).toBeDefined()
  expect(container.querySelector('.challenge-pending-dot')).toBeNull()

  if (todayQ.anatomyLink) {
    fireEvent.click(within(dialog).getByRole('button', { name: '在 3D 视图定位复盘' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    if (todayQ.anatomyLink.scenarioId) {
      expect(useAppStore.getState().selectedScenarioId).toBe(todayQ.anatomyLink.scenarioId)
    }
    if (todayQ.anatomyLink.target) {
      expect(useAppStore.getState().focusedTarget).toEqual(todayQ.anatomyLink.target)
    }
  }

  fireEvent.keyDown(window, { key: 'r', altKey: true })
  const reopened = await screen.findByRole('dialog', { name: /Rhoton 每日一题/ })
  fireEvent.click(within(reopened).getByRole('button', { name: /进入无尽连击闯关/ }))

  const activeId = useChallengeStore.getState().endless.currentQuestionId!
  const q1 = challengeQuestionsById.get(activeId)!
  const q1Correct = q1.options.find((opt) => opt.id === q1.correctOptionId)!
  fireEvent.click(within(reopened).getByRole('button', { name: new RegExp(q1Correct.label.zh) }))
  expect(useChallengeStore.getState().endless.streak).toBe(1)
  expect(useChallengeStore.getState().bestEndlessStreak).toBe(1)

  fireEvent.click(within(reopened).getByRole('button', { name: '下一题' }))
  const nextId = useChallengeStore.getState().endless.currentQuestionId!
  const q2 = challengeQuestionsById.get(nextId)!
  const q2Wrong = q2.options.find((opt) => opt.id !== q2.correctOptionId)!
  fireEvent.click(within(reopened).getByRole('button', { name: new RegExp(q2Wrong.label.zh) }))

  expect(within(reopened).getByRole('region', { name: '无尽连击结算' })).toBeDefined()
  expect(within(reopened).getByText('刷新最高纪录')).toBeDefined()
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(screen.queryByRole('dialog')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: '自测考核' }))
  fireEvent.keyDown(window, { key: 'r', altKey: true })
  const lockedDialog = await screen.findByRole('dialog', { name: /Rhoton 每日一题/ })
  fireEvent.click(within(lockedDialog).getByRole('tab', { name: '每日一题' }))
  if (todayQ.anatomyLink) {
    const jumpBtn = within(lockedDialog).getByRole('button', { name: '自测锁定中' }) as HTMLButtonElement
    expect(jumpBtn.disabled).toBe(true)
  }
})
