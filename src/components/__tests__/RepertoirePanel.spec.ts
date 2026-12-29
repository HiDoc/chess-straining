import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import RepertoirePanel from '../RepertoirePanel.vue'
import { setFrenchNotation } from '../../composables/notation'
import { REPERTOIRE_STORAGE_KEY, useRepertoireStore } from '../../stores/repertoire'

describe('RepertoirePanel export in Electron', () => {
  let wrapper: VueWrapper
  const invoke = vi.fn()

  beforeEach(() => {
    setActivePinia(createPinia())
    useRepertoireStore().importRepertoire({ white: { e4: {} }, black: {} })
    vi.stubGlobal('process', { ...process, versions: { ...process.versions, electron: '39' } })
    vi.stubGlobal('require', () => ({ ipcRenderer: { invoke } }))
    wrapper = mount(RepertoirePanel)
  })

  afterEach(() => {
    wrapper.unmount()
    vi.unstubAllGlobals()
  })

  async function exportFile() {
    await wrapper
      .findAll('button')
      .find((item) => item.text() === 'Export JSON')
      ?.trigger('click')
    await wrapper
      .findAll('button')
      .find((item) => item.text() === 'Export')
      ?.trigger('click')
    await flushPromises()
  }

  it('sends data that Electron can clone', async () => {
    // Electron copies the message with the structured clone algorithm, which refuses Vue proxies.
    invoke.mockImplementation(async (_channel, payload) => Boolean(structuredClone(payload)))
    await exportFile()
    expect(wrapper.find('.feedback').text()).toBe('Repertoire exported.')
  })

  it('does not report success when the save dialog is cancelled', async () => {
    invoke.mockResolvedValue(false)
    await exportFile()
    expect(wrapper.text()).not.toContain('Repertoire exported.')
  })
})

