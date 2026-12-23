// The composer's draft (TtComposer): text, a photo, a voice note and a name, made on the device and handed to the
// host's request. Vue only, no host paths. The mic is asked for on tap only; a photo is cut to 1280 px JPEG so the
// upload stays small on cell data. `onRecord` runs before the mic opens (so a host's
// narration can yield the audio route). `name` can be a ref shared between drafts.
import { computed, getCurrentInstance, onBeforeUnmount, ref } from 'vue'
import { TT_FEED_TEXT_MAX, TT_FEED_VOICE_MAX } from '../play/ttFeed.js'

export function useTtDraft({ onRecord = null, voiceMax = TT_FEED_VOICE_MAX, textMax = TT_FEED_TEXT_MAX, words = null, name: nameRef = null } = {}) {
  const text = ref('')
  const name = nameRef || ref('')
  const photo = ref(null)
  const voice = ref(null)
  const err = ref('')
  const recording = ref(false)
  const recSecs = ref(0)
  const reading = ref(false) // a voice note's file is still being read
  const cutting = ref(false) // a photo is still being cut
  const voiceSupported = typeof window !== 'undefined' && !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder)
  const w = () => words || {}
  let recorder = null, recTimer = null, asking = false, ask = 0, take = 0, cut = 0

  function pickPhoto(e) {
    err.value = ''
    const f = e?.target?.files?.[0]
    if (!f) return
    const img = new Image()
    const url = URL.createObjectURL(f)
    const id = ++cut
    cutting.value = true
    const end = (data) => {
      URL.revokeObjectURL(url)
      if (id !== cut) return
      cutting.value = false
      if (data) photo.value = data
      else err.value = w().photoFailed || 'Photo failed'
    }
    img.onload = () => {
      let data = null
      try {
        const scale = Math.min(1, 1280 / Math.max(img.width, img.height))
        const c = document.createElement('canvas')
        c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale)
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
        data = c.toDataURL('image/jpeg', 0.82)
      } catch (x) { /* end says it failed */ }
      end(data)
    }
    img.onerror = () => end(null)
    img.src = url
    try { e.target.value = '' } catch (x) { /* read-only input */ }
  }

  // `ask` numbers each request for the mic and `take` each recording: a stop, a reset or an unmount moves the number on,
  // so an answer or a file that arrives after it is let go.
  async function toggleRecord() {
    err.value = ''
    if (recording.value) { stop(); return }
    if (asking || reading.value) return
    try { if (onRecord) onRecord() } catch (x) { /* the host's hook never blocks the mic */ }
    const mine = ++ask
    asking = true
    let stream
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }) } catch (x) {
      if (mine === ask) { asking = false; err.value = w().micUnavailable || 'Mic unavailable' }
      return
    }
    const letGo = () => stream.getTracks().forEach((t) => t.stop())
    if (mine !== ask) { letGo(); return }
    asking = false
    const id = ++take
    const failed = () => { err.value = w().voiceFailed || 'Voice note failed' }
    try {
      const mime = MediaRecorder.isTypeSupported?.('audio/webm') ? 'audio/webm'
        : MediaRecorder.isTypeSupported?.('audio/mp4') ? 'audio/mp4' : ''
      const chunks = []
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
      rec.ondataavailable = (ev) => { if (ev.data?.size) chunks.push(ev.data) }
      rec.onstop = () => {
        clearInterval(recTimer); recording.value = false
        letGo()
        if (id !== take) return
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' })
        // An empty recording never becomes a voice note the server would refuse
        if (!blob.size) { failed(); return }
        // Send waits for the file (canSend): a voice note is never left off its own post
        reading.value = true
        const fr = new FileReader()
        fr.onload = () => { if (id === take) { voice.value = fr.result; reading.value = false } }
        fr.onerror = () => { if (id === take) { reading.value = false; failed() } }
        fr.readAsDataURL(blob)
      }
      recSecs.value = 0
      rec.start()
      recorder = rec
    } catch (x) { letGo(); failed(); return }
    recording.value = true
    recTimer = setInterval(() => { recSecs.value++; if (recSecs.value >= voiceMax) stop() }, 1000)
  }

  const parts = computed(() => [text.value.trim(), photo.value, voice.value].filter(Boolean).length)
  const canSend = computed(() => !recording.value && !reading.value && !cutting.value && parts.value > 0)
  /** The draft as the host's request takes it; text cut to textMax. */
  const snapshot = () => ({
    text: text.value.trim().slice(0, textMax) || null, photo: photo.value || null, voice: voice.value || null,
    name: name.value.trim().slice(0, 60) || null,
  })
  /** Ends a recording (it becomes the voice note) and gives up a request for the mic that has no answer yet. */
  function stop() {
    if (asking) { asking = false; ask++ }
    if (recording.value) { try { recorder?.stop() } catch (x) { /* already stopped */ } }
  }
  /** Drops the voice note, and one still being recorded or read. */
  function dropVoice() { take++; reading.value = false; stop(); voice.value = null }
  function reset() {
    dropVoice()
    cut++; cutting.value = false
    text.value = ''; photo.value = null; err.value = ''
  }
  if (getCurrentInstance()) onBeforeUnmount(stop)

  return { text, name, photo, voice, err, recording, recSecs, reading, cutting, voiceSupported, canSend, parts, snapshot, pickPhoto, toggleRecord, stop, dropVoice, reset }
}
