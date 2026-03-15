import { Settings } from '@computer-use-agent/shared'
import { ChatBox, Settings as SettingsPage } from '../components'
import { useState } from 'react'

type HomeProps = {
    settings: Settings;
    onSettingsChange: (settings: Settings) => Promise<void>
}

export function Home({settings, onSettingsChange} : HomeProps) {
    const [localSettings, setSettings] = useState<Settings>(settings)
    return (
        <div>
            <div className='w-1/2 mx-auto mt-8'>
                <ChatBox selectedAgent={settings.selectedAgent} />
            </div>
            <div className=''>
                <SettingsPage
                    settings={localSettings}
                    onChange={(newSettings) => setSettings(newSettings)}
                    onSave={async () => {
                        await onSettingsChange(settings)
                            .then(() => {
                                alert('Settings updated successfully')
                                setSettings(settings)
                            })
                            .catch((err) => {
                                alert('Failed to update settings: ' + err.message)
                            })
                    }}
                />
            </div>
        </div>
    )
}
