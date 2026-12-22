import Footer from './components/footer.tsx'
import Header from './components/header.tsx'
import {PlanView} from './pages/PlanPage.tsx'
import {starter} from './starter.ts'

function App() {
    return (
        <>
            <Header/>
            <PlanView content={starter}/>
            <Footer/>
        </>
    )
}

export default App
