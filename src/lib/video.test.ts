import {describe, expect, test} from 'vitest'
import {isAllowedEmbed, parseVideoLink, videoStill} from './video'

const YT = 'https://www.youtube.com/embed/AQjvdYAM7Q8'
const AP = 'https://www.aparat.com/video/video/embed/videohash/b25kv00/vt/frame'

describe('parseVideoLink', () => {
    test.each([
        ['https://www.youtube.com/watch?v=AQjvdYAM7Q8', YT],
        ['https://www.youtube.com/watch?v=AQjvdYAM7Q8&t=5s', `${YT}?start=5`],
        ['https://youtu.be/AQjvdYAM7Q8?t=85', `${YT}?start=85`],
        ['https://youtube.com/shorts/AQjvdYAM7Q8?start=85', `${YT}?start=85`],
        ['https://www.youtube.com/embed/AQjvdYAM7Q8?si=x&start=85', `${YT}?start=85`],
        // as written in the starter plan, and in copied embed code
        ['https://www.youtube.com/embed/AQjvdYAM7Q8?si=x&amp;start=85', `${YT}?start=85`],
        [`${YT}?start=85`, `${YT}?start=85`],
        ['https://youtu.be/AQjvdYAM7Q8?t=abc', YT],
        ['https://youtu.be/AQjvdYAM7Q8?t=1m30s', YT],
        ['https://youtu.be/AQjvdYAM7Q8?start=-5', YT],
        ['https://youtu.be/AQjvdYAM7Q8?si=x', YT],
        ['https://youtube.com/shorts/AQjvdYAM7Q8', YT],
        ['https://m.youtube.com/watch?v=AQjvdYAM7Q8', YT],
        ['https://youtube.com/embed/AQjvdYAM7Q8?si=x', YT],
        ['youtu.be/AQjvdYAM7Q8', YT],
        ['  https://youtu.be/AQjvdYAM7Q8\n', YT],
        ['https://www.aparat.com/v/b25kv00', AP],
        ['https://www.aparat.com/video/video/embed/videohash/b25kv00/v', AP],
        [AP, AP],
    ])('converts %s', (input, embed) => expect(parseVideoLink(input)).toEqual({ok: true, embed}))

    test.each([
        'https://vimeo.com/1',
        'https://youtube.com.evil.com/embed/AQjvdYAM7Q8',
        'https://evil.com/?u=https://youtu.be/AQjvdYAM7Q8',
        'https://youtube.com@evil.com/embed/AQjvdYAM7Q8',
        'ftp://youtu.be/AQjvdYAM7Q8',
        'https://www.youtube.com/watch?v=short',
        'https://www.youtube.com/channel/AQjvdYAM7Q8',
        'https://www.aparat.com/b25kv00',
        'javascript:alert(1)',
        'hello',
        '',
    ])('rejects %s', (input) =>
        expect(parseVideoLink(input)).toEqual({ok: false, message: 'Use a YouTube or Aparat link.'}))
})

describe('isAllowedEmbed', () => {
    test.each([YT, `${YT}?start=85`, AP])('allows %s', (url) => expect(isAllowedEmbed(url)).toBe(true))

    test.each([
        'https://evil.com/embed/x',
        `${YT}?autoplay=1`,
        `${YT}?start=85&autoplay=1`,
        `${YT}?start=`,
        `${YT}?start=85s`,
        `${AP}?start=85`,
        `${AP}/../../evil`,
        `https://evil.com/?${YT}`,
        YT.replace('https:', 'http:'),
        YT.replace('www.youtube.com', 'wwwxyoutube.com'),
        'javascript:alert(1)',
        '',
    ])('refuses %s', (url) => expect(isAllowedEmbed(url)).toBe(false))
})

describe('videoStill', () => {
    test('is YouTube\'s picture of the video, whatever its start', () => {
        const still = 'https://i.ytimg.com/vi/AQjvdYAM7Q8/mqdefault.jpg'
        expect(videoStill('https://www.youtube.com/embed/AQjvdYAM7Q8')).toBe(still)
        expect(videoStill('https://www.youtube.com/embed/AQjvdYAM7Q8?start=85')).toBe(still)
    })

    test('is not there for Aparat, or for anything that is not allowed', () => {
        expect(videoStill('https://www.aparat.com/video/video/embed/videohash/b25kv00/vt/frame')).toBeNull()
        expect(videoStill('https://example.com/embed/AQjvdYAM7Q8')).toBeNull()
    })
})
