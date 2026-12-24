import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { describe, it } from 'node:test'

const surfaces = [
  'app/[locale]/dashboard/athletes/page.tsx',
  'features/athletes/components/AthletesTable.tsx',
  'features/athletes/components/AthleteListMultiFilter.tsx',
  'features/athletes/components/AthletesEmptyState.tsx',
] as const

const athleteListSpanishCopy = /Atletas|Perfiles del equipo|Nuevo atleta|Atleta|Contacto|Grupo \/ cohorte|Estado|Sin grupo|Conflicto de cohortes|Activo|Inactivo|Todavía no hay atletas|Cuando se agreguen perfiles activos/

describe('athlete list i18n', () => {
  it('uses canonical next-intl translations across the list surfaces', async () => {
    for (const surface of surfaces) {
      const source = await readFile(surface, 'utf8')
      assert.match(source, /getTranslations|useTranslations/)
    }
  })

  it('does not retain athlete-facing Spanish copy inline', async () => {
    for (const surface of surfaces) {
      const source = await readFile(surface, 'utf8')
      assert.doesNotMatch(source, athleteListSpanishCopy)
    }
  })
})

describe('KAN-895 compact multi-value filters', () => {
  it('uses dropdown filters while preserving repeated GET fields and explicit submit', async () => {
    const page = await readFile('app/[locale]/dashboard/athletes/page.tsx', 'utf8')
    const filter = await readFile('features/athletes/components/AthleteListMultiFilter.tsx', 'utf8')
    assert.match(page, /<AthleteListMultiFilter name='group'/)
    assert.match(page, /<AthleteListMultiFilter name='status'/)
    assert.doesNotMatch(page, /<select[^>]*\bmultiple\b/)
    assert.match(page, /method='get'/)
    assert.match(filter, /<PopoverTrigger type='button'/)
    assert.match(filter, /selectedOptions\.map\(option =>/)
    assert.match(filter, /type='hidden' name=\{name\} value=\{option\.value\}/)
    assert.match(filter, /type='checkbox' checked=\{selected\.includes\(option\.value\)\}/)
  })

  it('provides translated compact filter labels in both locales', async () => {
    for (const locale of ['es', 'en']) {
      const { AthleteActions } = JSON.parse(await readFile(`messages/${locale}/athletes/actions.json`, 'utf8'))
      for (const key of ['filterAll', 'filterSelectedCount', 'filterClearSelection']) {
        assert.equal(typeof AthleteActions[key], 'string', locale + ':' + key)
      }
    }
  })
})