describe('RepertoirePanel lines', () => {
  let wrapper: VueWrapper
  let store: ReturnType<typeof useRepertoireStore>

  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    store = useRepertoireStore()
  })

  afterEach(() => {
    wrapper.unmount()
    setFrenchNotation(false)
    vi.restoreAllMocks()
  })

  function open(white: object, line: string[] = []) {
    store.importRepertoire({ white, black: { d4: { d5: {} } } })
    store.navigateToPosition(line, 'white')
    wrapper = mount(RepertoirePanel)
  }

  async function click(label: string) {
    const button = wrapper
      .findAll('button')
      .find((item) => item.text() === label || item.attributes('aria-label') === label)
    if (!button) throw new Error(`No button "${label}"`)
    await button.trigger('click')
    await flushPromises()
  }

  async function addMove(button: string, move: string) {
    await click(button)
    await wrapper.find('.dialog input').setValue(move)
    await click('Add move')
  }

  const saved = () => JSON.parse(localStorage.getItem(REPERTOIRE_STORAGE_KEY) ?? 'null')

  describe('adding', () => {
    it('adds the first move of an empty repertoire', async () => {
      open({})
      await addMove('Add first move', 'e4')
      expect(saved().white).toEqual({ e4: {} })
      expect(wrapper.find('.feedback').text()).toBe('Added e4.')
      expect(wrapper.find('.dialog').exists()).toBe(false)
    })

    it('adds a response beside the ones already there, and goes to it', async () => {
      open({ e4: { e5: { Nf3: {} } } }, ['e4'])
      await addMove('Add move after 1. e4', 'c5')
      expect(saved().white).toEqual({ e4: { e5: { Nf3: {} }, c5: {} } })
      expect(store.currentLine).toEqual(['e4', 'c5'])
    })

    it('types a line move after move', async () => {
      open({})
      await addMove('Add first move', 'e4')
      await addMove('Add move after 1. e4', 'e5')
      await addMove('Add move after 1… e5', 'Nf3')
      expect(saved().white).toEqual({ e4: { e5: { Nf3: {} } } })
    })

    it('is not offered in training, nor for a position outside the repertoire', async () => {
      open({ e4: {} }, ['e4'])
      const button = () => wrapper.findAll('button').find((item) => item.text().startsWith('Add'))
      expect(button()?.element.disabled).toBe(false)
      store.currentLine = ['e4', 'c5']
      await flushPromises()
      expect(button()?.element.disabled).toBe(true)
      store.mode = 'train'
      await flushPromises()
      expect(button()).toBe(undefined)
    })

    it('keeps the line below a move that is added again', async () => {
      open({ e4: { e5: { Nf3: {} } } }, ['e4'])
      await addMove('Add move after 1. e4', 'e5')
      expect(saved().white).toEqual({ e4: { e5: { Nf3: {} } } })
    })

    it.each(['e4', 'Ke2', 'hello', 'name', ''])('refuses "%s" as an answer to e4', async (move) => {
      open({ e4: {} }, ['e4'])
      const before = JSON.stringify(store.repertoire)
      await addMove('Add move after 1. e4', move)
      expect(wrapper.find('.form-error').exists()).toBe(true)
      expect(JSON.stringify(store.repertoire)).toBe(before)
      expect(saved()).toBe(null)
    })

    it('adds nothing when cancelled', async () => {
      open({ e4: {} }, ['e4'])
      await click('Add move after 1. e4')
      await wrapper.find('.dialog input').setValue('e5')
      await click('Cancel')
      expect(store.repertoire.white).toEqual({ e4: {} })
    })

    it('does not keep a move it could not save', async () => {
      open({ e4: {} }, ['e4'])
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('quota exceeded')
      })
      await addMove('Add move after 1. e4', 'e5')
      expect(wrapper.text()).toContain('quota exceeded')
      expect(store.repertoire.white).toEqual({ e4: {} })
    })
  })

  describe('removing', () => {
    it('removes a move with everything below it, and nothing else', async () => {
      open({ e4: { e5: { Nf3: {} }, c5: {}, name: 'King pawn' }, d4: {} }, ['e4', 'c5'])
      await click('Delete e5')
      await click('Delete line')
      expect(saved()).toEqual({
        white: { e4: { c5: {}, name: 'King pawn' }, d4: {} },
        black: { d4: { d5: {} } },
      })
      expect(store.currentLine).toEqual(['e4', 'c5'])
    })

    it('goes back to the move before when the current line is removed', async () => {
      open({ e4: { e5: { Nf3: {} } } }, ['e4', 'e5', 'Nf3'])
      await click('Delete e5')
      await click('Delete line')
      expect(store.currentLine).toEqual(['e4'])
    })

    it('can remove the last line, and stays empty after a reload', async () => {
      open({ e4: {} }, ['e4'])
      await click('Delete e4')
      await click('Delete line')
      expect(wrapper.text()).toContain('No white lines yet')
      setActivePinia(createPinia())
      const reloaded = useRepertoireStore()
      await reloaded.loadRepertoire()
      expect(reloaded.repertoire.white).toEqual({})
    })

    it('asks first, and removes nothing when the line is kept', async () => {
      open({ e4: { e5: {} } }, ['e4'])
      await click('Delete e4')
      expect(wrapper.find('.dialog').text()).toContain('every response')
      await click('Keep line')
      expect(store.repertoire.white).toEqual({ e4: { e5: {} } })
    })

    it('does not remove a line when it could not save', async () => {
      open({ e4: {}, d4: {} })
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('quota exceeded')
      })
      await click('Delete e4')
      await click('Delete line')
      expect(wrapper.text()).toContain('quota exceeded')
      expect(store.repertoire.white).toEqual({ e4: {}, d4: {} })
    })
  })

  describe('notes', () => {
    async function writeNote(button: string, text: string) {
      await click(button)
      await wrapper.find('.dialog input').setValue(text)
      await click('Save note')
    }

    it('shows the whole note under its move, and can remove it', async () => {
      open({ e4: { e5: {} } }, ['e4'])
      await writeNote('Add a note on e4', 'Watch out for f7')
      expect(saved().white).toEqual({ e4: { e5: {}, name: 'Watch out for f7' } })
      expect(wrapper.find('.note').text()).toBe('Watch out for f7')

      await writeNote('Edit the note on e4', ' ')
      expect(saved().white).toEqual({ e4: { e5: {} } })
      expect(wrapper.find('.note').exists()).toBe(false)
    })

    it('keeps the old note when the new one could not be saved', async () => {
      open({ e4: { name: 'old' } }, ['e4'])
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('quota exceeded')
      })
      await writeNote('Edit the note on e4', 'new')
      expect(store.repertoire.white).toEqual({ e4: { name: 'old' } })
      expect(wrapper.text()).toContain('Could not save the note')
    })
  })

  it('reads and shows French moves, and saves them in English', async () => {
    setFrenchNotation(true)
    open({ e4: { e5: {} } }, ['e4', 'e5'])
    await addMove('Add move after 1… e5', 'Cf3')
    expect(saved().white).toEqual({ e4: { e5: { Nf3: {} } } })
    expect(wrapper.find('.feedback').text()).toBe('Added Cf3.')
    expect(wrapper.text()).toContain('Cf3')
    await wrapper.find('input[type="search"]').setValue('cf3')
    expect(wrapper.find('[data-tree-path="e4/e5/Nf3"]').exists()).toBe(true)
  })

  it('tells white moves from black ones', () => {
    open({ e4: { e5: { Nf3: {} } } }, ['e4', 'e5', 'Nf3'])
    expect(wrapper.findAll('.light-move').map((move) => move.text())).toEqual(['e4', 'Nf3'])
    expect(wrapper.findAll('.dark-move').map((move) => move.text())).toEqual(['e5'])
  })
})
