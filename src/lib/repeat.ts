/** Sets and reps for showing: a note in brackets at the end goes beside the main part. */
export function splitRepeat(text: string): { main: string, note: string } {
    const [, main, note] = /^(.*\S)\s*\(([^()]+)\)\s*$/su.exec(text) ?? []
    return note?.trim() ? {main, note: note.trim()} : {main: text, note: ''}
}
