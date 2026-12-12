import type { BilingualText } from '../types/neuro'

export interface UserGuideZone {
  badge: string
  area: 'top' | 'left' | 'center' | 'right'
  title: BilingualText
  caption: string
}

export interface UserGuideItem {
  label: string
  detail: string
}

export interface UserGuideSection {
  id: string
  badge: string
  title: BilingualText
  summary: string
  items: UserGuideItem[]
}

export interface UserGuideShortcut {
  keys: string
  label: BilingualText
}

export const USER_GUIDE_HEADER: { title: BilingualText; subtitle: string } = {
  title: { zh: '使用说明', en: 'Quick start guide' },
  subtitle: '左栏选病例与图层 · 中央三维视口交互 · 右栏查入路与术野解剖',
}

export const USER_GUIDE_ZONES: UserGuideZone[] = [
  {
    badge: '1',
    area: 'top',
    title: { zh: '顶栏模式与全局工具', en: 'Top modes and controls' },
    caption: '切换场景学习、自由定位、自测考核与双语/流畅开关',
  },
  {
    badge: '2',
    area: 'left',
    title: { zh: '左栏病例与图层检索', en: 'Cases and atlas layers' },
    caption: '检索教学病例与入路，调节 10 层透明度及 194 项细分',
  },
  {
    badge: '3',
    area: 'center',
    title: { zh: '中央三维视口与工具条', en: '3D viewport and tools' },
    caption: '自由观察模型、切换视角预设、剖面切片、聚焦隔离与走廊深度',
  },
  {
    badge: '4',
    area: 'right',
    title: { zh: '右栏临床决策与开颅', en: 'Approach and surgical planning' },
    caption: '对比入路覆盖率、切口骨窗变体、头位微调与术野解剖导览',
  },
]

export const USER_GUIDE_SECTIONS: UserGuideSection[] = [
  {
    id: 'modes-global',
    badge: '1',
    title: { zh: '顶部模式与全局控制', en: 'Modes and global controls' },
    summary: '顶栏完成学习模式切换与界面显示控制，随时重置视图或展开面板。',
    items: [
      { label: '场景学习', detail: '内置 18 例典型神经外科病例、17 种经典入路与 37 种切口变体。' },
      { label: '自由定位', detail: '拖动 RAS 滑块或在右上三平面小图点击定位病灶，实时评估并推荐入路。' },
      { label: '自测考核', detail: '默认隐藏标准答案，独立选择入路与高危结构后提交核对并累计得分。' },
      { label: '全局工具', detail: '支持切换双语术语、核显流畅模式、重置视角、收放临床面板及呼出本说明。' },
    ],
  },
  {
    id: 'cases-layers',
    badge: '2',
    title: { zh: '病例检索与图谱图层', en: 'Cases and atlas layers' },
    summary: '左栏快速定位病变与入路，并精细控制脑叶、硬膜、脑室及血管神经显示。',
    items: [
      { label: '病例与入路搜索', detail: '支持中英文关键词、入路别名及 12 大入路分类检索，一键跳转对应病例。' },
      { label: '图谱预设与滑块', detail: '提供标准透视、颅骨体表、深部解剖、纯血管神经、体表切口一键切换与 10 层滑块。' },
      { label: '194 项细分定位', detail: '展开结构检索或快速标签，可单独高亮大脑各脑叶、硬脑膜、深部核团及血管神经分段。' },
    ],
  },
  {
    id: 'viewport-tools',
    badge: '3',
    title: { zh: '三维视口与交互工具', en: '3D viewport and tools' },
    summary: '视口保持所见即所得，单选结构不强行旋转镜头，便于多角度对照观察。',
    items: [
      { label: '聚焦 · 隐藏 · 多选', detail: '左上工具条可切换单击聚焦、点击逐层隐藏、Shift 多选对比相对空间深度与距离。' },
      { label: '景深 · 切片 · 批注', detail: '开启景深着色、轴/冠/矢/走廊剖面切片、画笔批注、导出带标注 PNG 截图或分享链接。' },
      { label: '视角与走廊底栏', detail: '一键切换全景/颅底/后颅窝/术者视角、手术体位、走廊、覆盖范围、左侧镜像及 4 阶段深度。' },
    ],
  },
  {
    id: 'clinical-planning',
    badge: '4',
    title: { zh: '临床决策与开颅规划', en: 'Clinical decision and craniotomy' },
    summary: '右栏结合解剖边界与手术通道分期，辅助理解入路权衡与术中避险。',
    items: [
      { label: '入路对比', detail: '查看推荐分级、核心与总覆盖百分比、解剖盲区，并可叠加第二个入路同表对比。' },
      { label: '体位·切口·开颅', detail: '切换切口变体，勾选皮肤切口、骨窗开启、辅助虚线或标志点，并微调转头、仰俯与侧倾。' },
      { label: '术野解剖与导览', detail: '按 4 阶段通道深度查看可见与高危结构，点击颅骨标志点编号或 Ribas 脑沟点飞跃定位。' },
    ],
  },
]

export const USER_GUIDE_SHORTCUTS: UserGuideShortcut[] = [
  { keys: '左键拖动', label: { zh: '旋转视角', en: 'Orbit view' } },
  { keys: '中键拖动', label: { zh: '平移视角', en: 'Pan view' } },
  { keys: '滚轮', label: { zh: '缩放视图', en: 'Zoom view' } },
  { keys: 'Shift + 点击', label: { zh: '多选对比', en: 'Multi-select compare' } },
  { keys: 'Q / E', label: { zh: '视野滚转', en: 'Roll camera' } },
  { keys: 'Alt + R', label: { zh: '每日一题彩蛋', en: 'Daily Rhoton challenge' } },
  { keys: '?', label: { zh: '打开说明', en: 'Toggle guide' } },
  { keys: 'Esc', label: { zh: '关闭或清聚焦', en: 'Close or clear focus' } },
]
