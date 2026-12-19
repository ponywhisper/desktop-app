import { useRef, useState } from 'react'
import type { ExplanationErrorCode, ExplanationRequest } from '../../../../shared/contracts'
import { usePonyWhisperClient } from '../../platform/PonyWhisperProvider'
import type { TranscriptWordSelection } from '../transcript/TranscriptWorkspace'

type RequestState = { answer: string; context: string; loading: boolean; error: ExplanationErrorCode | null }
const emptyState: RequestState = { answer: '', context: '', loading: false, error: null }
const MAX_CONTEXT_CHARACTERS = 12_000

export function useExplanation() {
  const client = usePonyWhisperClient()
  const [brief, setBrief] = useState<RequestState>(emptyState)
  const [detailed, setDetailed] = useState<RequestState>(emptyState)
  const lastBriefRequest = useRef<ExplanationRequest | null>(null)

  const requestBrief = async (request: ExplanationRequest, clearDetailed: boolean): Promise<void> => {
    setBrief({ answer: '', context: '', loading: true, error: null })
    if (clearDetailed) setDetailed(emptyState)
    const response = await client.explanation.explain(request)
    if (response.ok) setBrief({ answer: response.result.answer, context: response.result.context, loading: false, error: null })
    else setBrief({ answer: '', context: '', loading: false, error: response.error.code })
  }
  const explain = async (selection: TranscriptWordSelection): Promise<void> => {
    const request = createExplanationRequest(selection)
    lastBriefRequest.current = request
    await requestBrief(request, true)
  }
  const explainDetailed = async (): Promise<void> => {
    if (!brief.answer || brief.loading) return
    setDetailed({ answer: '', context: '', loading: true, error: null })
    const response = await client.explanation.explainDetailed(brief.answer)
    if (response.ok) setDetailed({ answer: response.result.answer, context: response.result.context, loading: false, error: null })
    else setDetailed({ answer: '', context: '', loading: false, error: response.error.code })
  }
  const retryBrief = async (): Promise<void> => { if (lastBriefRequest.current && !brief.loading) await requestBrief(lastBriefRequest.current, false) }
  const retryDetailed = async (): Promise<void> => { await explainDetailed() }
  const clear = (): void => { setBrief(emptyState); setDetailed(emptyState) }
  return { brief, detailed, explain, explainDetailed, retryBrief, retryDetailed, clear }
}

/** Sends only a local transcript window: enough context for GPT, bounded IPC payload. */
function createExplanationRequest(selection: TranscriptWordSelection) {
  const { transcriptText, startOffset, endOffset } = selection
  if (transcriptText.length <= MAX_CONTEXT_CHARACTERS) return { source: selection.source, anchor: selection.word, wordIndex: selection.wordIndex, transcriptText }

  const halfWindow = Math.floor(MAX_CONTEXT_CHARACTERS / 2)
  const requestedStart = Math.max(0, startOffset - halfWindow)
  const requestedEnd = Math.min(transcriptText.length, endOffset + halfWindow)
  const start = requestedStart === 0 ? 0 : nextWhitespaceBoundary(transcriptText, requestedStart)
  const end = requestedEnd === transcriptText.length ? transcriptText.length : previousWhitespaceBoundary(transcriptText, requestedEnd)
  const context = transcriptText.slice(start, Math.max(end, endOffset))
  const wordIndex = context.slice(0, startOffset - start).match(/[\p{L}\p{N}]+/gu)?.length ?? 0
  return { source: selection.source, anchor: selection.word, wordIndex, transcriptText: context }
}

function nextWhitespaceBoundary(text: string, position: number): number {
  const boundary = text.slice(position).search(/\s/u)
  return boundary === -1 ? position : position + boundary + 1
}

function previousWhitespaceBoundary(text: string, position: number): number {
  const boundary = text.slice(0, position).lastIndexOf(' ')
  return boundary === -1 ? position : boundary
}
