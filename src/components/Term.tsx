import type { BilingualText } from '../types/neuro'

export function Term({ text }: { text: BilingualText }) {
  return <span>{text.zh}{' '}<span className="term-en">{text.en}</span></span>
}
