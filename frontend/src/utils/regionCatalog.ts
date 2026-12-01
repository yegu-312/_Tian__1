import { jiangxiGeo } from '@/assets/geo'
import regionIndexSource from '@/assets/geo/region-index.json'

export interface RegionOption {
  value: string
  label: string
}

interface DistrictProperties {
  name: string
  level?: string
  parent?: { adcode: number }
}

const cityByCode = new Map<number, string>(
  jiangxiGeo.features.map((feature) => [
    Number(feature.properties.adcode),
    feature.properties.name,
  ]),
)

export const cityOptions: RegionOption[] = [...cityByCode.entries()]
  .sort(([a], [b]) => a - b)
  .map(([, name]) => ({ value: name, label: name }))

const countiesByCity = new Map<string, RegionOption[]>()

for (const item of regionIndexSource as DistrictProperties[]) {
  if (item.level !== 'district' || !item.parent) continue
  const city = cityByCode.get(Number(item.parent.adcode))
  if (!city) continue
  const list = countiesByCity.get(city) ?? []
  list.push({ value: item.name, label: item.name })
  countiesByCity.set(city, list)
}

for (const list of countiesByCity.values()) {
  list.sort((a, b) => a.label.localeCompare(b.label, 'zh-CN'))
}

export function countiesOf(city: string): RegionOption[] {
  return city ? (countiesByCity.get(city) ?? []) : []
}
