'use client'

import { useState, useEffect, useMemo } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Clock, Zap, Gauge } from 'lucide-react'
import type {
  ManualRealizedTrainingClientInput,
  RealizedTrainingRecord,
  TrackData,
  WeatherData,
  WorkoutCardProps,
} from '@/types'
import {
  correctManualRealizedTrainingAction,
  createManualRealizedTrainingAction,
  getManualRealizedSessionStateAction,
} from '@/app/actions/realized-training-actions'
import { saveRealizedGpx, type GpxDraft } from '@/lib/realized-training/gpx-client'
import type { GpxMetricProvenanceMap } from '@/lib/realized-training/gpx-metric-acceptance'
import { TRAINING_LOCATIONS, DEFAULT_FALLBACK_LOCATION } from '@/data/data'
import { HR_ZONES } from '@/lib/constants'
import { HrZoneConfig } from '@/lib/constants'
import { formatShortDate } from '@/lib/date-helpers'
import { getCurrentISODateInTimeZone } from '@/lib/date-time/current-calendar-date'
import { APPLICATION_REGIONAL_FALLBACKS, resolveApplicationRegionalContext } from '@/lib/regionalization/application-regional-context'
import { getWorkoutIcon } from '@/lib/workout-helpers'
import { formatPace, paceToSpeed } from '@/lib/formatters'
import { fetchDailyWeather } from '@/service/weather/open-meteo'
import { resolveExecutionGuidance } from '@/lib/physiology/execution-guidance'
import { resolveAthleteCaptureUiState, type AthleteCaptureUiState } from '@workouts/lib/athlete-capture-ui-state'

interface UseWorkoutCardParams {
  workout: WorkoutCardProps['workout']
  date?: string
  TrackData?: TrackData | null
  isCompleted?: boolean
  onRealizedTrainingSaved?: (record: RealizedTrainingRecord) => void
}

interface DurableCaptureState {
  readonly sessionId: string
  readonly captured: boolean
  readonly workoutLogId: string | null
  readonly editableInput: ManualRealizedTrainingClientInput | null
  readonly revision?: string | null
  readonly metricProvenance?: GpxMetricProvenanceMap
}

