import type { ModelCheckResult } from '../../shared/contracts'

export type ModelCheckRequest = { url: string; init: RequestInit }

/** Builds the smallest provider request that verifies an API key without sending user content. */
export function modelCheckRequest(provider: string, modelId: string, key: string): ModelCheckRequest | null {
  const model = modelId.slice(modelId.indexOf('.') + 1)
  if (provider === 'google') return { url: `https://generativelanguage.googleapis.com/v1beta/models/${model}?key=${encodeURIComponent(key)}`, init: {} }
  // Deepgram API keys use Token; Bearer is reserved for temporary JWTs.
  if (provider === 'deepgram') return { url: 'https://api.deepgram.com/v1/projects', init: { headers: { Authorization: `Token ${key}` } } }
  if (provider === 'openai') return { url: `https://api.openai.com/v1/models/${model}`, init: { headers: { Authorization: `Bearer ${key}` } } }
  if (provider === 'soniox') return { url: 'https://api.soniox.com/v1/models', init: { headers: { Authorization: `Bearer ${key}` } } }
  if (provider === 'anthropic') return { url: 'https://api.anthropic.com/v1/models', init: { headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' } } }
  return null
}

export function classifyModelCheckResponse(status: number): ModelCheckResult {
  if (status === 401) return { state: 'invalid-key' }
  if (status === 403 || status === 404) return { state: 'unavailable' }
  if (status === 429) return { state: 'rate-limited' }
  return { state: 'provider-error' }
}

/** Verifies a provider key with a metadata endpoint; no recording or transcript is sent. */
export function apiKeyCheckRequest(provider: string, key: string): ModelCheckRequest | null {
  if (provider === 'google') return { url: `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`, init: {} }
  if (provider === 'deepgram') return { url: 'https://api.deepgram.com/v1/projects', init: { headers: { Authorization: `Token ${key}` } } }
  if (provider === 'openai') return { url: 'https://api.openai.com/v1/models', init: { headers: { Authorization: `Bearer ${key}` } } }
  if (provider === 'soniox') return { url: 'https://api.soniox.com/v1/models', init: { headers: { Authorization: `Bearer ${key}` } } }
  if (provider === 'anthropic') return { url: 'https://api.anthropic.com/v1/models', init: { headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' } } }
  return null
}
