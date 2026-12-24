import {type Ref, useId} from 'react'
import classNames from 'classnames'

interface TextFieldProps {
    label: string
    value: string
    maxLength?: number
    error?: string
    /** the ID or the ref is for focusing it from outside */
    id?: string
    ref?: Ref<HTMLInputElement>
    multiline?: boolean
    /** how high it is, if it is multiline */
    rows?: number
    hint?: string
    inputMode?: 'url'
    onChange: (value: string) => void
    onBlur?: () => void
}

/** A labelled text field. Its text decides the direction, and it is large enough that iPhones do not zoom in. */
export default function TextField({label, error, id, ref, multiline, rows = 2, hint, onChange, ...props}: TextFieldProps) {
    const ownId = useId()
    const fieldId = id ?? ownId
    const errorId = `${ownId}-error`
    const hintId = `${ownId}-hint`
    const field = {
        ...props,
        id: fieldId,
        dir: 'auto',
        'aria-invalid': error !== undefined,
        'aria-describedby': classNames(error !== undefined && errorId, hint && hintId) || undefined,
        className: classNames(
            'min-h-12 w-full rounded-xl border-ink bg-white px-3 py-2 text-[1.0625rem]',
            error === undefined ? 'border-2' : 'border-4',
        ),
        onChange: (event: { target: { value: string } }) => onChange(event.target.value),
    }
    return (
        <div>
            <label htmlFor={fieldId} className="block pb-1.5 text-sm font-semibold">{label}</label>
            {multiline ? <textarea rows={rows} {...field}/> : <input ref={ref} type="text" {...field}/>}
            {hint && <p id={hintId} className="pt-1.5 text-sm">{hint}</p>}
            {error !== undefined && <p id={errorId} role="alert" className="pt-1.5 text-sm font-bold">{error}</p>}
        </div>
    )
}
