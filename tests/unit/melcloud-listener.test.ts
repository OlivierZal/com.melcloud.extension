import { assertDefined, mock } from '@olivierzal/homey-kit/testing'
import { describe, expect, it, vi } from 'vitest'

import type MELCloudExtensionApp from '../../app.mts'
import type { OutdoorSource } from '../../listeners/outdoor-source.mts'
import type { Adjustment, Adjustments, HomeySettings } from '../../types.mts'
import { toAdjustments } from '../../lib/to-adjustments.mts'
import { MELCloudListener } from '../../listeners/melcloud.mts'
import { type MockDevice, createMockDevice, names } from '../mocks.ts'

// The capability listeners run their async bodies through
// fireAndForget: invoking one returns before the work lands, so tests
// flush a macrotask before asserting on the outcome.
const settleListeners = async (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 0)
  })

interface Harness {
  readonly app: MELCloudExtensionApp
  readonly attach: ReturnType<typeof vi.fn>
  readonly detach: ReturnType<typeof vi.fn>
  readonly listener: MELCloudListener
  readonly mockDevice: MockDevice
  readonly pushToUI: ReturnType<typeof vi.fn>
  readonly revertAdjustment: ReturnType<typeof vi.fn>
  readonly settingsStore: Partial<HomeySettings>
}

const createHarness = ({
  outdoorTemperature = 30,
  targetTemperature = 23,
  targetTemperatureMax,
  thermostatMode = 'cool',
}: {
  readonly outdoorTemperature?: number | null
  readonly targetTemperature?: number
  readonly targetTemperatureMax?: number
  readonly thermostatMode?: string
} = {}): Harness => {
  const mockDevice = createMockDevice({
    capabilities: ['target_temperature', 'thermostat_mode'],
    ...(targetTemperatureMax !== undefined && {
      capabilitiesOptions: {
        target_temperature: { max: targetTemperatureMax },
      },
    }),
    driverId: 'homey:app:com.mecloud:melcloud',
    id: 'ac-1',
    name: 'Living room',
    values: {
      target_temperature: targetTemperature,
      thermostat_mode: thermostatMode,
    },
  })
  const settingsStore: Partial<HomeySettings> = {}
  const pushToUI = vi.fn<(name: string, params?: unknown) => void>()
  const attach = vi.fn<() => Promise<void>>().mockResolvedValue()
  const detach = vi.fn<(listener: MELCloudListener) => void>()
  // Settling is the app's job: the listener's contract is to ask for it,
  // which is what these tests pin. The settlement itself lives in
  // `app.test.ts`, where its live-state checks belong.
  const revertAdjustment = vi
    .fn<(device: unknown) => Promise<void>>()
    .mockResolvedValue()
  // The real merge semantics, because the listener depends on them: one
  // member is written, the other kept — or seeded from the written one
  // when no record exists yet.
  const record = (deviceId: string, adjustment: Adjustment): void => {
    Object.assign(settingsStore, {
      adjustments: { ...settingsStore.adjustments, [deviceId]: adjustment },
    })
  }
  const recordComfort = vi
    .fn<(deviceId: string, previous: number) => void>()
    .mockImplementation((deviceId, previous) => {
      const { written = previous } =
        toAdjustments(settingsStore.adjustments)?.[deviceId] ?? {}
      record(deviceId, { previous, written })
    })
  const recordWrite = vi
    .fn<(deviceId: string, written: number) => void>()
    .mockImplementation((deviceId, written) => {
      const { previous = written } =
        toAdjustments(settingsStore.adjustments)?.[deviceId] ?? {}
      record(deviceId, { previous, written })
    })
  const app = mock<MELCloudExtensionApp>({
    api: {
      devices: {
        getCapabilityValue: vi
          .fn<
            (options: {
              capabilityId: string
            }) => boolean | number | string | null
          >()
          .mockImplementation(
            ({ capabilityId }) => mockDevice.values[capabilityId] ?? null,
          ),
      },
    },
    error: vi.fn<(...args: unknown[]) => void>(),
    homey: {
      settings: {
        get: (key: keyof HomeySettings): unknown => settingsStore[key] ?? null,
        set: (key: string, value: unknown): void => {
          Object.assign(settingsStore, { [key]: value })
        },
      },
    },
    names,
    pushToUI,
    recordComfort,
    recordWrite,
    revertAdjustment,
    // A getter, not a snapshot: tests mutate settingsStore mid-run and
    // the listener must see it — exactly as the real app does.
    get adjustments(): Adjustments {
      return toAdjustments(settingsStore.adjustments) ?? {}
    },
  })
  const source = mock<OutdoorSource>({
    attach,
    detach,
    value: outdoorTemperature,
  })
  const listener = new MELCloudListener(app, mockDevice.device, source)
  return {
    app,
    attach,
    detach,
    listener,
    mockDevice,
    pushToUI,
    revertAdjustment,
    settingsStore,
  }
}

