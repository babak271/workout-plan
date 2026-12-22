import Footer from './components/footer.tsx'
import Header from './components/header.tsx'
import {SessionProvider} from './firebase/session.tsx'
import type {Route} from './lib/route.ts'
import {useRoute} from './lib/useRoute.ts'
import {PlanView} from './pages/PlanPage.tsx'
import {starter} from './starter.ts'

function App() {
    const {route} = useRoute()
    return (
        <SessionProvider>
            <Header/>
            <Page route={route}/>
            <Footer/>
        </SessionProvider>
    )
}

function Page({route}: { route: Route }) {
    if (route.page === 'home' || (route.page === 'plan' && route.id === 'starter')) {
        return <PlanView content={starter}/>
    }
    // placeholders until these pages are built
    const title = {plans: 'My plans', plan: 'Plan', edit: 'Edit plan', share: 'Shared plan', about: 'About'}[route.page]
    return <h1 className="py-8 text-center text-2xl font-medium text-gray-900">{title}</h1>
}

export default App
