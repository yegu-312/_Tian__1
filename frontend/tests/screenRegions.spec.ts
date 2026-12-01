import { describe, expect, it } from 'vitest'
import type { GeoFeature } from '@/assets/geo'
import { aggregateRegions, belongsToRegion, resolveRegionCode } from '@/utils/screenRegions'

const city: GeoFeature = {
  type: 'Feature',
  properties: { adcode: 360100, name: '南昌市', level: 'city', parent: { adcode: 360000 } },
  geometry: null,
}

const county: GeoFeature = {
  type: 'Feature',
  properties: { adcode: 360102, name: '东湖区', level: 'district', parent: { adcode: 360100 } },
  geometry: null,
}

const countyTown: GeoFeature = {
  type: 'Feature',
  properties: { adcode: 360121, name: '南昌县', level: 'district', parent: { adcode: 360100 } },
  geometry: null,
}

const features = [city, county, countyTown]

describe('screenRegions', () => {
  it('resolves a city from a county address', () => {
    expect(resolveRegionCode('南昌市东湖区', [city], features)).toBe('360100')
    expect(resolveRegionCode('南昌县', [city], features)).toBe('360100')
  })

  it('resolves a county and checks parent membership', () => {
    expect(resolveRegionCode('东湖区', [county], features)).toBe('360102')
    expect(belongsToRegion('南昌市东湖区', '360100', features)).toBe(true)
    expect(belongsToRegion('东湖区', '360102', features)).toBe(true)
    expect(belongsToRegion('东湖区', '360200', features)).toBe(false)
  })

  it('aggregates approved ponds, applications and warnings', () => {
    const stats = aggregateRegions(
      [city],
      [
        { address: '南昌市东湖区', approved: true },
        { address: '南昌县', approved: true },
        { address: '南昌市东湖区', pendingCreate: true },
        { address: '南昌县', pendingDispose: true },
        { address: '南昌市东湖区', warning: true },
        { address: null, approved: true },
      ],
      features,
    )

    expect(stats[0]).toMatchObject({
      adcode: '360100',
      approved: 2,
      pending: 2,
      warnings: 1,
      pendingCreate: 1,
      pendingDispose: 1,
    })
  })
})
