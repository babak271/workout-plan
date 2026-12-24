import {fireEvent, screen} from '@testing-library/react'

/** A text field, for which the line that a phone folds it into is opened */
export function field(name: string) {
    const fold = /^Plan (name|description)/.test(name) ? /^Plan name and description/
        : /^(Day name|Notes)/.test(name) ? /^Day name and notes/ : null
    const line = fold && screen.queryByRole('button', {name: fold, expanded: false})
    if (line) fireEvent.click(line)
    return screen.getByRole<HTMLInputElement>('textbox', {name})
}

/** The plan's name, once the editor is open */
export async function planName() {
    await screen.findByRole('button', {name: 'Add day'})
    return field('Plan name')
}
