import type {ComponentProps} from 'react'
import classNames from 'classnames'

interface ButtonProps extends ComponentProps<'button'> {
    primary?: boolean
}

/** A button of at least 44 px, filled when it is the main thing to do */
export default function Button({primary = false, className, ...props}: ButtonProps) {
    return (
        <button
            type="button"
            className={classNames(
                'inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full border-2 border-ink px-4 py-1.5 text-[0.9375rem] leading-tight font-bold disabled:cursor-default disabled:opacity-50',
                primary ? 'bg-ink text-white' : 'text-ink enabled:hover:bg-ink/10',
                className,
            )}
            {...props}
        />
    )
}