const getInstance = (
  harness: Harness,
  capabilityId: string,
): NonNullable<ReturnType<MockDevice['capabilityInstances']['get']>> => {
  const instance = harness.mockDevice.capabilityInstances.get(capabilityId)
  assertDefined(instance)
  return instance
}

const comfortOf = (harness: Harness): number | undefined =>
  harness.settingsStore.adjustments?.['ac-1']?.previous

describe(MELCloudListener, () => {
  it('should start monitoring the target temperature when already cooling', async () => {
    const harness = createHarness()

    await harness.listener.listenToThermostatMode()

    expect(harness.attach).toHaveBeenCalledWith(harness.listener)
    expect(comfortOf(harness)).toBe(23)
    expect(
      getInstance(harness, 'target_temperature').setValue,
    ).toHaveBeenCalledWith(23)
  })

  it('should not monitor the target temperature outside of cooling mode', async () => {
    const harness = createHarness({ thermostatMode: 'heat' })

    await harness.listener.listenToThermostatMode()

    expect(
      harness.mockDevice.capabilityInstances.has('target_temperature'),
    ).toBe(false)
  })

  it('should floor the target to the outdoor temperature minus the gap, half-degree precise', async () => {
    const harness = createHarness({
      outdoorTemperature: 34.2,
      targetTemperature: 23,
    })

    await harness.listener.listenToThermostatMode()

    // 34.2 ceils to the wire's next half degree (34.5), not to 35: the
    // floor hugs the outdoor reading while the gap stays <= 8.
    expect(
      getInstance(harness, 'target_temperature').setValue,
    ).toHaveBeenCalledWith(26.5)
  })

  it('should keep a whole-degree outdoor reading on whole degrees', async () => {
    const harness = createHarness({
      outdoorTemperature: 34,
      targetTemperature: 23,
    })

    await harness.listener.listenToThermostatMode()

    expect(
      getInstance(harness, 'target_temperature').setValue,
    ).toHaveBeenCalledWith(26)
  })

  it('should cap the target at the capability maximum', async () => {
    const harness = createHarness({
      outdoorTemperature: 45,
      targetTemperatureMax: 28,
    })

    await harness.listener.listenToThermostatMode()

    expect(
      getInstance(harness, 'target_temperature').setValue,
    ).toHaveBeenCalledWith(28)
  })

  it('should fall back to the hardware ceiling when the capability advertises no maximum', async () => {
    const harness = createHarness({ outdoorTemperature: 45 })

    await harness.listener.listenToThermostatMode()

    expect(
      getInstance(harness, 'target_temperature').setValue,
    ).toHaveBeenCalledWith(31)
  })

  it('should fall back to the hardware ceiling without a capabilities object', async () => {
    const harness = createHarness({ outdoorTemperature: 45 })
    Object.assign(harness.mockDevice.device, { capabilitiesObj: null })

    await harness.listener.listenToThermostatMode()

    expect(
      getInstance(harness, 'target_temperature').setValue,
    ).toHaveBeenCalledWith(31)
  })

  it('should fall back to the stored threshold when the outdoor reading is missing', async () => {
    const harness = createHarness({
      outdoorTemperature: null,
      targetTemperature: 17,
    })

    await harness.listener.listenToThermostatMode()

    expect(
      getInstance(harness, 'target_temperature').setValue,
    ).toHaveBeenCalledWith(17)
  })

  it('should save a manual target change as the new threshold', async () => {
    const harness = createHarness()
    await harness.listener.listenToThermostatMode()

    await getInstance(harness, 'target_temperature').listener(26)
    await settleListeners()

    expect(comfortOf(harness)).toBe(26)
    expect(
      getInstance(harness, 'target_temperature').setValue,
    ).toHaveBeenCalledWith(26)
  })

  it('should ask for no less than a unit takes while it cools', async () => {
    const harness = createHarness({
      outdoorTemperature: 20,
      targetTemperature: 14,
    })

    await harness.listener.listenToThermostatMode()

    expect(
      getInstance(harness, 'target_temperature').setValue,
    ).toHaveBeenCalledWith(16)
    expect(harness.settingsStore.adjustments).toStrictEqual({
      'ac-1': { previous: 14, written: 16 },
    })
  })

  // Asked for less, the unit holds its minimum, and the MELCloud app shows
  // that value on the tile a second after the write.
  it('should not take the minimum a unit holds for a manual change', async () => {
    const harness = createHarness({
      outdoorTemperature: 20,
      targetTemperature: 14,
    })
    await harness.listener.listenToThermostatMode()

    await getInstance(harness, 'target_temperature').listener(16)
    await settleListeners()

    expect(comfortOf(harness)).toBe(14)
  })

  it('should keep a manual target under that minimum as the comfort value', async () => {
    const harness = createHarness({ outdoorTemperature: 20 })
    await harness.listener.listenToThermostatMode()

    await getInstance(harness, 'target_temperature').listener(12)
    await settleListeners()

    expect(harness.settingsStore.adjustments).toStrictEqual({
      'ac-1': { previous: 12, written: 16 },
    })
  })

  it('should ignore a target change matching the calculated value', async () => {
    const harness = createHarness()
    await harness.listener.listenToThermostatMode()
    harness.pushToUI.mockClear()

    await getInstance(harness, 'target_temperature').listener(23)
    await settleListeners()

    expect(harness.pushToUI).toHaveBeenCalledTimes(0)
  })

  it('should start target monitoring when the mode switches to cool', async () => {
    const harness = createHarness({ thermostatMode: 'heat' })
    await harness.listener.listenToThermostatMode()

    await getInstance(harness, 'thermostat_mode').listener('cool')
    await settleListeners()

    expect(
      harness.mockDevice.capabilityInstances.has('target_temperature'),
    ).toBe(true)
  })

  it('should leave a unit alone once it stops cooling, the outdoor source still to answer', async () => {
    const harness = createHarness({ thermostatMode: 'heat' })
    const outdoor = Promise.withResolvers<undefined>()
    harness.attach.mockReturnValueOnce(outdoor.promise)
    await harness.listener.listenToThermostatMode()
    const { listener } = getInstance(harness, 'thermostat_mode')

    await listener('cool')
    await listener('heat')
    harness.detach.mockClear()
    outdoor.resolve(undefined)
    await settleListeners()

    expect(
      harness.mockDevice.capabilityInstances.has('target_temperature'),
    ).toBe(false)
    expect(harness.detach).toHaveBeenCalledWith(harness.listener)
  })

  it('should not adjust a unit released while the outdoor source answers', async () => {
    const harness = createHarness()
    const outdoor = Promise.withResolvers<undefined>()
    harness.attach.mockReturnValueOnce(outdoor.promise)
    const listening = harness.listener.listenToThermostatMode()
    await settleListeners()

    await harness.listener.destroy()
    outdoor.resolve(undefined)
    await listening

    expect(
      harness.mockDevice.capabilityInstances.has('target_temperature'),
    ).toBe(false)
  })

  // Two waits then end in the same unit: a second listener would leave the
  // first one alive with nothing holding it, deaf to its release.
  it('should listen to the target once when cool comes back before the outdoor source answers', async () => {
    const harness = createHarness({ thermostatMode: 'heat' })
    const outdoor = Promise.withResolvers<undefined>()
    harness.attach.mockReturnValue(outdoor.promise)
    await harness.listener.listenToThermostatMode()
    const { listener } = getInstance(harness, 'thermostat_mode')
    harness.pushToUI.mockClear()

    await listener('cool')
    await listener('heat')
    await listener('cool')
    harness.detach.mockClear()
    outdoor.resolve(undefined)
    await settleListeners()

    expect(
      harness.pushToUI.mock.calls.filter(([name]) => name === 'created'),
    ).toHaveLength(1)
    expect(harness.detach).not.toHaveBeenCalled()
  })

  it('should not rearm the target listener when cool is reported twice', async () => {
    const harness = createHarness()
    await harness.listener.listenToThermostatMode()
    const firstInstance = getInstance(harness, 'target_temperature')

    await getInstance(harness, 'thermostat_mode').listener('cool')
    await settleListeners()

    expect(getInstance(harness, 'target_temperature')).toBe(firstInstance)
    expect(harness.attach).toHaveBeenCalledTimes(1)
  })

  // Nothing constrains the target: no stored setpoint and no reading.
  // Math.max of no floor is -Infinity, so refusing is the only honest
  // answer — this is the branch the old 0 °C stand-in hid.
  it('should write nothing when neither a threshold nor a reading is known', async () => {
    const harness = createHarness({ outdoorTemperature: null })
    await harness.listener.listenToThermostatMode()
    // Attaching seeds the comfort value from the device's current
    // setpoint, so the ledger and that first write are cleared first.
    Reflect.deleteProperty(harness.settingsStore, 'adjustments')
    const instance = getInstance(harness, 'target_temperature')
    instance.setValue.mockClear()
    harness.pushToUI.mockClear()

    await harness.listener.setTargetTemperature()

    expect(instance.setValue).not.toHaveBeenCalled()
    expect(harness.pushToUI).toHaveBeenCalledWith('error.noThreshold', {
      name: 'Living room',
    })
  })

  it('should reclaim the comfort value when the device still holds our write', async () => {
    const harness = createHarness({ targetTemperature: 26 })
    Object.assign(harness.settingsStore, {
      adjustments: { 'ac-1': { previous: 21, written: 26 } },
    })

    await harness.listener.listenToThermostatMode()

    expect(comfortOf(harness)).toBe(21)
  })

  it('should adopt a setpoint the user moved while the app was away', async () => {
    const harness = createHarness({ targetTemperature: 24 })
    Object.assign(harness.settingsStore, {
      adjustments: { 'ac-1': { previous: 21, written: 26 } },
    })

    await harness.listener.listenToThermostatMode()

    expect(comfortOf(harness)).toBe(24)
  })

  it('should record the written value as the debt', async () => {
    const harness = createHarness({ outdoorTemperature: 38 })

    await harness.listener.listenToThermostatMode()

    expect(harness.settingsStore.adjustments).toStrictEqual({
      'ac-1': { previous: 23, written: 30 },
    })
  })

  it('should leave an unreadable setpoint alone instead of adjusting it', async () => {
    const harness = createHarness()
    harness.mockDevice.values.target_temperature = null

    await harness.listener.listenToThermostatMode()

    expect(
      harness.mockDevice.capabilityInstances.has('target_temperature'),
    ).toBe(false)
    expect(harness.settingsStore.adjustments).toBeUndefined()
    expect(harness.pushToUI).toHaveBeenCalledWith('error.noThreshold', {
      name: 'Living room',
    })
    expect(harness.detach).toHaveBeenCalledWith(harness.listener)
  })

  it('should ignore a manual setpoint that is not a temperature', async () => {
    const harness = createHarness()
    await harness.listener.listenToThermostatMode()
    harness.pushToUI.mockClear()

    await getInstance(harness, 'target_temperature').listener('warm')
    await settleListeners()

    expect(harness.pushToUI).not.toHaveBeenCalled()
    expect(comfortOf(harness)).toBe(23)
  })

  it('should restart the debt when its record vanished mid-write', async () => {
    const harness = createHarness({ outdoorTemperature: 38 })
    await harness.listener.listenToThermostatMode()
    Reflect.deleteProperty(harness.settingsStore, 'adjustments')

    await harness.listener.setTargetTemperature()

    expect(harness.settingsStore.adjustments).toStrictEqual({
      'ac-1': { previous: 30, written: 30 },
    })
  })

  it('should ask the app to settle and release the outdoor listener when leaving cool', async () => {
    const harness = createHarness()
    await harness.listener.listenToThermostatMode()

    await getInstance(harness, 'thermostat_mode').listener('heat')
    await settleListeners()

    expect(
      getInstance(harness, 'target_temperature').destroy,
    ).toHaveBeenCalledTimes(1)
    expect(harness.revertAdjustment).toHaveBeenCalledWith(
      harness.mockDevice.device,
    )
    expect(harness.detach).toHaveBeenCalledWith(harness.listener)
  })

  it('should log instead of crashing when the mode-switch work fails', async () => {
    const harness = createHarness({ thermostatMode: 'heat' })
    await harness.listener.listenToThermostatMode()
    harness.attach.mockRejectedValueOnce(new Error('offline'))

    await getInstance(harness, 'thermostat_mode').listener('cool')
    await settleListeners()

    expect(harness.app.error).toHaveBeenCalledWith(
      'Failed to handle a thermostat mode change',
      new Error('offline'),
    )
  })

  it('should log instead of crashing when the threshold recalculation fails', async () => {
    const harness = createHarness()
    await harness.listener.listenToThermostatMode()
    getInstance(harness, 'target_temperature').setValue.mockRejectedValueOnce(
      new Error('offline'),
    )

    await getInstance(harness, 'target_temperature').listener(26)
    await settleListeners()

    expect(harness.app.error).toHaveBeenCalledWith(
      'Failed to set the temperature threshold',
      new Error('offline'),
    )
  })

  it('should destroy both capability listeners and ask for a settlement', async () => {
    const harness = createHarness()
    await harness.listener.listenToThermostatMode()

    await harness.listener.destroy()

    expect(
      getInstance(harness, 'target_temperature').destroy,
    ).toHaveBeenCalledTimes(1)
    expect(
      getInstance(harness, 'thermostat_mode').destroy,
    ).toHaveBeenCalledTimes(1)
    expect(harness.revertAdjustment).toHaveBeenCalledWith(
      harness.mockDevice.device,
    )
  })

  it('should ignore recalculations while not monitoring', async () => {
    const harness = createHarness()

    await harness.listener.setTargetTemperature()

    expect(harness.pushToUI).toHaveBeenCalledTimes(0)
  })

  it('should stay destroyable before any listening started', async () => {
    const harness = createHarness()

    await harness.listener.destroy()

    expect(harness.pushToUI).toHaveBeenCalledWith('cleaned', {
      capability: names.thermostatMode,
      name: 'Living room',
    })
  })
})
