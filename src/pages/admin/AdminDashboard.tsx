import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import Card from '@/components/ui/Card'
import AudioPlayer from '@/components/ui/AudioPlayer'
import StatusBadge from '@/components/ui/StatusBadge'
import { format } from 'date-fns'
import type { Session, Streak, WordCard, WordStatus, Attempt, Word } from '@/types/index'

interface StatusCounts {
  new: number
  learning: number
  reviewing: number
  learned: number
  lapsed: number
}

interface RecordingRow {
  id: string
  recording_url: string
  created_at: string
  word: { word: string } | null
}

export default function AdminDashboard() {
  const [loading, setLoading] = useState(true)

  // Student activity
  const [lastSessionDate, setLastSessionDate] = useState<string | null>(null)
  const [currentStreak, setCurrentStreak] = useState(0)
  const [totalSessions, setTotalSessions] = useState(0)

  // Learning velocity
  const [learnedThisWeek, setLearnedThisWeek] = useState(0)
  const [learnedLastWeek, setLearnedLastWeek] = useState(0)
  const [avgSessionsPerWeek, setAvgSessionsPerWeek] = useState(0)

  // SRS health
  const [statusCounts, setStatusCounts] = useState<StatusCounts>({
    new: 0,
    learning: 0,
    reviewing: 0,
    learned: 0,
    lapsed: 0,
  })

  // Due today
  const [dueToday, setDueToday] = useState(0)

  // Recent sessions
  const [recentSessions, setRecentSessions] = useState<Session[]>([])

  // Recordings inbox
  const [recordings, setRecordings] = useState<RecordingRow[]>([])

  useEffect(() => {
    fetchAll()
  }, [])

  async function fetchAll() {
    setLoading(true)
    await Promise.all([
      fetchStudentActivity(),
      fetchLearningVelocity(),
      fetchSrsHealth(),
      fetchDueToday(),
      fetchRecentSessions(),
      fetchRecordings(),
    ])
    setLoading(false)
  }

  async function fetchStudentActivity() {
    // Sessions count + last session
    const { data: sessions } = await supabase
      .from('ps_sessions')
      .select('id, started_at')
      .order('started_at', { ascending: false })

    if (sessions) {
      setTotalSessions(sessions.length)
      setLastSessionDate(sessions.length > 0 ? sessions[0].started_at : null)
    }

    // Streak
    const { data: streaks } = await supabase
      .from('ps_streaks')
      .select('current_streak')
      .limit(1)
      .single()

    if (streaks) {
      setCurrentStreak(streaks.current_streak ?? 0)
    }
  }

  async function fetchLearningVelocity() {
    const now = new Date()
    const startOfThisWeek = new Date(now)
    startOfThisWeek.setDate(now.getDate() - now.getDay())
    startOfThisWeek.setHours(0, 0, 0, 0)

    const startOfLastWeek = new Date(startOfThisWeek)
    startOfLastWeek.setDate(startOfLastWeek.getDate() - 7)

    const { data: cards } = await supabase
      .from('ps_word_cards')
      .select('first_seen_at')
      .not('first_seen_at', 'is', null)

    if (cards) {
      const thisWeek = cards.filter(
        (c) => c.first_seen_at && new Date(c.first_seen_at) >= startOfThisWeek
      ).length
      const lastWeek = cards.filter(
        (c) =>
          c.first_seen_at &&
          new Date(c.first_seen_at) >= startOfLastWeek &&
          new Date(c.first_seen_at) < startOfThisWeek
      ).length
      setLearnedThisWeek(thisWeek)
      setLearnedLastWeek(lastWeek)
    }

    // Average sessions per week
    const { data: allSessions } = await supabase
      .from('ps_sessions')
      .select('started_at')
      .order('started_at', { ascending: true })

    if (allSessions && allSessions.length > 0) {
      const first = new Date(allSessions[0].started_at)
      const weeks = Math.max(
        1,
        Math.ceil((now.getTime() - first.getTime()) / (7 * 24 * 60 * 60 * 1000))
      )
      setAvgSessionsPerWeek(Math.round((allSessions.length / weeks) * 10) / 10)
    }
  }

  async function fetchSrsHealth() {
    const { data: cards } = await supabase
      .from('ps_word_cards')
      .select('status')

    if (cards) {
      const counts: StatusCounts = { new: 0, learning: 0, reviewing: 0, learned: 0, lapsed: 0 }
      cards.forEach((c) => {
        const s = c.status as WordStatus
        if (s in counts) counts[s]++
      })
      setStatusCounts(counts)
    }
  }

  async function fetchDueToday() {
    const today = new Date().toISOString().split('T')[0]
    const { count } = await supabase
      .from('ps_word_cards')
      .select('id', { count: 'exact', head: true })
      .lte('next_review_date', today)

    setDueToday(count ?? 0)
  }

  async function fetchRecentSessions() {
    const { data } = await supabase
      .from('ps_sessions')
      .select('*')
      .order('started_at', { ascending: false })
      .limit(10)

    if (data) {
      setRecentSessions(data as Session[])
    }
  }

  async function fetchRecordings() {
    const { data } = await supabase
      .from('ps_attempts')
      .select('id, recording_url, created_at, word:words(word)')
      .eq('stage', 4)
      .not('recording_url', 'is', null)
      .order('created_at', { ascending: false })
      .limit(5)

    if (data) {
      setRecordings(data as unknown as RecordingRow[])
    }
  }

  function formatDate(dateStr: string | null): string {
    if (!dateStr) return '--'
    return format(new Date(dateStr), 'MMM d, yyyy h:mm a')
  }

  function formatShortDate(dateStr: string): string {
    return format(new Date(dateStr), 'MMM d, yyyy')
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-[#334155] text-sm">Loading dashboard...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold text-[#334155]">Admin Dashboard</h1>

      {/* Top Row: Activity + Velocity + Due */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Student Activity */}
        <Card>
          <h2 className="text-sm font-semibold text-[#334155] mb-3 uppercase tracking-wide">
            Student Activity
          </h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-gray-500">Last session</dt>
              <dd className="text-[#334155] font-medium">{formatDate(lastSessionDate)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">Current streak</dt>
              <dd className="text-[#334155] font-medium">{currentStreak} days</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">Total sessions</dt>
              <dd className="text-[#334155] font-medium">{totalSessions}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">Est. total time</dt>
              <dd className="text-[#334155] font-medium">{totalSessions * 12} min</dd>
            </div>
          </dl>
        </Card>

        {/* Learning Velocity */}
        <Card>
          <h2 className="text-sm font-semibold text-[#334155] mb-3 uppercase tracking-wide">
            Learning Velocity
          </h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-gray-500">New words this week</dt>
              <dd className="text-[#334155] font-medium">{learnedThisWeek}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">New words last week</dt>
              <dd className="text-[#334155] font-medium">{learnedLastWeek}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">Avg sessions/week</dt>
              <dd className="text-[#334155] font-medium">{avgSessionsPerWeek}</dd>
            </div>
          </dl>
        </Card>

        {/* Due Today */}
        <Card>
          <h2 className="text-sm font-semibold text-[#334155] mb-3 uppercase tracking-wide">
            Due Today
          </h2>
          <p className="text-4xl font-bold text-[#334155]">{dueToday}</p>
          <p className="text-xs text-gray-500 mt-1">cards need review</p>
        </Card>
      </div>

      {/* SRS Health */}
      <Card>
        <h2 className="text-sm font-semibold text-[#334155] mb-3 uppercase tracking-wide">
          SRS Health
        </h2>
        {statusCounts.lapsed > 10 && (
          <div className="mb-3 px-3 py-2 bg-red-50 border border-red-200 rounded text-sm text-red-700">
            Alert: {statusCounts.lapsed} words have lapsed. Consider scheduling a review session.
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {(Object.keys(statusCounts) as WordStatus[]).map((status) => (
            <div key={status} className="text-center">
              <StatusBadge status={status} />
              <p className="text-2xl font-bold text-[#334155] mt-1">
                {statusCounts[status]}
              </p>
            </div>
          ))}
        </div>
      </Card>

      {/* Recent Sessions */}
      <Card>
        <h2 className="text-sm font-semibold text-[#334155] mb-3 uppercase tracking-wide">
          Recent Sessions
        </h2>
        {recentSessions.length === 0 ? (
          <p className="text-sm text-gray-500">No sessions yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-gray-200 text-gray-500">
                  <th className="pb-2 font-medium">Date</th>
                  <th className="pb-2 font-medium">Duration (est.)</th>
                  <th className="pb-2 font-medium">New Words</th>
                  <th className="pb-2 font-medium">Review Words</th>
                </tr>
              </thead>
              <tbody>
                {recentSessions.map((s) => (
                  <tr key={s.id} className="border-b border-gray-100">
                    <td className="py-2 text-[#334155]">{formatShortDate(s.started_at)}</td>
                    <td className="py-2 text-[#334155]">~12 min</td>
                    <td className="py-2 text-[#334155]">{s.new_words_count}</td>
                    <td className="py-2 text-[#334155]">{s.review_words_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Recordings Inbox */}
      <Card>
        <h2 className="text-sm font-semibold text-[#334155] mb-3 uppercase tracking-wide">
          Recordings Inbox (Stage 4)
        </h2>
        {recordings.length === 0 ? (
          <p className="text-sm text-gray-500">No recordings yet.</p>
        ) : (
          <div className="space-y-3">
            {recordings.map((r) => (
              <div
                key={r.id}
                className="flex items-center gap-4 p-3 bg-gray-50 rounded-lg"
              >
                <AudioPlayer src={r.recording_url} compact />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-[#334155] truncate">
                    {r.word?.word ?? 'Unknown word'}
                  </p>
                  <p className="text-xs text-gray-500">
                    {formatDate(r.created_at)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}
