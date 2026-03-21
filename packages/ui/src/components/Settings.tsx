import React, { useMemo, useState } from 'react'
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  CheckboxGroup,
  Divider,
  Input,
  Select,
  SelectItem,
} from "@heroui/react";
import {
    AgentProvider,
    type Settings,
    AnySavedAgent,
    ALL_LOG_TYPES,
    CodexCredentials,
    AgentConfig,
    AgentLogType,
    AzureCredentials,
    CustomCredentials,
    getModelsForProvider,
    OpenAICredentials,
    DEFAULT_AGENTS,
} from '@computer-use-agent/shared'
import { refreshCodexToken } from '../api'

type SettingsPageProps = {
  settings: Settings;
  onChange: (settings: Settings) => void;
  onSave?: () => void;
};

export function Settings({
  settings,
  onChange,
  onSave,
}: SettingsPageProps) {
  const selectedAgent = useMemo(
    () =>
      settings.agents.find((a) => a.id === settings.selectedAgent.id) ??
      settings.selectedAgent,
    [settings]
  );
  const [isRefreshingCodexToken, setIsRefreshingCodexToken] = useState(false)

  function updateSelectedAgent(updated: AnySavedAgent) {
    onChange({
      ...settings,
      selectedAgent: updated,
      agents: settings.agents.map((agent) =>
        agent.id === updated.id ? updated : agent
      ),
    });
  }

  function handleSelectedAgentChange(agentId: string) {
    const agent = settings.agents.find((a) => a.id === agentId);
    if (!agent) return;

    onChange({
      ...settings,
      selectedAgent: agent,
    });
  }

  function handleProviderChange(provider: AgentProvider) {
    const existingAgent = settings.agents.find((a) => a.provider === provider);
    if (existingAgent) {
      onChange({
        ...settings,
        selectedAgent: existingAgent,
      });
      return;
    }

    const defaultAgent = DEFAULT_AGENTS.find((agent) => agent.provider === provider);
    if (!defaultAgent) return;

    const newAgent = cloneAgent(defaultAgent);

    onChange({
      ...settings,
      selectedAgent: newAgent,
      agents: [...settings.agents, newAgent],
    });
  }

  function handleModelChange(modelId: string) {
    const model = getModelsForProvider(selectedAgent.provider).find(
      (m) => m.id === modelId
    );
    if (!model) return;

    updateSelectedAgent({
      ...selectedAgent,
      config: {
        ...selectedAgent.config,
        model,
      } as AgentConfig,
    } as AnySavedAgent);
  }

  function updateOpenAIField<K extends keyof OpenAICredentials>(
    key: K,
    value: OpenAICredentials[K]
  ) {
    if (selectedAgent.provider !== "openai") return;

    updateSelectedAgent({
      ...selectedAgent,
      config: {
        ...selectedAgent.config,
        credentials: {
          ...selectedAgent.config.credentials,
          [key]: value,
        },
      },
    });
  }

  function updateCodexField<K extends keyof CodexCredentials>(
    key: K,
    value: CodexCredentials[K]
  ) {
    if (selectedAgent.provider !== "codex") return;

    updateSelectedAgent({
      ...selectedAgent,
      config: {
        ...selectedAgent.config,
        credentials: {
          ...selectedAgent.config.credentials,
          [key]: value,
        },
      },
    });
  }

  async function handleRefreshCodexToken() {
    setIsRefreshingCodexToken(true)

    try {
      const updatedSettings = await refreshCodexToken()
      onChange(updatedSettings)
      alert('Codex token refreshed successfully.')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to refresh Codex token'
      alert(message)
    } finally {
      setIsRefreshingCodexToken(false)
    }
  }

  function updateAzureField<K extends keyof AzureCredentials>(
    key: K,
    value: AzureCredentials[K]
  ) {
    if (selectedAgent.provider !== "azure") return;

    updateSelectedAgent({
      ...selectedAgent,
      config: {
        ...selectedAgent.config,
        credentials: {
          ...selectedAgent.config.credentials,
          [key]: value,
        },
      },
    });
  }

  function updateCustomField<K extends keyof CustomCredentials>(
    key: K,
    value: CustomCredentials[K]
  ) {
    if (selectedAgent.provider !== "custom") return;

    updateSelectedAgent({
      ...selectedAgent,
      config: {
        ...selectedAgent.config,
        credentials: {
          ...selectedAgent.config.credentials,
          [key]: value,
        },
      },
    });
  }

  function renderCredentialFields() {
    switch (selectedAgent.provider) {
      case "openai":
        return (
          <div className="grid grid-cols-1 gap-4">
            <Input
              label="API Key"
              placeholder="sk-..."
              type="password"
              value={selectedAgent.config.credentials.apiKey}
              onValueChange={(value) => updateOpenAIField("apiKey", value)}
            />
          </div>
        );

      case "codex":
        return (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Input
              label="Access Token"
              type="password"
              value={selectedAgent.config.credentials.accessToken}
              onValueChange={(value) => updateCodexField("accessToken", value)}
            />
            <Input
              label="Refresh Token"
              type="password"
              value={selectedAgent.config.credentials.refreshToken ?? ""}
              onValueChange={(value) => updateCodexField("refreshToken", value)}
            />
            <Input
              label="Account ID"
              value={selectedAgent.config.credentials.accountId ?? ""}
              onValueChange={(value) => updateCodexField("accountId", value)}
            />
            <Input
              label="Source"
              value={selectedAgent.config.credentials.source}
              onValueChange={(value) => updateCodexField("source", value)}
            />
            <Input
              label="Auth Path"
              value={selectedAgent.config.credentials.authPath ?? ""}
              onValueChange={(value) => updateCodexField("authPath", value)}
            />
            <Input
              label="Last Refresh"
              value={selectedAgent.config.credentials.lastRefresh ?? ""}
              onValueChange={(value) => updateCodexField("lastRefresh", value)}
            />
            <div className='md:col-span-2'>
              <Button
                color='secondary'
                variant='flat'
                isLoading={isRefreshingCodexToken}
                onPress={handleRefreshCodexToken}>
                Refresh Codex Token
              </Button>
            </div>
          </div>
        );

      case "azure":
        return (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Input
              label="API Key"
              type="password"
              value={selectedAgent.config.credentials.apiKey}
              onValueChange={(value) => updateAzureField("apiKey", value)}
            />
            <Input
              label="Endpoint"
              placeholder="https://your-resource.openai.azure.com"
              value={selectedAgent.config.credentials.endpoint}
              onValueChange={(value) => updateAzureField("endpoint", value)}
            />
            <Input
              label="Deployment"
              value={selectedAgent.config.credentials.deployment}
              onValueChange={(value) => updateAzureField("deployment", value)}
            />
          </div>
        );

      case "custom":
        return (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Input
              label="Base URL"
              placeholder="http://localhost:11434/v1"
              value={selectedAgent.config.credentials.baseUrl}
              onValueChange={(value) => updateCustomField("baseUrl", value)}
            />
            <Input
              label="API Key"
              type="password"
              value={selectedAgent.config.credentials.apiKey ?? ""}
              onValueChange={(value) => updateCustomField("apiKey", value)}
            />
          </div>
        );
    }
  }

  return (
      <div className='mx-auto flex max-w-5xl flex-col gap-6 p-6'>
          <Card shadow='sm'>
              <CardHeader className='flex flex-col items-start gap-1'>
                  <h1 className='text-2xl font-semibold'>Agent Settings</h1>
                  <p className='text-sm text-default-500'>Configure providers, credentials, models, and visible log types.</p>
              </CardHeader>
          </Card>

          <div className='grid grid-cols-1 gap-6 lg:grid-cols-[320px_1fr]'>
              <Card shadow='sm'>
                  <CardHeader>
                      <h2 className='text-lg font-semibold'>Agent Selection</h2>
                  </CardHeader>
                  <Divider />
                  <CardBody className='gap-4'>
                      <Select
                          label='Selected Agent'
                          selectedKeys={[selectedAgent.id]}
                          onSelectionChange={(keys) => {
                              const id = Array.from(keys)[0]
                              if (typeof id === 'string') {
                                  handleSelectedAgentChange(id)
                              }
                          }}>
                          {settings.agents.map((agent) => (
                              <SelectItem key={agent.id}>
                                  {agent.provider} · {agent.config.model.label}
                              </SelectItem>
                          ))}
                      </Select>

                      <Select
                          label='Add New Provider Config'
                          placeholder='Choose a provider'
                          selectedKeys={[]}
                          onSelectionChange={(keys) => {
                              const provider = Array.from(keys)[0]
                              if (provider === 'openai' || provider === 'codex' || provider === 'azure' || provider === 'custom') {
                                  handleProviderChange(provider)
                              }
                          }}>
                          <SelectItem key='openai'>OpenAI</SelectItem>
                          <SelectItem key='codex'>Codex</SelectItem>
                          <SelectItem key='azure'>Azure</SelectItem>
                          <SelectItem key='custom'>Custom</SelectItem>
                      </Select>
                  </CardBody>
              </Card>

              <Card shadow='sm'>
                  <CardHeader>
                      <h2 className='text-lg font-semibold'>Provider Configuration</h2>
                  </CardHeader>
                  <Divider />
                  <CardBody className='gap-6'>
                      <div className='grid grid-cols-1 gap-4 md:grid-cols-2'>
                          <Input
                              isReadOnly
                              label='Provider'
                              value={selectedAgent.provider}
                          />

                          <Select
                              label='Model'
                              selectedKeys={[selectedAgent.config.model.id]}
                              onSelectionChange={(keys) => {
                                  const modelId = Array.from(keys)[0]
                                  if (typeof modelId === 'string') {
                                      handleModelChange(modelId)
                                  }
                              }}>
                              {getModelsForProvider(selectedAgent.provider).map((model) => (
                                  <SelectItem key={model.id}>{model.label}</SelectItem>
                              ))}
                          </Select>
                      </div>

                      <Divider />

                      <div className='flex flex-col gap-4'>
                          <h3 className='text-md font-medium'>Credentials</h3>
                          {renderCredentialFields()}
                      </div>
                  </CardBody>
              </Card>
              <Card shadow='sm'>
                  <CardHeader>
                      <h2 className='text-lg font-semibold'>Visible Log Types</h2>
                  </CardHeader>
                  <Divider />
                  <CardBody>
                      <CheckboxGroup
                          orientation='horizontal'
                          value={settings.logTypes}
                          onValueChange={(values) =>
                              onChange({
                                  ...settings,
                                  logTypes: values as AgentLogType[],
                              })
                          }>
                          {ALL_LOG_TYPES.map((logType) => (
                              <Checkbox
                                  key={logType}
                                  value={logType}>
                                  {logType}
                              </Checkbox>
                          ))}
                      </CheckboxGroup>
                  </CardBody>
              </Card>
              <div className='flex justify-end'>
                  <Button
                      color='primary'
                      onPress={onSave}>
                      Save Settings
                  </Button>
              </div>
          </div>
      </div>
  )
}

function cloneAgent<T extends AnySavedAgent>(agent: T): T {
  return {
    ...agent,
    chats: Object.fromEntries(
      Object.entries(agent.chats).map(([chatId, messages]) => [chatId, [...messages]])
    ),
    config: {
      ...agent.config,
      model: {
        ...agent.config.model,
      },
    },
  } as T;
}
