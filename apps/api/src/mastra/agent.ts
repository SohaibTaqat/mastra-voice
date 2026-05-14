import { Agent } from '@mastra/core/agent'
import { OpenAIVoice } from '@mastra/voice-openai'
import { openai } from '@ai-sdk/openai'

type TTSModel = 'tts-1' | 'tts-1-hd'
type STTModel = 'whisper-1'

let _pipelineVoice: OpenAIVoice | null = null
let _voiceAgent: Agent | null = null

function ensureApiKey(): string {
  const key = process.env.OPENAI_API_KEY
  if (!key) {
    throw new Error('OPENAI_API_KEY is not set — add it to apps/api/.env')
  }
  return key
}

export function getPipelineVoice(): OpenAIVoice {
  if (_pipelineVoice) return _pipelineVoice
  const apiKey = ensureApiKey()
  _pipelineVoice = new OpenAIVoice({
    speechModel: {
      name: (process.env.OPENAI_TTS_MODEL as TTSModel) ?? 'tts-1',
      apiKey,
    },
    listeningModel: {
      name: (process.env.OPENAI_STT_MODEL as STTModel) ?? 'whisper-1',
      apiKey,
    },
    speaker: process.env.OPENAI_SPEAKER ?? 'alloy',
  })
  return _pipelineVoice
}

export function getVoiceAgent(): Agent {
  if (_voiceAgent) return _voiceAgent
  ensureApiKey()
  _voiceAgent = new Agent({
    id: 'voice-agent',
    name: 'voice-agent',
    instructions:
      'You are a friendly voice assistant. Reply concisely in one or two short sentences so the response feels natural when spoken aloud. Avoid lists, code blocks, or markdown.',
    model: openai(process.env.OPENAI_CHAT_MODEL ?? 'gpt-4o-mini'),
    voice: getPipelineVoice(),
  })
  return _voiceAgent
}
