const RTL = /[\p{Script=Arabic}\p{Script=Hebrew}]/u

/** What dir="auto" would choose, for a layout that has to follow it */
export function textDir(text: string): 'ltr' | 'rtl' {
    const letter = /\p{L}/u.exec(text)?.[0]
    return letter && RTL.test(letter) ? 'rtl' : 'ltr'
}
