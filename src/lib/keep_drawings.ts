import type {PlanContent} from '../types/plan'
import {DRAWINGS_CACHE} from './drawings_cache'
import {drawingUrls, loadLibrary} from './library'

/** Downloads the drawings of a plan that are not on this device yet, to show the whole plan without a connection. */
export async function keepDrawings({days}: PlanContent): Promise<void> {
    if (!('caches' in window)) return // only on https and localhost
    const ids = new Set(days.flatMap(({movements}) => movements)
        .flatMap(({exercises}) => exercises)
        .map(({libraryId}) => libraryId))
    try {
        const urls = (await loadLibrary()).filter(({id}) => ids.has(id)).flatMap(drawingUrls)
        const cache = await caches.open(DRAWINGS_CACHE)
        // each by itself, so that one that fails does not lose the others
        await Promise.allSettled(urls.map(async (url) => {
            if (!await cache.match(url)) await cache.add(url)
        }))
    } catch {
        // no connection, or no space: the plan is still usable without pictures
    }
}
