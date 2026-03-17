/**
 * Example usage of OpenAPIAgent
 *
 * This agent works with any OpenAI-compatible API endpoint, including:
 * - LM Studio (http://localhost:1234)
 * - Ollama with OpenAI compatibility (http://localhost:11434)
 * - LocalAI (http://localhost:8080)
 * - vLLM (http://localhost:8000)
 * - Text Generation WebUI (http://localhost:5000)
 * - Any other OpenAI-compatible endpoint
 */

import { OpenAPIAgent } from './openapi-agent'
import { CustomConfig } from '@computer-use-agent/shared'

// Example 1: Using LM Studio
const lmStudioConfig: CustomConfig = {
    provider: 'custom',
    model: {
        id: 'llama-3-8b-instruct',
        label: 'Llama 3 8B Instruct',
        provider: 'custom',
    },
    credentials: {
        baseUrl: 'http://localhost:1234', // LM Studio default
        // No API key needed for local LM Studio
    },
}

const lmStudioAgent = new OpenAPIAgent(lmStudioConfig)

// Example 2: Using Ollama with OpenAI compatibility
const ollamaConfig: CustomConfig = {
    provider: 'custom',
    model: {
        id: 'llama3.2',
        label: 'Llama 3.2',
        provider: 'custom',
    },
    credentials: {
        baseUrl: 'http://localhost:11434/v1', // Ollama OpenAI-compatible endpoint
    },
}

const ollamaAgent = new OpenAPIAgent(ollamaConfig)

// Example 3: Using a custom endpoint with API key
const customConfig: CustomConfig = {
    provider: 'custom',
    model: {
        id: 'my-model',
        label: 'My Custom Model',
        provider: 'custom',
    },
    credentials: {
        baseUrl: 'https://api.example.com',
        apiKey: 'your-api-key-here',
    },
}

const customAgent = new OpenAPIAgent(customConfig)

// Example usage
async function example() {
    // Get available models
    const models = await lmStudioAgent.getModels()
    console.log('Available models:', models)

    // Send a message
    const stream = await lmStudioAgent.sendMessage('What is the capital of France?')

    // Process the stream
    for await (const chunk of stream) {
        console.log(chunk)
    }
}

// Export for reference
export {
    lmStudioConfig,
    ollamaConfig,
    customConfig,
    example,
}
