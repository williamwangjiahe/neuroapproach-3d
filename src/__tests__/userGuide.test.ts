import { describe, expect, it } from 'vitest'
import {
  USER_GUIDE_HEADER, USER_GUIDE_SECTIONS, USER_GUIDE_SHORTCUTS, USER_GUIDE_ZONES,
} from '../data/userGuide'
import type { BilingualText } from '../types/neuro'

function expectBilingualWithoutParentheses(text: BilingualText): void {
  expect(text.zh).toMatch(/[\u3400-\u9fff]/u)
  expect(text.en).toMatch(/[a-z]/i)
  expect(text.zh + text.en).not.toMatch(/[()（）]/u)
}

describe('user guide data integrity', () => {
  it('validates bilingual headings, zones, sections, and shortcuts without parentheses', () => {
    expectBilingualWithoutParentheses(USER_GUIDE_HEADER.title)
    expect(USER_GUIDE_HEADER.subtitle.trim().length).toBeGreaterThan(0)

    expect(USER_GUIDE_ZONES).toHaveLength(4)
    expect(USER_GUIDE_ZONES.map((zone) => zone.area)).toEqual(['top', 'left', 'center', 'right'])
    for (const zone of USER_GUIDE_ZONES) {
      expectBilingualWithoutParentheses(zone.title)
      expect(zone.caption.trim().length).toBeGreaterThan(0)
    }

    expect(USER_GUIDE_SECTIONS).toHaveLength(4)
    const sectionIds = new Set<string>()
    for (const section of USER_GUIDE_SECTIONS) {
      expect(sectionIds.has(section.id)).toBe(false)
      sectionIds.add(section.id)
      expectBilingualWithoutParentheses(section.title)
      expect(section.summary.trim().length).toBeGreaterThan(0)
      expect(section.items.length).toBeGreaterThan(0)
      for (const item of section.items) {
        expect(item.label.trim().length).toBeGreaterThan(0)
        expect(item.detail.trim().length).toBeGreaterThan(0)
      }
    }

    expect(USER_GUIDE_SHORTCUTS.length).toBeGreaterThanOrEqual(5)
    for (const shortcut of USER_GUIDE_SHORTCUTS) {
      expect(shortcut.keys.trim().length).toBeGreaterThan(0)
      expectBilingualWithoutParentheses(shortcut.label)
    }
  })
})
