import jiangxiSource from './jiangxi.json'
import regionIndexSource from './region-index.json'

export interface GeoProperties {
  adcode: number
  name: string
  level?: string
  parent?: { adcode: number }
  center?: [number, number]
  centroid?: [number, number]
}

export interface GeoFeature {
  type: 'Feature'
  properties: GeoProperties
  geometry: unknown
}

export interface GeoCollection {
  type: 'FeatureCollection'
  features: GeoFeature[]
}

const cityLoaders = import.meta.glob<{ default: GeoCollection }>('./city-*.json')

export async function loadCityGeo(code: string) {
  const loader = cityLoaders[`./city-${code}.json`]
  if (!loader) return jiangxiGeo
  return (await loader()).default as unknown as GeoCollection
}

export const jiangxiGeo = jiangxiSource as unknown as GeoCollection
export const allRegionFeatures: GeoFeature[] = [
  ...jiangxiGeo.features,
  ...(regionIndexSource as unknown as GeoProperties[]).map((properties) => ({
    type: 'Feature' as const,
    properties,
    geometry: null,
  })),
]
