import { Settings } from './types'

const BASE_URL = 'http://localhost:3000'

export class ApiClient {
    constructor(private baseUrl: string = BASE_URL) {
        this.baseUrl = baseUrl
    }
    getSettings(): Promise<Settings> {
        return fetch(`${this.baseUrl}/settings`).then((res) => res.json() as Promise<Settings>)
    }
    updateSettings(newSettings: Settings): Promise<void> {
        return fetch(`${this.baseUrl}/settings`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(newSettings),
        }).then((res) => res.json())
    }
}
