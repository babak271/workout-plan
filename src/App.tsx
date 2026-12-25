import {useState} from 'react'
import Footer from './components/footer.tsx'
import Header from './components/header.tsx'
import Sidebar from './components/sidebar.tsx'
import {SidebarSlot} from './components/sidebar_slot.ts'
import {SessionProvider} from './firebase/session.tsx'
import type {Route} from './lib/route.ts'
import {useLayout} from './lib/useLayout.ts'
import {useRoute} from './lib/useRoute.ts'
import AboutPage from './pages/AboutPage.tsx'
import EditorPage from './pages/EditorPage.tsx'
import MyPlansPage from './pages/MyPlansPage.tsx'
import {HomePage, PlanPage, PlanView} from './pages/PlanPage.tsx'
import SharePage from './pages/SharePage.tsx'
import {starter} from './starter.ts'

function App() {
    const {route} = useRoute()
    const [homePlanId, setHomePlanId] = useState('starter')
    const [daysSlot, setDaysSlot] = useState<HTMLElement | null>(null)
    const desktop = useLayout() === 'desktop'
    return (
        <SessionProvider>
            <SidebarSlot value={desktop ? daysSlot : null}>
                <div className={desktop ? 'mx-auto flex max-w-[1600px]' : undefined}>
                    {desktop ? <Sidebar homePlanId={homePlanId} daysRef={setDaysSlot}/> : <Header/>}
                    {/* the second child in every layout, so that a page keeps what is typed in it */}
                    <main className="min-w-0 flex-1">
                        <Page route={route} onShowHome={setHomePlanId}/>
                    </main>
                    {!desktop && <Footer homePlanId={homePlanId}/>}
                </div>
            </SidebarSlot>
        </SessionProvider>
    )
}

function Page({route, onShowHome}: { route: Route, onShowHome: (planId: string) => void }) {
    switch (route.page) {
        case 'home':
            return <HomePage onShow={onShowHome}/>
        case 'plans':
            return <MyPlansPage/>
        // a key per plan, so that nothing of one plan is left on the page of the next
        case 'plan':
            return route.id === 'starter' ? <PlanView content={starter} place="starter" showName/> : <PlanPage key={route.id} id={route.id}/>
        case 'edit':
            return <EditorPage key={route.id} id={route.id}/>
        case 'share':
            return <SharePage key={route.shareId} shareId={route.shareId}/>
        case 'about':
            return <AboutPage/>
    }
}

export default App
