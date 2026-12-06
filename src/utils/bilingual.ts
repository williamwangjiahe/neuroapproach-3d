import type { BilingualText } from '../types/neuro'

export function formatBilingualPlain(text: BilingualText, showBilingual: boolean): string {
  return showBilingual ? `${text.zh} ${text.en}` : text.zh
}

export function matchesBilingualQuery(text: BilingualText, query: string): boolean {
  const search = query.toLowerCase()
  return text.zh.toLowerCase().includes(search) || text.en.toLowerCase().includes(search)
}
