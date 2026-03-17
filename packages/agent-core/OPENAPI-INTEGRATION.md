# OpenAPI Agent Integration Guide

## Quick Start

### 1. Import the Agent

```typescript
import { OpenAPIAgent } from '@computer-use-agent/agent-core'
```

### 2. Create Configuration

```typescript
const config = {
    provider: 'custom',
    model: {
        id: 'your-model-id',
        label: 'Your Model Name',
        provider: 'custom',
    },
    credentials: {
        baseUrl: 'http://localhost:1234', // Your OpenAI-compatible endpoint
        apiKey: 'optional-key', // Optional: only if your endpoint requires auth
    },
}
```

### 3. Initialize Agent

```typescript
const agent = new OpenAPIAgent(config)
```

### 4. Use the Agent

```typescript
// Get available models
const models = await agent.getModels()

// Send a message
const stream = await agent.sendMessage('Hello, world!')

// Process streaming response
for await (const event of stream) {
    if (event.includes('text-delta')) {
        // Handle text content
        const data = JSON.parse(event.split('data: ')[1])
        console.log(data.delta)
    }
}
```

## Integration with the Application

### Adding to API Service

In `apps/api/src/agent.service.ts`:

```typescript
import { OpenAPIAgent } from '@computer-use-agent/agent-core'

// Add to agent factory
function createAgent(config: AgentConfig) {
    switch (config.provider) {
        case 'openai':
            return new OpenAIAgent(config)
        case 'custom':
            return new OpenAPIAgent(config)
        default:
            throw new Error(`Unknown provider: ${config.provider}`)
    }
}
```

### Adding to UI

In the settings page, add a custom provider option:

```typescript
<select onChange={(e) => setProvider(e.target.value)}>
    <option value="openai">OpenAI</option>
    <option value="custom">Custom OpenAPI Endpoint</option>
</select>

{provider === 'custom' && (
    <>
        <input
            placeholder="Base URL (e.g., http://localhost:1234)"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
        />
        <input
            placeholder="API Key (optional)"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
        />
    </>
)}
```

## Popular OpenAPI-Compatible Servers

### LM Studio
- **URL**: `http://localhost:1234`
- **Setup**: Download from lmstudio.ai, load a model, start server
- **Auth**: None required

### Ollama
- **URL**: `http://localhost:11434/v1`
- **Setup**: `ollama serve` then `ollama pull llama3.2`
- **Auth**: None required

### LocalAI
- **URL**: `http://localhost:8080`
- **Setup**: Docker or binary installation
- **Auth**: Configurable

### vLLM
- **URL**: `http://localhost:8000`
- **Setup**: `vllm serve model-name --api-key optional-key`
- **Auth**: Optional

### Text Generation WebUI
- **URL**: `http://localhost:5000`
- **Setup**: Launch with `--api` flag
- **Auth**: None required

## Testing Your Setup

1. Start your OpenAPI-compatible server
2. Test the `/v1/models` endpoint:
   ```bash
   curl http://localhost:1234/v1/models
   ```
3. Test a chat completion:
   ```bash
   curl http://localhost:1234/v1/chat/completions \
     -H "Content-Type: application/json" \
     -d '{
       "model": "model-name",
       "messages": [{"role": "user", "content": "Hello"}],
       "stream": true
     }'
   ```

## Troubleshooting

### Connection Refused
- Ensure the server is running
- Check the port number is correct
- Verify firewall settings

### Models Not Loading
- Check `/v1/models` endpoint is accessible
- Ensure model ID matches what's returned by the endpoint

### Streaming Not Working
- Verify the endpoint supports Server-Sent Events (SSE)
- Check that `stream: true` is accepted

### Tool Calls Failing
- Not all OpenAPI endpoints support tool calling
- Check endpoint documentation for function calling support
- Consider disabling tools for endpoints without support

## Advanced Configuration

### Custom Headers

If you need custom headers, modify the agent:

```typescript
const headers: HeadersInit = {
    'Content-Type': 'application/json',
    'X-Custom-Header': 'value',
}

if (this.config.credentials.apiKey) {
    headers['Authorization'] = `Bearer ${this.config.credentials.apiKey}`
}
```

### Request Timeout

Add timeout to fetch calls:

```typescript
const controller = new AbortController()
const timeout = setTimeout(() => controller.abort(), 30000)

const response = await fetch(url, {
    signal: controller.signal,
    // ... other options
})
```

### Custom Model Parameters

Extend the request body:

```typescript
const requestBody = {
    model: modelId,
    messages: history,
    stream: true,
    tools: [...],
    temperature: 0.7,
    max_tokens: 2000,
    // Add more parameters as needed
}
```

## Performance Tips

1. **Local Models**: Faster response times, no API costs
2. **Model Size**: Smaller models (7B-13B) are faster than larger ones
3. **Quantization**: Use quantized models (e.g., Q4_K_M) for better performance
4. **Hardware**: GPU acceleration significantly improves speed
5. **Context Length**: Keep conversation history reasonable to maintain speed

## Security Considerations

1. **Local Only**: Keep endpoints on localhost unless needed
2. **API Keys**: Store securely, never commit to version control
3. **HTTPS**: Use HTTPS for remote endpoints
4. **Validation**: Validate and sanitize all inputs
5. **Rate Limiting**: Implement rate limiting for production use
