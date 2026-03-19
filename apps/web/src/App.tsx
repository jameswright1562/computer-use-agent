"use server";

import { Settings } from '@computer-use-agent/shared';
import './App.css'
import { Home, updateSettings } from '@computer-use-agent/ui'

type AppProps = {
    settings: Settings;
}

function App({settings} : AppProps) {
    return (
        <div className='flex flex-col h-screen w-full'>
            <div className='flex-shrink-0'>
                <Home settings={settings} onSettingsChange={(s) => updateSettings(s).then(() => {})}/>
            </div>
        </div>
    )
}

export default App;
