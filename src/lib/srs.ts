import { type SelfRating, type WordStatus } from '@/types/index'

export interface SrsInput {
  quality: SelfRating // 1 | 3 | 5
  repetitions: number
  easeFactor: number
  intervalDays: number
}

export interface SrsOutput {
  repetitions: number
  easeFactor: number
  intervalDays: number
  nextReviewDate: string // ISO date string
  status: WordStatus
}

export function calculateSrs(input: SrsInput): SrsOutput {
  const { quality, repetitions, easeFactor, intervalDays } = input

  let newRepetitions: number
  let newEaseFactor: number
  let newIntervalDays: number

  if (quality < 3) {
    // Failed attempt: reset progress
    newRepetitions = 0
    newIntervalDays = 1
    newEaseFactor = easeFactor // Don't update EF on failure
  } else {
    // Successful attempt
    if (repetitions === 0) {
      // First successful attempt
      newIntervalDays = 1
    } else if (repetitions === 1) {
      // Second successful attempt
      newIntervalDays = 3
    } else {
      // Third and beyond
      newIntervalDays = Math.round(intervalDays * easeFactor)
    }

    newRepetitions = repetitions + 1

    // Update ease factor using SM-2 formula
    const q = quality
    newEaseFactor =
      easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))

    // EF must not drop below 1.3
    if (newEaseFactor < 1.3) {
      newEaseFactor = 1.3
    }
  }

  // Determine status
  let status: WordStatus
  if (quality < 3) {
    // Lapsed if we had prior progress, otherwise still learning
    status = repetitions > 0 ? 'lapsed' : 'learning'
  } else if (newRepetitions >= 4 && newIntervalDays >= 21) {
    status = 'learned'
  } else if (newIntervalDays >= 7 && newRepetitions < 4) {
    status = 'reviewing'
  } else {
    status = 'learning'
  }

  // Calculate next review date
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const nextReview = new Date(today)
  nextReview.setDate(nextReview.getDate() + newIntervalDays)
  const nextReviewDate = nextReview.toISOString().split('T')[0]

  return {
    repetitions: newRepetitions,
    easeFactor: Math.round(newEaseFactor * 100) / 100,
    intervalDays: newIntervalDays,
    nextReviewDate,
    status,
  }
}
