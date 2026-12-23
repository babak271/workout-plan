import {textDir} from '../lib/text_dir.ts'

export const ComboLabel = () => (
    <span className="rounded-full border-2 border-ink px-2.5 text-[0.8125rem] font-semibold">Combo</span>
)

/** The place of an exercise in its combo, in the digits of the first one's `name` */
export const ComboNumber = ({index, name}: { index: number, name: string }) => (
    <span className="flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full bg-ink px-1 text-sm font-bold text-white">
        {(index + 1).toLocaleString(textDir(name) === 'rtl' ? 'fa' : 'en')}
    </span>
)
