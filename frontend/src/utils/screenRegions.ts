import type { GeoFeature } from '@/assets/geo'

export interface RegionStat {
  adcode: string
  name: string
  approved: number
  pending: number
  warnings: number
  pendingCreate: number
  pendingDispose: number
}

export interface RegionItem {
  address: string | null
  approved?: boolean
  pendingCreate?: boolean
  pendingDispose?: boolean
  warning?: boolean
}

const codeOf = (feature: GeoFeature) => String(feature.properties.adcode)
const aliasOf = (name: string) => name.replace(/[市辖区县自治州]$/, '')

function findSpecificFeature(address: string, features: GeoFeature[]) {
  const normalized = address.replace(/\s/g, '')
  const fullMatches = features
    .filter((feature) => normalized.includes(feature.properties.name))
    .sort((a, b) => {
      const lengthDiff = b.properties.name.length - a.properties.name.length
      if (lengthDiff) return lengthDiff
      return Number(b.properties.level === 'district') - Number(a.properties.level === 'district')
    })
  if (fullMatches.length) return fullMatches[0]

  return features
    .filter((feature) => normalized.includes(aliasOf(feature.properties.name)))
    .sort((a, b) => {
      const lengthDiff = aliasOf(b.properties.name).length - aliasOf(a.properties.name).length
      if (lengthDiff) return lengthDiff
      return Number(b.properties.level === 'district') - Number(a.properties.level === 'district')
    })[0]
}

export function resolveRegionCode(
  address: string | null,
  targetFeatures: GeoFeature[],
  allFeatures: GeoFeature[] = targetFeatures,
) {
  if (!address) return null
  let current: GeoFeature | undefined = findSpecificFeature(address, allFeatures)
  while (current) {
    const code = codeOf(current)
    if (targetFeatures.some((feature) => codeOf(feature) === code)) return code
    const parentCode: number | undefined = current.properties.parent?.adcode
    current = parentCode
      ? allFeatures.find((feature) => codeOf(feature) === String(parentCode))
      : undefined
  }
  return null
}

export function belongsToRegion(
  address: string | null,
  regionCode: string,
  allFeatures: GeoFeature[],
) {
  const feature = allFeatures.find((item) => codeOf(item) === regionCode)
  return feature ? resolveRegionCode(address, [feature], allFeatures) === regionCode : false
}

export function aggregateRegions(
  features: GeoFeature[],
  items: RegionItem[],
  allFeatures: GeoFeature[] = features,
): RegionStat[] {
  const stats = new Map<string, RegionStat>(
    features.map((feature) => [
      codeOf(feature),
      {
        adcode: codeOf(feature),
        name: feature.properties.name,
        approved: 0,
        pending: 0,
        warnings: 0,
        pendingCreate: 0,
        pendingDispose: 0,
      },
    ]),
  )

  for (const item of items) {
    const code = resolveRegionCode(item.address, features, allFeatures)
    const stat = code ? stats.get(code) : null
    if (!stat) continue
    if (item.approved) stat.approved += 1
    if (item.pendingCreate) {
      stat.pending += 1
      stat.pendingCreate += 1
    }
    if (item.pendingDispose) {
      stat.pending += 1
      stat.pendingDispose += 1
    }
    if (item.warning) stat.warnings += 1
  }

  return [...stats.values()]
}
