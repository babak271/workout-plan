import {useState} from 'react'
import {videoStill} from '../lib/video.ts'
import Icon from './icon.tsx'

/** YouTube's picture of the video in black on the page's colour, or else a tile that says there is one */
export default function VideoStill({video, className}: { video: string, className: string }) {
    const [failed, setFailed] = useState(false)
    const still = videoStill(video)
    return (
        <span className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-ink text-white ${className}`}>
            {still && !failed && (
                <img
                    src={still}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 h-full w-full object-cover opacity-70 grayscale"
                    onError={() => setFailed(true)}
                    // without a picture of the video YouTube sends a small grey one
                    onLoad={(event) => setFailed(event.currentTarget.naturalWidth === 120)}
                />
            )}
            <Icon name="play" className="relative h-7 w-7"/>
        </span>
    )
}
