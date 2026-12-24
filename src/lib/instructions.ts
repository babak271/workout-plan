/** The steps in a text with one on each line, without the numbers that people may have typed */
export const splitSteps = (text: string): string[] =>
    text.split('\n').map((line) => line.replace(/^\s*[0-9۰-۹]{1,2}[.)]\s+/, '').trim()).filter(Boolean)

export const joinSteps = (steps: string[]): string => steps.join('\n')
