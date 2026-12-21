/**
 * Short-lived GPT context for the current recording session.
 * It deliberately has no filesystem dependency, so privacy-only sessions can
 * retain conversational context without leaving a durable record.
 */
export class SessionAnswerHistory {
  private answers: string[] = []

  add(answer: string): void {
    if (!answer) return
    this.answers.push(answer)
  }

  recent(limit: number): string[] {
    const safeLimit = Math.max(0, Math.floor(limit))
    return safeLimit === 0 ? [] : this.answers.slice(-safeLimit)
  }

  clear(): void { this.answers = [] }
}
