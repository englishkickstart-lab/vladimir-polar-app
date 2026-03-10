import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import type { Session, Streak } from '@/types/index'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import ProgressBar from '@/components/ui/ProgressBar'
import { motivationalMessages } from '@/data/motivational'

function getGreeting(): string {
  const hour = new Date().getHours()
  return hour < 12 ? 'Good morning' : 'Good afternoon'
}

function getWeekNumber(): number {
  const msPerDay = 86_400_000
  const daysSinceEpoch = Math.floor(Date.now() / msPerDay)
  return Math.floor(daysSinceEpoch / 7)
}

function getToday(): string {
  return new Date().toISOString().split('T')[0]
}

/** Returns dates for last 7 days in YYYY-MM-DD format (oldest first). */
function getLast7Days(): string[] {
  const days: string[] = []
  const now = new Date()
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(d.getDate() - i)
    days.push(d.toISOString().split('T')[0])
  }
  return days
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })
}

export default function Dashboard() {
  const { user, profile } = useAuth()

  const [loading, setLoading] = useState(true)
  const [reviewCount, setReviewCount] = useState(0)
  const [newWordsCount, setNewWordsCount] = useState(0)
  const [streak, setStreak] = useState<Streak | null>(null)
  const [sessionDays, setSessionDays] = useState<Set<string>>(new Set())
  const [learnedCount, setLearnedCount] = useState(0)
  const [totalWords, setTotalWords] = useState(0)
  const [dueToday, setDueToday] = useState(0)
  const [recentSessions, setRecentSessions] = useState<Session[]>([])
  const [todayCompleted, setTodayCompleted] = useState(false)

  useEffect(() => {
    if (!user) return

    async function fetchDashboard() {
      setLoading(true)
      const today = getToday()
      const studentId = user!.id

      // Run all independent queries in parallel
      const [
        reviewRes,
        totalWordsRes,
        existingCardsRes,
        learnedRes,
        streakRes,
        sessionsLast7Res,
        recentSessionsRes,
        todaySessionRes,
        dueTodayRes,
      ] = await Promise.all([
        // Words due for review today
        supabase
          .from('ps_word_cards')
          .select('id', { count: 'exact', head: true })
          .eq('student_id', studentId)
          .lte('next_review_date', today)
          .neq('status', 'learned'),

        // Total active words
        supabase
          .from('ps_words')
          .select('id', { count: 'exact', head: true })
          .eq('is_active', true),

        // Words already in this student's word_cards (to compute new words available)
        supabase
          .from('ps_word_cards')
          .select('id', { count: 'exact', head: true })
          .eq('student_id', studentId),

        // Learned words count
        supabase
          .from('ps_word_cards')
          .select('id', { count: 'exact', head: true })
          .eq('student_id', studentId)
          .eq('status', 'learned'),

        // Streak
        supabase
          .from('ps_streaks')
          .select('*')
          .eq('student_id', studentId)
          .single(),

        // Sessions in last 7 days (for streak dots)
        supabase
          .from('ps_sessions')
          .select('started_at, completed')
          .eq('student_id', studentId)
          .eq('completed', true)
          .gte('started_at', new Date(Date.now() - 7 * 86_400_000).toISOString()),

        // Recent 3 sessions
        supabase
          .from('ps_sessions')
          .select('*')
          .eq('student_id', studentId)
          .eq('completed', true)
          .order('started_at', { ascending: false })
          .limit(3),

        // Check if today's session is completed
        supabase
          .from('ps_sessions')
          .select('id', { count: 'exact', head: true })
          .eq('student_id', studentId)
          .eq('completed', true)
          .gte('started_at', `${today}T00:00:00`)
          .lte('started_at', `${today}T23:59:59`),

        // Due today count (including reviews)
        supabase
          .from('ps_word_cards')
          .select('id', { count: 'exact', head: true })
          .eq('student_id', studentId)
          .lte('next_review_date', today),
      ])

      setReviewCount(reviewRes.count ?? 0)

      const total = totalWordsRes.count ?? 0
      const existingCards = existingCardsRes.count ?? 0
      setTotalWords(total)
      setNewWordsCount(Math.min(3, total - existingCards))

      setLearnedCount(learnedRes.count ?? 0)

      if (streakRes.data) {
        setStreak(streakRes.data as Streak)
      }

      // Build a set of dates with completed sessions
      if (sessionsLast7Res.data) {
        const dates = new Set<string>()
        for (const s of sessionsLast7Res.data) {
          dates.add(s.started_at.split('T')[0])
        }
        setSessionDays(dates)
      }

      setRecentSessions((recentSessionsRes.data as Session[]) ?? [])
      setTodayCompleted((todaySessionRes.count ?? 0) > 0)
      setDueToday(dueTodayRes.count ?? 0)

      setLoading(false)
    }

    fetchDashboard()
  }, [user])

  const firstName = profile?.full_name?.split(' ')[0] ?? 'Student'
  const weekMessage = motivationalMessages[getWeekNumber() % 12]
  const last7 = getLast7Days()

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-gray-400 text-lg">Loading your dashboard...</div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Welcome banner */}
      <Card className="bg-gradient-to-r from-[#1A3A5C] to-[#2563EB] text-white">
        <h1 className="text-2xl font-bold">
          {getGreeting()}, {firstName}!
        </h1>
        <p className="mt-1 text-blue-100 text-lg">
          Today's goal: {newWordsCount} new word{newWordsCount !== 1 ? 's' : ''},{' '}
          {reviewCount} review{reviewCount !== 1 ? 's' : ''}
        </p>
      </Card>

      {/* Start Session CTA */}
      <Card className="text-center">
        {todayCompleted ? (
          <>
            <p className="text-lg font-semibold text-green-700 mb-2">
              Session complete for today
            </p>
            <p className="text-gray-500">Great work! Come back tomorrow.</p>
          </>
        ) : (
          <>
            <Link to="/app/session">
              <Button variant="primary" size="lg" className="w-full sm:w-auto">
                Start Today's Session
              </Button>
            </Link>
            <p className="mt-2 text-gray-400 text-sm">~12 minutes</p>
          </>
        )}
      </Card>

      {/* Stats row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Streak */}
        <Card>
          <div className="flex items-center gap-2 mb-3">
            <span className="text-2xl" role="img" aria-label="streak">
              🔥
            </span>
            <span className="text-xl font-bold text-[#1A3A5C]">
              {streak?.current_streak ?? 0} day streak
            </span>
          </div>
          <div className="flex gap-1.5">
            {last7.map((day) => {
              const dayLabel = new Date(day + 'T12:00:00').toLocaleDateString(
                'en-US',
                { weekday: 'narrow' }
              )
              const filled = sessionDays.has(day)
              return (
                <div key={day} className="flex flex-col items-center gap-1">
                  <div
                    className={`w-5 h-5 rounded-full ${
                      filled ? 'bg-[#2563EB]' : 'bg-gray-200'
                    }`}
                  />
                  <span className="text-[11px] text-gray-400">{dayLabel}</span>
                </div>
              )
            })}
          </div>
        </Card>

        {/* Words progress */}
        <Card>
          <p className="text-sm text-gray-500 mb-2">Words learned</p>
          <p className="text-xl font-bold text-[#1A3A5C] mb-3">
            {learnedCount} of {totalWords}
          </p>
          <ProgressBar
            value={totalWords > 0 ? (learnedCount / totalWords) * 100 : 0}
          />
        </Card>

        {/* Due today */}
        <Card>
          <p className="text-sm text-gray-500 mb-2">Due for review today</p>
          <p className="text-3xl font-bold text-[#2563EB]">{dueToday}</p>
          <p className="text-sm text-gray-400 mt-1">
            {dueToday === 0 ? 'All caught up!' : 'word' + (dueToday !== 1 ? 's' : '')}
          </p>
        </Card>
      </div>

      {/* Recent sessions */}
      <Card>
        <h2 className="text-lg font-semibold text-[#1A3A5C] mb-4">
          Recent Sessions
        </h2>
        {recentSessions.length === 0 ? (
          <p className="text-gray-400">
            No sessions yet. Start your first session today!
          </p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {recentSessions.map((session) => (
              <li
                key={session.id}
                className="py-3 flex items-center justify-between"
              >
                <div>
                  <p className="text-sm font-medium text-gray-700">
                    {formatDate(session.started_at)}
                  </p>
                  <p className="text-sm text-gray-400">
                    {session.new_words_count} new, {session.review_words_count}{' '}
                    reviewed
                  </p>
                </div>
                <span className="text-xs text-green-600 font-medium">
                  Completed
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Motivational message */}
      <Card className="border-l-4 border-[#2563EB] bg-blue-50/50">
        <p className="text-gray-600 italic text-base leading-relaxed">
          "{weekMessage}"
        </p>
      </Card>
    </div>
  )
}
