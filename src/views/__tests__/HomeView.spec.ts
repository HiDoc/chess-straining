import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import HomeView from '../HomeView.vue'
import { useRepertoireStore } from '../../stores/repertoire'

vi.mock('vue3-chessboard', () => ({
  TheChessboard: {
    name: 'TheChessboard',
    template: '<div></div>',
    props: ['boardConfig', 'reactiveConfig'],
    emits: ['board-created', 'move'],
  },
}))

/** These go through the buttons, as a user does, and not through the board's own methods. */
describe('HomeView', () => {
  let wrapper: VueWrapper
  let store: ReturnType<typeof useRepertoireStore>

  beforeEach(async () => {
    vi.useFakeTimers()
    localStorage.clear()
    setActivePinia(createPinia())
    store = useRepertoireStore()
    store.importRepertoire({
      white: { e4: { e5: { Nf3: { Nc6: {} } } }, d4: { d5: {} } },
      black: {},
    })
    store.saveRepertoire()
    wrapper = mount(HomeView, { attachTo: document.body })
    await flushPromises()
  })

  afterEach(() => {
    wrapper.unmount()
    vi.useRealTimers()
  })

  async function click(label: string) {
    const button = wrapper.findAll('button').find((item) => item.text() === label)
    if (!button) throw new Error(`No button "${label}"`)
    await button.trigger('click')
    await flushPromises()
  }

  async function play(from: string, to: string) {
    wrapper.findComponent({ name: 'TheChessboard' }).vm.$emit('move', { from, to })
    await flushPromises()
  }

  const moves = () =>
    wrapper.findAll('.move-list button').map((item) => item.attributes('aria-label'))

  it('replays the line that was just edited', async () => {
    await click('Edit')
    await play('c2', 'c4')
    await click('Replay')
    expect(moves()).toEqual(['1. c4'])
  })

  it('trains the line that was just edited', async () => {
    await click('Edit')
    await play('c2', 'c4')
    await click('Train')
    await play('c2', 'c4')
    expect(store.currentLine).toEqual(['c4'])
  })

  it('does not call a line complete while it is being edited', async () => {
    await click('Edit')
    await play('c2', 'c4')
    expect(wrapper.find('.status-message').text()).toContain('Edit mode')
  })

  it('drops deleted moves from the line on the board', async () => {
    store.navigateToPosition(['e4'], 'white')
    await flushPromises()
    await wrapper
      .find('[aria-label="Expand responses to e4"]')
      .trigger('click')
      .catch(() => {})
    await wrapper.find('[aria-label="Delete e5"]').trigger('click')
    await click('Delete line')
    expect(moves()).toEqual(['1. e4'])
  })

  it('offers the engine advice switched off, and never in training', async () => {
    const engine = () => wrapper.find('[aria-labelledby="engine-title"]')
    expect(engine().find('input').element.checked).toBe(false)
    await click('Train')
    expect(engine().exists()).toBe(false)
  })

  it('does not claim to use the bundled repertoire when an import is refused', async () => {
    const input = wrapper.find('input[type="file"]')
    const file = {
      name: 'bad.json',
      text: async () => JSON.stringify({ white: { e5: {} }, black: {} }),
    }
    Object.defineProperty(input.element, 'files', { value: [file] })
    await input.trigger('change')
    await flushPromises()
    expect(wrapper.find('.feedback-error').text()).toContain('not legal SAN')
    expect(wrapper.find('.load-warning').exists()).toBe(false)
  })
})
