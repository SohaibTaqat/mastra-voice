import { Hono } from 'hono'
import { Readable } from 'node:stream'
import { getPipelineVoice, getVoiceAgent } from '../mastra/agent'

type Filetype = 'mp3' | 'mp4' | 'mpeg' | 'mpga' | 'm4a' | 'wav' | 'webm'

export const pipelineRoute = new Hono()

pipelineRoute.post('/', async (c) => {
  let pipelineVoice
  let voiceAgent
  try {
    pipelineVoice = getPipelineVoice()
    voiceAgent = getVoiceAgent()
  } catch (e) {
    return c.json({ error: e instanceof Error ? e.message : 'voice unavailable' }, 503)
  }

  const form = await c.req.formData()
  const file = form.get('audio')
  if (!(file instanceof File)) {
    return c.json({ error: 'missing "audio" file in form data' }, 400)
  }

  const filetype = inferFiletype(file.type, file.name)
  const inputBuffer = Buffer.from(await file.arrayBuffer())
  const inputStream = Readable.from(inputBuffer)

  const transcript = await pipelineVoice.listen(inputStream, { filetype })
  if (!transcript.trim()) {
    return c.json({ error: 'no speech detected' }, 422)
  }

  const result = await voiceAgent.generate(transcript)
  const responseText = result.text

  const audioStream = await pipelineVoice.speak(responseText)
  const audioBuffer = await readStream(audioStream)
  const audioBase64 = audioBuffer.toString('base64')

  return c.json({
    transcript,
    response: responseText,
    audio: audioBase64,
    audioMimeType: 'audio/mpeg',
  })
})

function inferFiletype(mimeType: string, filename: string): Filetype {
  if (mimeType.includes('webm')) return 'webm'
  if (mimeType.includes('mp4') || mimeType.includes('m4a')) return 'm4a'
  if (mimeType.includes('wav')) return 'wav'
  if (mimeType.includes('mpeg') || mimeType.includes('mp3')) return 'mp3'
  const ext = filename.split('.').pop()?.toLowerCase()
  if (ext === 'webm' || ext === 'm4a' || ext === 'wav' || ext === 'mp3' || ext === 'mp4' || ext === 'mpga' || ext === 'mpeg') {
    return ext
  }
  return 'webm'
}

async function readStream(stream: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = []
  for await (const chunk of stream) {
    if (Buffer.isBuffer(chunk)) {
      chunks.push(chunk)
    } else if (typeof chunk === 'string') {
      chunks.push(Buffer.from(chunk))
    } else {
      chunks.push(Buffer.from(chunk as Uint8Array))
    }
  }
  return Buffer.concat(chunks)
}
