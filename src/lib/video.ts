export type VideoResult = { ok: true; embed: string } | { ok: false; message: string }

const YOUTUBE_HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com']
const APARAT_HOSTS = ['aparat.com', 'www.aparat.com']

const youtubeEmbed = (id: string) => `https://www.youtube.com/embed/${id}`
const aparatEmbed = (hash: string) => `https://www.aparat.com/video/video/embed/videohash/${hash}/vt/frame`

/** Exactly what youtubeEmbed and aparatEmbed produce: nothing else goes in an iframe. */
const EMBEDS = [
    /^https:\/\/www\.youtube\.com\/embed\/[\w-]{11}$/,
    /^https:\/\/www\.aparat\.com\/video\/video\/embed\/videohash\/[A-Za-z0-9]+\/vt\/frame$/,
]

export function isAllowedEmbed(url: string): boolean {
    return EMBEDS.some((pattern) => pattern.test(url))
}

function toEmbed({protocol, hostname, pathname, searchParams}: URL): string | null {
    if (protocol !== 'https:' && protocol !== 'http:') return null

    if (hostname === 'youtu.be') return youtubeEmbed(pathname.slice(1))
    if (YOUTUBE_HOSTS.includes(hostname)) {
        const id = pathname === '/watch'
            ? searchParams.get('v')
            : /^\/(?:shorts|embed)\/([^/]+)$/.exec(pathname)?.[1]
        return id ? youtubeEmbed(id) : null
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

/** Turns a pasted page link into our embed URL. Start times and other options are dropped. */
export function parseVideoLink(input: string): VideoResult {
    const text = input.trim()
    // people often paste links without "https://"
    const withScheme = /^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`
    const url = parseUrl(withScheme)
    const embed = url && toEmbed(url)

    return embed && isAllowedEmbed(embed)
        ? {ok: true, embed}
        : {ok: false, message: 'Use a YouTube or Aparat link.'}
}
