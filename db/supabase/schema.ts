import { boolean, check, doublePrecision, index, integer, jsonb, pgTable, text, uniqueIndex } from 'drizzle-orm/pg-core'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import { relations, sql } from 'drizzle-orm'

import type {
  UserRole,
  TeamMembershipPreset,
  AthleteCategoryCode,
  AthleteLevelCode,
  AthletePhysiology,
  MedicalRecord,
  PeriodType,
  MicrocycleType,
  IntensityMethod,
  IntensityZone,
  IntensityEmphasis,
  IntensityStrategyFieldSources,
  MicrocycleIntensityTargetFieldSources,
  WorkoutType,
  DayStatus,
  TestType,
  TrainingGoalType,
  TrainingGoalStatus,
  GroupTrainingPlanStatus,
  LoadStrategyFieldSources,
  PlanningModificationField,
  TargetElevationSource,
  TargetVolumeSource,
  WorkoutTemplateCategory,
  PlanningCohortStatus,
} from '@/types'
import type { SessionStructure } from '@/types/training/session.types'
import type { VerticalPrimaryObjective } from '@/lib/sessions/vertical-prescription'
import type {
  SessionGenerationModificationAction,
  SessionGenerationOwnership,
} from '@/types/training/session-generation.types'

/* -------------------------------------------------------------------------- */
/* BASE COLUMNS                                                               */
/* -------------------------------------------------------------------------- */

export const baseColumns = {
  id: text('id').primaryKey(),

  isDeleted: boolean('is_deleted').notNull().default(false),

  createdAt: text('created_at')
    .notNull()
    .$defaultFn(() => new Date().toISOString()),

  updatedAt: text('updated_at')
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
}

/* -------------------------------------------------------------------------- */
/* 1. TEAMS & LOCATIONS                                                       */
/* -------------------------------------------------------------------------- */

export const teams = pgTable('teams', {
  ...baseColumns,

  name: text('name').notNull(),
  description: text('description'),
  avatarLight: text('avatar_light'),
  avatarDark: text('avatar_dark'),
  timeZone: text('time_zone'),
})

export const trainingLocations = pgTable('training_locations', {
  key: text('key').primaryKey().$type<string>(),
  name: text('name').notNull(),
  lon: doublePrecision('lon').notNull(),
  lat: doublePrecision('lat').notNull(),
  description: text('description'),
})

/* -------------------------------------------------------------------------- */
/* 2. USERS (Autenticación y datos base)                                      */
/* -------------------------------------------------------------------------- */

export const users = pgTable('users', {
  ...baseColumns,

  role: text('role').notNull().default('athlete').$type<UserRole>(),

  // Datos básicos (coincide con tipo User)
  userName: text('user_name').notNull().unique(),
  email: text('email').notNull().unique(),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  avatar: text('avatar'),
})

/**
 * Persisted association between one external identity and one EPT User.
 *
 * Static PostgreSQL contract only in KAN-616. Provider session/token
 * verification is intentionally deferred to KAN-602.
 */
export const externalIdentityLinks = pgTable(
  'external_identity_links',
  {
    ...baseColumns,
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    provider: text('provider').notNull(),
    subject: text('subject').notNull(),
  },
  (table) => [
    uniqueIndex('external_identity_links_provider_subject_unique').on(
      table.provider,
      table.subject,
    ),
    index('external_identity_links_user_idx').on(table.userId),
  ],
)

/**
 * Organizational membership is the single authority for the preset a User
 * holds inside one team. users.role remains legacy data and is not consulted
 * by TeamMembership resolution.
 */
