"use server";

import { Settings } from '@computer-use-agent/shared';
import './App.css'
import { Home, updateSettings } from '@computer-use-agent/ui'

type AppProps = {
    settings: Settings;
}

function App({settings} : AppProps) {
    return (
        <>
            <section id='center'>
                <Home settings={settings} onSettingsChange={(s) => updateSettings(s).then(() => {})}/>
            </section>
        </>
    )
}

export default App;
