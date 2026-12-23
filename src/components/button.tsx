import type {ComponentProps} from 'react'
import classNames from 'classnames'

interface ButtonProps extends ComponentProps<'button'> {
    primary?: boolean
}

/** A button of at least 44 px, filled pink when it is the main thing to do */
export default function Button({primary = false, className, ...props}: ButtonProps) {
    return (
        <button
            type="button"
            className={classNames(
                'min-h-11 cursor-pointer rounded-xl border px-4 py-2 text-sm disabled:cursor-default disabled:opacity-50',
                primary ? 'border-pink-600 bg-pink-600 text-white' : 'border-slate-200 bg-white text-gray-900',
                className,
            )}
            {...props}
        />
    )
}
