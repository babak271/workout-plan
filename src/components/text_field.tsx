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
    inputMode?: 'url'
    onChange: (value: string) => void
    onBlur?: () => void
}

/** A labelled text field. Its text decides the direction, and it is large enough that iPhones do not zoom in. */
export default function TextField({label, error, id, ref, multiline, onChange, ...props}: TextFieldProps) {
    const ownId = useId()
    const fieldId = id ?? ownId
    const errorId = `${ownId}-error`
    const field = {
        ...props,
        id: fieldId,
        dir: 'auto',
        'aria-invalid': error !== undefined,
        'aria-describedby': error === undefined ? undefined : errorId,
        className: classNames(
            'min-h-11 w-full rounded-xl border bg-white px-3 py-2 text-base text-gray-900',
            error === undefined ? 'border-slate-300' : 'border-red-700',
        ),
        onChange: (event: { target: { value: string } }) => onChange(event.target.value),
    }
    return (
        <div>
            <label htmlFor={fieldId} className="block pb-1 text-sm text-gray-600">{label}</label>
            {multiline ? <textarea rows={2} {...field}/> : <input ref={ref} type="text" {...field}/>}
            {error !== undefined && <p id={errorId} role="alert" className="pt-1 text-sm text-red-700">{error}</p>}
        </div>
    )
}
