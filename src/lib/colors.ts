/** How many --color-day-… there are in index.scss */
const COUNT = 6

/** The colour of the day at this place in a plan */
export const dayColor = (index: number): string => `var(--color-day-${index % COUNT + 1})`

/** A colour that a plan keeps, whatever else is in the list */
export const planColor = (planId: string): string =>
    dayColor([...planId].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 0))
