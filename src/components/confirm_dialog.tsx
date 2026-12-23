import {useRef} from 'react'
import Button from './button.tsx'
import Dialog from './dialog.tsx'

interface ConfirmDialogProps {
    title: string
    message: string
    confirmLabel: string
    onConfirm: () => void
    onCancel: () => void
}

/** Asks before something that cannot be undone. The focus starts on Cancel. */
export default function ConfirmDialog({title, message, confirmLabel, onConfirm, onCancel}: ConfirmDialogProps) {
    const cancelButton = useRef<HTMLButtonElement>(null)
    return (
        <Dialog title={title} onClose={onCancel} initialFocus={cancelButton}>
            <p className="text-sm text-gray-800">{message}</p>
            <div className="mt-4 flex justify-end gap-2">
                <Button ref={cancelButton} onClick={onCancel}>Cancel</Button>
                <Button primary onClick={onConfirm}>{confirmLabel}</Button>
            </div>
        </Dialog>
    )
}
