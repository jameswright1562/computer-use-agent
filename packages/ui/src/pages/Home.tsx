import { Settings } from '@computer-use-agent/shared'
import { ChatBox, Settings as SettingsPage } from '../components'
import { useState } from 'react'
import { Avatar, Button, Card, CardHeader } from '@heroui/react'

type HomeProps = {
    settings: Settings;
    onSettingsChange: (settings: Settings) => Promise<Settings>
}

export function Home({settings, onSettingsChange} : HomeProps) {
    const [localSettings, setSettings] = useState<Settings>(settings)
    const [showSettings, setShowSettings] = useState(false)

    return (
        <div className='w-full h-full flex flex-col'>
            <header className='shrink-0'>
                <Card>
                    <CardHeader className='flex flex-col items-center'>
                        <div className={'flex flex-row items-center justify-center w-full gap-4'}>
                            <Avatar
                                fallback={
                                    <div className={'self-start'}>
                                        <svg
                                            className='w-6 h-6 text-white'
                                            fill='none'
                                            stroke='currentColor'
                                            viewBox='0 0 24 24'>
                                            <path
                                                strokeLinecap='round'
                                                strokeLinejoin='round'
                                                strokeWidth={2}
                                                d='M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z'
                                            />
                                        </svg>
                                    </div>
                                }
                            />
                            <div className={'flex flex-col'}>
                                <h1>Computer Use Agent</h1>
                                <p className='text-xs text-gray-500 dark:text-gray-400'>AI-Powered Desktop Automation</p>
                            </div>
                            <Button className={"ml-auto"} onClick={() => setShowSettings(!showSettings)}>
                                <svg
                                    className='w-5 h-5'
                                    fill='none'
                                    stroke='currentColor'
                                    viewBox='0 0 24 24'>
                                    <path
                                        strokeLinecap='round'
                                        strokeLinejoin='round'
                                        strokeWidth={2}
                                        d={
                                            showSettings
                                                ? 'M6 18L18 6M6 6l12 12'
                                                : 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z'
                                        }
                                    />
                                    {!showSettings && (
                                        <path
                                            strokeLinecap='round'
                                            strokeLinejoin='round'
                                            strokeWidth={2}
                                            d='M15 12a3 3 0 11-6 0 3 3 0 016 0z'
                                        />
                                    )}
                                </svg>
                                {showSettings ? 'Back to Chat' : 'Settings'}
                            </Button>
                        </div>
                    </CardHeader>
                </Card>
            </header>

            <main className='flex-1 overflow-auto w-full px-6 py-4'>
                {showSettings ? (
                        <SettingsPage
                            settings={localSettings}
                            onChange={(newSettings) => setSettings(newSettings)}
                            onSave={async () => {
                                await onSettingsChange(localSettings)
                                    .then((updatedSettings) => {
                                        alert('Settings updated successfully')
                                        setSettings(updatedSettings)
                                        setShowSettings(false)
                                    })
                                    .catch((err) => {
                                        alert('Failed to update settings: ' + err.message)
                                    })
                            }}
                        />
                ) : (
                        <ChatBox selectedAgent={localSettings.selectedAgent} />
                )}
            </main>
        </div>
    )
}
