import { describe, expect, it } from 'vitest'
import { regionFor, mapStat } from '@/utils/regionOverview'
import { allRegionFeatures } from '@/assets/geo'

describe('regionOverview', () => {
  it('uses the city code for a city route and the parent city for a county route', () => {
    const nanchang = regionFor('360100')
    const nanchangCounty = allRegionFeatures.find((feature) => feature.properties.name === '南昌县')

    expect(nanchang?.district).toBe(false)
    expect(nanchang?.params.city).toBe('南昌市')
    expect(nanchangCounty).toBeTruthy()
    const countyCode = String(nanchangCounty!.properties.adcode)
    expect(regionFor(countyCode)?.district).toBe(true)
    expect(regionFor(countyCode)?.params).toEqual({ city: '南昌市', county: '南昌县' })
  })

  it('keeps a no-data region visible with zero values', () => {
    const feature = allRegionFeatures.find((item) => item.properties.name === '南昌县')!
    const stat = mapStat(feature)

    expect(stat).toMatchObject({ name: '南昌县', approved: 0, pending: 0, warnings: 0 })
  })
})
