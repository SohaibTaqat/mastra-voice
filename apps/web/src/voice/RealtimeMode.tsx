import { useEffect, useRef, useState } from 'react'
import { PCMCapture } from './audio/capture'
import { PCMPlayer } from './audio/player'

type SessionStatus = 'idle' | 'connecting' | 'live' | 'error'

type TranscriptItem = {
  id: string
  role: 'user' | 'assistant' | 'system'
  text: string
}

const SAMPLE_RATE = 24000

export function RealtimeMode() {
  const [status, setStatus] = useState<SessionStatus>('idle')
  const [error, setError] = useState<string>('')
  const [transcripts, setTranscripts] = useState<TranscriptItem[]>([])

  const wsRef = useRef<WebSocket | null>(null)
  const captureRef = useRef<PCMCapture | null>(null)
  const playerRef = useRef<PCMPlayer | null>(null)
  const scrollerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (scrollerRef.current) scrollerRef.current.scrollTop = scrollerRef.current.scrollHeight
  }, [transcripts])

  useEffect(
    () => () => {
      void teardown()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const teardown = async () => {
    try {
      wsRef.current?.close()
    } catch {
      // ignore
    }
    wsRef.current = null
    await captureRef.current?.stop()
    captureRef.current = null
    await playerRef.current?.close()
    playerRef.current = null
  }

  const start = async () => {
    setError('')
    setTranscripts([])
    setStatus('connecting')

    try {
      const player = new PCMPlayer(SAMPLE_RATE)
      await player.resume()
      playerRef.current = player

      const wsUrl = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/voice/realtime`
      const ws = new WebSocket(wsUrl)
      ws.binaryType = 'arraybuffer'
      wsRef.current = ws

      ws.onopen = async () => {
        try {
          const capture = new PCMCapture()
          captureRef.current = capture
          await capture.start({
            sampleRate: SAMPLE_RATE,
            onChunk: (pcm16) => {
              if (ws.readyState === WebSocket.OPEN) {
                const copy = new ArrayBuffer(pcm16.byteLength)
                new Uint8Array(copy).set(new Uint8Array(pcm16.buffer, pcm16.byteOffset, pcm16.byteLength))
                ws.send(copy)
              }
            },
          })
        } catch (e) {
          setError(e instanceof Error ? e.message : 'mic failed')
          setStatus('error')
          ws.close()
        }
      }

      ws.onmessage = (evt) => {
        if (typeof evt.data === 'string') {
          try {
            const msg = JSON.parse(evt.data) as { type: string; [k: string]: unknown }
            handleEvent(msg)
          } catch {
            // ignore non-json
          }
        } else if (evt.data instanceof ArrayBuffer) {
          const int16 = new Int16Array(evt.data)
          playerRef.current?.push(int16)
        }
      }

      ws.onclose = () => {
        setStatus((prev) => (prev === 'error' ? prev : 'idle'))
        void teardown()
      }

      ws.onerror = () => {
        setError('connection error')
        setStatus('error')
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'failed to start')
      setStatus('error')
    }
  }

  const stop = async () => {
    await teardown()
    setStatus('idle')
  }

  const handleEvent = (msg: { type: string; [k: string]: unknown }) => {
    if (msg.type === 'status' && msg.message === 'connected') {
      setStatus('live')
      return
    }
    if (msg.type === 'error') {
      setError(String(msg.message ?? 'unknown error'))
      setStatus('error')
      return
    }
    if (msg.type === 'transcript') {
      const role = (msg.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant'
      const text = String(msg.text ?? '')
      if (!text) return
      setTranscripts((prev) => {
        const last = prev[prev.length - 1]
        if (last && last.role === role) {
          return [...prev.slice(0, -1), { ...last, text: last.text + text }]
        }
        return [...prev, { id: crypto.randomUUID(), role, text }]
      })
    }
  }

  const isLive = status === 'live' || status === 'connecting'

  return (
    <div className="flex flex-col items-center gap-8 w-full">
      <div className="flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={isLive ? stop : start}
          className={[
            'relative w-28 h-28 rounded-full transition-all duration-200',
            'flex items-center justify-center text-white shadow-lg',
            status === 'live'
              ? 'bg-emerald-500 shadow-emerald-500/40 ring-8 ring-emerald-500/20 animate-pulse'
              : status === 'connecting'
              ? 'bg-zinc-600 shadow-zinc-700/40'
              : 'bg-blue-600 hover:bg-blue-500 shadow-blue-500/30',
          ].join(' ')}
          aria-label={isLive ? 'end session' : 'start session'}
        >
          {isLive ? <StopIcon /> : <WaveIcon />}
        </button>
        <span className="text-sm text-zinc-400 min-h-[1.25rem]">
          {status === 'idle' && 'tap to start a live session'}
          {status === 'connecting' && 'connecting…'}
          {status === 'live' && 'live — speak naturally, tap to end'}
          {status === 'error' && (error || 'something went wrong')}
        </span>
      </div>

      {transcripts.length > 0 && (
        <div
          ref={scrollerRef}
          className="w-full max-h-[420px] overflow-y-auto border border-zinc-800 bg-zinc-900/50 backdrop-blur rounded-xl p-4 flex flex-col gap-3"
        >
          {transcripts.map((t) => (
            <div key={t.id} className="flex flex-col gap-1">
              <span
                className={[
                  'text-[10px] uppercase tracking-wider',
                  t.role === 'user' ? 'text-zinc-500' : 'text-blue-400',
                ].join(' ')}
              >
                {t.role === 'user' ? 'You' : 'Agent'}
              </span>
              <span className="text-zinc-100">{t.text}</span>
            </div>
          ))}
        </div>
      )}

      {!isLive && status === 'error' && (
        <button
          onClick={() => {
            setError('')
            setStatus('idle')
          }}
          className="text-xs text-zinc-400 hover:text-zinc-200 underline underline-offset-2"
        >
          dismiss error
        </button>
      )}
    </div>
  )
}

function WaveIcon() {
  return (
    <svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <line x1="4" y1="12" x2="4" y2="12" />
      <line x1="8" y1="9" x2="8" y2="15" />
      <line x1="12" y1="6" x2="12" y2="18" />
      <line x1="16" y1="9" x2="16" y2="15" />
      <line x1="20" y1="12" x2="20" y2="12" />
    </svg>
  )
}

function StopIcon() {
  return (
    <svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor">
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  )
}
