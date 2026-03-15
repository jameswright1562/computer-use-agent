import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { HeroUIProvider } from '@heroui/react'
import { getSettings } from '@computer-use-agent/ui'

const settings = await getSettings()

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <HeroUIProvider>
            <App settings={settings} />
        </HeroUIProvider>
    </StrictMode>,
)
