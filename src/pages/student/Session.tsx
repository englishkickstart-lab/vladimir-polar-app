import { useEffect, useState, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { calculateSrs } from '@/lib/srs'
import { useAuth } from '@/contexts/AuthContext'
import { useRecorder } from '@/hooks/useRecorder'
import type {
  Word,
  WordCard,
  SessionState,
  SessionWord,
  McOption,
  SelfRating,
  Session as SessionRecord,
  Streak,
} from '@/types/index'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import ProgressBar from '@/components/ui/ProgressBar'
import AudioPlayer from '@/components/ui/AudioPlayer'
import RecordButton from '@/components/ui/RecordButton'
import SelfRatingButtons from '@/components/ui/SelfRatingButtons'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getToday(): string {
  return new Date().toISOString().split('T')[0]
}

function getYesterday(): string {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return d.toISOString().split('T')[0]
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

async function uploadRecording(
  blob: Blob,
  path: string
): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from('ps_recordings')
    .upload(path, blob, { contentType: 'audio/webm' })
  if (error) {
    console.error('Upload error:', error)
    return null
  }
  const { data: urlData } = supabase.storage
    .from('ps_recordings')
    .getPublicUrl(data.path)
  return urlData.publicUrl
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function Session() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const recorder = useRecorder()

  // ------ Core session state ------
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [currentState, setCurrentState] = useState<SessionState>('session_intro')
  const [sessionWords, setSessionWords] = useState<SessionWord[]>([])
  const [currentWordIndex, setCurrentWordIndex] = useState(0)
  const [session, setSession] = useState<SessionRecord | null>(null)
  const [nextReviewDate, setNextReviewDate] = useState<string | null>(null)

  // ------ Stage-specific state ------
  const [mcOptions, setMcOptions] = useState<McOption[]>([])
  const [selectedMcIndex, setSelectedMcIndex] = useState<number | null>(null)
  const [mcCorrect, setMcCorrect] = useState<boolean | null>(null)
  const [ratingSubmitting, setRatingSubmitting] = useState(false)

  // ------ Session-complete summary ------
  const [summaryNewCount, setSummaryNewCount] = useState(0)
  const [summaryReviewCount, setSummaryReviewCount] = useState(0)
  const [streakInfo, setStreakInfo] = useState<Streak | null>(null)

  // Guard against double-init
  const initRef = useRef(false)

  // ------ Current word shorthand ------
  const currentSessionWord: SessionWord | undefined =
    sessionWords[currentWordIndex]
  const currentWord: Word | undefined = currentSessionWord?.word

  // ------ Progress calculation ------
  function calculateProgress(): number {
    if (sessionWords.length === 0) return 0

    const stagesPerNew = 5 // stages 1-5
    const stagesPerReview = 1 // review_stage_4 only
    const newWords = sessionWords.filter((sw) => sw.type === 'new')
    const reviewWords = sessionWords.filter((sw) => sw.type === 'review')
    const totalSteps =
      newWords.length * stagesPerNew +
      reviewWords.length * stagesPerReview +
      1 // free_talk

    // Count completed steps
    let completedSteps = 0

    if (currentState === 'session_intro') return 0
    if (currentState === 'session_complete') return 100

    for (let i = 0; i < currentWordIndex; i++) {
      completedSteps +=
        sessionWords[i].type === 'new' ? stagesPerNew : stagesPerReview
    }

    // Add current word's partial progress
    if (currentSessionWord) {
      if (currentSessionWord.type === 'new') {
        const stageMap: Partial<Record<SessionState, number>> = {
          stage_1_meet: 0,
          stage_2_understand: 1,
          stage_2_feedback: 2,
          stage_3_say: 2,
          stage_3_playback: 3,
          stage_4_use: 3,
          stage_4_playback: 4,
          stage_5_lock: 4,
        }
        completedSteps += stageMap[currentState] ?? 0
      } else {
        const reviewMap: Partial<Record<SessionState, number>> = {
          review_stage_4: 0,
          review_stage_4_playback: 0.5,
        }
        completedSteps += reviewMap[currentState] ?? 0
      }
    }

    // Free talk
    if (currentState === 'free_talk') {
      completedSteps =
        newWords.length * stagesPerNew +
        reviewWords.length * stagesPerReview
    }

    return Math.min(100, Math.round((completedSteps / totalSteps) * 100))
  }

  // ------ Initialization ------
  useEffect(() => {
    if (!user || initRef.current) return
    initRef.current = true

    async function initSession() {
      try {
        setLoading(true)
        const studentId = user!.id
        const today = getToday()

        // 1. Fetch review word_cards (due today or overdue)
        const { data: reviewCards, error: reviewErr } = await supabase
          .from('ps_word_cards')
          .select('*, word:words(*)')
          .eq('student_id', studentId)
          .lte('next_review_date', today)
          .order('next_review_date', { ascending: true })
          .limit(5)

        if (reviewErr) throw reviewErr

        // 2. Get IDs of words that already have cards for this student
        const { data: existingCardRows, error: existingErr } = await supabase
          .from('ps_word_cards')
          .select('word_id')
          .eq('student_id', studentId)

        if (existingErr) throw existingErr

        const existingWordIds = new Set(
          (existingCardRows ?? []).map((r: { word_id: string }) => r.word_id)
        )

        // 3. Fetch active words that don't have a card yet
        const { data: allNewWordsRaw, error: newErr } = await supabase
          .from('ps_words')
          .select('*')
          .eq('is_active', true)
          .order('sort_order', { ascending: true })
          .limit(50) // Fetch more than needed so we can filter client-side

        if (newErr) throw newErr

        const newWords: Word[] = (allNewWordsRaw ?? [])
          .filter((w: Word) => !existingWordIds.has(w.id))
          .slice(0, 3)

        // 4. Build session words array (new first, then review)
        const words: SessionWord[] = [
          ...newWords.map((w: Word) => ({
            word: w,
            wordCard: null,
            type: 'new' as const,
          })),
          ...(reviewCards ?? []).map((card: WordCard & { word: Word }) => ({
            word: card.word as Word,
            wordCard: {
              id: card.id,
              student_id: card.student_id,
              word_id: card.word_id,
              status: card.status,
              interval_days: card.interval_days,
              ease_factor: card.ease_factor,
              repetitions: card.repetitions,
              next_review_date: card.next_review_date,
              last_reviewed_at: card.last_reviewed_at,
              first_seen_at: card.first_seen_at,
            } as WordCard,
            type: 'review' as const,
          })),
        ]

        setSessionWords(words)

        // If nothing to study, compute next review date
        if (words.length === 0) {
          const { data: nextCard } = await supabase
            .from('ps_word_cards')
            .select('next_review_date')
            .eq('student_id', studentId)
            .gt('next_review_date', today)
            .order('next_review_date', { ascending: true })
            .limit(1)
            .single()

          setNextReviewDate(nextCard?.next_review_date ?? null)
          setLoading(false)
          return
        }

        // 5. Create session record
        const newCount = words.filter((w) => w.type === 'new').length
        const revCount = words.filter((w) => w.type === 'review').length

        const { data: sessionData, error: sessionErr } = await supabase
          .from('ps_sessions')
          .insert({
            student_id: studentId,
            started_at: new Date().toISOString(),
            new_words_count: newCount,
            review_words_count: revCount,
            completed: false,
          })
          .select()
          .single()

        if (sessionErr) throw sessionErr

        setSession(sessionData as SessionRecord)
        setSummaryNewCount(newCount)
        setSummaryReviewCount(revCount)
        setLoading(false)
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Failed to initialize session'
        console.error('Session init error:', err)
        setError(message)
        setLoading(false)
      }
    }

    initSession()
  }, [user])

  // ------ Attempt recording helper ------
  const recordAttempt = useCallback(
    async (params: {
      stage: number
      attemptType: 'new' | 'review'
      mcAnswer?: string
      mcCorrectVal?: boolean
      sayRating?: SelfRating
      useRating?: SelfRating
      recordingUrl?: string
    }) => {
      if (!session || !currentWord || !user) return

      const { error: attemptErr } = await supabase.from('ps_attempts').insert({
        session_id: session.id,
        word_id: currentWord.id,
        student_id: user.id,
        stage: params.stage,
        attempt_type: params.attemptType,
        mc_answer: params.mcAnswer ?? null,
        mc_correct: params.mcCorrectVal ?? null,
        say_rating: params.sayRating ?? null,
        use_rating: params.useRating ?? null,
        recording_url: params.recordingUrl ?? null,
      })

      if (attemptErr) {
        console.error('Failed to record attempt:', attemptErr)
      }
    },
    [session, currentWord, user]
  )

  // ------ SRS update helper ------
  const updateSrs = useCallback(
    async (quality: SelfRating) => {
      if (!user || !currentSessionWord) return

      const card = currentSessionWord.wordCard
      const input = {
        quality,
        repetitions: card?.repetitions ?? 0,
        easeFactor: card?.ease_factor ?? 2.5,
        intervalDays: card?.interval_days ?? 0,
      }

      const result = calculateSrs(input)

      const upsertData = {
        student_id: user.id,
        word_id: currentSessionWord.word.id,
        status: result.status,
        interval_days: result.intervalDays,
        ease_factor: result.easeFactor,
        repetitions: result.repetitions,
        next_review_date: result.nextReviewDate,
        last_reviewed_at: new Date().toISOString(),
      }

      if (card?.id) {
        // Update existing card
        const { error: updateErr } = await supabase
          .from('ps_word_cards')
          .update(upsertData)
          .eq('id', card.id)

        if (updateErr) console.error('SRS update error:', updateErr)
      } else {
        // Insert new card
        const { data: newCard, error: insertErr } = await supabase
          .from('ps_word_cards')
          .insert({
            ...upsertData,
            first_seen_at: new Date().toISOString(),
          })
          .select()
          .single()

        if (insertErr) {
          console.error('SRS insert error:', insertErr)
        } else if (newCard) {
          // Update the session word reference to include the card
          setSessionWords((prev) =>
            prev.map((sw, i) =>
              i === currentWordIndex
                ? { ...sw, wordCard: newCard as WordCard }
                : sw
            )
          )
        }
      }
    },
    [user, currentSessionWord, currentWordIndex]
  )

  // ------ Stage transition helpers ------

  function startSession() {
    setCurrentWordIndex(0)
    const firstWord = sessionWords[0]
    if (firstWord.type === 'new') {
      transitionToStage1()
    } else {
      transitionToReviewStage4()
    }
  }

  function transitionToStage1() {
    recorder.resetRecording()
    setCurrentState('stage_1_meet')
    // Record the "meet" attempt
    recordAttempt({ stage: 1, attemptType: 'new' })
  }

  function transitionToStage2() {
    if (!currentWord) return
    // Build shuffled MC options
    const options: McOption[] = shuffleArray([
      { text: currentWord.mc_correct, isCorrect: true },
      { text: currentWord.mc_wrong_1, isCorrect: false },
      { text: currentWord.mc_wrong_2, isCorrect: false },
    ])
    setMcOptions(options)
    setSelectedMcIndex(null)
    setMcCorrect(null)
    setCurrentState('stage_2_understand')
  }

  function handleMcSelect(index: number) {
    if (selectedMcIndex !== null) return // already answered
    const option = mcOptions[index]
    setSelectedMcIndex(index)
    setMcCorrect(option.isCorrect)
    setCurrentState('stage_2_feedback')

    // Record attempt
    recordAttempt({
      stage: 2,
      attemptType: 'new',
      mcAnswer: option.text,
      mcCorrectVal: option.isCorrect,
    })

    // Auto-advance after 2 seconds
    setTimeout(() => {
      transitionToStage3()
    }, 2000)
  }

  function transitionToStage3() {
    recorder.resetRecording()
    setCurrentState('stage_3_say')
  }

  function transitionToStage3Playback() {
    setCurrentState('stage_3_playback')
  }

  async function handleStage3Rate(rating: SelfRating) {
    if (ratingSubmitting || !user || !currentWord) return
    setRatingSubmitting(true)

    let recordingUrl: string | null = null
    if (recorder.audioBlob) {
      const path = `recordings/${user.id}/${currentWord.id}/stage3_${Date.now()}.webm`
      recordingUrl = await uploadRecording(recorder.audioBlob, path)
    }

    await recordAttempt({
      stage: 3,
      attemptType: 'new',
      sayRating: rating,
      recordingUrl: recordingUrl ?? undefined,
    })

    setRatingSubmitting(false)
    transitionToStage4()
  }

  function transitionToStage4() {
    recorder.resetRecording()
    setCurrentState('stage_4_use')
  }

  function transitionToStage4Playback() {
    setCurrentState('stage_4_playback')
  }

  async function handleStage4Rate(rating: SelfRating) {
    if (ratingSubmitting || !user || !currentWord) return
    setRatingSubmitting(true)

    let recordingUrl: string | null = null
    if (recorder.audioBlob) {
      const path = `recordings/${user.id}/${currentWord.id}/stage4_${Date.now()}.webm`
      recordingUrl = await uploadRecording(recorder.audioBlob, path)
    }

    await recordAttempt({
      stage: 4,
      attemptType: 'new',
      useRating: rating,
      recordingUrl: recordingUrl ?? undefined,
    })

    // Update SRS
    await updateSrs(rating)

    setRatingSubmitting(false)
    transitionToStage5()
  }

  function transitionToStage5() {
    setCurrentState('stage_5_lock')
  }

  async function handleStage5Confirm() {
    if (!user || !currentSessionWord) return

    // Mark first_seen_at if not set
    if (currentSessionWord.wordCard && !currentSessionWord.wordCard.first_seen_at) {
      await supabase
        .from('ps_word_cards')
        .update({ first_seen_at: new Date().toISOString() })
        .eq('id', currentSessionWord.wordCard.id)
    }

    advanceToNextWord()
  }

  // ------ Review stage handlers ------

  function transitionToReviewStage4() {
    recorder.resetRecording()
    setCurrentState('review_stage_4')
  }

  function transitionToReviewStage4Playback() {
    setCurrentState('review_stage_4_playback')
  }

  async function handleReviewRate(rating: SelfRating) {
    if (ratingSubmitting || !user || !currentWord) return
    setRatingSubmitting(true)

    let recordingUrl: string | null = null
    if (recorder.audioBlob) {
      const path = `recordings/${user.id}/${currentWord.id}/review_${Date.now()}.webm`
      recordingUrl = await uploadRecording(recorder.audioBlob, path)
    }

    await recordAttempt({
      stage: 4,
      attemptType: 'review',
      useRating: rating,
      recordingUrl: recordingUrl ?? undefined,
    })

    // Update SRS
    await updateSrs(rating)

    setRatingSubmitting(false)
    advanceToNextWord()
  }

  // ------ Word advancement ------

  function advanceToNextWord() {
    const nextIndex = currentWordIndex + 1
    if (nextIndex >= sessionWords.length) {
      // All words done, go to free talk
      recorder.resetRecording()
      setCurrentState('free_talk')
      return
    }

    setCurrentWordIndex(nextIndex)
    const nextWord = sessionWords[nextIndex]
    if (nextWord.type === 'new') {
      transitionToStage1()
    } else {
      transitionToReviewStage4()
    }
  }

  // ------ Free talk ------

  async function handleFreeTalkDone() {
    if (!user) return

    if (recorder.audioBlob) {
      const path = `recordings/${user.id}/free_talk_${Date.now()}.webm`
      await uploadRecording(recorder.audioBlob, path)
    }

    await completeSession()
  }

  async function handleFreeTalkSkip() {
    await completeSession()
  }

  // ------ Session completion ------

  async function completeSession() {
    if (!user || !session) return

    try {
      // Update session record
      await supabase
        .from('ps_sessions')
        .update({
          completed: true,
          completed_at: new Date().toISOString(),
        })
        .eq('id', session.id)

      // Update streaks
      const today = getToday()
      const yesterday = getYesterday()

      const { data: streakData } = await supabase
        .from('ps_streaks')
        .select('*')
        .eq('student_id', user.id)
        .single()

      if (streakData) {
        const streak = streakData as Streak
        let newStreak = streak.current_streak
        let newLongest = streak.longest_streak

        if (streak.last_session_date === today) {
          // Already practiced today, no change
        } else if (streak.last_session_date === yesterday) {
          // Consecutive day
          newStreak += 1
          if (newStreak > newLongest) {
            newLongest = newStreak
          }
        } else {
          // Gap in practice - reset
          newStreak = 1
        }

        await supabase
          .from('ps_streaks')
          .update({
            current_streak: newStreak,
            longest_streak: newLongest,
            last_session_date: today,
          })
          .eq('id', streak.id)

        setStreakInfo({
          ...streak,
          current_streak: newStreak,
          longest_streak: newLongest,
          last_session_date: today,
        })
      } else {
        // No streak record yet, create one
        const { data: newStreakData } = await supabase
          .from('ps_streaks')
          .insert({
            student_id: user.id,
            current_streak: 1,
            longest_streak: 1,
            last_session_date: today,
          })
          .select()
          .single()

        if (newStreakData) {
          setStreakInfo(newStreakData as Streak)
        }
      }

      setCurrentState('session_complete')
    } catch (err) {
      console.error('Failed to complete session:', err)
      setError('Failed to save session. Please try again.')
    }
  }

  // ------ Render: Loading ------

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-[#2563EB] border-t-transparent rounded-full animate-spin" />
          <p className="text-gray-500 text-lg">Preparing your session...</p>
        </div>
      </div>
    )
  }

  // ------ Render: Error ------

  if (error) {
    return (
      <div className="max-w-lg mx-auto py-12">
        <Card>
          <div className="text-center space-y-4">
            <p className="text-red-600 font-medium">{error}</p>
            <Button
              variant="secondary"
              onClick={() => {
                setError(null)
                initRef.current = false
                setLoading(true)
              }}
            >
              Retry
            </Button>
            <div>
              <Button variant="ghost" onClick={() => navigate('/app/dashboard')}>
                Back to Dashboard
              </Button>
            </div>
          </div>
        </Card>
      </div>
    )
  }

  // ------ Render: No words available ------

  if (sessionWords.length === 0) {
    const formattedDate = nextReviewDate
      ? new Date(nextReviewDate + 'T12:00:00').toLocaleDateString('en-US', {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
        })
      : null

    return (
      <div className="max-w-lg mx-auto py-12">
        <Card className="text-center space-y-4">
          <div className="text-5xl mb-2">&#10003;</div>
          <h2 className="text-2xl font-bold text-[#1A3A5C]">
            You're up to date!
          </h2>
          <p className="text-gray-600">
            {formattedDate
              ? `Your next session is on ${formattedDate}.`
              : 'No words are currently assigned. Check back later!'}
          </p>
          <Button onClick={() => navigate('/app/dashboard')}>
            Back to Dashboard
          </Button>
        </Card>
      </div>
    )
  }

  // ------ Render helpers ------

  const newWordsInSession = sessionWords.filter((sw) => sw.type === 'new')
  const reviewWordsInSession = sessionWords.filter((sw) => sw.type === 'review')
  const estimatedMinutes =
    newWordsInSession.length * 2 + reviewWordsInSession.length * 1 + 1

  // ------ Render: Main state machine ------

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Progress bar - always visible except on intro and complete */}
      {currentState !== 'session_intro' && currentState !== 'session_complete' && (
        <div className="sticky top-0 z-10 bg-gray-50 py-3 -mx-4 px-4">
          <ProgressBar value={calculateProgress()} />
          <p className="text-xs text-gray-400 mt-1 text-center">
            Word {Math.min(currentWordIndex + 1, sessionWords.length)} of{' '}
            {sessionWords.length}
          </p>
        </div>
      )}

      {/* ============== SESSION INTRO ============== */}
      {currentState === 'session_intro' && (
        <div className="space-y-6">
          <Card className="bg-gradient-to-r from-[#1A3A5C] to-[#2563EB] text-white text-center">
            <h1 className="text-2xl font-bold mb-2">Today's Session</h1>
            <p className="text-blue-100">
              {newWordsInSession.length} new word
              {newWordsInSession.length !== 1 ? 's' : ''},{' '}
              {reviewWordsInSession.length} review
              {reviewWordsInSession.length !== 1 ? 's' : ''} &middot; ~
              {estimatedMinutes} min
            </p>
          </Card>

          {newWordsInSession.length > 0 && (
            <Card>
              <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">
                New Words
              </h2>
              <ul className="space-y-2">
                {newWordsInSession.map((sw) => (
                  <li
                    key={sw.word.id}
                    className="flex items-center gap-3 py-2 px-3 rounded-lg bg-blue-50"
                  >
                    <span className="text-lg font-bold text-[#1A3A5C]">
                      {sw.word.word}
                    </span>
                    <span className="text-sm text-gray-500">
                      {sw.word.phonetics}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {reviewWordsInSession.length > 0 && (
            <Card>
              <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">
                Review Words
              </h2>
              <ul className="space-y-2">
                {reviewWordsInSession.map((sw) => (
                  <li
                    key={sw.word.id}
                    className="flex items-center gap-3 py-2 px-3 rounded-lg bg-gray-50"
                  >
                    <span className="text-lg font-bold text-[#1A3A5C]">
                      {sw.word.word}
                    </span>
                    <span className="text-sm text-gray-500">
                      {sw.word.phonetics}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Button size="lg" className="w-full" onClick={startSession}>
            Start Session
          </Button>
        </div>
      )}

      {/* ============== STAGE 1: MEET ============== */}
      {currentState === 'stage_1_meet' && currentWord && (
        <Card className="space-y-6">
          <p className="text-sm font-semibold text-[#2563EB] uppercase tracking-wide">
            Stage 1 &middot; Meet the Word
          </p>

          <div className="text-center space-y-3">
            {currentWord.image_url && (
              <img
                src={currentWord.image_url}
                alt={currentWord.word}
                className="w-48 h-48 object-cover rounded-xl mx-auto"
              />
            )}
            <h2 className="text-4xl font-bold text-[#1A3A5C]">
              {currentWord.word}
            </h2>
            <p className="text-lg text-gray-500">{currentWord.phonetics}</p>
            <p className="text-base text-gray-700">
              {currentWord.definition_simple}
            </p>
          </div>

          <div className="bg-gray-50 rounded-lg p-4">
            <p className="text-sm text-gray-500 mb-1">Example</p>
            <p className="text-gray-800 italic">{currentWord.context_sentence}</p>
          </div>

          <div className="flex items-center justify-center">
            <AudioPlayer
              src={currentWord.audio_url}
              autoPlay={!!currentWord.audio_url}
              onEnded={transitionToStage2}
            />
          </div>

          <Button className="w-full" onClick={transitionToStage2}>
            Next
          </Button>
        </Card>
      )}

      {/* ============== STAGE 2: UNDERSTAND ============== */}
      {currentState === 'stage_2_understand' && currentWord && (
        <Card className="space-y-6">
          <p className="text-sm font-semibold text-[#2563EB] uppercase tracking-wide">
            Stage 2 &middot; Understand
          </p>

          <h2 className="text-xl font-bold text-[#1A3A5C]">
            Which sentence uses "{currentWord.word}" correctly?
          </h2>

          <div className="space-y-3">
            {mcOptions.map((option, index) => (
              <button
                key={index}
                type="button"
                onClick={() => handleMcSelect(index)}
                disabled={selectedMcIndex !== null}
                className={`
                  w-full text-left px-5 py-4 rounded-xl border-2 transition-all duration-200 cursor-pointer
                  ${
                    selectedMcIndex === null
                      ? 'border-gray-200 hover:border-[#2563EB] hover:bg-blue-50'
                      : selectedMcIndex === index
                        ? option.isCorrect
                          ? 'border-green-500 bg-green-50'
                          : 'border-red-500 bg-red-50'
                        : option.isCorrect && selectedMcIndex !== null
                          ? 'border-green-500 bg-green-50'
                          : 'border-gray-200 opacity-50'
                  }
                  ${selectedMcIndex !== null ? 'cursor-default' : ''}
                `.trim()}
              >
                <span className="text-gray-800">{option.text}</span>
              </button>
            ))}
          </div>
        </Card>
      )}

      {/* ============== STAGE 2: FEEDBACK ============== */}
      {currentState === 'stage_2_feedback' && currentWord && (
        <Card className="space-y-6">
          <p className="text-sm font-semibold text-[#2563EB] uppercase tracking-wide">
            Stage 2 &middot; Understand
          </p>

          <div className="text-center space-y-3">
            {mcCorrect ? (
              <>
                <div className="text-5xl text-green-500">&#10003;</div>
                <h2 className="text-2xl font-bold text-green-700">Correct!</h2>
              </>
            ) : (
              <>
                <div className="text-5xl text-red-500">&#10007;</div>
                <h2 className="text-2xl font-bold text-red-700">Not quite</h2>
                <p className="text-gray-700">
                  The correct answer is:{' '}
                  <span className="font-medium">{currentWord.mc_correct}</span>
                </p>
              </>
            )}
          </div>

          <Button
            className="w-full"
            variant="secondary"
            onClick={transitionToStage3}
          >
            Next
          </Button>
        </Card>
      )}

      {/* ============== STAGE 3: SAY ============== */}
      {currentState === 'stage_3_say' && currentWord && (
        <Card className="space-y-6">
          <p className="text-sm font-semibold text-[#2563EB] uppercase tracking-wide">
            Stage 3 &middot; Say It
          </p>

          <div className="text-center space-y-3">
            <h2 className="text-3xl font-bold text-[#1A3A5C]">
              {currentWord.word}
            </h2>
            <p className="text-gray-600">Say this word aloud:</p>
          </div>

          <div className="flex justify-center">
            <RecordButton
              isRecording={recorder.isRecording}
              recordingTime={recorder.recordingTime}
              onStart={recorder.startRecording}
              onStop={recorder.stopRecording}
            />
          </div>

          {recorder.error && (
            <p className="text-red-600 text-sm text-center">{recorder.error}</p>
          )}

          {recorder.audioUrl && !recorder.isRecording && (
            <Button className="w-full" onClick={transitionToStage3Playback}>
              Listen & Rate
            </Button>
          )}
        </Card>
      )}

      {/* ============== STAGE 3: PLAYBACK ============== */}
      {currentState === 'stage_3_playback' && currentWord && (
        <Card className="space-y-6">
          <p className="text-sm font-semibold text-[#2563EB] uppercase tracking-wide">
            Stage 3 &middot; Say It
          </p>

          <div className="text-center space-y-3">
            <h2 className="text-2xl font-bold text-[#1A3A5C]">
              How did it sound?
            </h2>
            <p className="text-gray-500">Listen to your recording:</p>
          </div>

          <div className="flex justify-center">
            <AudioPlayer src={recorder.audioUrl} />
          </div>

          <div>
            <p className="text-sm text-gray-500 mb-3 text-center">
              Rate your pronunciation:
            </p>
            <SelfRatingButtons
              onRate={handleStage3Rate}
              disabled={ratingSubmitting}
            />
          </div>
        </Card>
      )}

      {/* ============== STAGE 4: USE ============== */}
      {currentState === 'stage_4_use' && currentWord && (
        <Card className="space-y-6">
          <p className="text-sm font-semibold text-[#2563EB] uppercase tracking-wide">
            Stage 4 &middot; Use It
          </p>

          <div className="text-center space-y-3">
            <div className="bg-blue-50 rounded-lg p-4">
              <p className="text-gray-800 text-lg">
                {currentWord.spoken_prompt}
              </p>
            </div>
            <p className="text-gray-500 text-sm">
              Record your answer (use the word "
              <span className="font-semibold text-[#1A3A5C]">
                {currentWord.word}
              </span>
              "):
            </p>
          </div>

          <div className="flex justify-center">
            <RecordButton
              isRecording={recorder.isRecording}
              recordingTime={recorder.recordingTime}
              onStart={recorder.startRecording}
              onStop={recorder.stopRecording}
            />
          </div>

          {recorder.error && (
            <p className="text-red-600 text-sm text-center">{recorder.error}</p>
          )}

          {recorder.audioUrl && !recorder.isRecording && (
            <Button className="w-full" onClick={transitionToStage4Playback}>
              Listen & Rate
            </Button>
          )}
        </Card>
      )}

      {/* ============== STAGE 4: PLAYBACK ============== */}
      {currentState === 'stage_4_playback' && currentWord && (
        <Card className="space-y-6">
          <p className="text-sm font-semibold text-[#2563EB] uppercase tracking-wide">
            Stage 4 &middot; Use It
          </p>

          <div className="text-center space-y-3">
            <h2 className="text-2xl font-bold text-[#1A3A5C]">
              How did you do?
            </h2>
            <p className="text-gray-500">Listen to your recording:</p>
          </div>

          <div className="flex justify-center">
            <AudioPlayer src={recorder.audioUrl} />
          </div>

          <div>
            <p className="text-sm text-gray-500 mb-3 text-center">
              Rate how well you used the word:
            </p>
            <SelfRatingButtons
              onRate={handleStage4Rate}
              disabled={ratingSubmitting}
            />
          </div>
        </Card>
      )}

      {/* ============== STAGE 5: LOCK ============== */}
      {currentState === 'stage_5_lock' && currentWord && (
        <Card className="space-y-6">
          <p className="text-sm font-semibold text-[#2563EB] uppercase tracking-wide">
            Stage 5 &middot; Lock It In
          </p>

          <div className="space-y-4">
            <div className="text-center">
              <h2 className="text-3xl font-bold text-[#1A3A5C]">
                {currentWord.word}
              </h2>
              <p className="text-gray-500">{currentWord.phonetics}</p>
            </div>

            <div className="bg-gray-50 rounded-lg p-4 space-y-2">
              <p className="text-sm text-gray-500">Definition</p>
              <p className="text-gray-800">{currentWord.definition_simple}</p>
            </div>

            <div className="bg-gray-50 rounded-lg p-4 space-y-2">
              <p className="text-sm text-gray-500">Example</p>
              <p className="text-gray-800 italic">
                {currentWord.context_sentence}
              </p>
            </div>

            {recorder.audioUrl && (
              <div className="bg-gray-50 rounded-lg p-4 space-y-2">
                <p className="text-sm text-gray-500">Your recording</p>
                <div className="flex justify-center">
                  <AudioPlayer src={recorder.audioUrl} />
                </div>
              </div>
            )}
          </div>

          <Button className="w-full" onClick={handleStage5Confirm}>
            Confirm & Continue
          </Button>
        </Card>
      )}

      {/* ============== REVIEW STAGE 4 ============== */}
      {currentState === 'review_stage_4' && currentWord && (
        <Card className="space-y-6">
          <p className="text-sm font-semibold text-amber-600 uppercase tracking-wide">
            Review: {currentWord.word}
          </p>

          <div className="text-center space-y-3">
            <div className="bg-amber-50 rounded-lg p-4">
              <p className="text-gray-800 text-lg">
                {currentWord.spoken_prompt}
              </p>
            </div>
            <p className="text-gray-500 text-sm">
              Record your answer (use the word "
              <span className="font-semibold text-[#1A3A5C]">
                {currentWord.word}
              </span>
              "):
            </p>
          </div>

          <div className="flex justify-center">
            <RecordButton
              isRecording={recorder.isRecording}
              recordingTime={recorder.recordingTime}
              onStart={recorder.startRecording}
              onStop={recorder.stopRecording}
            />
          </div>

          {recorder.error && (
            <p className="text-red-600 text-sm text-center">{recorder.error}</p>
          )}

          {recorder.audioUrl && !recorder.isRecording && (
            <Button
              className="w-full"
              onClick={transitionToReviewStage4Playback}
            >
              Listen & Rate
            </Button>
          )}
        </Card>
      )}

      {/* ============== REVIEW STAGE 4: PLAYBACK ============== */}
      {currentState === 'review_stage_4_playback' && currentWord && (
        <Card className="space-y-6">
          <p className="text-sm font-semibold text-amber-600 uppercase tracking-wide">
            Review: {currentWord.word}
          </p>

          <div className="text-center space-y-3">
            <h2 className="text-2xl font-bold text-[#1A3A5C]">
              How did you do?
            </h2>
            <p className="text-gray-500">Listen to your recording:</p>
          </div>

          <div className="flex justify-center">
            <AudioPlayer src={recorder.audioUrl} />
          </div>

          <div>
            <p className="text-sm text-gray-500 mb-3 text-center">
              Rate how well you used the word:
            </p>
            <SelfRatingButtons
              onRate={handleReviewRate}
              disabled={ratingSubmitting}
            />
          </div>
        </Card>
      )}

      {/* ============== FREE TALK ============== */}
      {currentState === 'free_talk' && (
        <Card className="space-y-6">
          <p className="text-sm font-semibold text-[#2563EB] uppercase tracking-wide">
            Free Talk
          </p>

          <div className="text-center space-y-3">
            <h2 className="text-2xl font-bold text-[#1A3A5C]">
              Speak freely!
            </h2>
            <p className="text-gray-600">
              Speak for 60-90 seconds about anything you learned today. Try to
              use some of the words from this session.
            </p>
          </div>

          <div className="flex justify-center">
            <RecordButton
              isRecording={recorder.isRecording}
              recordingTime={recorder.recordingTime}
              onStart={recorder.startRecording}
              onStop={recorder.stopRecording}
            />
          </div>

          {recorder.error && (
            <p className="text-red-600 text-sm text-center">{recorder.error}</p>
          )}

          <div className="flex gap-3">
            <Button
              variant="ghost"
              className="flex-1"
              onClick={handleFreeTalkSkip}
              disabled={recorder.isRecording}
            >
              Skip
            </Button>
            {recorder.audioUrl && !recorder.isRecording && (
              <Button className="flex-1" onClick={handleFreeTalkDone}>
                Submit & Finish
              </Button>
            )}
          </div>
        </Card>
      )}

      {/* ============== SESSION COMPLETE ============== */}
      {currentState === 'session_complete' && (
        <div className="space-y-6">
          <Card className="bg-gradient-to-r from-[#1A3A5C] to-[#2563EB] text-white text-center space-y-4">
            <div className="text-5xl">&#127881;</div>
            <h1 className="text-3xl font-bold">Session Complete!</h1>
            <p className="text-blue-100 text-lg">Great work today.</p>
          </Card>

          <Card className="space-y-4">
            <h2 className="text-lg font-semibold text-[#1A3A5C]">Summary</h2>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-blue-50 rounded-lg p-4 text-center">
                <p className="text-2xl font-bold text-[#2563EB]">
                  {summaryNewCount}
                </p>
                <p className="text-sm text-gray-500">New words</p>
              </div>
              <div className="bg-amber-50 rounded-lg p-4 text-center">
                <p className="text-2xl font-bold text-amber-600">
                  {summaryReviewCount}
                </p>
                <p className="text-sm text-gray-500">Reviews</p>
              </div>
            </div>

            {streakInfo && (
              <div className="bg-orange-50 rounded-lg p-4 text-center">
                <p className="text-3xl mb-1">&#128293;</p>
                <p className="text-xl font-bold text-orange-700">
                  {streakInfo.current_streak} day streak
                </p>
                {streakInfo.current_streak > 1 && (
                  <p className="text-sm text-orange-500">
                    Longest: {streakInfo.longest_streak} days
                  </p>
                )}
              </div>
            )}
          </Card>

          <Button
            size="lg"
            className="w-full"
            onClick={() => navigate('/app/dashboard')}
          >
            Back to Dashboard
          </Button>
        </div>
      )}
    </div>
  )
}