export function useWorkoutCard({
  workout,
  date,
  TrackData,
  isCompleted: initialIsCompleted = false,
  onRealizedTrainingSaved,
}: UseWorkoutCardParams) {
  const locale = useLocale()
  const t = useTranslations('Workouts')
  const language = locale === 'en' ? 'en' : 'es'
  const { presentationLocale } = resolveApplicationRegionalContext({ language })

  const [isLogOpen, setIsLogOpen] = useState(false)
  const [weather, setWeather] = useState<WeatherData | null>(null)
  const [isLoadingWeather, setIsLoadingWeather] = useState(true)
  const sessionId = String(workout.id)
  const [captureState, setCaptureState] = useState<DurableCaptureState | null>(null)
  const [captureUiState, setCaptureUiState] = useState<AthleteCaptureUiState>(() =>
    resolveAthleteCaptureUiState({ kind: 'loading' }),
  )
  const isCaptureReady = captureUiState.canCapture && captureState?.sessionId === sessionId
  const isLogged = isCaptureReady ? captureState.captured : initialIsCompleted
  const canEditLoggedWorkout = Boolean(
    isCaptureReady && captureState?.captured && captureState.workoutLogId && captureState.editableInput,
  )

  useEffect(() => {
    let active = true
    setCaptureState(null)
    setCaptureUiState(resolveAthleteCaptureUiState({ kind: 'loading' }))
    getManualRealizedSessionStateAction(sessionId).then(result => {
      if (!active) return
      setCaptureUiState(resolveAthleteCaptureUiState({ kind: 'response', response: result }))
      if (result.success) {
        setCaptureState({
          sessionId,
          captured: result.captured,
          workoutLogId: result.workoutLogId,
          editableInput: result.editableInput,
          revision: result.revision,
          metricProvenance: result.metricProvenance,
        })
      }
    }).catch(() => {
      if (active) {
        setCaptureState(null)
        setCaptureUiState(resolveAthleteCaptureUiState({ kind: 'error' }))
      }
    })
    return () => { active = false }
  }, [sessionId])

  const headerTitle = workout.type ? t(`types.${workout.type}`) : workout.title
  const WorkoutIcon = getWorkoutIcon(workout.type)
  const dateLabel = useMemo(() => (date ? formatShortDate(date, presentationLocale) : ''), [date, presentationLocale])
  const todayStr = useMemo(() => getCurrentISODateInTimeZone(APPLICATION_REGIONAL_FALLBACKS.timeZone), [])
  const isPast = Boolean(date && date < todayStr)
  const isFuture = Boolean(date && date > todayStr)

  const zoneInfo: HrZoneConfig = useMemo(() => {
    return HR_ZONES[workout.zone] ?? HR_ZONES.Z1
  }, [workout.zone])

  // HR guidance remains unavailable until explicit athlete evidence reaches this boundary.
  const bpmRange = ''
  const executionGuidance = useMemo(() => resolveExecutionGuidance({
    intensity: workout.intensity ?? { method: 'hr_zone', zone: workout.zone },
    runningReference: workout.runningReference ?? { status: 'unknown' },
  }), [workout.intensity, workout.runningReference, workout.zone])

  const targetCoordinates = useMemo(() => {
    if (TrackData?.startCoordinates) return TrackData.startCoordinates
    if (workout.locationKey && TRAINING_LOCATIONS[workout.locationKey]) {
      return TRAINING_LOCATIONS[workout.locationKey]
    }
    return DEFAULT_FALLBACK_LOCATION
  }, [TrackData, workout.locationKey])

  useEffect(() => {
    let isMounted = true

    const loadWeather = async () => {
      await Promise.resolve()

      if (isPast || !date) {
        if (isMounted) {
          setWeather(null)
          setIsLoadingWeather(false)
        }
        return
      }

      if (isMounted) setIsLoadingWeather(true)

      try {
        const data = await fetchDailyWeather(-31.529822, -68.5440881, date)
        if (isMounted) setWeather(data)
      } catch (error) {
        console.error('Error loading workout weather:', error)
      } finally {
        if (isMounted) setIsLoadingWeather(false)
      }
    }

    loadWeather()
    return () => {
      isMounted = false
    }
  }, [date, isPast, targetCoordinates.lat, targetCoordinates.lon])

  const timeDisplay = workout.time
  const paceDisplay = formatPace(workout.pace)
  const speedDisplay = paceToSpeed(workout.pace)

  const stats = useMemo(
    () => [
      {
        kind: 'duration' as const,
        icon: Clock,
        label: t('card.plannedDuration'),
        value: timeDisplay,
        unit: 'min',
      },
      { kind: 'pace' as const, icon: Zap, label: t('card.avgPace'), value: paceDisplay, unit: '/km' },
      {
        kind: 'speed' as const,
        icon: Gauge,
        label: t('card.avgSpeed'),
        value: speedDisplay,
        unit: 'km/h',
      },
    ],
    [timeDisplay, paceDisplay, speedDisplay, t],
  )

  const openLogDialog = async () => {
    const result = await getManualRealizedSessionStateAction(sessionId).catch(() => null)
    if (!result?.success) return
    setCaptureState({ sessionId, captured: result.captured, workoutLogId: result.workoutLogId, editableInput: result.editableInput, revision: result.revision, metricProvenance: result.metricProvenance })
    setIsLogOpen(true)
  }
  const closeLogDialog = () => setIsLogOpen(false)

  /** Creates the first durable capture or appends a traced correction to it. */
  const handleSaveSession = async (data: ManualRealizedTrainingClientInput, gpx?: GpxDraft) => {
    if (gpx) {
      const target = captureState?.captured ? (captureState.workoutLogId && captureState.revision ? { kind: 'correct' as const, workoutLogId: captureState.workoutLogId, expectedRevision: captureState.revision } : null) : { kind: 'create' as const }
      if (!target) return false
      const result = await saveRealizedGpx(gpx, { capture: data, target })
      if (!result.success) {
        if (result.error === 'blocked_for_prior_debt' || result.error === 'economic_evidence_unavailable') return result.error
        return false
      }
      const restored = await getManualRealizedSessionStateAction(sessionId).catch(() => null)
      if (restored?.success) setCaptureState({ sessionId, captured: restored.captured, workoutLogId: restored.workoutLogId, editableInput: restored.editableInput, revision: restored.revision, metricProvenance: restored.metricProvenance })
      else setCaptureState(null)
      onRealizedTrainingSaved?.(result.data)
      return true
    }
    if (captureState?.captured && captureState.workoutLogId && captureState.editableInput) {
      const result = await correctManualRealizedTrainingAction({
        workoutLogId: captureState.workoutLogId,
        reason: null,
        replacement: data,
      })
      if (!result.success) {
        if (result.error === 'blocked_for_prior_debt') return 'blocked_for_prior_debt' as const
        if (result.error === 'economic_evidence_unavailable') return 'economic_evidence_unavailable' as const
        return false
      }
      setCaptureState({
        sessionId,
        captured: true,
        workoutLogId: captureState.workoutLogId,
        editableInput: data,
      })
      onRealizedTrainingSaved?.(result.data)
      return true
    }

    const result = await createManualRealizedTrainingAction(data)
    if (!result.success) {
        if (result.error === 'blocked_for_prior_debt') return 'blocked_for_prior_debt' as const
        if (result.error === 'economic_evidence_unavailable') return 'economic_evidence_unavailable' as const
        return false
      }
    setCaptureState({
      sessionId,
      captured: true,
      workoutLogId: result.data.id,
      editableInput: data,
    })
    onRealizedTrainingSaved?.(result.data)
    return true
  }

  return {
    WorkoutIcon,
    headerTitle,
    dateLabel,
    isLogOpen,
    weather,
    isLoadingWeather,
    isPast,
    isFuture,
    isLogged,
    isCaptureReady,
    captureUiState,
    canEditLoggedWorkout,
    editableCaptureInput: captureState?.editableInput ?? null,
    metricProvenance: captureState?.metricProvenance,
    stats,
    zoneInfo,
    bpmRange,
    executionGuidance,
    openLogDialog,
    closeLogDialog,
    handleSaveSession,
  }
}
