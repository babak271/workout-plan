import {createRoot} from "react-dom/client";
import {StrictMode} from "react";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/vazirmatn";
import "@fontsource/lalezar/arabic.css";
import "./index.scss";
import App from "./App.tsx";

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <App/>
    </StrictMode>
)
