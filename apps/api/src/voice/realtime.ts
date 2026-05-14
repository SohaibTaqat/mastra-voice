import { Readable } from 'node:stream'
import type { WSContext } from 'hono/ws'
import { createRealtimeVoice } from '../mastra/realtime'

type WSEvent = { type: string; [k: string]: unknown }

export function createRealtimeHandler() {
  return {
    onOpen: async (_evt: unknown, ws: WSContext) => {
      if (!process.env.OPENAI_API_KEY) {
        try {
          ws.send(JSON.stringify({ type: 'error', message: 'OPENAI_API_KEY is not set on the server' }))
        } catch {
          // ignore
        }
        ws.close()
        return
      }

      let voice
      try {
        voice = createRealtimeVoice()
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        try {
          ws.send(JSON.stringify({ type: 'error', message }))
        } catch {
          // ignore
        }
        ws.close()
        return
      }

      const micStream = new Readable({ read() {} })

      let closed = false
      const safeSend = (data: ArrayBuffer | string) => {
        if (closed) return
        try {
          ws.send(data as never)
        } catch {
          // ignore
        }
      }

      const sendEvent = (event: WSEvent) => safeSend(JSON.stringify(event))

      // 'speaking' emits per-chunk audio: { audio: Buffer (PCM16 LE 24kHz), response_id }
      voice.on('speaking', (payload: unknown) => {
        const bytes = extractAudioBytes(payload)
        if (!bytes || bytes.byteLength === 0) return
        const copy = new ArrayBuffer(bytes.byteLength)
        new Uint8Array(copy).set(bytes)
        safeSend(copy)
      })

      voice.on('writing', (payload: unknown) => {
        const p = payload as { text?: string; role?: string }
        sendEvent({ type: 'transcript', role: p.role ?? 'assistant', text: p.text ?? '' })
      })

      voice.on('error', (err: unknown) => {
        const message = err instanceof Error ? err.message : String(err)
        sendEvent({ type: 'error', message })
      })

      ;(ws as unknown as { _voice?: unknown; _mic?: Readable; _closed?: () => void })._voice = voice
      ;(ws as unknown as { _mic?: Readable })._mic = micStream
      ;(ws as unknown as { _closed?: () => boolean })._closed = () => closed

      try {
        await voice.connect()
        sendEvent({ type: 'status', message: 'connected' })
        // start streaming microphone input
        void voice.send(micStream)
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        sendEvent({ type: 'error', message })
        ws.close()
      }

      ;(ws as unknown as { _markClosed?: () => void })._markClosed = () => {
        closed = true
      }
    },

    onMessage: (evt: MessageEvent, ws: WSContext) => {
      const mic = (ws as unknown as { _mic?: Readable })._mic
      const data = evt.data

      if (typeof data === 'string') {
        // control messages from client (currently no-op; reserved for future)
        return
      }

      if (data instanceof ArrayBuffer) {
        mic?.push(Buffer.from(data))
        return
      }

      if (Buffer.isBuffer(data)) {
        mic?.push(data)
        return
      }

      if (data && typeof (data as Blob).arrayBuffer === 'function') {
        ;(data as Blob).arrayBuffer().then((ab) => mic?.push(Buffer.from(ab)))
      }
    },

    onClose: (_evt: unknown, ws: WSContext) => {
      const state = ws as unknown as {
        _voice?: { close?: () => void | Promise<void> }
        _mic?: Readable
        _markClosed?: () => void
      }
      state._markClosed?.()
      try {
        state._mic?.push(null)
      } catch {
        // ignore
      }
      try {
        state._voice?.close?.()
      } catch {
        // ignore
      }
    },

    onError: (_evt: unknown, ws: WSContext) => {
      const state = ws as unknown as {
        _voice?: { close?: () => void | Promise<void> }
        _mic?: Readable
        _markClosed?: () => void
      }
      state._markClosed?.()
      try {
        state._mic?.push(null)
      } catch {
        // ignore
      }
      try {
        state._voice?.close?.()
      } catch {
        // ignore
      }
    },
  }
}

function extractAudioBytes(payload: unknown): Uint8Array | null {
  if (!payload) return null

  // direct buffer / typed array
  if (Buffer.isBuffer(payload)) return new Uint8Array(payload.buffer, payload.byteOffset, payload.byteLength)
  if (payload instanceof Uint8Array) return payload
  if (payload instanceof ArrayBuffer) return new Uint8Array(payload)
  if (payload instanceof Int16Array) {
    return new Uint8Array(payload.buffer, payload.byteOffset, payload.byteLength)
  }

  // { audio: ... } shape (current package: audio is a Node Buffer)
  const obj = payload as { audio?: unknown }
  if (Buffer.isBuffer(obj.audio)) {
    return new Uint8Array(obj.audio.buffer, obj.audio.byteOffset, obj.audio.byteLength)
  }
  if (obj.audio instanceof Int16Array) {
    return new Uint8Array(obj.audio.buffer, obj.audio.byteOffset, obj.audio.byteLength)
  }
  if (obj.audio instanceof Uint8Array) return obj.audio
  if (obj.audio instanceof ArrayBuffer) return new Uint8Array(obj.audio)
  if (typeof obj.audio === 'string') {
    try {
      return new Uint8Array(Buffer.from(obj.audio, 'base64'))
    } catch {
      return null
    }
  }

  return null
}
