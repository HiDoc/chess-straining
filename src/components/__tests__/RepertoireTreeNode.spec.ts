import { afterEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import RepertoireTreeNode from '../RepertoireTreeNode.vue'

describe('RepertoireTreeNode', () => {
  let wrapper: VueWrapper

  afterEach(() => wrapper.unmount())

  it('moves past a named line with the arrow keys', async () => {
    wrapper = mount(
      {
        components: { RepertoireTreeNode },
        template: `<div class="repertoire-tree">
          <RepertoireTreeNode move="e4" :children="{ e5: {}, name: 'Open Game' }" :depth="0" :path="['e4']" :current-line="['e4', 'e5']" />
          <RepertoireTreeNode move="d4" :children="{}" :depth="0" :path="['d4']" />
        </div>`,
      },
      { attachTo: document.body },
    )
    const positions = wrapper.findAll('[data-tree-position]')
    expect(positions.map((item) => item.attributes('data-tree-path'))).toEqual(['e4', 'e4/e5', 'd4'])

    ;(positions[1].element as HTMLElement).focus()
    await positions[1].trigger('keydown', { key: 'ArrowDown' })
    expect(document.activeElement?.getAttribute('data-tree-path')).toBe('d4')
  })
})
