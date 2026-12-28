import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import MostPlayedPanel from '../MostPlayedPanel.vue'
import { setLichessToken } from '../../composables/lichessToken'

const answer = (d3: number) => ({
  white: 100 - d3,
  draws: 0,
  black: d3,
  moves: [
    { san: 'Nxe5', white: 100 - d3, draws: 0, black: 0 },
    { san: 'd3', white: 0, draws: 0, black: d3 },
  ],
})

describe('MostPlayedPanel', () => {
  let wrapper: VueWrapper

  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => Response.json(answer(url.includes('/masters') ? 6 : 39))),
    )
    wrapper = mount(MostPlayedPanel)
  })

  afterEach(() => {
    wrapper.unmount()
    setLichessToken('')
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  const rows = () =>
    wrapper.findAll('tbody tr').map((row) => row.findAll('th, td').map((cell) => cell.text()))
  const wait = () => vi.advanceTimersByTimeAsync(1000)

  it('shows the masters, then both once there is a token', async () => {
    await wrapper.find('[role="switch"]').setValue(true)
    await wait()
    expect(rows()).toEqual([
      ['Nxe5', '94%'],
      ['d3', '6%'],
    ])
    expect(fetch).toHaveBeenCalledTimes(1)

    await wrapper.find('form input').setValue(' lip_abc ')
    await wrapper.find('form').trigger('submit')
    await wait()
    expect(rows()).toEqual([
      ['Nxe5', '94%', '61%'],
      ['d3', '6%', '39%'],
    ])
    expect(localStorage.getItem('lichessToken')).toBe('lip_abc')

    await wrapper.find('.forget').trigger('click')
    await wait()
    expect(rows()[1]).toEqual(['d3', '6%'])
    expect(localStorage.getItem('lichessToken')).toBe(null)
  })
})
