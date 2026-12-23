export type VideoResult = { ok: true; embed: string } | { ok: false; message: string }

const YOUTUBE_HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com']
const APARAT_HOSTS = ['aparat.com', 'www.aparat.com']

const youtubeEmbed = (id: string) => `https://www.youtube.com/embed/${id}`
const aparatEmbed = (hash: string) => `https://www.aparat.com/video/video/embed/videohash/${hash}/vt/frame`

/** Exactly what youtubeEmbed and aparatEmbed produce: nothing else goes in an iframe. */
const EMBEDS = [
    /^https:\/\/www\.youtube\.com\/embed\/[\w-]{11}(\?start=\d+)?$/,
    /^https:\/\/www\.aparat\.com\/video\/video\/embed\/videohash\/[A-Za-z0-9]+\/vt\/frame$/,
]

export function isAllowedEmbed(url: string): boolean {
    return EMBEDS.some((pattern) => pattern.test(url))
}

/** A picture of the video. Aparat has none that can be worked out from the link. */
export function videoStill(embed: string): string | null {
    const id = isAllowedEmbed(embed) && /^https:\/\/www\.youtube\.com\/embed\/([\w-]{11})/.exec(embed)?.[1]
    return id ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : null
}

/** `?start=85` for a link that starts at a given second (`start=85`, `t=85` or `t=85s`), else nothing */
function startQuery(params: URLSearchParams): string {
    for (const name of ['start', 't']) {
        const seconds = /^(\d+)s?$/.exec(params.get(name) ?? '')?.[1]
        if (seconds) return `?start=${seconds}`
    }
    return ''
}

function toEmbed({protocol, hostname, pathname, searchParams}: URL): string | null {
    if (protocol !== 'https:' && protocol !== 'http:') return null

    if (hostname === 'youtu.be') return youtubeEmbed(pathname.slice(1)) + startQuery(searchParams)
    if (YOUTUBE_HOSTS.includes(hostname)) {
        const id = pathname === '/watch'
            ? searchParams.get('v')
            : /^\/(?:shorts|embed)\/([^/]+)$/.exec(pathname)?.[1]
        return id ? youtubeEmbed(id) + startQuery(searchParams) : null
    }
    if (APARAT_HOSTS.includes(hostname)) {
        const hash = /^\/(?:v|video\/video\/embed\/videohash)\/([^/]+)/.exec(pathname)?.[1]
        return hash ? aparatEmbed(hash) : null
    }
    return null
}

// not URL.canParse: older iPhones lack it
function parseUrl(text: string): URL | null {
    try {
        return new URL(text)
    } catch {
        return null
    }
}

/** Turns a pasted page link into our embed URL. Only a YouTube start time is kept from its options. */
export function parseVideoLink(input: string): VideoResult {
    // links copied out of HTML, like YouTube's embed code, write "&" as "&amp;"
    const text = input.trim().replace(/&amp;/g, '&')
    // people often paste links without "https://"
    const withScheme = /^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`
    const url = parseUrl(withScheme)
    const embed = url && toEmbed(url)

    return embed && isAllowedEmbed(embed)
        ? {ok: true, embed}
        : {ok: false, message: 'Use a YouTube or Aparat link.'}
}
