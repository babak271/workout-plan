import {useState} from 'react'
import {removeItem} from '../lib/draft.ts'
import {move} from '../lib/plan.ts'
import ConfirmDialog from './confirm_dialog.tsx'
import {changeThenFocus, focusIds} from './focus.ts'
import Icon, {type IconName} from './icon.tsx'

interface ItemButtonsProps<T> {
    list: T[]
    index: number
    onChange: (list: T[]) => void
    /** what the item is called in the labels, for example "Move Day 2 up" */
    name: string
    /** what removing it loses, to ask first */
    loses?: string
    /** Focused when nothing is left in the list. Each item has its own ID on an element that can take focus. */
    emptyFocusId: string
}

/** Up, down and remove for one item of a list */
export default function ItemButtons<T extends { id: string }>(
    {list, index, onChange, name, loses, emptyFocusId}: ItemButtonsProps<T>,
) {
    const [asking, setAsking] = useState(false)
    const {id} = list[index]
    const upId = focusIds.up(id)
    const downId = focusIds.down(id)

    const remove = () => {
        const neighbour = list[index + 1] ?? list[index - 1]
        changeThenFocus(() => {
            setAsking(false)
            onChange(removeItem(list, id))
        }, neighbour?.id ?? emptyFocusId)
    }

    return (
        <div className="flex shrink-0">
            <IconButton
                id={upId}
                label={`Move ${name} up`}
                icon="up"
                disabled={index === 0}
                onClick={() => changeThenFocus(() => onChange(move(list, index, index - 1)), upId, downId)}
            />
            <IconButton
                id={downId}
                label={`Move ${name} down`}
                icon="down"
                disabled={index === list.length - 1}
                onClick={() => changeThenFocus(() => onChange(move(list, index, index + 1)), downId, upId)}
            />
            <IconButton
                label={`Remove ${name}`}
                icon="close"
                onClick={loses ? () => setAsking(true) : remove}
            />
            {asking && loses && (
                <ConfirmDialog
                    title={`Remove ${name}?`}
                    message={loses}
                    confirmLabel="Remove"
                    onConfirm={remove}
                    onCancel={() => setAsking(false)}
                />
            )}
        </div>
    )
}

interface IconButtonProps {
    id?: string
    label: string
    icon: IconName
    disabled?: boolean
    onClick: () => void
}

function IconButton({id, label, icon, disabled, onClick}: IconButtonProps) {
    return (
        <button
            id={id}
            type="button"
            aria-label={label}
            disabled={disabled}
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full enabled:hover:bg-ink/10 disabled:cursor-default disabled:opacity-30"
            onClick={onClick}
        >
            <Icon name={icon} className="h-5 w-5"/>
        </button>
    )
}
