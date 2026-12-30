import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import HomeView from '../HomeView.vue'
import { useLibraryStore } from '../../stores/library'
import { useRepertoireStore } from '../../stores/repertoire'
import { useTrainingDraw } from '../../stores/trainingDraw'

vi.mock('vue3-chessboard', () => ({
  TheChessboard: {
    name: 'TheChessboard',
    template: '<div></div>',
    props: ['boardConfig', 'reactiveConfig'],
    emits: ['board-created', 'move'],
  },
}))

const SQUARES: Record<string, string> = { e4: 'e2e4', d4: 'd2d4', c5: 'c7c5', d5: 'd7d5' }

describe('a session over several repertoires', () => {
  let wrapper: VueWrapper
  let store: ReturnType<typeof useRepertoireStore>
  let ids: Record<'white' | 'black' | 'other', string>

  beforeEach(async () => {
    vi.useFakeTimers()
    localStorage.clear()
    setActivePinia(createPinia())
    store = useRepertoireStore()
    const library = useLibraryStore()
    ids = {
      white: library.add('White file', { white: { e4: {} }, black: {} }),
      black: library.add('Black file', { white: {}, black: { e4: { c5: {} } } }),
      other: library.add('Other file', { white: { d4: {} }, black: {} }),
    }
    localStorage.setItem('repertoire:broken', '{"name":"Broken file"}')
    library.setOpen(ids.white)
    wrapper = mount(HomeView, { attachTo: document.body })
    await flushPromises()
  })

  afterEach(() => {
    wrapper.unmount()
    vi.useRealTimers()
  })

  const button = (label: string) => wrapper.findAll('button').find((item) => item.text() === label)

  async function click(label: string) {
    const target = button(label)
    if (!target) throw new Error(`No button "${label}"`)
    await target.trigger('click')
    await flushPromises()
  }

  async function start(...unwanted: string[]) {
    await click('Train several repertoires')
    for (const id of unwanted) await wrapper.find(`.choices input[value="${id}"]`).setValue(false)
    await click('Start session')
    await wait()
  }

  async function wait() {
    vi.advanceTimersByTime(300)
    await flushPromises()
  }

  async function play(move: string) {
    wrapper
      .findComponent({ name: 'TheChessboard' })
      .vm.$emit('move', { from: move.slice(0, 2), to: move.slice(2) })
    await flushPromises()
    await wait()
  }

  /** Finish the line on the board, and return the repertoire it was from. */
  async function finishLine(mistakes = 0) {
    const open = useLibraryStore().openId
    for (let count = 0; count < mistakes; count += 1)
      await play(store.currentColor === 'white' ? 'a2a3' : 'a7a6')
    const answer = { [ids.white]: 'e4', [ids.black]: 'c5', [ids.other]: 'd4' }[open]
    await play(SQUARES[answer])
    return open
  }

  const orientation = () =>
    wrapper.findComponent({ name: 'TheChessboard' }).props('boardConfig').orientation
  const cells = () =>
    wrapper.findAll('.popup tbody tr').map((row) => row.findAll('th, td').map((c) => c.text()))

  it('draws every line of the chosen repertoires, each on its own side', async () => {
    await start(ids.other)
    expect(wrapper.text()).toContain('2 of 2 lines left')
    const seen: string[] = []
    for (let line = 0; line < 2; line += 1) {
      expect(orientation()).toBe(useLibraryStore().openId === ids.black ? 'black' : 'white')
      expect(store.mode).toBe('train')
      seen.push(await finishLine())
      await click('Yes')
      await wait()
    }
    expect(seen.sort()).toEqual([ids.white, ids.black].sort())
    expect(wrapper.find('.popup').text()).toContain('Session complete!')

    await click('Start again')
    expect(wrapper.text()).toContain('2 of 2 lines left')
    expect(useTrainingDraw().results).toEqual([])
  })

  it('cannot choose a damaged repertoire, nor none at all', async () => {
    await click('Train several repertoires')
    const boxes = wrapper.findAll<HTMLInputElement>('.choices input')
    expect(boxes.filter(({ element }) => element.checked)).toHaveLength(3)
    expect(wrapper.find('.choices input[value="broken"]').attributes('disabled')).toBeDefined()
    for (const box of boxes) if (box.element.checked) await box.setValue(false)
    await click('Start session')
    expect(wrapper.find('.dialog').text()).toContain('Choose at least one repertoire.')
  })

  it('shows how each repertoire went, and opens a missed line in Replay', async () => {
    await start(ids.other)
    for (let line = 0; line < 2; line += 1) {
      const isBlack = useLibraryStore().openId === ids.black
      await finishLine(isBlack ? 2 : 0)
      await click('Yes')
      await wait()
    }
    expect(cells().sort()).toEqual([
      ['Black file', '1', '0%', '2'],
      ['White file', '1', '100%', '0'],
    ])
    expect(wrapper.find('.total').text()).toContain('50%')
    expect(wrapper.findAll('.missed button')).toHaveLength(1)
    await wrapper.find('.missed button').trigger('click')
    await flushPromises()
    expect(store.mode).toBe('replay')
    expect(useLibraryStore().openId).toBe(ids.black)
    expect(store.currentColor).toBe('black')
    expect(wrapper.findAll('.move-list button').map((item) => item.text())).toEqual(['e4', 'c5'])
  })

  it('can end before every line is done, go on, and count a line once', async () => {
    await start()
    expect(button('End session')?.attributes('disabled')).toBeDefined()
    await finishLine(1)
    await click('Look at the board')
    await click('Replay')
    await click('Train')
    await click('End session')
    expect(wrapper.find('.popup').text()).toContain('Session results')
    expect(useTrainingDraw().results).toHaveLength(1)
    await click('Look at the board')
    expect(wrapper.find('.popup').exists()).toBe(false)

    await click('Train a random line')
    await wait()
    await finishLine()
    expect(wrapper.find('.popup').text()).toContain('Line complete!')
    expect(useTrainingDraw().results).toHaveLength(1)
    expect(useTrainingDraw().results[0].mistakes).toBe(0)
  })

  it('still asks about the line that was going on when the results were shown', async () => {
    await start(ids.black)
    await finishLine()
    await click('No')
    await click('End session')
    await click('Look at the board')
    await finishLine()
    expect(wrapper.find('.popup').text()).toContain('Line complete!')
  })

  it('goes back to one repertoire when another is opened by hand', async () => {
    await start()
    const draw = useTrainingDraw()
    const { openId } = useLibraryStore()
    store.openRepertoire(openId === ids.other ? ids.white : ids.other)
    await flushPromises()
    expect(draw.several).toEqual([])
    expect(wrapper.text()).toContain('1 of 1 lines left')
  })

  it('goes back to the open repertoire with "Only this repertoire"', async () => {
    await start()
    const { openId } = useLibraryStore()
    await click('Only this repertoire')
    expect(useLibraryStore().openId).toBe(openId)
    expect(wrapper.text()).toContain('1 of 1 lines left')
  })
})
