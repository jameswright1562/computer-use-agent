import { describe, it, expect, beforeEach } from '@jest/globals'
import { OpenAPIAgent } from '../openapi-agent'
import { CustomConfig } from '@computer-use-agent/shared'

describe('OpenAPIAgent', () => {
    let config: CustomConfig

    beforeEach(() => {
        config = {
            provider: 'custom',
            model: {
                id: 'test-model',
                label: 'Test Model',
                provider: 'custom',
            },
            credentials: {
                baseUrl: 'http://localhost:8080',
                apiKey: 'test-key',
            },
        }
    })

    it('should create an instance', () => {
        const agent = new OpenAPIAgent(config)
        expect(agent).toBeDefined()
        expect(agent.type).toBe('custom')
    })

    it('should get and set config', () => {
        const agent = new OpenAPIAgent(config)
        expect(agent.getConfig()).toEqual(config)

        const newConfig = { ...config, credentials: { ...config.credentials, apiKey: 'new-key' } }
        agent.setConfig(newConfig)
        expect(agent.getConfig()).toEqual(newConfig)
    })

    it('should have default models', () => {
        const agent = new OpenAPIAgent(config)
        expect(agent.defaultModels).toBeDefined()
        expect(agent.defaultModels!.length).toBeGreaterThan(0)
    })
})
