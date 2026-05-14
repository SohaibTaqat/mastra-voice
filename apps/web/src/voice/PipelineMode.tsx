import { useEffect, useRef, useState } from 'react'
import { VoiceRecorder } from './audio/recorder'

type Turn = {
  id: string
  userText: string
  agentText: string
  audioUrl: string
}

type Status = 'idle' | 'recording' | 'processing' | 'error'

export function PipelineMode() {
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState<string>('')
  const [turns, setTurns] = useState<Turn[]>([])
  const recorderRef = useRef<VoiceRecorder | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => () => recorderRef.current?.cancel(), [])

  const startRecording = async () => {
    setError('')
    try {
      const rec = new VoiceRecorder()
      recorderRef.current = rec
      await rec.start()
      setStatus('recording')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'mic permission denied')
      setStatus('error')
    }
  }

  const stopAndSend = async () => {
    if (!recorderRef.current) return
    setStatus('processing')
    try {
      const blob = await recorderRef.current.stop()
      recorderRef.current = null

      const form = new FormData()
      const ext = blob.type.includes('mp4') ? 'm4a' : 'webm'
      form.append('audio', blob, `clip.${ext}`)

      const res = await fetch('/api/voice/pipeline', { method: 'POST', body: form })
      if (!res.ok) {
        const body = await res.text()
        throw new Error(`server: ${res.status} ${body}`)
      }
      const data = (await res.json()) as {
        transcript: string
        response: string
        audio: string
        audioMimeType: string
      }

      const audioBlob = base64ToBlob(data.audio, data.audioMimeType)
      const audioUrl = URL.createObjectURL(audioBlob)

      const turn: Turn = {
        id: crypto.randomUUID(),
        userText: data.transcript,
        agentText: data.response,
        audioUrl,
      }
      setTurns((prev) => [...prev, turn])
      setStatus('idle')

      if (audioRef.current) {
        audioRef.current.src = audioUrl
        void audioRef.current.play()
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'request failed')
      setStatus('error')
    }
  }

  const isBusy = status === 'recording' || status === 'processing'

  return (
    <div className="flex flex-col items-center gap-8 w-full">
      <div className="flex flex-col items-center gap-3">
        <button
          type="button"
          onClick={status === 'recording' ? stopAndSend : startRecording}
          disabled={status === 'processing'}
          className={[
            'relative w-28 h-28 rounded-full transition-all duration-200',
            'flex items-center justify-center text-white shadow-lg',
            'disabled:opacity-60 disabled:cursor-not-allowed',
            status === 'recording'
              ? 'bg-rose-500 shadow-rose-500/40 ring-8 ring-rose-500/20 animate-pulse'
              : status === 'processing'
              ? 'bg-zinc-600 shadow-zinc-700/40'
              : 'bg-blue-600 hover:bg-blue-500 shadow-blue-500/30',
          ].join(' ')}
          aria-label={status === 'recording' ? 'stop recording' : 'start recording'}
        >
          <MicIcon active={status === 'recording'} />
        </button>
        <span className="text-sm text-zinc-400 min-h-[1.25rem]">
          {status === 'idle' && 'tap to speak'}
          {status === 'recording' && 'recording — tap to send'}
          {status === 'processing' && 'transcribing and answering…'}
          {status === 'error' && (error || 'something went wrong')}
        </span>
      </div>

      <audio ref={audioRef} className="hidden" />

      {turns.length > 0 && (
        <div className="w-full flex flex-col gap-3">
          {turns.map((t) => (
            <div
              key={t.id}
              className="border border-zinc-800 bg-zinc-900/50 backdrop-blur rounded-xl p-4 flex flex-col gap-3"
            >
              <div className="flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-zinc-500">You</span>
                <span className="text-zinc-100">{t.userText}</span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-blue-400">Agent</span>
                <span className="text-zinc-100">{t.agentText}</span>
              </div>
              <audio controls src={t.audioUrl} className="w-full h-9 mt-1" />
            </div>
          ))}
        </div>
      )}

      {!isBusy && status === 'error' && (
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

function base64ToBlob(b64: string, mime: string): Blob {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: mime })
}

function MicIcon({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="36"
      height="36"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={active ? 'opacity-90' : ''}
    >
      <rect x="9" y="3" width="6" height="12" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <line x1="12" y1="18" x2="12" y2="22" />
      <line x1="9" y1="22" x2="15" y2="22" />
    </svg>
  )
}
