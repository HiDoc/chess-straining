import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import EvaluationBar from '../EvaluationBar.vue'
import { useEngineStore } from '../../stores/engine'

describe('EvaluationBar', () => {
  beforeEach(() => setActivePinia(createPinia()))

  async function show(score: string) {
    const engine = useEngineStore()
    const wrapper = mount(EvaluationBar, { props: { orientation: 'white' } })
    engine.advice = [{ score, line: ['e4'] }]
    await nextTick()
    const height = parseFloat(wrapper.find<HTMLElement>('.white-share').element.style.height)
    return { engine, wrapper, height }
  }

  it.each([
    ['0.00', 50, 50],
    ['+1.00', 55, 65],
    ['-3.00', 20, 30],
    ['#4', 100, 100],
    ['#-2', 0, 0],
  ])("turns %s into White's part of the bar", async (score, least, most) => {
    const { height } = await show(score)
    expect(height).toBeGreaterThanOrEqual(least)
    expect(height).toBeLessThanOrEqual(most)
  })

  it('names no move, and keeps the last score while the engine thinks', async () => {
    const { engine, wrapper } = await show('+0.33')
    expect(wrapper.attributes('aria-label')).toBe('Evaluation +0.33')
    expect(wrapper.text()).toBe('0.3')
    engine.advice = null
    await nextTick()
    expect(wrapper.text()).toBe('0.3')
  })
})
