import { describe, expect, it } from 'vitest'
import { apiKeyCheckRequest, modelCheckRequest } from '../../../src/main/models/model-check'

describe('modelCheckRequest', () => {
  it('uses Token authentication for a Deepgram API key', () => {
    const request = modelCheckRequest('deepgram', 'deepgram.nova-3', 'example-key')

    expect(request).toEqual({
      url: 'https://api.deepgram.com/v1/projects',
      init: { headers: { Authorization: 'Token example-key' } }
    })
  })

  it('uses Token authentication when checking a saved Deepgram key', () => {
    expect(apiKeyCheckRequest('deepgram', 'example-key')).toMatchObject({ init: { headers: { Authorization: 'Token example-key' } } })
  })
})
