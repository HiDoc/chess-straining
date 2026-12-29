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

/** Whole training sessions, through the buttons and the board. */
describe('training', () => {
  let wrapper: VueWrapper
  let store: ReturnType<typeof useRepertoireStore>

  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    setActivePinia(createPinia())
    store = useRepertoireStore()
  })

  afterEach(() => {
    wrapper.unmount()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  async function open(white: object) {
    store.importRepertoire({ white, black: {} })
    store.saveRepertoire()
    wrapper = mount(HomeView, { attachTo: document.body })
    await flushPromises()
  }

  const button = (label: string) =>
    wrapper
      .findAll('button')
      .find((item) => item.text() === label || item.attributes('aria-label') === label)

  async function click(label: string) {
    const target = button(label)
    if (!target) throw new Error(`No button "${label}"`)
    await target.trigger('click')
    await flushPromises()
  }

  /** Play a move such as "e2e4", and wait for the answer. */
  async function play(move: string) {
    wrapper
      .findComponent({ name: 'TheChessboard' })
      .vm.$emit('move', { from: move.slice(0, 2), to: move.slice(2) })
    await flushPromises()
    vi.advanceTimersByTime(300)
    await flushPromises()
  }

  const popup = () => wrapper.find('.popup')
  const line = () => store.currentLine.join(' ')
  const config = () => wrapper.findComponent({ name: 'TheChessboard' }).props('boardConfig')

  describe('a session', () => {
    it('goes through every line until all are excluded', async () => {
      await open({ e4: {}, d4: {} })
      await click('Train a random line')
      expect(wrapper.text()).toContain('2 of 2 lines left')
      for (let done = 0; done < 2; done += 1) {
        const isKingPawn = wrapper.find('.draw-count').exists() && (await tryMove('e2e4'))
        if (!isKingPawn) await play('d2d4')
        expect(popup().text()).toContain('Line complete!')
        await click('Yes')
      }
      expect(popup().text()).toContain('Session complete!')
      expect(store.repertoire.white).toEqual({ e4: {}, d4: {} })

      await click('Start again')
      expect(popup().exists()).toBe(false)
      expect(wrapper.text()).toContain('2 of 2 lines left')
    })

    async function tryMove(move: string) {
      await play(move)
      return popup().exists()
    }

    it('keeps a line in the draw after "No", and counts the mistakes', async () => {
      await open({ e4: {} })
      await click('Train')
      await play('d2d4')
      expect(line()).toBe('')
      await play('e2e4')
      expect(popup().text()).toContain('1 mistake.')
      expect(document.activeElement?.textContent?.trim()).toBe('No')
      await click('No')
      expect(line()).toBe('')
      expect(wrapper.text()).toContain('1 of 1 lines left')
    })

    it('lets the learner look at the final position', async () => {
      await open({ e4: {} })
      await click('Train')
      await play('e2e4')
      await click('Look at the board')
      expect(popup().exists()).toBe(false)
      expect(line()).toBe('e4')
    })
  })

  describe('a branch', () => {
    const WHITE = { e4: { e5: { Nf3: {} }, c5: { Nf3: {}, c3: {} } }, d4: {} }

    it('trains from the move chosen in the repertoire, and keeps to its lines', async () => {
      await open(WHITE)
      await click('Train a random line')
      await click('Expand responses to e4')
      const move = wrapper.find('[data-tree-path="e4/c5"]')
      await move.trigger('click')
      await flushPromises()
      expect(store.mode).toBe('train')
      expect(line()).toBe('e4 c5')
      expect(wrapper.text()).toContain('2 of 2 lines left')
      expect(wrapper.text()).toContain('Only lines after 1. e4 c5')
      expect(button('Undo last move')?.attributes('disabled')).toBeDefined()

      await click('Whole repertoire')
      expect(line()).toBe('')
      expect(wrapper.text()).toContain('4 of 4 lines left')
    })

    it('trains from the position shown in replay', async () => {
      await open(WHITE)
      store.navigateToPosition(['e4', 'c5'], 'white')
      await flushPromises()
      await click('Train from here')
      expect(line()).toBe('e4 c5')
    })

    it('says so when nothing follows the chosen move', async () => {
      await open(WHITE)
      await click('Train a random line')
      await wrapper.find('[data-tree-path="d4"]').trigger('click')
      await flushPromises()
      expect(document.body.textContent).toContain('This line ends here')
      expect(store.mode).toBe('train')
    })
  })

  it.each(['Replay', 'Edit', 'Explore'])('goes on from the same move after %s', async (mode) => {
    await open({ e4: { e5: { Nf3: { Nc6: { Bb5: {} } } } } })
    await click('Train')
    await play('e2e4')
    await play('a2a3')
    await click(mode)
    if (mode === 'Replay') await click('First move')
    await click('Train')
    expect(line()).toBe('e4 e5')
    await play('g1f3')
    await play('f1b5')
    expect(popup().text()).toContain('1 mistake.')
  })

  it('goes on after the repertoire was browsed and a pending answer was dropped', async () => {
    await open({ e4: { e5: { Nf3: {} } } })
    await click('Train')
    wrapper.findComponent({ name: 'TheChessboard' }).vm.$emit('move', { from: 'e2', to: 'e4' })
    await flushPromises()
    await click('Replay')
    store.navigateToPosition(['e4', 'e5', 'Nf3'], 'white')
    await flushPromises()
    await click('Train')
    vi.advanceTimersByTime(300)
    expect(line()).toBe('e4 e5')
  })

  it('draws another line when the one in training is deleted', async () => {
    await open({ e4: { e5: { Nf3: {} } }, d4: {} })
    vi.spyOn(Math, 'random').mockReturnValue(0)
    await click('Train a random line')
    await play('e2e4')
    await click('Delete e4')
    await click('Delete line')
    expect(store.mode).toBe('train')
    await play('d2d4')
    expect(popup().text()).toContain('Line complete!')
  })

  it('brings back cancelled opponent moves only after all of them were seen', async () => {
    await open({ e4: { e5: { Nf3: {} }, c5: { Nf3: {} }, e6: { d4: {} } } })
    await click('Train')
    const seen: string[] = []
    await play('e2e4')
    for (let reply = 0; reply < 6; reply += 1) {
      seen.push(store.currentLine[1])
      expect(button('Cancel opponent move')?.attributes('disabled')).toBeUndefined()
      await click('Cancel opponent move')
      vi.advanceTimersByTime(300)
      await flushPromises()
    }
    expect(seen.slice(0, 3).sort()).toEqual(['c5', 'e5', 'e6'])
    seen.forEach((move, index) => expect(move).not.toBe(seen[index + 1]))
    await play(store.currentLine[1] === 'e6' ? 'd2d4' : 'g1f3')
    expect(popup().exists()).toBe(true)
  })

  it('cannot cancel the only reply of the opponent', async () => {
    await open({ e4: { e5: { Nf3: {} } } })
    await click('Train')
    await play('e2e4')
    expect(button('Cancel opponent move')?.attributes('disabled')).toBeDefined()
  })

  it('shows the piece first, then the move', async () => {
    await open({ e4: {} })
    await click('Train')
    await click('Hint')
    expect(config().drawable.shapes).toEqual([{ orig: 'e2', brush: 'green' }])
    await click('Solution')
    expect(config().drawable.shapes).toEqual([{ orig: 'e2', dest: 'e4', brush: 'green' }])
    expect(button('Solution')?.attributes('disabled')).toBeDefined()
    await play('e2e4')
    expect(config().drawable.shapes).toEqual([])
    expect(popup().text()).toContain('1 mistake.')
  })

  it("highlights the opponent's last move again after a wrong move", async () => {
    await open({ e4: { e5: { Nf3: {} } } })
    await click('Train')
    await play('e2e4')
    await play('a2a3')
    expect(config().lastMove).toEqual(['e7', 'e5'])
  })

  describe('explore', () => {
    const WHITE = { e4: { e5: { Nf3: {} } } }

    it('plays any move for both sides and saves nothing', async () => {
      await open(WHITE)
      await click('Next move')
      await click('Explore')
      await play('c7c5')
      await play('d2d4')
      expect(line()).toBe('e4 c5 d4')
      await click('Previous move')
      expect(line()).toBe('e4 c5')
      await play('d2d4')
      expect(store.repertoire.white).toEqual(WHITE)

      await click('Back to the starting point')
      expect(line()).toBe('e4')
      await play('d7d5')
      await click('Replay')
      expect(line()).toBe('e4')
      expect(store.repertoire.white).toEqual(WHITE)
    })

    it('adds the explored line on request', async () => {
      await open(WHITE)
      await click('Explore')
      expect(button('Add this line to the repertoire')?.attributes('disabled')).toBeDefined()
      await play('d2d4')
      await play('d7d5')
      await click('Add this line to the repertoire')
      expect(store.repertoire.white).toEqual({ ...WHITE, d4: { d5: {} } })
      await click('Replay')
      expect(line()).toBe('d4 d5')
    })

    it('does not show the rest of the line in training', async () => {
      await open(WHITE)
      await click('Train')
      await play('e2e4')
      await click('Explore')
      expect(wrapper.findAll('.move-list button').map((item) => item.text())).toEqual(['e4', 'e5'])
    })
  })
})
