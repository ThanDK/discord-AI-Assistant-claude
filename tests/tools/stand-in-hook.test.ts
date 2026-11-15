// The hook that waits for the stand-in (standInBuilt, tests/settings/stand-in-build.ts) is not on the clock a
// hook gets by default. That one argument is the fix of 2026-11-15: on GitHub's machine the build took longer
// than the default and was ended (docs/ADR-016, part 4). Here the default of this file is made 300 ms, so that a
// stand-in that takes 700 ms proves it in under a second in place of six. Nothing else is in this file: the
// short default is for this one case.
import { describe, expect, setDefaultTimeout, test } from 'bun:test'
import { standInBuilt } from '../settings/stand-in-build'

setDefaultTimeout(300)

describe('the hook that waits for the stand-in', () => {
  const at = standInBuilt(async () => { await Bun.sleep(700); return 'the folder of the stand-in' })

  test('outlasts the limit a hook has by default, and then says where the stand-in is', () => {
    expect(at()).toBe('the folder of the stand-in')
  })
})
