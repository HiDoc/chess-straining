import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'
import PanelResizer from '../PanelResizer.vue'

const [MINIMUM, MAXIMUM, DEFAULT] = [200, 600, 270]

describe('PanelResizer', () => {
  let wrapper: VueWrapper
  const width = ref<number | null>(null)

  /** The page's style sheet limits the panel; jsdom has no layout, so the panel does it here. */
  function open() {
    width.value = null
    const Panel = defineComponent({
      components: { PanelResizer },
      setup: () => ({ width }),
      template: '<aside><PanelResizer v-model="width" /></aside>',
    })
    wrapper = mount(Panel)
    Object.defineProperty(wrapper.element, 'offsetWidth', {
      get: () => Math.min(MAXIMUM, Math.max(MINIMUM, width.value ?? DEFAULT)),
    })
  }

  beforeEach(() => {
    localStorage.clear()
    open()
  })
  afterEach(() => wrapper.unmount())

  async function press(key: string) {
    await wrapper.find('[role="separator"]').trigger('keydown', { key })
    await flushPromises()
  }

  it('keeps the default width until it is used', () => {
    expect(width.value).toBe(null)
  })

  it('changes the width with the arrow keys, and remembers it', async () => {
    await press('ArrowRight')
    expect(width.value).toBeGreaterThan(DEFAULT)
    await press('ArrowLeft')
    expect(width.value).toBe(DEFAULT)

    await press('ArrowRight')
    const chosen = width.value
    wrapper.unmount()
    open()
    await flushPromises()
    expect(width.value).toBe(chosen)
  })

  it('never asks for more than the panel can have', async () => {
    width.value = MAXIMUM
    await press('ArrowRight')
    expect(width.value).toBe(MAXIMUM)
  })

  it('goes back to the default width with a double click', async () => {
    await press('ArrowRight')
    await wrapper.find('[role="separator"]').trigger('dblclick')
    expect(width.value).toBe(null)
    wrapper.unmount()
    open()
    expect(width.value).toBe(null)
  })

  it.each(['', 'wide', '-5', 'null'])('ignores a stored width of %j', (stored) => {
    wrapper.unmount()
    localStorage.setItem('repertoirePanelWidth', stored)
    open()
    expect(width.value).toBe(null)
  })
})
