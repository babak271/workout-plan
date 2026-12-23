import {useState} from 'react'
import {removeItem} from '../lib/draft.ts'
import {move} from '../lib/plan.ts'
import ConfirmDialog from './confirm_dialog.tsx'
import {changeThenFocus, focusIds} from './focus.ts'
import Icon, {type IconName} from './icon.tsx'

interface ItemButtonsProps<T> {
    list: T[]
    index: number
    /** `openId` is a new item, to have open afterwards */
    onChange: (list: T[], openId?: string) => void
    /** what the item is called in the labels, for example "Move Day 2 up" */
    name: string
    /** what removing it loses, to ask first */
    loses?: string
    /** Focused when nothing is left in the list. Each item has its own ID on an element that can take focus. */
    emptyFocusId: string
    /** Makes a copy with IDs of its own. Without it there is no button to duplicate. */
    copy?: (item: T) => T
    /** how many items the list may have */
    max?: number
}

/** Up, down, duplicate and remove for one item of a list */
export default function ItemButtons<T extends { id: string }>(
    {list, index, onChange, name, loses, emptyFocusId, copy, max = Infinity}: ItemButtonsProps<T>,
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

    const duplicate = (copy: (item: T) => T) => {
        const added = copy(list[index])
        changeThenFocus(() => onChange([...list.slice(0, index + 1), added, ...list.slice(index + 1)], added.id), added.id)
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
            {copy && (
                <IconButton
                    label={`Duplicate ${name}`}
                    icon="copy"
                    disabled={list.length >= max}
                    onClick={() => duplicate(copy)}
                />
            )}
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
