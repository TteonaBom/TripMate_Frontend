import { expect, it } from 'vitest'
import { createMap } from '../src/services/map'

it('loads OSM tiles from the canonical host with only the site origin as referrer', () => {
  const container = document.createElement('div')
  document.body.append(container)
  const map = createMap(container)
  try {
    const tiles = container.querySelectorAll('img.leaflet-tile')
    expect(tiles.length).toBeGreaterThan(0)
    for (const tile of tiles) {
      expect(tile.src).toMatch(/^https:\/\/tile\.openstreetmap\.org\/7\/\d+\/\d+\.png$/)
      expect(tile.referrerPolicy).toBe('strict-origin')
    }
    expect(container.querySelector('a[href="https://www.openstreetmap.org/copyright"]')).toBeTruthy()
  } finally {
    map.remove()
    container.remove()
  }
})
