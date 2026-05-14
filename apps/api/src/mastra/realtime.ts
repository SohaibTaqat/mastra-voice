import { OpenAIRealtimeVoice } from '@mastra/voice-openai-realtime'

export function createRealtimeVoice() {
  return new OpenAIRealtimeVoice({
    apiKey: process.env.OPENAI_API_KEY,
    model: process.env.OPENAI_REALTIME_MODEL ?? 'gpt-4o-realtime-preview',
    speaker: process.env.OPENAI_SPEAKER ?? 'alloy',
  })
}
