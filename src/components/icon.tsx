const PATHS = {
    home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
    plans: 'M4 4h12v16H4zM20 7v13',
    edit: 'M4 20l1-5L16 4l4 4L9 19z',
    about: 'M12 11v6M12 7v.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
    close: 'M6 6l12 12M18 6L6 18',
    up: 'M12 19V5M5 12l7-7 7 7',
    down: 'M12 5v14M5 12l7 7 7-7',
    left: 'M15 5l-7 7 7 7',
    right: 'M9 5l7 7-7 7',
    unfold: 'M5 9l7 7 7-7',
    plus: 'M12 5v14M5 12h14',
    play: 'M8 5l11 7-11 7z',
    share: 'M12 15V4M7 8l5-5 5 5M5 13v7h14v-7',
    copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
    trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
    alert: 'M12 7v6M12 17v.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
}

export type IconName = keyof typeof PATHS

/** A line icon in the colour of the text. What it means has to be said beside it, or on its button. */
export default function Icon({name, className = 'h-6 w-6'}: { name: IconName, className?: string }) {
    return (
        <svg
            viewBox="0 0 24 24"
            className={`shrink-0 ${className}`}
            fill={name === 'play' ? 'currentColor' : 'none'}
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d={PATHS[name]}/>
        </svg>
    )
}
