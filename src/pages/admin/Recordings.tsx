import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import Card from '@/components/ui/Card'
import AudioPlayer from '@/components/ui/AudioPlayer'
import Button from '@/components/ui/Button'
import { format } from 'date-fns'
import type { SelfRating } from '@/types/index'

interface RecordingRow {
  id: string
  stage: number
  recording_url: string
  say_rating: SelfRating | null
  use_rating: SelfRating | null
  created_at: string
  word_name: string
}

type StageFilter = 'all' | '3' | '4'

const PAGE_SIZE = 20

function ratingLabel(rating: SelfRating | null): string {
  if (rating === 5) return 'Well'
  if (rating === 3) return 'Not sure'
  if (rating === 1) return 'Struggled'
  return '--'
}

export default function Recordings() {
  const [recordings, setRecordings] = useState<RecordingRow[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [stageFilter, setStageFilter] = useState<StageFilter>('all')
  const [hasMore, setHasMore] = useState(true)
  const [page, setPage] = useState(0)

  useEffect(() => {
    // Reset and fetch when filter changes
    setRecordings([])
    setPage(0)
    setHasMore(true)
    fetchRecordings(0, true)
  }, [stageFilter])

  async function fetchRecordings(pageNum: number, isReset: boolean) {
    if (isReset) {
      setLoading(true)
    } else {
      setLoadingMore(true)
    }

    let query = supabase
      .from('ps_attempts')
      .select('id, stage, recording_url, say_rating, use_rating, created_at, word:words(word)')
      .not('recording_url', 'is', null)
      .order('created_at', { ascending: false })
      .range(pageNum * PAGE_SIZE, (pageNum + 1) * PAGE_SIZE - 1)

    if (stageFilter === '3') {
      query = query.eq('stage', 3)
    } else if (stageFilter === '4') {
      query = query.eq('stage', 4)
    } else {
      query = query.in('stage', [3, 4])
    }

    const { data, error } = await query

    if (error) {
      console.error('Failed to fetch recordings:', error.message)
      setLoading(false)
      setLoadingMore(false)
      return
    }

    const rows: RecordingRow[] = (data ?? []).map((r: any) => ({
      id: r.id,
      stage: r.stage,
      recording_url: r.recording_url,
      say_rating: r.say_rating,
      use_rating: r.use_rating,
      created_at: r.created_at,
      word_name: r.word?.word ?? 'Unknown',
    }))

    if (rows.length < PAGE_SIZE) {
      setHasMore(false)
    }

    if (isReset) {
      setRecordings(rows)
    } else {
      setRecordings((prev) => [...prev, ...rows])
    }

    setLoading(false)
    setLoadingMore(false)
  }

  function handleLoadMore() {
    const nextPage = page + 1
    setPage(nextPage)
    fetchRecordings(nextPage, false)
  }

  function formatDateTime(dateStr: string): string {
    return format(new Date(dateStr), 'MMM d, yyyy h:mm a')
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-[#334155] text-sm">Loading recordings...</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold text-[#334155]">Recordings</h1>

      {/* Filter */}
      <Card className="!p-4">
        <div className="flex items-center gap-3">
          <label htmlFor="stage-filter" className="text-sm text-gray-500">
            Stage:
          </label>
          <select
            id="stage-filter"
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as StageFilter)}
            className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-[#334155] focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All (Stage 3 & 4)</option>
            <option value="3">Stage 3 only</option>
            <option value="4">Stage 4 only</option>
          </select>
          <span className="text-sm text-gray-500">{recordings.length} recordings</span>
        </div>
      </Card>

      {/* Table */}
      <Card className="!p-0 overflow-hidden">
        {recordings.length === 0 ? (
          <div className="px-4 py-8 text-center text-gray-500 text-sm">
            No recordings found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                  <th className="px-4 py-3 font-medium">Word</th>
                  <th className="px-4 py-3 font-medium">Stage</th>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Self-Rating</th>
                  <th className="px-4 py-3 font-medium">Play</th>
                </tr>
              </thead>
              <tbody>
                {recordings.map((r) => (
                  <tr key={r.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-4 py-2.5 text-[#334155] font-medium">{r.word_name}</td>
                    <td className="px-4 py-2.5 text-[#334155]">Stage {r.stage}</td>
                    <td className="px-4 py-2.5 text-[#334155] text-xs">
                      {formatDateTime(r.created_at)}
                    </td>
                    <td className="px-4 py-2.5 text-[#334155]">
                      {r.stage === 3
                        ? ratingLabel(r.say_rating)
                        : ratingLabel(r.use_rating)}
                    </td>
                    <td className="px-4 py-2.5">
                      <AudioPlayer src={r.recording_url} compact />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Load More */}
      {hasMore && recordings.length > 0 && (
        <div className="flex justify-center">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleLoadMore}
            disabled={loadingMore}
          >
            {loadingMore ? 'Loading...' : 'Load More'}
          </Button>
        </div>
      )}
    </div>
  )
}
