'use client'

import { SessionWithWorkout, useHomeTab, UseHomeTabProps } from '@workouts/hooks/useHomeTab'
import type { useAthleteNotificationCenter } from '@/features/notifications/hooks/useAthleteNotificationCenter'
import { HomeHeader } from '@workouts/components/HomeHeader'
import { WeeklyCalendarCard } from '@workouts/components/WeeklyCalendarCard'
import { TodayWorkoutCard, RaceCard, RestCard, FreeRealizedWorkoutCard } from '@workouts/components/WorkoutCard'
import { ElevationProfileCard } from '@workouts/components/ElevationProfileCard'
import { RouteMapCard } from '@workouts/components/RouteMapCard'
import { getCurrentAthletePlanningWeek } from '@/app/actions/dashboard-actions'
import { getCurrentAthleteRealizedTrainingRangeAction } from '@/app/actions/realized-training-actions'
import { Team } from '@/types'
import { getCurrentAthleteTrack1000mPerformanceAction } from '@/app/actions/field-performance-test-actions'
import type { RunningReference } from '@/lib/physiology/running-reference'
import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { AthletePageState } from '@/features/athlete-planning/components/AthletePageState'

interface HomeTabProps {
  initialAthlete: UseHomeTabProps['initialAthlete']
  initialSchedule: SessionWithWorkout[]
  initialRealizedTraining: UseHomeTabProps['initialRealizedTraining']
  locale: string
  runningReference: RunningReference
  notifications?: ReturnType<typeof useAthleteNotificationCenter>
}

export function HomeTab({ initialAthlete, initialSchedule, initialRealizedTraining, locale, runningReference: initialRunningReference, notifications }: HomeTabProps) {
  const [runningReference, setRunningReference] = useState<RunningReference>(initialRunningReference)
  const tPlan = useTranslations('AthletePlan')

  const handleWeekChange = async (startDateIso: string) => {
    const result = await getCurrentAthletePlanningWeek(startDateIso)
    if (result.success && result.data) return { status: 'loaded' as const, data: result.data.sessions }
    if (result.status === 'unauthorized') return { status: 'denied' as const }
    if (result.status === 'conflict') return { status: 'conflict' as const }
    return { status: 'error' as const }
  }

  const handleRealizedTrainingWeekChange = async (startDateIso: string, endDateIso: string) => {
    const result = await getCurrentAthleteRealizedTrainingRangeAction(startDateIso, endDateIso)
    if (result.success) return { status: 'loaded' as const, data: result.data }
    if (result.status === 'denied') return { status: 'denied' as const }
    return { status: 'error' as const }
  }

  const {
    team,
    athlete,
    weeklyCycle,
    weekDays,
    selectedDay,
    selectedDate,
    selectedWeekDay,
    currentWorkout,
    currentWorkouts,
    currentFreeWorkouts,
    elevationChartData,
    TrackData,
    onSelectDay,
    onPrevWeek,
    onNextWeek,
    onSelectDate,
    onRealizedTrainingSaved,
    weekLoadState,
  } = useHomeTab({
    initialSchedule,
    initialRealizedTraining,
    initialAthlete,
    locale,
    onWeekChange: handleWeekChange,
    onRealizedTrainingWeekChange: handleRealizedTrainingWeekChange,
  })

  useEffect(() => {
    const effectiveDate = selectedWeekDay?.fullDate
    if (!effectiveDate) {
      setRunningReference({ status: 'unknown' })
      return
    }

    let active = true
    getCurrentAthleteTrack1000mPerformanceAction(effectiveDate)
      .then(result => {
        if (active) {
          setRunningReference(result.success ? result.data.reference : { status: 'unknown' })
        }
      })
      .catch(() => {
        if (active) setRunningReference({ status: 'unknown' })
      })

    return () => {
      active = false
    }
  }, [selectedWeekDay?.fullDate])

  const fallbackTeam: Team = {
    id: 'default',
    name: '—',
    description: '',
    avatarLight: '/default-avatar.png',
    avatarDark: '/default-avatar.png',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    isDeleted: false,
  }

  if (weekLoadState === 'conflict') return <AthletePageState message={tPlan('resolutionConflict')} />
  if (weekLoadState === 'denied' || weekLoadState === 'error') {
    return <AthletePageState message={weekLoadState === 'denied' ? tPlan('unauthorized') : tPlan('loadError')} />
  }
  if (weekLoadState === 'loading') {
    return <div role='status' className='mx-auto w-full max-w-5xl px-4 py-6 text-center text-muted-foreground'>{tPlan('loading')}</div>
  }

  return (
    <div className='mx-auto w-full max-w-5xl px-4 py-6 sm:px-6'>
      <div className='grid gap-4 lg:grid-cols-2 lg:items-start'>
        <div className='lg:sticky lg:top-6 lg:self-start'>
          <header className='sticky top-0 z-20 bg-background pb-4 lg:static lg:z-auto'>
            <HomeHeader team={team || fallbackTeam} athlete={athlete} notifications={notifications} />
          </header>

          <WeeklyCalendarCard
            cycle={weeklyCycle}
            weekDays={weekDays}
            selectedDay={selectedDay}
            selectedDate={selectedDate}
            onSelectDay={onSelectDay}
            onPrevWeek={onPrevWeek}
            onNextWeek={onNextWeek}
            onSelectDate={onSelectDate}
          />
        </div>

        <section className='space-y-4 lg:pt-18'>
          {currentWorkouts.length > 0 ? (
            <div className='space-y-4'>
              {currentWorkouts.map((workout, index) => workout.type === 'Race' ? (
                <RaceCard
                  key={workout.id}
                  date={selectedWeekDay?.fullDate}
                  workout={workout}
                  onRealizedTrainingSaved={onRealizedTrainingSaved}
                />
              ) : (
                <TodayWorkoutCard
                  key={workout.id}
                  workout={{ ...workout, runningReference }}
                  date={selectedWeekDay?.fullDate}
                  TrackData={index === 0 ? TrackData : null}
                  onRealizedTrainingSaved={onRealizedTrainingSaved}
                />
              ))}
            </div>
          ) : null}

          {currentFreeWorkouts.map(record => (
            <FreeRealizedWorkoutCard key={record.id} record={record} onRealizedTrainingSaved={onRealizedTrainingSaved} />
          ))}
          <RestCard
            date={selectedWeekDay?.fullDate}
            isPlannedDay={currentWorkouts.length > 0}
            hasFreeWorkouts={currentFreeWorkouts.length > 0}
            onRealizedTrainingSaved={onRealizedTrainingSaved}
          />

          {elevationChartData && <ElevationProfileCard {...elevationChartData} />}

          {currentWorkout && elevationChartData && (
            <RouteMapCard
              title={currentWorkout.title}
              distanceKm={TrackData?.distanceKm ?? currentWorkout.distance}
              gainMeters={TrackData?.gainMeters ?? currentWorkout.gain}
              maxGradePct={TrackData?.maxGradePct ?? 0}
              trackPoints={TrackData?.trackPoints ?? []}
            />
          )}
        </section>
      </div>
    </div>
  )
}
