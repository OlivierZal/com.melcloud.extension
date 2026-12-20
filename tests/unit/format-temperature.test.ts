import { describe, expect, it } from 'vitest'

import { formatTemperature } from '../../lib/format-temperature.mts'

const NON_BREAKING_SPACE = '\u{A0}'

describe(formatTemperature, () => {
  it.each([
    [20, `20${NON_BREAKING_SPACE}°C`],
    [null, `null${NON_BREAKING_SPACE}°C`],
  ])('should format %j with a non-breaking space', (value, expected) => {
    expect(formatTemperature(value)).toBe(expected)
  })
})
