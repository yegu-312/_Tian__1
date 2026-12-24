import type { RegionStats } from '@/api/types'
import { allRegionFeatures, jiangxiGeo, type GeoFeature } from '@/assets/geo'
import type { RegionStat } from './screenRegions'

export function regionFor(code: unknown) {
  const place = allRegionFeatures.find(f => String(f.properties.adcode) === code)?.properties
  if (!place) return null
  const district = place.level === 'district'
  const city = jiangxiGeo.features.find(f => f.properties.adcode === (district ? place.parent?.adcode : place.adcode))?.properties
  if (!city) return null
  return { place, city, district, params: { city: city.name, county: district ? place.name : undefined } }
}

export function mapStat(feature: GeoFeature, stats?: RegionStats): RegionStat {
  const pendingCreate = stats?.pendingCreate ?? 0
  const pendingDispose = stats?.pendingDispose ?? 0
  return { adcode: String(feature.properties.adcode), name: feature.properties.name,
    approved: stats?.approved ?? 0, pendingCreate, pendingDispose, pending: pendingCreate + pendingDispose,
    warnings: stats ? stats.warn + stats.urgent + stats.info : 0 }
}
