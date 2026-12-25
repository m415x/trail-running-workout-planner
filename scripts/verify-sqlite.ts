import { auditGpxAcceptanceSqliteSchema, inspectGpxAcceptanceMigrationGuard } from './gpx-acceptance-sqlite-schema-guard'
import Database from 'better-sqlite3'
import { auditH7aPhysicalSchema } from './h7a-physical-schema'
import { inspectH7aMigrationGuard } from './h7a-metadata-drift-guard'
import { auditVerticalPrescriptionSqliteSchema } from './vertical-prescription-sqlite-schema-guard'

import { auditObservedPeakSqliteSchema, inspectObservedPeakMigrationGuard } from './observed-peak-sqlite-schema-guard'

const sqlite = new Database(process.env.SQLITE_SCENARIO_MODE === '1' ? (process.env.SQLITE_DATABASE_PATH ?? (() => { throw new Error('SQLITE_DATABASE_PATH is required for SQLite scenario verification') })()) : 'sqlite.db', { fileMustExist: true })
try {
  const requiredTables = [
    'users',
    'external_identity_links',
    'team_memberships',
    'authorization_grants',
    'athlete_profiles',
    'field_performance_tests',
    'team_economic_policies',
    'athlete_billing_terms',
    'monthly_charges',
    'global_monthly_due_date_exceptions',
    'monthly_charge_reductions',
    'monthly_charge_extensions',
    'payment_revisions',
    'notification_episodes',
  ]
  const tables = new Set(
    (sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[])
      .map(row => row.name),
  )

  for (const table of requiredTables) {
    if (!tables.has(table)) throw new Error(`SQLite schema is not at HEAD: missing table ${table}`)
  }

  const fieldPerformanceColumns = new Set(
    (sqlite.prepare('PRAGMA table_info(field_performance_tests)').all() as { name: string }[])
      .map(row => row.name),
  )
  if (!fieldPerformanceColumns.has('reviewed_by_user_id')) {
    throw new Error(
      'SQLite schema is inconsistent: field_performance_tests.reviewed_by_user_id is missing',
    )
  }

  const reviewedByUserForeignKey = (sqlite.pragma('foreign_key_list(field_performance_tests)') as Array<{
    table: string
    from: string
    to: string
    on_delete: string
  }>).find(foreignKey => foreignKey.from === 'reviewed_by_user_id')
  if (
    reviewedByUserForeignKey?.table !== 'users'
    || reviewedByUserForeignKey.to !== 'id'
    || reviewedByUserForeignKey.on_delete.toUpperCase() !== 'RESTRICT'
  ) {
    throw new Error(
      'SQLite schema is inconsistent: field_performance_tests.reviewed_by_user_id must reference users(id) ON DELETE RESTRICT',
    )
  }

  if (!fieldPerformanceColumns.has('recorded_by_user_id')) {
    throw new Error(
      'SQLite schema is inconsistent: field_performance_tests.recorded_by_user_id is missing',
    )
  }

  if (!tables.has('microcycle_intensity_targets')) {
    throw new Error('SQLite schema is not at HEAD: missing table microcycle_intensity_targets')
  }

  const intensityTargetColumns = new Set(
    (sqlite.prepare('PRAGMA table_info(microcycle_intensity_targets)').all() as { name: string }[])
      .map(row => row.name),
  )
  if (!intensityTargetColumns.has('reference_percentage_target')) {
    throw new Error(
      'SQLite schema is not at HEAD: microcycle_intensity_targets.reference_percentage_target is missing',
    )
  }
  if (intensityTargetColumns.has('pam_percentage_target')) {
    throw new Error(
      'SQLite schema is not at HEAD: legacy microcycle_intensity_targets.pam_percentage_target remains',
    )
  }

  const recordedByUserForeignKey = (sqlite.pragma('foreign_key_list(field_performance_tests)') as Array<{
    table: string
    from: string
    to: string
    on_delete: string
  }>).find(foreignKey => foreignKey.from === 'recorded_by_user_id')
  if (
    recordedByUserForeignKey?.table !== 'users'
    || recordedByUserForeignKey.to !== 'id'
    || recordedByUserForeignKey.on_delete !== 'SET NULL'
  ) {
    throw new Error(
      'SQLite schema is inconsistent: field_performance_tests.recorded_by_user_id must reference users(id) ON DELETE SET NULL',
    )
  }

  if (!tables.has('session_generation_modification_records')) {
    throw new Error(
      'SQLite schema is not at HEAD: missing table session_generation_modification_records',
    )
  }

  const generationAuditColumns = new Set(
    (sqlite.prepare('PRAGMA table_info(session_generation_modification_records)').all() as { name: string }[])
      .map(row => row.name),
  )
  if (!generationAuditColumns.has('generation_explanation')) {
    throw new Error(
      'SQLite schema is not at HEAD: session_generation_modification_records.generation_explanation is missing',
    )
  }

  if (!tables.has('group_session_prescriptions')) {
    throw new Error('SQLite schema is not at HEAD: missing table group_session_prescriptions')
  }

  const verticalSchemaFailures = auditVerticalPrescriptionSqliteSchema(sqlite)
  if (verticalSchemaFailures.length > 0) {
    throw new Error('SQLite vertical prescription schema drift: ' + verticalSchemaFailures.join('; '))
  }

  const prescriptionIndexes = sqlite.pragma('index_list(group_session_prescriptions)') as Array<{
    name: string
    unique: number
  }>
  const planningScopeIndex = prescriptionIndexes.find(
    index => index.name === 'group_session_prescriptions_session_microcycle_unique',
  )
  if (planningScopeIndex?.unique !== 1) {
    throw new Error(
      'SQLite schema is inconsistent: group_session_prescriptions must enforce unique Session + microcycle planning scope',
    )
  }
  if (
    prescriptionIndexes.some(
      index => index.name === 'group_session_prescriptions_session_group_unique',
    )
  ) {
    throw new Error(
      'SQLite schema is inconsistent: legacy group_session_prescriptions Session + group uniqueness remains',
    )
  }

  const planningScopeColumns = sqlite
    .pragma('index_info(group_session_prescriptions_session_microcycle_unique)') as Array<{
      seqno: number
      name: string
    }>
  const planningScopeColumnNames = planningScopeColumns
    .sort((first, second) => first.seqno - second.seqno)
    .map(column => column.name)
  if (
    planningScopeColumnNames.length !== 2
    || planningScopeColumnNames[0] !== 'session_id'
    || planningScopeColumnNames[1] !== 'microcycle_id'
  ) {
    throw new Error(
      'SQLite schema is inconsistent: group_session_prescriptions_session_microcycle_unique must index session_id, microcycle_id',
    )
  }

  const monthlyChargeIndexes = sqlite.pragma('index_list(monthly_charges)') as Array<{
    name: string
    unique: number
  }>
  const monthlyChargeUniqueIndex = monthlyChargeIndexes.find(
    index => index.name === 'monthly_charges_athlete_year_month_unique',
  )
  if (monthlyChargeUniqueIndex?.unique !== 1) {
    throw new Error(
      'SQLite schema is inconsistent: monthly_charges must enforce one charge per athlete calendar month',
    )
  }

  const monthlyChargeForeignKeys = sqlite.pragma('foreign_key_list(monthly_charges)') as Array<{
    table: string
    from: string
    to: string
    on_delete: string
  }>
  const billingTermsForeignKey = monthlyChargeForeignKeys.find(
    foreignKey => foreignKey.from === 'billing_terms_id',
  )
  if (
    billingTermsForeignKey?.table !== 'athlete_billing_terms'
    || billingTermsForeignKey.to !== 'id'
    || billingTermsForeignKey.on_delete !== 'RESTRICT'
  ) {
    throw new Error(
      'SQLite schema is inconsistent: monthly_charges.billing_terms_id must reference athlete_billing_terms(id) ON DELETE RESTRICT',
    )
  }

  const h7aFailures = [...auditH7aPhysicalSchema(sqlite), ...inspectH7aMigrationGuard(sqlite)]
  if (h7aFailures.length > 0) {
    throw new Error('SQLite H7A physical/metadata drift: ' + [...new Set(h7aFailures)].join('; '))
  }

  const peakFailures = [...auditObservedPeakSqliteSchema(sqlite), ...inspectObservedPeakMigrationGuard(sqlite)]
  if (peakFailures.length > 0) throw new Error('SQLite observed peak schema drift: ' + [...new Set(peakFailures)].join('; '))

  const gpxFailures = [...auditGpxAcceptanceSqliteSchema(sqlite), ...inspectGpxAcceptanceMigrationGuard(sqlite)]
  if (gpxFailures.length > 0) throw new Error('SQLite GPX acceptance schema drift: ' + [...new Set(gpxFailures)].join('; '))

  const foreignKeyErrors = sqlite.pragma('foreign_key_check') as unknown[]
  if (foreignKeyErrors.length > 0) throw new Error('SQLite foreign key integrity check failed')

  console.log('SQLite schema verification passed')
} finally {
  sqlite.close()
}
