import {createContext, useContext} from 'react'

/** Where a page puts its days in the sidebar. Null without a sidebar. */
export const SidebarSlot = createContext<HTMLElement | null>(null)

export const useSidebarSlot = () => useContext(SidebarSlot)