export const teamMemberships = pgTable(
  'team_memberships',
  {
    ...baseColumns,
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    teamId: text('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'restrict' }),
    preset: text('preset').notNull().$type<TeamMembershipPreset>(),
    effectiveFrom: text('effective_from').notNull(),
    effectiveUntil: text('effective_until'),
    isActive: boolean('is_active').notNull().default(true),
  },
  (table) => [
    index('team_memberships_user_team_dates_idx').on(
      table.userId,
      table.teamId,
      table.effectiveFrom,
      table.effectiveUntil,
    ),
    check(
      'team_memberships_date_order_check',
      sql`${table.effectiveUntil} is null or ${table.effectiveUntil} > ${table.effectiveFrom}`,
    ),
  ],
)

/**
 * Bounded H3 authorization grant lifecycle.
 *
 * This records only authority provenance needed to evaluate temporary grants.
 * Cross-domain audit and PostgreSQL RLS remain owned by H7A/H7B.
 */
export const authorizationGrants = pgTable(
  'authorization_grants',
  {
    ...baseColumns,
    beneficiaryUserId: text('beneficiary_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    teamId: text('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'restrict' }),
    capability: text('capability').notNull(),
    scope: text('scope').notNull(),
    scopeTargetId: text('scope_target_id'),
    effectiveFrom: text('effective_from').notNull(),
    effectiveUntil: text('effective_until').notNull(),
    grantedByUserId: text('granted_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    reason: text('reason').notNull(),
    revokedAt: text('revoked_at'),
    revokedByUserId: text('revoked_by_user_id')
      .references(() => users.id, { onDelete: 'restrict' }),
    revocationReason: text('revocation_reason'),
  },
  (table) => [
    index('authorization_grants_beneficiary_team_dates_idx').on(
      table.beneficiaryUserId,
      table.teamId,
      table.effectiveFrom,
      table.effectiveUntil,
    ),
    index('authorization_grants_team_capability_idx').on(
      table.teamId,
      table.capability,
    ),
    check(
      'authorization_grants_scope_check',
      sql`${table.scope} in ('self', 'sporting_group', 'team')`,
    ),
    check(
      'authorization_grants_scope_target_check',
      sql`(${table.scope} = 'sporting_group' and ${table.scopeTargetId} is not null) or (${table.scope} in ('self', 'team') and ${table.scopeTargetId} is null)`,
    ),
    check(
      'authorization_grants_date_order_check',
      sql`${table.effectiveUntil} > ${table.effectiveFrom}`,
    ),
    check(
      'authorization_grants_revocation_order_check',
      sql`${table.revokedAt} is null or ${table.revokedAt} >= ${table.effectiveFrom}`,
    ),
    check(
      'authorization_grants_revocation_metadata_check',
      sql`(${table.revokedAt} is null and ${table.revokedByUserId} is null and ${table.revocationReason} is null) or (${table.revokedAt} is not null and ${table.revokedByUserId} is not null and ${table.revocationReason} is not null)`,
    ),
  ],
)

/* -------------------------------------------------------------------------- */
/* 3. ATHLETE GROUPS (Grupos de entrenamiento)                                */
/* -------------------------------------------------------------------------- */

export const athleteGroups = pgTable(
  'athlete_groups',
  {
    ...baseColumns,

    categoryCode: text('category_code').$type<AthleteCategoryCode>().notNull(),
    levelCode: text('level_code').$type<AthleteLevelCode>().notNull(),

    teamId: text('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),

    description: text('description'),
    isActive: boolean('is_active').notNull().default(true),
  },
  (table) => [
    uniqueIndex('athlete_groups_team_category_level_unique').on(table.teamId, table.categoryCode, table.levelCode),
  ],
)

export const planningCohorts = pgTable(
  'planning_cohorts',
  {
    ...baseColumns,
    teamId: text('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),
    groupId: text('group_id')
      .notNull()
      .references(() => athleteGroups.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    purpose: text('purpose').notNull(),
    description: text('description'),
    status: text('status').$type<PlanningCohortStatus>().notNull().default('active'),
  },
  (table) => [
    index('planning_cohorts_team_group_status_idx').on(table.teamId, table.groupId, table.status),
    check('planning_cohorts_status_check', sql`${table.status} in ('active', 'archived')`),
  ],
)

/* -------------------------------------------------------------------------- */
/* 4. ATHLETE PROFILES (Datos deportivos)                                     */
/* -------------------------------------------------------------------------- */

export const athleteProfiles = pgTable('athlete_profiles', {
  ...baseColumns,

  userId: text('user_id')
    .references(() => users.id, { onDelete: 'restrict' }),

  teamId: text('team_id')
    .notNull()
    .references(() => teams.id, { onDelete: 'cascade' }),

  groupId: text('group_id').references(() => athleteGroups.id, { onDelete: 'set null' }),

  isActive: boolean('is_active').notNull().default(true),

  // Administrative facts owned by the sporting profile, not the EPT account.
  firstName: text('first_name'),
  lastName: text('last_name'),
  contactEmail: text('contact_email'),
  nickName: text('nick_name'),
  dni: text('dni').notNull(),
  birthday: text('birthday'), // 'YYYY-MM-DD'

  phone: text('phone'),
  emergencyContact: text('emergency_contact'),
  emergencyPhone: text('emergency_phone'),

  // Fisiología y datos médicos vigentes (calculados del último registro)
  physiology: jsonb('physiology').$type<AthletePhysiology>(),
  medical: jsonb('medical').$type<MedicalRecord>(),
}, (table) => [
  uniqueIndex('athlete_profiles_user_team_unique').on(table.userId, table.teamId),
])

export const planningCohortMemberships = pgTable(
  'planning_cohort_memberships',
  {
    ...baseColumns,
    planningCohortId: text('planning_cohort_id')
      .notNull()
      .references(() => planningCohorts.id, { onDelete: 'cascade' }),
    athleteProfileId: text('athlete_profile_id')
      .notNull()
      .references(() => athleteProfiles.id, { onDelete: 'cascade' }),
    startDate: text('start_date').notNull(),
    endDate: text('end_date'),
    assignedByUserId: text('assigned_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    assignmentReason: text('assignment_reason'),
    endedByUserId: text('ended_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    endReason: text('end_reason'),
  },
  (table) => [
    index('planning_cohort_memberships_cohort_dates_idx').on(
      table.planningCohortId,
      table.startDate,
      table.endDate,
    ),
    index('planning_cohort_memberships_athlete_dates_idx').on(
      table.athleteProfileId,
      table.startDate,
      table.endDate,
    ),
    check(
      'planning_cohort_memberships_date_order_check',
      sql`${table.endDate} is null or ${table.endDate} >= ${table.startDate}`,
    ),
    check(
      'planning_cohort_memberships_open_end_metadata_check',
      sql`${table.endDate} is not null or (${table.endedByUserId} is null and ${table.endReason} is null)`,
    ),
  ],
)

/* -------------------------------------------------------------------------- */
/* 5. PHYSIOLOGY RECORDS (Historial de evaluaciones)                         */
/* -------------------------------------------------------------------------- */

export const physiologyRecords = pgTable('physiology_records', {
  ...baseColumns,

  athleteId: text('athlete_id')
    .notNull()
    .references(() => athleteProfiles.id, { onDelete: 'cascade' }),

  date: text('date').notNull(),

  // Test PAM / 1000m
  pamTimeSec: integer('pam_time_sec').notNull(),
  pamPaceFormatted: text('pam_pace_formatted').notNull(),
  pamSpeedKmh: doublePrecision('pam_speed_kmh'),

  // Métricas Cardíacas
  maxHr: integer('max_hr').notNull(),
  restHr: integer('rest_hr').notNull(),
  thresholdHr: integer('threshold_hr'), // Umbral de Lactato (Threshold HR / LTHR)

  // Composición corporal
  weightKg: doublePrecision('weight_kg'),
  heightCm: doublePrecision('height_cm'),

  testType: text('test_type').$type<TestType>(),
  notes: text('notes'),
})

/* -------------------------------------------------------------------------- */
/* 6. GROUP HISTORY RECORDS (Historial de cambios de grupo)                   */
/* -------------------------------------------------------------------------- */

export const groupHistoryRecords = pgTable('group_history_records', {
  ...baseColumns,

  athleteId: text('athlete_id')
    .notNull()
    .references(() => athleteProfiles.id, { onDelete: 'cascade' }),

  date: text('date').notNull(),

  previousGroupId: text('previous_group_id').references(() => athleteGroups.id, { onDelete: 'set null' }),
  newGroupId: text('new_group_id')
    .notNull()
    .references(() => athleteGroups.id, { onDelete: 'restrict' }),

  changedByUserId: text('changed_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  reason: text('reason'),
})

/* -------------------------------------------------------------------------- */
/* 7. TRAINING GOAL (Objetivo de entrenamiento)                               */
/* -------------------------------------------------------------------------- */

export const trainingGoals = pgTable('training_goals', {
  ...baseColumns,

  athleteId: text('athlete_id')
    .notNull()
    .references(() => athleteProfiles.id, { onDelete: 'cascade' }),

  type: text('type').$type<TrainingGoalType>().notNull(),

  status: text('status').$type<TrainingGoalStatus>().notNull().default('draft'),

  title: text('title').notNull(),
  description: text('description'),

  targetDate: text('target_date'),

  raceName: text('race_name'),
  raceDistanceKm: doublePrecision('race_distance_km'),
  raceElevationGain: integer('race_elevation_gain'),

  notes: text('notes'),
})

/* -------------------------------------------------------------------------- */
/* 8. CICLOS                                                                  */
/* -------------------------------------------------------------------------- */

export const groupTrainingPlans = pgTable(
  'group_training_plans',
  {
    ...baseColumns,

    groupId: text('group_id')
      .notNull()
      .references(() => athleteGroups.id, { onDelete: 'restrict' }),
    planningCohortId: text('planning_cohort_id')
      .references(() => planningCohorts.id, { onDelete: 'restrict' }),
    sourceGroupTrainingPlanId: text('source_group_training_plan_id')
      .references((): AnyPgColumn => groupTrainingPlans.id, { onDelete: 'restrict' }),

    title: text('title').notNull(),
    status: text('status').$type<GroupTrainingPlanStatus>().notNull().default('draft'),
    notes: text('notes'),
  },
  (table) => [
    uniqueIndex('group_training_plans_planning_cohort_unique').on(table.planningCohortId),
    index('group_training_plans_source_idx').on(table.sourceGroupTrainingPlanId),
    check(
      'group_training_plans_cohort_source_pair_check',
      sql`(${table.planningCohortId} is null and ${table.sourceGroupTrainingPlanId} is null) or (${table.planningCohortId} is not null and ${table.sourceGroupTrainingPlanId} is not null)`,
    ),
    check(
      'group_training_plans_source_not_self_check',
      sql`${table.sourceGroupTrainingPlanId} is null or ${table.sourceGroupTrainingPlanId} <> ${table.id}`,
    ),
  ],
)

/**
 * KAN-790/T5.4 PG-2 — SQLite-equivalent optional per-Plan generation facts.
 * Pattern remains serialized JSON text; absent rows resolve to domain defaults
 * only after a successful authorized SQL read.
 */
export const sessionGenerationPreferences = pgTable(
  'session_generation_preferences',
  {
    id: text('id').primaryKey(),
    groupTrainingPlanId: text('group_training_plan_id')
      .notNull()
      .references(() => groupTrainingPlans.id, { onDelete: 'cascade' }),
    frequencyMode: text('frequency_mode').$type<'auto' | 'fixed'>().notNull(),
    fixedSessionsPerWeek: integer('fixed_sessions_per_week'),
    weeklyPattern: text('weekly_pattern').notNull(),
    isDeleted: boolean('is_deleted').notNull().default(false),
    createdAt: text('created_at').notNull()
      .$defaultFn(() => new Date().toISOString()),
    updatedAt: text('updated_at').notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  (table) => [
    uniqueIndex('session_generation_preferences_group_training_plan_unique').on(
      table.groupTrainingPlanId,
    ),
  ],
).enableRLS()

export const loadStrategies = pgTable(
  'load_strategies',
  {
    ...baseColumns,

    groupTrainingPlanId: text('group_training_plan_id')
      .notNull()
      .references(() => groupTrainingPlans.id, { onDelete: 'cascade' }),

    goalType: text('goal_type').$type<TrainingGoalType>().notNull(),

    initialWeeklyVolumeKm: doublePrecision('initial_weekly_volume_km').notNull(),
    maximumWeeklyVolumeKm: doublePrecision('maximum_weekly_volume_km').notNull(),
    sessionsPerWeek: integer('sessions_per_week').notNull(),
    maximumWeeklyIncreasePercentage: doublePrecision('maximum_weekly_increase_percentage').notNull(),
    deloadPercentage: doublePrecision('deload_percentage').notNull(),
    initialWeeklyElevationGain: integer('initial_weekly_elevation_gain'),
    maximumWeeklyElevationGain: integer('maximum_weekly_elevation_gain'),

    fieldSources: jsonb('field_sources').$type<LoadStrategyFieldSources>().notNull(),
  },
  (table) => [
    uniqueIndex('load_strategies_group_training_plan_unique').on(table.groupTrainingPlanId),
  ],
)

export const intensityStrategies = pgTable(
  'intensity_strategies',
  {
    ...baseColumns,
    groupTrainingPlanId: text('group_training_plan_id')
      .notNull()
      .references(() => groupTrainingPlans.id, { onDelete: 'cascade' }),
    goalType: text('goal_type').$type<TrainingGoalType>().notNull(),
    defaultMethod: text('default_method').$type<IntensityMethod>().notNull(),
    maximumIntenseSessionsPerWeek: integer('maximum_intense_sessions_per_week').notNull(),
    minimumRecoveryDaysBetweenIntenseSessions: integer('minimum_recovery_days_between_intense_sessions').notNull(),
    fieldSources: jsonb('field_sources').$type<IntensityStrategyFieldSources>().notNull(),
  },
  (table) => [uniqueIndex('intensity_strategies_plan_unique').on(table.groupTrainingPlanId)],
)

export const macrocycles = pgTable('macrocycles', {
  ...baseColumns,

  title: text('title').notNull(),
  groupTrainingPlanId: text('group_training_plan_id')
    .notNull()
    .references(() => groupTrainingPlans.id, { onDelete: 'cascade' }),

  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  taperingWeeksCount: integer('tapering_weeks_count'),

  targetRaceName: text('target_race_name'),
  targetRaceDate: text('target_race_date'),
  targetRaceDistanceKm: doublePrecision('target_race_distance_km'),
  targetRaceElevationGain: integer('target_race_elevation_gain'),

  notes: text('notes'),
})

export const mesocycles = pgTable('mesocycles', {
  ...baseColumns,

  macrocycleId: text('macrocycle_id')
    .notNull()
    .references(() => macrocycles.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  number: integer('number').notNull(),
  period: text('period').$type<PeriodType>().notNull(),
  objective: text('objective').notNull(),
})

export const microcycles = pgTable('microcycles', {
  ...baseColumns,

  mesocycleId: text('mesocycle_id')
    .notNull()
    .references(() => mesocycles.id, { onDelete: 'cascade' }),
  weekNumber: integer('week_number').notNull(),
  type: text('type').$type<MicrocycleType>().notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),

  targetVolumeKm: doublePrecision('target_volume_km'),
  targetVolumeSource: text('target_volume_source')
    .$type<TargetVolumeSource>()
    .notNull()
    .default('generated'),
  targetElevationGain: integer('target_elevation_gain'),
  targetElevationSource: text('target_elevation_source')
    .$type<TargetElevationSource>()
    .notNull()
    .default('generated'),
  targetDurationMin: integer('target_duration_min'),
  notes: text('notes'),
})

export const microcycleIntensityTargets = pgTable(
  'microcycle_intensity_targets',
  {
    ...baseColumns,
    microcycleId: text('microcycle_id')
      .notNull()
      .references(() => microcycles.id, { onDelete: 'cascade' }),
    emphasis: text('emphasis').$type<IntensityEmphasis>().notNull(),
    intenseSessionsTarget: integer('intense_sessions_target').notNull(),
    predominantZone: text('predominant_zone').$type<IntensityZone>().notNull(),
    referencePercentageTarget: doublePrecision('reference_percentage_target'),
    minimumRecoveryDaysBetweenIntenseSessions: integer('minimum_recovery_days_between_intense_sessions').notNull(),
    fieldSources: jsonb('field_sources').$type<MicrocycleIntensityTargetFieldSources>().notNull(),
  },
  (table) => [uniqueIndex('microcycle_intensity_targets_microcycle_unique').on(table.microcycleId)],
)

export const planningModificationRecords = pgTable('planning_modification_records', {
  ...baseColumns,

  groupTrainingPlanId: text('group_training_plan_id')
    .notNull()
    .references(() => groupTrainingPlans.id, { onDelete: 'cascade' }),

  microcycleId: text('microcycle_id').references(() => microcycles.id, { onDelete: 'set null' }),
  field: text('field').$type<PlanningModificationField>().notNull(),
  previousValue: text('previous_value'),
  newValue: text('new_value'),
  changedByUserId: text('changed_by_user_id').references(() => users.id, { onDelete: 'set null' }),
})

/* -------------------------------------------------------------------------- */
/* 9. WORKOUTS (Catálogo / Plantillas Reutilizables)                          */
/* -------------------------------------------------------------------------- */
export const workouts = pgTable('workouts', {
  ...baseColumns,

  teamId: text('team_id')
    .notNull()
    .references(() => teams.id, { onDelete: 'cascade' }),

  category: text('category').$type<WorkoutTemplateCategory>().notNull(),
  tags: jsonb('tags').$type<string[]>().notNull(),
  archivedAt: text('archived_at'),

  title: text('title').notNull(),
  type: text('type').$type<WorkoutType>().notNull(), // 'Base', 'Intervals', 'Trail', etc.
  distance: doublePrecision('distance'), // km
  time: integer('time'), // min
  gain: integer('gain'), // m D+
  intensityMethod: text('intensity_method').$type<IntensityMethod>(),
  zone: text('zone').$type<IntensityZone>(),
  referencePercentage: doublePrecision('reference_percentage'),
  pace: integer('pace'), // seg/km
  notes: text('notes'), // Indicaciones generales de la sesión
  prescriptionNotes: text('prescription_notes'),
  trackPath: text('track_path'),
  locationKey: text('location_key')
    .$type<string>()
    .references(() => trainingLocations.key),

  // Estructura interna del entrenamiento
  structure: jsonb('structure').$type<SessionStructure>(),
})

/* -------------------------------------------------------------------------- */
/* 10. SESSIONS (Días específicos en el Calendario del Microciclo)            */
/* -------------------------------------------------------------------------- */
export const sessions = pgTable('sessions', {
  ...baseColumns,

  teamId: text('team_id')
    .notNull()
    .references(() => teams.id, { onDelete: 'cascade' }),

  workoutId: text('workout_id').references(() => workouts.id, { onDelete: 'set null' }),

  date: text('date').notNull(),
  title: text('title').notNull(),
  type: text('type').$type<WorkoutType>().notNull(),

  locationKey: text('location_key').references(() => trainingLocations.key),

  trackPath: text('track_path'),
  structure: jsonb('structure').$type<SessionStructure>(),

  notes: text('notes'),
  generationOwnership: text('generation_ownership')
    .$type<SessionGenerationOwnership>()
    .notNull()
    .default('manual'),
  sharedEventKey: text('shared_event_key'),
}, (table) => [
  uniqueIndex('sessions_shared_event_key_unique').on(table.sharedEventKey),
])

/* -------------------------------------------------------------------------- */
/* 11. GROUP SESSION PRESCRIPTIONS (Indicaciones para sesiones grupales)      */
/* -------------------------------------------------------------------------- */
export const groupSessionPrescriptions = pgTable(
  'group_session_prescriptions',
  {
    ...baseColumns,

    sessionId: text('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),

    groupId: text('group_id')
      .notNull()
      .references(() => athleteGroups.id, { onDelete: 'cascade' }),

    microcycleId: text('microcycle_id')
      .notNull()
      .references(() => microcycles.id, { onDelete: 'cascade' }),

    distanceKm: doublePrecision('distance_km'),
    durationMin: integer('duration_min'),
    elevationGain: integer('elevation_gain'),
    primaryObjective: text('primary_objective').$type<VerticalPrimaryObjective>(),
    verticalBlockJson: text('vertical_block_json'),

    intensityMethod: text('intensity_method').$type<IntensityMethod>(),
    zone: text('zone').$type<IntensityZone>(),
    referencePercentage: doublePrecision('reference_percentage'),

    notes: text('notes'),
    generationOwnership: text('generation_ownership')
      .$type<SessionGenerationOwnership>()
      .notNull()
      .default('manual'),
    generationKey: text('generation_key'),
  },
  (table) => [
    uniqueIndex('group_session_prescriptions_session_microcycle_unique').on(table.sessionId, table.microcycleId),
    uniqueIndex('group_session_prescriptions_generation_key_unique').on(table.generationKey),
  ],
)

export const sessionGenerationModificationRecords = pgTable('session_generation_modification_records', {
  ...baseColumns,
  groupTrainingPlanId: text('group_training_plan_id')
    .notNull()
    .references(() => groupTrainingPlans.id, { onDelete: 'cascade' }),
  sessionId: text('session_id').references(() => sessions.id, { onDelete: 'set null' }),
  prescriptionId: text('prescription_id')
    .references(() => groupSessionPrescriptions.id, { onDelete: 'set null' }),
  action: text('action').$type<SessionGenerationModificationAction>().notNull(),
  ownership: text('ownership').$type<SessionGenerationOwnership>().notNull(),
  generationKey: text('generation_key'),
  generationExplanation: jsonb('generation_explanation'),
  previousValue: text('previous_value'),
  newValue: text('new_value'),
  changedByUserId: text('changed_by_user_id').references(() => users.id, { onDelete: 'set null' }),
})

export const athleteSessionAdjustments = pgTable(
  'athlete_session_adjustments',
  {
    ...baseColumns,
    teamId: text('team_id').notNull().references(() => teams.id, { onDelete: 'cascade' }),
    athleteId: text('athlete_id').notNull().references(() => athleteProfiles.id, { onDelete: 'cascade' }),
    sourcePrescriptionId: text('source_prescription_id')
      .notNull()
      .references(() => groupSessionPrescriptions.id, { onDelete: 'restrict' }),
  },
  (table) => [
    uniqueIndex('athlete_session_adjustments_athlete_prescription_unique')
      .on(table.athleteId, table.sourcePrescriptionId),
  ],
)

export const athleteSessionAdjustmentRevisions = pgTable(
  'athlete_session_adjustment_revisions',
  {
    ...baseColumns,
    adjustmentId: text('adjustment_id')
      .notNull()
      .references(() => athleteSessionAdjustments.id, { onDelete: 'cascade' }),
    state: text('state', { enum: ['active', 'withdrawn'] }).notNull().default('active'),
    payload: jsonb('payload').$type<unknown>().notNull(),
    reason: text('reason').notNull(),
    changedByUserId: text('changed_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    isCurrent: boolean('is_current').notNull().default(true),
  },
  (table) => [
    check(
      'athlete_session_adjustment_revisions_state_check',
      sql`${table.state} in ('active', 'withdrawn')`,
    ),
    uniqueIndex('athlete_session_adjustment_revisions_current_unique')
      .on(table.adjustmentId)
      .where(sql`${table.isCurrent} = true`),
  ],
)

/* -------------------------------------------------------------------------- */
/* 12. WORKOUT LOGS (Registro de ejecución + Estado del día)                  */
/* -------------------------------------------------------------------------- */

export const workoutLogs = pgTable('workout_logs', {
  ...baseColumns,

  athleteId: text('athlete_id')
    .notNull()
    .references(() => athleteProfiles.id, { onDelete: 'cascade' }),

  // Referencias a lo que estaba planificado
  sessionId: text('session_id').references(() => sessions.id, { onDelete: 'set null' }),
  workoutId: text('workout_id').references(() => workouts.id, { onDelete: 'set null' }),

  date: text('date').notNull(), // 'YYYY-MM-DD'

  // DayStatus = 'completed' | 'partial' | 'missed' | 'pending' | 'rest'
  status: text('status').$type<DayStatus>().notNull().default('pending'),

  // Datos del entrenamiento realizado (si status es 'completed' o 'partial')
  distanceKm: doublePrecision('distance_km').notNull().default(0),
  durationMin: doublePrecision('duration_min').notNull().default(0),
  elevationGain: integer('elevation_gain').notNull().default(0),
  avgHr: integer('avg_hr'),
  peakHr: integer('peak_hr'),

  // Feedback del atleta
  feeling: text('feeling'),
  rpe: integer('rpe').default(0),
  athleteNotes: text('athlete_notes'),

  // ISO UTC instant, matching the SQLite and existing timestamp storage contract.
  // No default/backfill: legacy occurrence times are unknown.
  performedAt: text('performed_at'),
  loggedAt: text('logged_at')
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
})

/* -------------------------------------------------------------------------- */
/* 13. BILLING H1                                                             */
/* -------------------------------------------------------------------------- */

export const teamEconomicPolicies = pgTable(
  'team_economic_policies',
  {
    ...baseColumns,
    teamId: text('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),
    defaultMonthlyAmountMinor: integer('default_monthly_amount_minor').notNull(),
    currency: text('currency').notNull(),
    ordinaryDueDay: integer('ordinary_due_day').notNull(),
    effectiveFrom: text('effective_from').notNull(),
    effectiveUntil: text('effective_until'),
    createdByUserId: text('created_by_user_id').references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    index('team_economic_policies_team_dates_idx').on(table.teamId, table.effectiveFrom, table.effectiveUntil),
    check('team_economic_policies_amount_positive_check', sql`${table.defaultMonthlyAmountMinor} > 0`),
    check('team_economic_policies_due_day_check', sql`${table.ordinaryDueDay} between 1 and 31`),
    check('team_economic_policies_date_order_check', sql`${table.effectiveUntil} is null or ${table.effectiveUntil} > ${table.effectiveFrom}`),
  ],
)

export const athleteBillingTerms = pgTable(
  'athlete_billing_terms',
  {
    ...baseColumns,
    athleteId: text('athlete_id')
      .notNull()
      .references(() => athleteProfiles.id, { onDelete: 'cascade' }),
    monthlyAmountMinor: integer('monthly_amount_minor').notNull(),
    currency: text('currency').notNull(),
    effectiveFrom: text('effective_from').notNull(),
    effectiveUntil: text('effective_until'),
    createdByUserId: text('created_by_user_id').references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    index('athlete_billing_terms_athlete_dates_idx').on(table.athleteId, table.effectiveFrom, table.effectiveUntil),
    check('athlete_billing_terms_amount_positive_check', sql`${table.monthlyAmountMinor} > 0`),
    check('athlete_billing_terms_date_order_check', sql`${table.effectiveUntil} is null or ${table.effectiveUntil} > ${table.effectiveFrom}`),
  ],
)

export const monthlyCharges = pgTable(
  'monthly_charges',
  {
    ...baseColumns,
    athleteId: text('athlete_id')
      .notNull()
      .references(() => athleteProfiles.id, { onDelete: 'restrict' }),
    billingTermsId: text('billing_terms_id')
      .notNull()
      .references(() => athleteBillingTerms.id, { onDelete: 'restrict' }),
    year: integer('year').notNull(),
    month: integer('month').notNull(),
    baseAmountMinor: integer('base_amount_minor').notNull(),
    amountDueMinor: integer('amount_due_minor').notNull(),
    currency: text('currency').notNull(),
    baseDueDate: text('base_due_date').notNull(),
    effectiveDueDate: text('effective_due_date').notNull(),
  },
  (table) => [
    uniqueIndex('monthly_charges_athlete_year_month_unique').on(table.athleteId, table.year, table.month),
    index('monthly_charges_billing_terms_idx').on(table.billingTermsId),
    check('monthly_charges_month_check', sql`${table.month} between 1 and 12`),
    check('monthly_charges_amount_positive_check', sql`${table.baseAmountMinor} > 0 and ${table.amountDueMinor} >= 0`),
  ],
)

export const globalMonthlyDueDateExceptions = pgTable(
  'global_monthly_due_date_exceptions',
  {
    ...baseColumns,
    teamId: text('team_id')
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),
    year: integer('year').notNull(),
    month: integer('month').notNull(),
    dueDate: text('due_date').notNull(),
    reason: text('reason').notNull(),
    isCurrent: boolean('is_current').notNull().default(true),
    createdByUserId: text('created_by_user_id').references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    check('global_monthly_due_date_exceptions_month_check', sql`${table.month} between 1 and 12`),
    uniqueIndex('global_monthly_due_date_exceptions_team_period_current_unique')
      .on(table.teamId, table.year, table.month)
      .where(sql`${table.isCurrent} = true`),
  ],
)

export const monthlyChargeReductions = pgTable(
  'monthly_charge_reductions',
  {
    ...baseColumns,
    monthlyChargeId: text('monthly_charge_id')
      .notNull()
      .references(() => monthlyCharges.id, { onDelete: 'restrict' }),
    reductionAmountMinor: integer('reduction_amount_minor').notNull(),
    reason: text('reason').notNull(),
    isCurrent: boolean('is_current').notNull().default(true),
    createdByUserId: text('created_by_user_id').references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    check('monthly_charge_reductions_amount_check', sql`${table.reductionAmountMinor} >= 0`),
    uniqueIndex('monthly_charge_reductions_charge_current_unique')
      .on(table.monthlyChargeId)
      .where(sql`${table.isCurrent} = true`),
  ],
)

export const monthlyChargeExtensions = pgTable(
  'monthly_charge_extensions',
  {
    ...baseColumns,
    monthlyChargeId: text('monthly_charge_id')
      .notNull()
      .references(() => monthlyCharges.id, { onDelete: 'restrict' }),
    extendedDueDate: text('extended_due_date'),
    reason: text('reason').notNull(),
    isCurrent: boolean('is_current').notNull().default(true),
    createdByUserId: text('created_by_user_id').references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    uniqueIndex('monthly_charge_extensions_charge_current_unique')
      .on(table.monthlyChargeId)
      .where(sql`${table.isCurrent} = true`),
  ],
)

export const paymentRevisions = pgTable(
  'payment_revisions',
  {
    ...baseColumns,
    paymentId: text('payment_id').notNull(),
    monthlyChargeId: text('monthly_charge_id')
      .notNull()
      .references(() => monthlyCharges.id, { onDelete: 'restrict' }),
    amountMinor: integer('amount_minor').notNull(),
    paymentMethod: text('payment_method', { enum: ['cash', 'bank_transfer'] }).notNull(),
    paidAt: text('paid_at').notNull(),
    voided: boolean('voided').notNull().default(false),
    isCurrent: boolean('is_current').notNull().default(true),
    createdByUserId: text('created_by_user_id').references(() => users.id, { onDelete: 'restrict' }),
  },
  (table) => [
    check('payment_revisions_amount_positive_check', sql`${table.amountMinor} > 0`),
    check('payment_revisions_method_check', sql`${table.paymentMethod} in ('cash', 'bank_transfer')`),
    index('payment_revisions_monthly_charge_idx').on(table.monthlyChargeId),
    uniqueIndex('payment_revisions_payment_current_unique')
      .on(table.paymentId)
      .where(sql`${table.isCurrent} = true`),
  ],
)

/* -------------------------------------------------------------------------- */
/* 13A. LEGACY MEMBERSHIPS                                                    */
/* -------------------------------------------------------------------------- */

export const memberships = pgTable('memberships', {
  ...baseColumns,

  athleteId: text('athlete_id')
    .notNull()
    .references(() => athleteProfiles.id, { onDelete: 'cascade' }),

  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  amount: doublePrecision('amount').notNull(),
  status: text('status', { enum: ['active', 'pending', 'expired', 'cancelled'] })
    .notNull()
    .default('pending'),
  paymentMethod: text('payment_method', { enum: ['cash', 'transfer', 'card', 'other'] }),
  notes: text('notes'),
})

/* -------------------------------------------------------------------------- */
/* 14. SHOES (Calzado del atleta)                                              */
/* -------------------------------------------------------------------------- */

export const shoes = pgTable('shoes', {
  ...baseColumns,

  athleteId: text('athlete_id')
    .notNull()
    .references(() => athleteProfiles.id, { onDelete: 'cascade' }),

  type: text('type').notNull(), // Ej: "Trail / Competición"
  brand: text('brand').notNull(),
  model: text('model').notNull(),
  maxKm: doublePrecision('max_km').notNull(), // Ej: 800 km
  purchaseDate: text('purchase_date'),

  currentKm: doublePrecision('current_km').notNull().default(0),
  retiredAt: text('retired_at'), // Fecha cuando se dejó de usar
  notes: text('notes'),

  isActive: boolean('is_active').notNull().default(true),
  isDefault: boolean('is_default').notNull().default(false),
})

/* -------------------------------------------------------------------------- */
/* 15. RELACIONES                                                             */
/* -------------------------------------------------------------------------- */

export const teamsRelations = relations(teams, ({ many }) => ({
  athletes: many(athleteProfiles),
  groups: many(athleteGroups),
  planningCohorts: many(planningCohorts),
  sessions: many(sessions),
  workouts: many(workouts),
}))

export const usersRelations = relations(users, ({ one, many }) => ({
  athleteProfile: one(athleteProfiles, {
    fields: [users.id],
    references: [athleteProfiles.userId],
  }),
  groupChanges: many(groupHistoryRecords),
  planningChanges: many(planningModificationRecords),
}))

export const athleteGroupsRelations = relations(athleteGroups, ({ one, many }) => ({
  team: one(teams, {
    fields: [athleteGroups.teamId],
    references: [teams.id],
  }),
  athletes: many(athleteProfiles),
  previousGroupHistory: many(groupHistoryRecords, {
    relationName: 'previousGroup',
  }),
  newGroupHistory: many(groupHistoryRecords, {
    relationName: 'newGroup',
  }),
  sessionPrescriptions: many(groupSessionPrescriptions),
  trainingPlans: many(groupTrainingPlans),
  planningCohorts: many(planningCohorts),
}))

export const athleteProfilesRelations = relations(athleteProfiles, ({ one, many }) => ({
  user: one(users, {
    fields: [athleteProfiles.userId],
    references: [users.id],
  }),
  team: one(teams, {
    fields: [athleteProfiles.teamId],
    references: [teams.id],
  }),
  group: one(athleteGroups, {
    fields: [athleteProfiles.groupId],
    references: [athleteGroups.id],
  }),
  trainingGoals: many(trainingGoals),
  physiologyHistory: many(physiologyRecords),
  groupHistory: many(groupHistoryRecords),
  shoes: many(shoes),
  workoutLogs: many(workoutLogs),
  memberships: many(memberships),
  planningCohortMemberships: many(planningCohortMemberships),
}))

export const planningCohortsRelations = relations(planningCohorts, ({ one, many }) => ({
  team: one(teams, {
    fields: [planningCohorts.teamId],
    references: [teams.id],
  }),
  group: one(athleteGroups, {
    fields: [planningCohorts.groupId],
    references: [athleteGroups.id],
  }),
  memberships: many(planningCohortMemberships),
  planningVariant: one(groupTrainingPlans),
}))

export const planningCohortMembershipsRelations = relations(planningCohortMemberships, ({ one }) => ({
  planningCohort: one(planningCohorts, {
    fields: [planningCohortMemberships.planningCohortId],
    references: [planningCohorts.id],
  }),
  athleteProfile: one(athleteProfiles, {
    fields: [planningCohortMemberships.athleteProfileId],
    references: [athleteProfiles.id],
  }),
  assignedBy: one(users, {
    fields: [planningCohortMemberships.assignedByUserId],
    references: [users.id],
    relationName: 'planningCohortMembershipAssignedBy',
  }),
  endedBy: one(users, {
    fields: [planningCohortMemberships.endedByUserId],
    references: [users.id],
    relationName: 'planningCohortMembershipEndedBy',
  }),
}))

export const physiologyRecordsRelations = relations(physiologyRecords, ({ one }) => ({
  athlete: one(athleteProfiles, { fields: [physiologyRecords.athleteId], references: [athleteProfiles.id] }),
}))

export const groupHistoryRecordsRelations = relations(groupHistoryRecords, ({ one }) => ({
  athlete: one(athleteProfiles, {
    fields: [groupHistoryRecords.athleteId],
    references: [athleteProfiles.id],
  }),
  previousGroup: one(athleteGroups, {
    fields: [groupHistoryRecords.previousGroupId],
    references: [athleteGroups.id],
    relationName: 'previousGroup',
  }),
  newGroup: one(athleteGroups, {
    fields: [groupHistoryRecords.newGroupId],
    references: [athleteGroups.id],
    relationName: 'newGroup',
  }),
  changedBy: one(users, {
    fields: [groupHistoryRecords.changedByUserId],
    references: [users.id],
  }),
}))

export const shoesRelations = relations(shoes, ({ one }) => ({
  athlete: one(athleteProfiles, { fields: [shoes.athleteId], references: [athleteProfiles.id] }),
}))

export const membershipsRelations = relations(memberships, ({ one }) => ({
  athlete: one(athleteProfiles, {
    fields: [memberships.athleteId],
    references: [athleteProfiles.id],
  }),
}))

// Relaciones de Planificación

export const trainingGoalsRelations = relations(trainingGoals, ({ one }) => ({
  athlete: one(athleteProfiles, {
    fields: [trainingGoals.athleteId],
    references: [athleteProfiles.id],
  }),
}))

export const groupTrainingPlansRelations = relations(groupTrainingPlans, ({ one, many }) => ({
  group: one(athleteGroups, {
    fields: [groupTrainingPlans.groupId],
    references: [athleteGroups.id],
  }),
  planningCohort: one(planningCohorts, {
    fields: [groupTrainingPlans.planningCohortId],
    references: [planningCohorts.id],
  }),
  sourceGroupTrainingPlan: one(groupTrainingPlans, {
    fields: [groupTrainingPlans.sourceGroupTrainingPlanId],
    references: [groupTrainingPlans.id],
    relationName: 'planningVariantSource',
  }),
  derivedVariants: many(groupTrainingPlans, {
    relationName: 'planningVariantSource',
  }),
  macrocycles: many(macrocycles),
  modifications: many(planningModificationRecords),
  loadStrategy: one(loadStrategies),
  intensityStrategy: one(intensityStrategies),
}))

export const loadStrategiesRelations = relations(loadStrategies, ({ one }) => ({
  groupTrainingPlan: one(groupTrainingPlans, {
    fields: [loadStrategies.groupTrainingPlanId],
    references: [groupTrainingPlans.id],
  }),
}))

export const intensityStrategiesRelations = relations(intensityStrategies, ({ one }) => ({
  groupTrainingPlan: one(groupTrainingPlans, {
    fields: [intensityStrategies.groupTrainingPlanId],
    references: [groupTrainingPlans.id],
  }),
}))

export const macrocyclesRelations = relations(macrocycles, ({ one, many }) => ({
  groupTrainingPlan: one(groupTrainingPlans, {
    fields: [macrocycles.groupTrainingPlanId],
    references: [groupTrainingPlans.id],
  }),
  mesocycles: many(mesocycles),
}))

export const mesocyclesRelations = relations(mesocycles, ({ one, many }) => ({
  macrocycle: one(macrocycles, { fields: [mesocycles.macrocycleId], references: [macrocycles.id] }),
  microcycles: many(microcycles),
}))

export const microcyclesRelations = relations(microcycles, ({ one, many }) => ({
  mesocycle: one(mesocycles, {
    fields: [microcycles.mesocycleId],
    references: [mesocycles.id],
  }),
  sessionPrescriptions: many(groupSessionPrescriptions),
  modifications: many(planningModificationRecords),
  intensityTarget: one(microcycleIntensityTargets),
}))

export const microcycleIntensityTargetsRelations = relations(microcycleIntensityTargets, ({ one }) => ({
  microcycle: one(microcycles, {
    fields: [microcycleIntensityTargets.microcycleId],
    references: [microcycles.id],
  }),
}))

export const planningModificationRecordsRelations = relations(planningModificationRecords, ({ one }) => ({
  groupTrainingPlan: one(groupTrainingPlans, {
    fields: [planningModificationRecords.groupTrainingPlanId],
    references: [groupTrainingPlans.id],
  }),
  microcycle: one(microcycles, {
    fields: [planningModificationRecords.microcycleId],
    references: [microcycles.id],
  }),
  changedBy: one(users, {
    fields: [planningModificationRecords.changedByUserId],
    references: [users.id],
  }),
}))

export const sessionsRelations = relations(sessions, ({ one, many }) => ({
  team: one(teams, {
    fields: [sessions.teamId],
    references: [teams.id],
  }),
  workout: one(workouts, {
    fields: [sessions.workoutId],
    references: [workouts.id],
  }),
  location: one(trainingLocations, {
    fields: [sessions.locationKey],
    references: [trainingLocations.key],
  }),
  sessionPrescriptions: many(groupSessionPrescriptions),
  workoutLogs: many(workoutLogs),
}))

export const groupSessionPrescriptionsRelations = relations(groupSessionPrescriptions, ({ one }) => ({
  session: one(sessions, {
    fields: [groupSessionPrescriptions.sessionId],
    references: [sessions.id],
  }),
  group: one(athleteGroups, {
    fields: [groupSessionPrescriptions.groupId],
    references: [athleteGroups.id],
  }),
  microcycle: one(microcycles, {
    fields: [groupSessionPrescriptions.microcycleId],
    references: [microcycles.id],
  }),
}))

export const workoutsRelations = relations(workouts, ({ one, many }) => ({
  team: one(teams, {
    fields: [workouts.teamId],
    references: [teams.id],
  }),
  location: one(trainingLocations, {
    fields: [workouts.locationKey],
    references: [trainingLocations.key],
  }),
  sessions: many(sessions),
  workoutLogs: many(workoutLogs),
}))

export const workoutLogsRelations = relations(workoutLogs, ({ one }) => ({
  athlete: one(athleteProfiles, { fields: [workoutLogs.athleteId], references: [athleteProfiles.id] }),
  session: one(sessions, { fields: [workoutLogs.sessionId], references: [sessions.id] }),
  workout: one(workouts, { fields: [workoutLogs.workoutId], references: [workouts.id] }),
}))


/** KAN-643: immutable notification episode identity, independent read/resolution. */
export const notificationEpisodes = pgTable('notification_episodes', {
  id: text('id').primaryKey(),
  recipientUserId: text('recipient_user_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  teamId: text('team_id').notNull().references(() => teams.id, { onDelete: 'restrict' }),
  athleteProfileId: text('athlete_profile_id').notNull().references(() => athleteProfiles.id, { onDelete: 'restrict' }),
  type: text('type').notNull(),
  sourceKey: text('source_key').notNull(),
  conditionCode: text('condition_code').notNull(),
  periodKey: text('period_key'),
  destinationKey: text('destination_key').notNull(),
  observedOn: text('observed_on').notNull(),
  createdAt: text('created_at').notNull(),
  readAt: text('read_at'),
  resolvedAt: text('resolved_at'),
  resolutionReason: text('resolution_reason'),
}, (table) => [
  uniqueIndex('notification_episodes_active_source_unique')
    .on(table.recipientUserId, table.teamId, table.athleteProfileId, table.sourceKey)
    .where(sql`${table.resolvedAt} is null`),
  index('notification_episodes_scope_created_idx')
    .on(table.recipientUserId, table.teamId, table.athleteProfileId, table.createdAt),
  check('notification_episodes_type_check', sql`${table.type} = 'membership_economic' and ${table.sourceKey} = 'membership' and ${table.destinationKey} = 'membership_account'`),
  check('notification_episodes_condition_check', sql`(${table.conditionCode} = 'prior_overdue_debt' and ${table.periodKey} is null) or (${table.conditionCode} in ('current_pending', 'current_overdue') and ${table.periodKey} is not null and length(${table.periodKey}) = 7 and substr(${table.periodKey}, 5, 1) = '-' and substr(${table.periodKey}, 6, 2) between '01' and '12')`),
  check('notification_episodes_observation_check', sql`length(${table.observedOn}) = 10 and length(${table.createdAt}) = 24`),
  check('notification_episodes_read_check', sql`${table.readAt} is null or (length(${table.readAt}) = 24 and ${table.readAt} >= ${table.createdAt})`),
  check('notification_episodes_resolution_check', sql`(${table.resolvedAt} is null and ${table.resolutionReason} is null) or (${table.resolvedAt} is not null and length(${table.resolvedAt}) = 24 and ${table.resolvedAt} >= ${table.createdAt} and ${table.resolutionReason} is not null and ${table.resolutionReason} in ('condition_changed', 'condition_cleared', 'period_ended'))`),
]).enableRLS()
