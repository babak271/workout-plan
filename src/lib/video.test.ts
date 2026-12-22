import {describe, expect, test} from 'vitest'
import {isAllowedEmbed, parseVideoLink} from './video'

const YT = 'https://www.youtube.com/embed/AQjvdYAM7Q8'
const AP = 'https://www.aparat.com/video/video/embed/videohash/b25kv00/vt/frame'

describe('parseVideoLink', () => {
    test.each([
        ['https://www.youtube.com/watch?v=AQjvdYAM7Q8&t=5', YT],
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
    test.each([YT, AP])('allows %s', (url) => expect(isAllowedEmbed(url)).toBe(true))

    test.each([
        'https://evil.com/embed/x',
        `${YT}?autoplay=1`,
        `${AP}/../../evil`,
        `https://evil.com/?${YT}`,
        YT.replace('https:', 'http:'),
        YT.replace('www.youtube.com', 'wwwxyoutube.com'),
        'javascript:alert(1)',
        '',
    ])('refuses %s', (url) => expect(isAllowedEmbed(url)).toBe(false))
})
