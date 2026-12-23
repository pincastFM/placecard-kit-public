// The composer's draft (TtComposer): text, a photo, a voice note and a name, made on the device and handed to the
// host's request. Vue only, no host paths. The mic is asked for on tap only; a photo is cut to 1280 px JPEG so the
// upload stays small on cell data. `onRecord` runs before the mic opens (so a host's narration can yield the audio route).
import { computed, onBeforeUnmount, ref } from 'vue'
import { TT_FEED_TEXT_MAX, TT_FEED_VOICE_MAX } from '../play/ttFeed.js'

export function useTtDraft({ onRecord = null, voiceMax = TT_FEED_VOICE_MAX, textMax = TT_FEED_TEXT_MAX, words = null } = {}) {
  const text = ref('')
  const name = ref('')
  const photo = ref(null)
  const voice = ref(null)
  const err = ref('')
  const recording = ref(false)
  const recSecs = ref(0)
  const voiceSupported = typeof window !== 'undefined' && !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder)
  const w = () => words || {}
  let recorder = null, recTimer = null, recStream = null

  function pickPhoto(e) {
    err.value = ''
    const f = e?.target?.files?.[0]
    if (!f) return
    const img = new Image()
    const url = URL.createObjectURL(f)
    img.onload = () => {
      try {
        const scale = Math.min(1, 1280 / Math.max(img.width, img.height))
        const c = document.createElement('canvas')
        c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale)
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
        photo.value = c.toDataURL('image/jpeg', 0.82)
      } catch (x) { err.value = w().photoFailed || 'Photo failed' }
      URL.revokeObjectURL(url)
    }
    img.onerror = () => { err.value = w().photoFailed || 'Photo failed'; URL.revokeObjectURL(url) }
    img.src = url
    try { e.target.value = '' } catch (x) { /* read-only input */ }
  }

  async function toggleRecord() {
    err.value = ''
    if (recording.value) { recorder?.stop(); return }
    try { if (onRecord) onRecord() } catch (x) { /* the host's hook never blocks the mic */ }
    try { recStream = await navigator.mediaDevices.getUserMedia({ audio: true }) } catch (x) { err.value = w().micUnavailable || 'Mic unavailable'; return }
    const mime = MediaRecorder.isTypeSupported?.('audio/webm') ? 'audio/webm'
      : MediaRecorder.isTypeSupported?.('audio/mp4') ? 'audio/mp4' : ''
    const chunks = []
    recorder = new MediaRecorder(recStream, mime ? { mimeType: mime } : undefined)
    recorder.ondataavailable = (ev) => { if (ev.data?.size) chunks.push(ev.data) }
    recorder.onstop = () => {
      clearInterval(recTimer); recording.value = false
      recStream?.getTracks().forEach(t => t.stop()); recStream = null
      const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })
      // An empty recording never becomes a voice note the server would refuse
      if (!blob.size) { err.value = w().voiceFailed || 'Voice note failed'; return }
      const fr = new FileReader()
      fr.onload = () => { voice.value = fr.result }
      fr.readAsDataURL(blob)
    }
    recSecs.value = 0
    recorder.start()
    recording.value = true
    recTimer = setInterval(() => { recSecs.value++; if (recSecs.value >= voiceMax) recorder?.stop() }, 1000)
  }

  const parts = computed(() => [text.value.trim(), photo.value, voice.value].filter(Boolean).length)
  const canSend = computed(() => !recording.value && parts.value > 0)
  /** The draft as the host's request takes it; text cut to textMax. */
  const snapshot = () => ({
    text: text.value.trim().slice(0, textMax) || null, photo: photo.value || null, voice: voice.value || null,
    name: name.value.trim().slice(0, 60) || null,
  })
  function stop() { if (recording.value) { try { recorder?.stop() } catch (x) { /* already stopped */ } } }
  function reset() {
    stop()
    text.value = ''; photo.value = null; voice.value = null; err.value = ''
  }
  onBeforeUnmount(stop)

  return { text, name, photo, voice, err, recording, recSecs, voiceSupported, canSend, parts, snapshot, pickPhoto, toggleRecord, stop, reset }
}
