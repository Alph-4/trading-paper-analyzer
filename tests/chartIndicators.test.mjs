import assert from 'node:assert/strict'
import test from 'node:test'
import { createIndicatorCalculator } from '../src/lib/chartIndicators.ts'

const base = { id: 'indicator', color: '#ffffff', width: 2, visible: true, source: 'close' }
const candle = (time, close, open = close) => ({ time, open, high: Math.max(open, close), low: Math.min(open, close), close, volume: 1 })

test('EMA seeds from the selected source and replaces an unfinished candle', () => {
  const update = createIndicatorCalculator({ ...base, kind: 'EMA', period: 3, source: 'open' })
  assert.deepEqual(update(candle(1, 14, 2)), { time: 1 })
  assert.deepEqual(update(candle(2, 15, 4)), { time: 2 })
  assert.equal(update(candle(3, 16, 6)).value, 4)
  assert.equal(update(candle(3, 16, 9)).value, 5)
  assert.equal(update(candle(4, 17, 10)).value, 7.5)
})

test('RSI uses Wilder smoothing and never counts a second tick as another candle', () => {
  const update = createIndicatorCalculator({ ...base, kind: 'RSI', period: 2, lower: 30, upper: 70 })
  assert.deepEqual(update(candle(1, 10)), { time: 1 })
  assert.deepEqual(update(candle(2, 12)), { time: 2 })
  assert.ok(Math.abs(update(candle(3, 11)).value - 100 * 2 / 3) < 1e-10)
  assert.equal(update(candle(3, 10)).value, 50)
  assert.equal(update(candle(4, 12)).value, 75)
})

test('RSI handles a flat window and one-sided price movements', () => {
  const valueFor = (prior, current) => {
    const update = createIndicatorCalculator({ ...base, kind: 'RSI', period: 2, lower: 30, upper: 70 })
    update(candle(1, 10))
    update(candle(2, prior))
    return update(candle(3, current)).value
  }
  assert.equal(valueFor(10, 10), 50)
  assert.equal(valueFor(11, 12), 100)
  assert.equal(valueFor(9, 8), 0)
})
