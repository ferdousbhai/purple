import { afterEach, describe, expect, it, vi } from 'vitest'
import { localStorageStub } from '@purple/ui/testing'
import {
  loadAgentLinkSettings,
  parseAgentLinkSettings,
} from './agent-link-storage'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('agent-link-storage', () => {
  it('parses current and legacy stored settings', () => {
    expect(parseAgentLinkSettings('{"code":"0f7c2d91aa34bb56cc78"}')).toEqual({
      code: '0f7c2d91aa34bb56cc78',
      local: false,
    })
    expect(
      parseAgentLinkSettings('{"code":"0f7c2d91aa34bb56cc78","local":true}'),
    ).toEqual({ code: '0f7c2d91aa34bb56cc78', local: true })
    expect(
      parseAgentLinkSettings('{"enabled":true,"code":"0f7c2d91aa34bb56cc78"}'),
    ).toEqual({ code: '0f7c2d91aa34bb56cc78', local: false })
  })

  it('rejects missing, short, or unsafe codes and non-objects', () => {
    expect(parseAgentLinkSettings('{}')).toBeNull()
    expect(parseAgentLinkSettings('{"code":"short"}')).toBeNull()
    expect(parseAgentLinkSettings('{"code":"../../../etc/passwd"}')).toBeNull()
    expect(parseAgentLinkSettings('[]')).toBeNull()
    expect(parseAgentLinkSettings('nope')).toBeNull()
  })

  it('mints and persists a twenty-character hex code on first load', () => {
    vi.stubGlobal('localStorage', localStorageStub().window.localStorage)
    const first = loadAgentLinkSettings()
    expect(first.code).toMatch(/^[0-9a-f]{20}$/)
    expect(loadAgentLinkSettings()).toEqual(first)
  })
})
