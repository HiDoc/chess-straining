import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useChessGame } from '../useChessGame'
import { useTrainingSession } from '../useTrainingSession'
import { useRepertoireStore } from '../../stores/repertoire'

describe('useTrainingSession mode contracts', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('keeps replay read-only until training is explicitly selected', () => {
    const game = useChessGame()
    const store = useRepertoireStore()
    store.repertoire.white = { e4: { e5: {} }, d4: {} }
    const session = useTrainingSession(game, store)

    expect(session.mode.value).toBe('replay')
    expect(session.handlePlayerMove('e4', game.currentFen.value).success).toBe(false)

    session.setMode('train')
    session.setTrainingLine(['e4', 'e5'])
    expect(session.handlePlayerMove('d4', game.currentFen.value).success).toBe(false)
    expect(session.handlePlayerMove('e4', game.currentFen.value).success).toBe(true)
  })

  it('rolls back a completed player and opponent exchange', () => {
    const game = useChessGame()
    const store = useRepertoireStore()
    store.repertoire.white = { e4: { e5: {} } }
    store.mode = 'train'
    const session = useTrainingSession(game, store)

    game.makeMoveByNotation('e4')
    store.makeMove('e4')
    game.makeMoveByNotation('e5')
    store.makeMove('e5')

    session.rollback()

    expect(store.currentLine).toEqual([])
    expect(game.currentTurn.value).toBe('white')
  })
})
