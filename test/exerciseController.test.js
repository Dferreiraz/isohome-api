import test from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizeAlternativeIds,
  normalizeExerciseId,
  parseIncludeArchived,
} from '../src/utils/exerciseValidation.js'
import { parseOptionalBoolean, parseOptionalInt } from '../src/utils/parsers.js'

test('normalizeExerciseId aceita slug e UUID', () => {
  assert.equal(normalizeExerciseId('wall-sit'), 'wall-sit')
  assert.equal(
    normalizeExerciseId('  123e4567-e89b-12d3-a456-426614174000  '),
    '123e4567-e89b-12d3-a456-426614174000',
  )
  assert.equal(normalizeExerciseId('agachamento_livre'), 'agachamento_livre')
})

test('normalizeExerciseId rejeita valores inválidos', () => {
  const invalidValues = [
    undefined,
    null,
    '',
    '   ',
    'com espaço',
    '-inicio',
    'a'.repeat(101),
    42,
    ['wall-sit'],
  ]

  for (const value of invalidValues) {
    assert.equal(normalizeExerciseId(value), null)
  }
})

test('parseOptionalInt valida inteiros não-negativos', () => {
  assert.deepEqual(parseOptionalInt(undefined), { valid: true, value: null })
  assert.deepEqual(parseOptionalInt(null), { valid: true, value: null })
  assert.deepEqual(parseOptionalInt('3'), { valid: true, value: 3 })
  assert.deepEqual(parseOptionalInt(0), { valid: true, value: 0 })

  const invalidValues = [-1, 1.5, '', '   ', 'abc', true, false, NaN]

  for (const value of invalidValues) {
    assert.equal(parseOptionalInt(value).valid, false)
  }
})

test('parseOptionalBoolean aceita booleanos e strings equivalentes', () => {
  assert.deepEqual(parseOptionalBoolean(undefined), {
    valid: true,
    value: null,
  })
  assert.deepEqual(parseOptionalBoolean(true), { valid: true, value: true })
  assert.deepEqual(parseOptionalBoolean(false), { valid: true, value: false })
  assert.deepEqual(parseOptionalBoolean('true'), { valid: true, value: true })
  assert.deepEqual(parseOptionalBoolean('1'), { valid: true, value: true })
  assert.deepEqual(parseOptionalBoolean('false'), { valid: true, value: false })
  assert.deepEqual(parseOptionalBoolean('0'), { valid: true, value: false })

  assert.equal(parseOptionalBoolean('talvez').valid, false)
  assert.equal(parseOptionalBoolean(1).valid, false)
})

test('parseIncludeArchived interpreta a query string', () => {
  assert.equal(parseIncludeArchived({}), false)
  assert.equal(parseIncludeArchived({ includeArchived: 'false' }), false)
  assert.equal(parseIncludeArchived({ includeArchived: 'true' }), true)
  assert.equal(parseIncludeArchived({ includeArchived: '1' }), true)
})

test('normalizeAlternativeIds deduplica e valida a lista', () => {
  assert.deepEqual(normalizeAlternativeIds(['a', 'b', 'a']), {
    valid: true,
    ids: ['a', 'b'],
  })
  assert.deepEqual(normalizeAlternativeIds([]), { valid: true, ids: [] })

  assert.equal(normalizeAlternativeIds('a').valid, false)
  assert.equal(normalizeAlternativeIds(['a', '']).valid, false)
  assert.equal(normalizeAlternativeIds([1]).valid, false)
})
