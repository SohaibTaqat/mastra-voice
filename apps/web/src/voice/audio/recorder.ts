export type RecorderState = 'idle' | 'recording' | 'stopping'

export class VoiceRecorder {
  private stream: MediaStream | null = null
  private recorder: MediaRecorder | null = null
  private chunks: Blob[] = []
  private mimeType = ''
  state: RecorderState = 'idle'

  async start() {
    if (this.state !== 'idle') throw new Error(`recorder already ${this.state}`)
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true })

    this.mimeType = pickMimeType()
    this.recorder = new MediaRecorder(this.stream, this.mimeType ? { mimeType: this.mimeType } : undefined)
    this.chunks = []
    this.recorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data)
    }
    this.recorder.start(250)
    this.state = 'recording'
  }

  async stop(): Promise<Blob> {
    if (this.state !== 'recording' || !this.recorder) {
      throw new Error('not currently recording')
    }
    this.state = 'stopping'
    return await new Promise<Blob>((resolve) => {
      this.recorder!.onstop = () => {
        const type = this.mimeType || this.recorder!.mimeType || 'audio/webm'
        const blob = new Blob(this.chunks, { type })
        this.cleanup()
        resolve(blob)
      }
      this.recorder!.stop()
    })
  }

  cancel() {
    if (this.recorder && this.recorder.state !== 'inactive') {
      this.recorder.onstop = null
      this.recorder.stop()
    }
    this.cleanup()
  }

  private cleanup() {
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
    this.recorder = null
    this.chunks = []
    this.state = 'idle'
  }
}

function pickMimeType(): string {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
  for (const t of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) return t
  }
  return ''
}
