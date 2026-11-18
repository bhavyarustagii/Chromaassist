import type { CvdType } from './Recolourer'

export const TYPE_LABELS: Record<CvdType, string> = {
  normal: 'Normal (no change)',
  protan: 'Protan (red-weak)',
  deutan: 'Deutan (green-weak)',
  tritan: 'Tritan (blue-weak)',
}

export const SIMULATED_NAMES: Record<Exclude<CvdType, 'normal'>, string> = {
  protan: 'protanopia',
  deutan: 'deuteranopia',
  tritan: 'tritanopia',
}
