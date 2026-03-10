import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import Card from '@/components/ui/Card'
import StatusBadge from '@/components/ui/StatusBadge'
import { format } from 'date-fns'
import type { WordCard, WordStatus } from '@/types/index'

interface CardRow {
  id: string
  word_name: string
  status: WordStatus
  interval_days: number
  ease_factor: number
  repetitions: number
  next_review_date: string | null
  last_reviewed_at: string | null
}

export default function StudentView() {
  const [cards, setCards] = useState<CardRow[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchCards()
  }, [])

  async function fetchCards() {
    setLoading(true)

    const { data, error } = await supabase
      .from('ps_word_cards')
      .select('id, status, interval_days, ease_factor, repetitions, next_review_date, last_reviewed_at, word:words(word)')
      .order('next_review_date', { ascending: true, nullsFirst: false })

    if (error) {
      console.error('Failed to fetch word cards:', error.message)
      setLoading(false)
      return
    }

    const rows: CardRow[] = (data ?? []).map((c: any) => ({
      id: c.id,
      word_name: c.word?.word ?? 'Unknown',
      status: c.status as WordStatus,
      interval_days: c.interval_days,
      ease_factor: c.ease_factor,
      repetitions: c.repetitions,
      next_review_date: c.next_review_date,
      last_reviewed_at: c.last_reviewed_at,
    }))

    setCards(rows)
    setLoading(false)
  }

  const today = new Date().toISOString().split('T')[0]

  // Summary stats
  const totalCards = cards.length
  const learnedCount = cards.filter((c) => c.status === 'learned').length
  const lapsedCount = cards.filter((c) => c.status === 'lapsed').length
  const avgEase =
    totalCards > 0
      ? Math.round(
          (cards.reduce((sum, c) => sum + c.ease_factor, 0) / totalCards) * 100
        ) / 100
      : 0

  function formatDate(dateStr: string | null): string {
    if (!dateStr) return '--'
    return format(new Date(dateStr), 'MMM d, yyyy')
  }

  function formatDateTime(dateStr: string | null): string {
    if (!dateStr) return '--'
    return format(new Date(dateStr), 'MMM d, yyyy h:mm a')
  }

  function rowBg(card: CardRow): string {
    if (card.status === 'lapsed') return 'bg-red-50'
    if (card.next_review_date && card.next_review_date <= today) return 'bg-yellow-50'
    return ''
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-[#334155] text-sm">Loading student data...</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-[#334155]">Student SRS State</h1>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card>
          <p className="text-xs text-gray-500 uppercase tracking-wide">Total Cards</p>
          <p className="text-2xl font-bold text-[#334155] mt-1">{totalCards}</p>
        </Card>
        <Card>
          <p className="text-xs text-gray-500 uppercase tracking-wide">Learned</p>
          <p className="text-2xl font-bold text-green-600 mt-1">{learnedCount}</p>
        </Card>
        <Card>
          <p className="text-xs text-gray-500 uppercase tracking-wide">Lapsed</p>
          <p className="text-2xl font-bold text-red-600 mt-1">{lapsedCount}</p>
        </Card>
        <Card>
          <p className="text-xs text-gray-500 uppercase tracking-wide">Avg Ease Factor</p>
          <p className="text-2xl font-bold text-[#334155] mt-1">{avgEase}</p>
        </Card>
      </div>

      {/* Table */}
      <Card className="!p-0 overflow-hidden">
        {cards.length === 0 ? (
          <div className="px-4 py-8 text-center text-gray-500 text-sm">
            No word cards found for the student.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                  <th className="px-4 py-3 font-medium">Word</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Interval</th>
                  <th className="px-4 py-3 font-medium">Ease</th>
                  <th className="px-4 py-3 font-medium">Reps</th>
                  <th className="px-4 py-3 font-medium">Next Review</th>
                  <th className="px-4 py-3 font-medium">Last Reviewed</th>
                </tr>
              </thead>
              <tbody>
                {cards.map((c) => (
                  <tr
                    key={c.id}
                    className={`border-b border-gray-100 ${rowBg(c)}`}
                  >
                    <td className="px-4 py-2.5 text-[#334155] font-medium">{c.word_name}</td>
                    <td className="px-4 py-2.5">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="px-4 py-2.5 text-[#334155] tabular-nums">
                      {c.interval_days}d
                    </td>
                    <td className="px-4 py-2.5 text-[#334155] tabular-nums">
                      {c.ease_factor.toFixed(2)}
                    </td>
                    <td className="px-4 py-2.5 text-[#334155] tabular-nums">
                      {c.repetitions}
                    </td>
                    <td className="px-4 py-2.5 text-[#334155] text-xs">
                      {formatDate(c.next_review_date)}
                    </td>
                    <td className="px-4 py-2.5 text-[#334155] text-xs">
                      {formatDateTime(c.last_reviewed_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
