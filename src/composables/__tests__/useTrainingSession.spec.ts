import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useChessGame } from '../useChessGame'
import { useTrainingSession } from '../useTrainingSession'
import { useRepertoireStore } from '../../stores/repertoire'

describe('useTrainingSession', () => {
  let game: ReturnType<typeof useChessGame>
  let store: ReturnType<typeof useRepertoireStore>
  let session: ReturnType<typeof useTrainingSession>

  beforeEach(() => {
    setActivePinia(createPinia())
    game = useChessGame()
    store = useRepertoireStore()
    store.mode = 'train'
    store.repertoire.white = { e4: { e5: { Nf3: {} } }, d4: {} }
    store.repertoire.black = { e4: { e5: {} } }
    session = useTrainingSession(game, store)
  })

  it('reads color and mode from the store', () => {
    expect(session.mode.value).toBe('train')
    expect(session.currentColor.value).toBe('white')
    store.currentColor = 'black'
    expect(session.currentColor.value).toBe('black')
  })

  it('accepts and records a valid training move', () => {
    const makeMove = vi.spyOn(store, 'makeMove')
    const result = session.handlePlayerMove('e4', game.currentFen.value)

    expect(result).toMatchObject({ success: true, continueTraining: true })
    expect(makeMove).toHaveBeenCalledWith('e4')
  })

  it('rejects a move outside the repertoire', () => {
    const result = session.handlePlayerMove('c4', game.currentFen.value)

    expect(result).toMatchObject({ success: false, undoRequired: true })
    expect(store.currentLine).toEqual([])
  })

  it('validates a fixed training line instead of sibling branches', () => {
    session.setTrainingLine(['e4', 'e5'])
    expect(session.handlePlayerMove('d4', game.currentFen.value).success).toBe(false)
    expect(session.handlePlayerMove('e4', game.currentFen.value).success).toBe(true)
    expect(session.expectedMove()).toBe('e5')
  })

  it('allows legal moves and records them in edit mode', () => {
    session.setMode('edit')
    const addMove = vi.spyOn(store, 'addMoveToRepertoire')
    const result = session.handlePlayerMove('c4', game.currentFen.value)

    expect(result.success).toBe(true)
    expect(addMove).toHaveBeenCalledWith([], 'c4')
    expect(store.currentLine).toEqual(['c4'])
  })

  it('keeps replay read-only', () => {
    session.setMode('replay')
    expect(session.handlePlayerMove('e4', game.currentFen.value).success).toBe(false)
    expect(store.currentLine).toEqual([])
  })

  it('reports completion for a selected line only at its leaf', () => {
    session.setTrainingLine(['e4', 'e5'])
    expect(session.shouldShowLineComplete()).toBe(false)
    store.currentLine = ['e4', 'e5']
    expect(session.shouldShowLineComplete()).toBe(true)
  })

  it('lists the selected next move, excluding metadata', () => {
    session.setTrainingLine(['e4', 'e5'])
    expect(session.getAvailableMoves()).toEqual(['e4'])
    session.setTrainingLine(null)
    store.repertoire.white = { name: 'line', e4: {}, d4: {} }
    expect(session.getAvailableMoves()).toEqual(['e4', 'd4'])
  })

  it('rolls back a completed player and opponent exchange', () => {
    game.makeMoveByNotation('e4')
    store.makeMove('e4')
    game.makeMoveByNotation('e5')
    store.makeMove('e5')

    session.rollback()

    expect(store.currentLine).toEqual([])
    expect(game.currentTurn.value).toBe('white')
  })

  it('rolls back only the player move while a response is pending', () => {
    game.makeMoveByNotation('e4')
    store.makeMove('e4')

    session.rollback()

    expect(store.currentLine).toEqual([])
    expect(game.currentTurn.value).toBe('white')
  })

  it('undoes one ply in edit mode', () => {
    session.setMode('edit')
    game.makeMoveByNotation('d4')
    store.makeMove('d4')

    session.rollback()

    expect(store.currentLine).toEqual([])
    expect(game.currentTurn.value).toBe('white')
  })

  it('does not undo the opening reply before black has played', () => {
    store.currentColor = 'black'
    game.makeMoveByNotation('e4')
    store.makeMove('e4')

    session.rollback()

    expect(store.currentLine).toEqual(['e4'])
    expect(game.currentTurn.value).toBe('black')
  })

  it('resets the game and line for a new session', () => {
    game.makeMoveByNotation('e4')
    store.makeMove('e4')
    session.startSession('black')

    expect(store.currentColor).toBe('black')
    expect(store.currentLine).toEqual([])
    expect(game.currentTurn.value).toBe('white')
  })

  it('clears game and store history when requesting a new white move', () => {
    store.currentLine = ['e4', 'e5']
    store.gameHistory = ['e4', 'e5']
    game.rebuildFromHistory(['e4', 'e5'])

    session.requestNewWhiteMove()

    expect(store.currentLine).toEqual([])
    expect(store.gameHistory).toEqual([])
    expect(game.currentTurn.value).toBe('white')
  })
})
