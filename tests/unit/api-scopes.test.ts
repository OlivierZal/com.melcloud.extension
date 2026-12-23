import { describe, expect, it } from 'vitest'

import appConfig from '../../.homeycompose/app.json' with { type: 'json' }

// What the extension asks of Homey's Web API. Homey v13.7.1 and later
// hold its session to this list and show it before an install; older
// versions ignore it and grant everything. The list is pinned because
// it cannot grow for free: an update that asks for one scope more is
// installed on no Homey until its owner accepts it by hand. Each entry
// answers calls the session makes:
// - `homey.device.readonly`: listing the devices, reading and watching
//   their capabilities (the heat pumps and the temperature sources);
// - `homey.device.control`: writing a heat pump's target temperature;
// - `homey.geolocation.readonly`: reading the Homey weather, the default
//   outdoor source, which Homey files under its location.
describe('api scopes', () => {
  it('should ask for the scopes its calls need, and no other', () => {
    expect(appConfig.apiScopes).toStrictEqual([
      'homey.device.readonly',
      'homey.device.control',
      'homey.geolocation.readonly',
    ])
  })
})
