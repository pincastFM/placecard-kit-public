// @vitest-environment jsdom
// TtFeed inside TtFeedFold: closing the fold takes the open composer away, keeps its draft, and lets a running send land once.
import { it, expect, afterEach } from 'vitest'
import { mount, enableAutoUnmount } from '@vue/test-utils'
import { h, nextTick, ref } from 'vue'
import TtFeedFold from '../../vue/TtFeedFold.vue'
import TtFeed from '../../vue/TtFeed.vue'

enableAutoUnmount(afterEach)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const at = (s) => document.querySelector(s)
const type = async (text) => { const t = at('.tt-cmp textarea'); t.value = text; t.dispatchEvent(new Event('input')); await nextTick() }
const post = async () => { at('.tt-fd-post').click(); await nextTick(); await nextTick() }
async function setup(request) {
  const open = ref(true)
  mount({ setup: () => () => h(TtFeedFold, {
    open: open.value, 'onUpdate:open': (v) => { open.value = v }, reduced: true, anchor: { left: 16, top: 64, width: 358, height: 520 },
  }, { default: () => h(TtFeed, { viewer: { state: 'post' }, items: [], request }) }) }, { attachTo: document.body })
  await wait(400)
  await post()
  return open
}

it('closing the fold takes the composer away, and the next Post has its draft', async () => {
  const open = await setup(async () => ({ id: 'a' }))
  await type('half a post')
  open.value = false
  await wait(600)
  expect(at('.tt-cmp')).toBeNull()
  open.value = true
  await wait(400)
  expect(at('.tt-cmp')).toBeNull()
  await post()
  expect(at('.tt-cmp textarea').value).toBe('half a post')
})

it('a send running as the fold closes lands once', async () => {
  let done
  let n = 0
  const open = await setup(() => { n++; return new Promise((r) => { done = r }) })
  await type('sent')
  at('.tt-cmp-send').click()
  await nextTick()
  open.value = false
  await wait(600)
  expect(at('.tt-cmp')).toBeNull()
  done({ id: 'z' })
  await wait(20)
  open.value = true
  await wait(400)
  expect(n).toBe(1)
  expect([...document.querySelectorAll('.tt-fold .tt-fd-text')].map((e) => e.textContent)).toEqual(['sent'])
})
