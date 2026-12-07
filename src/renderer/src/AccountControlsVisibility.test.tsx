import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ImportedArknightsAccount } from '../../shared/arknightsAccount'
import { createDefaultConstraints } from '../../shared/constraints'
import type { Operator, OperatorDataset } from '../../shared/operator'
import { createDefaultOperatorPreferences } from '../../shared/operatorPool'
import OptionsPanel from './OptionsPanel'
import PoolPanel from './PoolPanel'
import AppearancePicker from './PoolAppearancePicker'
import type { OperatorDatasetController } from './useOperatorDataset'
import type { CuratePresentation } from './useCuratePresentation'

const account = vi.hoisted(() => ({
  snapshot: undefined as ImportedArknightsAccount | null | undefined,
}))
vi.mock('./arknightsAccountState', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./arknightsAccountState')>()),
  useImportedArknightsAccount: () => account.snapshot,
}))
vi.mock('./ArtworkDownloadStatus', () => ({ default: () => null }))
vi.mock('./draftConfirmationPreferences', () => ({
  useDraftActionConfirmationPreference: () => 'action',
  setDraftActionConfirmationPreference: vi.fn(),
}))

const operator: Operator = {
  id: 'char_test',
  name: 'Test operator',
  rarity: 6,
  class: 'Vanguard',
  subclass: { id: 'pioneer', name: 'Pioneer' },
  faction: { main: null, affiliations: [] },
  availableOn: { cn: true, global: true },
  release: { cn: { date: null, yearGroup: null }, global: { date: null, yearGroup: null } },
  acquisition: { family: 'standard', group: null },
  collaboration: null,
  alterGroup: null,
  mandatoryExclusivityGroup: null,
  imageFile: 'test.png',
  skins: [{ id: 'test-outfit', portraitId: 'test-outfit', names: { en: 'Test outfit' } }],
}
const snapshot: ImportedArknightsAccount = {
  schemaVersion: 1,
  server: 'en',
  fetchedAt: '2026-11-29T00:00:00.000Z',
  operators: [{ operatorId: operator.id, level: 90, elite: 2, equippedSkinId: 'test-outfit' }],
  ownedSkinIds: ['test-outfit'],
}
const preferences = {
  ...createDefaultOperatorPreferences(),
  defaultAppearance: 'account' as const,
  operatorAppearances: { [operator.id]: 'account' as const },
}
const dataset = { operators: [operator] } as OperatorDataset
const noop = () => undefined

function renderOptions() {
  return renderToStaticMarkup(
    <OptionsPanel
      operatorData={{ dataset, busy: false, updateCheck: null } as OperatorDatasetController}
      preferences={preferences}
      theme="rhodes"
      onThemeChange={noop}
      onMetadataRegionChange={noop}
      onGameLocaleChange={noop}
      onBulkAppearanceChange={noop}
    />,
  )
}
function renderCurate() {
  const presentation: CuratePresentation = {
    groupBy: 'accountState',
    setGroupBy: noop,
    groupDirection: 'asc',
    setGroupDirection: noop,
    operatorSort: 'default',
    setOperatorSort: noop,
    collapsedGroups: new Set(),
    setCollapsedGroups: noop,
    reversedGroups: new Set(),
    setReversedGroups: noop,
  }
  return renderToStaticMarkup(
    <PoolPanel
      dataset={dataset}
      constraints={createDefaultConstraints()}
      preferences={preferences}
      onPreferencesChange={noop}
      presentation={presentation}
    />,
  )
}
function renderPicker() {
  return renderToStaticMarkup(
    <AppearancePicker
      operator={operator}
      preferences={preferences}
      importedAccount={account.snapshot}
      onChoose={noop}
      onClose={noop}
    />,
  )
}

afterEach(() => vi.unstubAllGlobals())

describe('account-dependent controls', () => {
  it.each([undefined, null])('hides account controls while the snapshot is %s', (state) => {
    vi.stubGlobal('window', { desktop: { platform: 'win32' } })
    account.snapshot = state
    const options = renderOptions()
    expect(options).toContain('Import account')
    expect(options).not.toContain('Sync account outfits')
    expect(options).toContain('<option value="e2" selected="">')
    const curate = renderCurate()
    expect(curate).not.toContain('Account State')
    expect(curate).not.toContain('Not Owned')
    expect(curate).not.toContain('Account equipped')
    expect(curate).toContain('<option value="none" selected="">')
    const picker = renderPicker()
    expect(picker).not.toContain('Account equipped')
    expect(picker).not.toContain('Not Owned')
    expect(picker).toMatch(/pool-appearance-tile is-selected[^]*?Elite 2/)
    expect(preferences.operatorAppearances[operator.id]).toBe('account')
  })

  it('restores account choices with a cached imported account', () => {
    vi.stubGlobal('window', { desktop: { platform: 'win32' } })
    account.snapshot = snapshot
    expect(renderOptions()).toContain('<option value="account" selected="">Sync account outfits')
    expect(renderCurate()).toContain('<option value="accountState" selected="">Account State')
    const picker = renderPicker()
    expect(picker).not.toContain('Account equipped')
    expect(picker).toMatch(
      /pool-appearance-tile is-selected[^]*?pool-appearance-equipped[^]*?Test outfit/,
    )
    expect(picker).toContain('Owned')
  })
})
