import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import RepertoireLibrary from '../RepertoireLibrary.vue'
import { useLibraryStore } from '../../stores/library'
import { useRepertoireStore } from '../../stores/repertoire'

const ONE = { white: { e4: {} }, black: {} }
const TWO = { white: { d4: { d5: {} } }, black: {} }
const file = (name: string, content: unknown) => ({
  name,
  text: async () => (typeof content === 'string' ? content : JSON.stringify(content)),
})

describe('RepertoireLibrary', () => {
  let wrapper: VueWrapper
  const invoke = vi.fn()

  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    const library = useLibraryStore()
    useRepertoireStore().openRepertoire(library.add('One', ONE))
    invoke.mockReset().mockResolvedValue(true)
    vi.stubGlobal('process', { ...process, versions: { ...process.versions, electron: '39' } })
    vi.stubGlobal('require', () => ({ ipcRenderer: { invoke } }))
    wrapper = mount(RepertoireLibrary)
  })
  afterEach(() => {
    wrapper.unmount()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  async function click(label: string) {
    const button = wrapper
      .findAll('button')
      .find((item) => item.text() === label || item.attributes('aria-label') === label)
    if (!button) throw new Error(`No button "${label}"`)
    await button.trigger('click')
    await flushPromises()
  }
  async function importFiles(...files: object[]) {
    const input = wrapper.find('input[type="file"]')
    Object.defineProperty(input.element, 'files', { value: files, configurable: true })
    await input.trigger('change')
    await flushPromises()
  }
  async function enterName(name: string, confirm: string) {
    await wrapper.find('.dialog input').setValue(name)
    await click(confirm)
  }
  const names = () => wrapper.findAll('option').map((option) => option.text())
  const shown = () => wrapper.find<HTMLSelectElement>('select').element.selectedOptions[0]?.text
  const feedback = () => wrapper.emitted('feedback')?.at(-1)
  const contentOf = (name: string) => {
    const library = useLibraryStore()
    return library.read(library.entries.find((entry) => entry.name === name)?.id ?? '')
  }

  describe('import', () => {
    it('adds each file under its name, and opens the first', async () => {
      await importFiles(file('Sicilian.json', TWO), file('French.json', ONE))
      expect(names()).toEqual(['French', 'One', 'Sicilian'])
      expect(shown()).toBe('Sicilian')
      expect(useRepertoireStore().repertoire).toEqual(TWO)
      expect(feedback()).toEqual(['success', '2 repertoires imported.'])
    })

    it('names the files that are not valid, and imports the others', async () => {
      await importFiles(
        file('bad.json', '{'),
        file('illegal.json', { white: { e5: {} }, black: {} }),
        file('Two.json', TWO),
      )
      expect(names()).toEqual(['One', 'Two'])
      expect(feedback()?.[0]).toBe('error')
      expect(feedback()?.[1]).toMatch(/bad\.json.*illegal\.json.*1 repertoire imported/)
    })

    it('can replace a repertoire of the same name', async () => {
      await importFiles(file('One.json', TWO), file('Two.json', ONE))
      expect(contentOf('One')).toEqual(ONE)
      await click('Replace')
      expect(names()).toEqual(['One', 'Two'])
      expect(contentOf('One')).toEqual(TWO)
      expect(useRepertoireStore().repertoire).toEqual(TWO)
    })

    it('can keep both', async () => {
      await importFiles(file('One.json', TWO))
      await click('Keep both')
      expect(names()).toEqual(['One', 'One (2)'])
      expect(contentOf('One')).toEqual(ONE)
      expect(contentOf('One (2)')).toEqual(TWO)
    })

    it('loses none of two files with the same name', async () => {
      await importFiles(file('One.json', TWO), file('One.json', { white: { c4: {} }, black: {} }))
      await click('Replace')
      expect(contentOf('One')).toEqual(TWO)
      expect(contentOf('One (2)').white).toEqual({ c4: {} })
    })

    it('says so when the storage is full', async () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('quota exceeded')
      })
      await importFiles(file('Two.json', TWO))
      expect(feedback()).toEqual(['error', 'quota exceeded'])
      expect(useRepertoireStore().repertoire).toEqual(ONE)
    })
  })

  describe('export', () => {
    it('gives back the same repertoire, under the same name', async () => {
      // Electron copies the message with the structured clone algorithm, which refuses Vue proxies.
      invoke.mockImplementation(async (_channel, payload) => Boolean(structuredClone(payload)))
      await click('Export')
      const { data, fileName } = invoke.mock.calls[0][1]
      expect(fileName).toBe('One.json')
      expect(JSON.parse(data)).toEqual(ONE)
      expect(feedback()).toEqual(['success', 'Repertoire exported.'])
    })

    it('does not report success when the save dialog is cancelled', async () => {
      invoke.mockResolvedValue(false)
      await click('Export')
      expect(feedback()).toBe(undefined)
    })

    it('puts everything in one file, which can be imported', async () => {
      await importFiles(file('Two.json', TWO))
      await click('Export all')
      const { data } = invoke.mock.calls[0][1]

      wrapper.unmount()
      localStorage.clear()
      setActivePinia(createPinia())
      wrapper = mount(RepertoireLibrary)
      await importFiles(file('backup.json', data))
      expect(names()).toEqual(['One', 'Two'])
      expect(contentOf('One')).toEqual(ONE)
      expect(contentOf('Two')).toEqual(TWO)
    })

    it('leaves nothing out of a backup in silence', async () => {
      localStorage.setItem('repertoire:x', '{"name":"Broken","white":{"e5":{}},"black":{}}')
      useLibraryStore().rename(useLibraryStore().openId, 'One')
      await click('Export all')
      expect(invoke).not.toHaveBeenCalled()
      expect(feedback()?.[1]).toContain('Broken')
    })
  })

  it('creates an empty repertoire, and renames it', async () => {
    await click('New')
    await enterName('One', 'Create')
    expect(wrapper.find('.form-error').text()).toBe('This name is taken.')
    await enterName('Caro-Kann', 'Create')
    expect(shown()).toBe('Caro-Kann')
    expect(useRepertoireStore().repertoire).toEqual({ white: {}, black: {} })

    await click('Rename repertoire')
    await enterName('Panov', 'Rename')
    expect(names()).toEqual(['One', 'Panov'])
    expect(shown()).toBe('Panov')
  })

  it('opens the chosen repertoire, and stays on the open one when that fails', async () => {
    await importFiles(file('Two.json', TWO))
    const select = wrapper.find('select')
    const one = useLibraryStore().entries[0].id
    await select.setValue(one)
    expect(useRepertoireStore().repertoire).toEqual(ONE)

    const two = useLibraryStore().entries[1].id
    localStorage.setItem(`repertoire:${two}`, '{')
    await select.setValue(two)
    await flushPromises()
    expect(shown()).toBe('One')
    expect(feedback()?.[0]).toBe('error')
  })

  it('deletes only after a confirmation, and leaves an empty repertoire at the end', async () => {
    await importFiles(file('Two.json', TWO))
    await click('Delete repertoire')
    await click('Keep repertoire')
    expect(names()).toEqual(['One', 'Two'])

    await click('Delete repertoire')
    await wrapper.find('.dialog .danger').trigger('click')
    await flushPromises()
    expect(names()).toEqual(['One'])
    expect(useRepertoireStore().repertoire).toEqual(ONE)

    await click('Delete repertoire')
    await wrapper.find('.dialog .danger').trigger('click')
    await flushPromises()
    expect(names()).toEqual(['My repertoire'])
    expect(useRepertoireStore().repertoire).toEqual({ white: {}, black: {} })
  })
})
