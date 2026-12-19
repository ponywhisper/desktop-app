import type { ExplanationErrorCode } from '../../shared/contracts'

/** Keeps provider diagnostics in main while exposing only a stable UI code. */
export class ExplanationServiceError extends Error {
  constructor(readonly code: ExplanationErrorCode, message: string) { super(message) }
}

export function classifyExplanationError(error: unknown): ExplanationErrorCode {
  return error instanceof ExplanationServiceError ? error.code : 'ai.unavailable'
}

export function providerErrorCode(status: number): ExplanationErrorCode {
  if (status === 401 || status === 403) return 'ai.invalidCredentials'
  if (status === 404) return 'ai.modelUnavailable'
  if (status === 429) return 'ai.rateLimited'
  if (status === 503) return 'ai.highDemand'
  return 'ai.unavailable'
}
