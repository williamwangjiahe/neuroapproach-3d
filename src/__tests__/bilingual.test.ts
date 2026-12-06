import { describe, expect, it } from 'vitest'
import { formatBilingualPlain, matchesBilingualQuery } from '../utils/bilingual'

const name = { zh: '前交通动脉', en: 'Anterior communicating artery' }

describe('bilingual labels', () => {
  it('uses one space on and Chinese only off', () => {
    expect(formatBilingualPlain(name, true)).toBe('前交通动脉 Anterior communicating artery')
    expect(formatBilingualPlain(name, false)).toBe('前交通动脉')
  })

  it('matches Chinese and case-insensitive English substrings', () => {
    expect(matchesBilingualQuery(name, '交通动脉')).toBe(true)
    expect(matchesBilingualQuery(name, 'COMMUNICATING Arter')).toBe(true)
    expect(matchesBilingualQuery(name, 'posterior')).toBe(false)
    expect(matchesBilingualQuery(name, '动脉 anterior')).toBe(false)
    expect(matchesBilingualQuery(name, '')).toBe(true)
  })
})
