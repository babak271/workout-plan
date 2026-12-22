import {useState} from 'react'
import Footer from './components/footer.tsx'
import Header from './components/header.tsx'
import {SessionProvider} from './firebase/session.tsx'
import type {Route} from './lib/route.ts'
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
    return (
        <SessionProvider>
            <Header/>
            <main>
                <Page route={route} onShowHome={setHomePlanId}/>
            </main>
            <Footer homePlanId={homePlanId}/>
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
            return route.id === 'starter' ? <PlanView content={starter}/> : <PlanPage key={route.id} id={route.id}/>
        case 'edit':
            return <EditorPage key={route.id} id={route.id}/>
        case 'share':
            return <SharePage key={route.shareId} shareId={route.shareId}/>
        case 'about':
            return <AboutPage/>
    }
}

export default App
