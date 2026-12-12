import { X } from 'lucide-react'
import { useEffect } from 'react'
import {
  USER_GUIDE_HEADER, USER_GUIDE_SECTIONS, USER_GUIDE_SHORTCUTS, USER_GUIDE_ZONES,
} from '../data/userGuide'
import { Term } from './Term'

export function UserGuideModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [open, onClose])

  if (!open) return null

  const topZone = USER_GUIDE_ZONES.find((zone) => zone.area === 'top')!
  const bodyZones = USER_GUIDE_ZONES.filter((zone) => zone.area !== 'top')

  return (
    <div className="guide-backdrop" onClick={onClose}>
      <section
        className="guide-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="user-guide-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="guide-head">
          <div className="guide-head-copy">
            <h2 id="user-guide-title"><Term text={USER_GUIDE_HEADER.title} /></h2>
            <p className="muted">{USER_GUIDE_HEADER.subtitle}</p>
          </div>
          <button type="button" className="icon-button" aria-label="关闭使用说明" onClick={onClose}>
            <X size={16} />
          </button>
        </header>

        <div className="guide-scroll">
          <div className="guide-minimap" aria-label="界面功能分区概览">
            <div className="guide-zone guide-zone-top">
              <span className="guide-badge">{topZone.badge}</span>
              <div className="guide-zone-text">
                <strong><Term text={topZone.title} /></strong>
                <span>{topZone.caption}</span>
              </div>
            </div>
            <div className="guide-minimap-body">
              {bodyZones.map((zone) => (
                <div key={zone.badge} className={`guide-zone guide-zone-${zone.area}`}>
                  <span className="guide-badge">{zone.badge}</span>
                  <div className="guide-zone-text">
                    <strong><Term text={zone.title} /></strong>
                    <span>{zone.caption}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="guide-grid">
            {USER_GUIDE_SECTIONS.map((section) => (
              <article key={section.id} className="guide-card">
                <div className="guide-card-head">
                  <span className="guide-badge">{section.badge}</span>
                  <h3><Term text={section.title} /></h3>
                </div>
                <p className="guide-card-summary">{section.summary}</p>
                <ul className="guide-item-list">
                  {section.items.map((item) => (
                    <li key={item.label}>
                      <strong>{item.label}</strong>
                      <span>{item.detail}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>

          <div className="guide-shortcuts" aria-label="常用操作与快捷键">
            <span className="guide-shortcuts-title">常用操作</span>
            <div className="guide-shortcut-list">
              {USER_GUIDE_SHORTCUTS.map((shortcut) => (
                <div key={shortcut.keys} className="guide-shortcut-item">
                  <kbd className="guide-kbd">{shortcut.keys}</kbd>
                  <Term text={shortcut.label} />
                </div>
              ))}
            </div>
          </div>
        </div>

        <footer className="guide-footer">
          <span className="muted">仅用于神经外科解剖与入路空间教学演示，不替代个体化影像与临床决策。</span>
          <button type="button" className="action-button guide-confirm" onClick={onClose}>我知道了</button>
        </footer>
      </section>
    </div>
  )
}
