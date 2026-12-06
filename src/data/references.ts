import type { ReferenceCitation } from '../types/neuro'

export function literatureReference(
  title: string, chapterOrTopic: string, url: string, source: 'Journal article' | 'Textbook' = 'Journal article',
): ReferenceCitation {
  return { source, title, chapterOrTopic, url }
}

export function anatomicalReferences(
  rhotonChapter: string, atlasTopic: string, atlasUrl?: string,
): ReferenceCitation[] {
  return [
    { source: 'Rhoton', title: 'Rhoton Cranial Anatomy and Surgical Approaches', chapterOrTopic: rhotonChapter },
    { source: 'Neurosurgical Atlas', title: 'The Neurosurgical Atlas by Aaron Cohen-Gadol', chapterOrTopic: atlasTopic, ...(atlasUrl ? { url: atlasUrl } : {}) },
  ]
}
