export interface Exercise {
    id: string
    name: string
    /** sets/reps, free text */
    repeat: string
    /** four digits naming a drawing in the built-in library */
    libraryId: string | null
    /** YouTube or Aparat embed URL */
    video: string | null
}

/** More than one exercise makes a combo. */
export interface Movement {
    id: string
    exercises: Exercise[]
}

export interface Day {
    id: string
    name: string
    info: string
    movements: Movement[]
}

export interface PlanContent {
    name: string
    description: string
    days: Day[]
}

export interface Plan extends PlanContent {
    id: string
    shareId: string | null
}
