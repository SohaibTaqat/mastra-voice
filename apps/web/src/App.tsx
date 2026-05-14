import { useState } from 'react'
import { PipelineMode } from './voice/PipelineMode'
import { RealtimeMode } from './voice/RealtimeMode'

type Mode = 'pipeline' | 'realtime'

export function App() {
  const [mode, setMode] = useState<Mode>('pipeline')

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 selection:bg-blue-500/30">
      <div className="absolute inset-x-0 top-0 h-[420px] -z-0 bg-gradient-to-b from-blue-500/10 via-blue-500/0 to-transparent" />

      <main className="relative mx-auto max-w-2xl px-6 py-16 flex flex-col gap-10">
        <header className="flex flex-col gap-2">
          <span className="text-[11px] uppercase tracking-[0.2em] text-zinc-500">Mastra Voice</span>
          <h1 className="text-3xl font-semibold tracking-tight">Talk to an agent</h1>
          <p className="text-zinc-400 text-sm">
            Two modes side by side: <span className="text-zinc-200">Pipeline</span> chains STT, generation, and TTS, while{' '}
            <span className="text-zinc-200">Realtime</span> streams speech end-to-end.
          </p>
        </header>

        <div className="flex w-fit p-1 rounded-lg border border-zinc-800 bg-zinc-900/40 backdrop-blur">
          <TabButton active={mode === 'pipeline'} onClick={() => setMode('pipeline')}>
            Pipeline
          </TabButton>
          <TabButton active={mode === 'realtime'} onClick={() => setMode('realtime')}>
            Realtime
          </TabButton>
        </div>

        <section>
          {mode === 'pipeline' ? <PipelineMode /> : <RealtimeMode />}
        </section>

        <footer className="text-xs text-zinc-600 border-t border-zinc-900 pt-6">
          Powered by Mastra · OpenAI Whisper + GPT + TTS for pipeline, OpenAI Realtime for streaming
        </footer>
      </main>
    </div>
  )
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      className={[
        'px-4 py-1.5 text-sm rounded-md transition-all',
        active
          ? 'bg-zinc-100 text-zinc-900 shadow-sm font-medium'
          : 'text-zinc-400 hover:text-zinc-200',
      ].join(' ')}
    >
      {children}
    </button>
  )
}
