import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import Button from '@/components/ui/Button'
import Card from '@/components/ui/Card'
import type { TopicTag, PartOfSpeech } from '@/types/index'

interface WordFormData {
  word: string
  phonetics: string
  part_of_speech: PartOfSpeech
  definition_simple: string
  context_sentence: string
  spoken_prompt: string
  mc_correct: string
  mc_wrong_1: string
  mc_wrong_2: string
  topic_tag: TopicTag
  audio_url: string
  image_url: string
  sort_order: number
  is_active: boolean
}

const EMPTY_FORM: WordFormData = {
  word: '',
  phonetics: '',
  part_of_speech: 'noun',
  definition_simple: '',
  context_sentence: '',
  spoken_prompt: '',
  mc_correct: '',
  mc_wrong_1: '',
  mc_wrong_2: '',
  topic_tag: 'conference',
  audio_url: '',
  image_url: '',
  sort_order: 0,
  is_active: true,
}

const PARTS_OF_SPEECH: PartOfSpeech[] = ['noun', 'verb', 'adjective', 'adverb', 'phrase']
const TOPICS: TopicTag[] = ['conference', 'science', 'travel', 'social', 'hotel', 'japan']

export default function WordForm() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const isEdit = Boolean(id)

  const [form, setForm] = useState<WordFormData>(EMPTY_FORM)
  const [loading, setLoading] = useState(false)
  const [fetching, setFetching] = useState(false)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  useEffect(() => {
    if (isEdit && id) {
      fetchWord(id)
    }
  }, [id])

  // Auto-dismiss toast
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 4000)
      return () => clearTimeout(timer)
    }
  }, [toast])

  async function fetchWord(wordId: string) {
    setFetching(true)
    const { data, error } = await supabase
      .from('ps_words')
      .select('*')
      .eq('id', wordId)
      .single()

    if (error || !data) {
      setToast({ type: 'error', message: 'Failed to load word.' })
      setFetching(false)
      return
    }

    setForm({
      word: data.word ?? '',
      phonetics: data.phonetics ?? '',
      part_of_speech: data.part_of_speech ?? 'noun',
      definition_simple: data.definition_simple ?? '',
      context_sentence: data.context_sentence ?? '',
      spoken_prompt: data.spoken_prompt ?? '',
      mc_correct: data.mc_correct ?? '',
      mc_wrong_1: data.mc_wrong_1 ?? '',
      mc_wrong_2: data.mc_wrong_2 ?? '',
      topic_tag: data.topic_tag ?? 'conference',
      audio_url: data.audio_url ?? '',
      image_url: data.image_url ?? '',
      sort_order: data.sort_order ?? 0,
      is_active: data.is_active ?? true,
    })
    setFetching(false)
  }

  function updateField<K extends keyof WordFormData>(field: K, value: WordFormData[K]) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()

    // Validation
    if (!form.word.trim()) {
      setToast({ type: 'error', message: 'Word is required.' })
      return
    }

    setLoading(true)

    const payload = {
      word: form.word.trim(),
      phonetics: form.phonetics.trim(),
      part_of_speech: form.part_of_speech,
      definition_simple: form.definition_simple.trim(),
      context_sentence: form.context_sentence.trim(),
      spoken_prompt: form.spoken_prompt.trim(),
      mc_correct: form.mc_correct.trim(),
      mc_wrong_1: form.mc_wrong_1.trim(),
      mc_wrong_2: form.mc_wrong_2.trim(),
      topic_tag: form.topic_tag,
      audio_url: form.audio_url.trim() || null,
      image_url: form.image_url.trim() || null,
      sort_order: form.sort_order,
      is_active: form.is_active,
    }

    let error
    if (isEdit && id) {
      const result = await supabase.from('ps_words').update(payload).eq('id', id)
      error = result.error
    } else {
      const result = await supabase.from('ps_words').insert(payload)
      error = result.error
    }

    setLoading(false)

    if (error) {
      setToast({ type: 'error', message: `Save failed: ${error.message}` })
    } else {
      setToast({ type: 'success', message: isEdit ? 'Word updated.' : 'Word created.' })
      if (!isEdit) {
        // Navigate to word list after short delay for toast visibility
        setTimeout(() => navigate('/admin/words'), 1000)
      }
    }
  }

  if (fetching) {
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-[#334155] text-sm">Loading word...</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-[#334155]">
          {isEdit ? 'Edit Word' : 'Add New Word'}
        </h1>
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={`px-4 py-3 rounded-lg text-sm font-medium ${
            toast.type === 'success'
              ? 'bg-green-50 text-green-700 border border-green-200'
              : 'bg-red-50 text-red-700 border border-red-200'
          }`}
        >
          {toast.message}
        </div>
      )}

      <Card>
        <form onSubmit={handleSave} className="space-y-5">
          {/* Row 1: word + phonetics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="word" className="block text-sm font-medium text-[#334155] mb-1">
                Word <span className="text-red-500">*</span>
              </label>
              <input
                id="word"
                type="text"
                required
                value={form.word}
                onChange={(e) => updateField('word', e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-[#334155] focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label htmlFor="phonetics" className="block text-sm font-medium text-[#334155] mb-1">
                Phonetics
              </label>
              <input
                id="phonetics"
                type="text"
                value={form.phonetics}
                onChange={(e) => updateField('phonetics', e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-[#334155] focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Row 2: part_of_speech + topic_tag */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="part_of_speech" className="block text-sm font-medium text-[#334155] mb-1">
                Part of Speech
              </label>
              <select
                id="part_of_speech"
                value={form.part_of_speech}
                onChange={(e) => updateField('part_of_speech', e.target.value as PartOfSpeech)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-[#334155] focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {PARTS_OF_SPEECH.map((p) => (
                  <option key={p} value={p}>
                    {p.charAt(0).toUpperCase() + p.slice(1)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="topic_tag" className="block text-sm font-medium text-[#334155] mb-1">
                Topic
              </label>
              <select
                id="topic_tag"
                value={form.topic_tag}
                onChange={(e) => updateField('topic_tag', e.target.value as TopicTag)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-[#334155] focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {TOPICS.map((t) => (
                  <option key={t} value={t}>
                    {t.charAt(0).toUpperCase() + t.slice(1)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Definition */}
          <div>
            <label htmlFor="definition_simple" className="block text-sm font-medium text-[#334155] mb-1">
              Simple Definition
            </label>
            <input
              id="definition_simple"
              type="text"
              value={form.definition_simple}
              onChange={(e) => updateField('definition_simple', e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-[#334155] focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="text-xs text-gray-400 mt-1">Aim for 12 words or fewer.</p>
          </div>

          {/* Context sentence */}
          <div>
            <label htmlFor="context_sentence" className="block text-sm font-medium text-[#334155] mb-1">
              Context Sentence
            </label>
            <textarea
              id="context_sentence"
              rows={2}
              value={form.context_sentence}
              onChange={(e) => updateField('context_sentence', e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-[#334155] resize-y focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Spoken prompt */}
          <div>
            <label htmlFor="spoken_prompt" className="block text-sm font-medium text-[#334155] mb-1">
              Spoken Prompt
            </label>
            <textarea
              id="spoken_prompt"
              rows={2}
              value={form.spoken_prompt}
              onChange={(e) => updateField('spoken_prompt', e.target.value)}
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-[#334155] resize-y focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Multiple choice */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="mc_correct" className="block text-sm font-medium text-[#334155] mb-1">
                MC Correct Answer
              </label>
              <input
                id="mc_correct"
                type="text"
                value={form.mc_correct}
                onChange={(e) => updateField('mc_correct', e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-[#334155] focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label htmlFor="mc_wrong_1" className="block text-sm font-medium text-[#334155] mb-1">
                MC Wrong 1
              </label>
              <input
                id="mc_wrong_1"
                type="text"
                value={form.mc_wrong_1}
                onChange={(e) => updateField('mc_wrong_1', e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-[#334155] focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label htmlFor="mc_wrong_2" className="block text-sm font-medium text-[#334155] mb-1">
                MC Wrong 2
              </label>
              <input
                id="mc_wrong_2"
                type="text"
                value={form.mc_wrong_2}
                onChange={(e) => updateField('mc_wrong_2', e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-[#334155] focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Media URLs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="audio_url" className="block text-sm font-medium text-[#334155] mb-1">
                Audio URL
              </label>
              <input
                id="audio_url"
                type="text"
                placeholder="https://..."
                value={form.audio_url}
                onChange={(e) => updateField('audio_url', e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-[#334155] placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-gray-400 mt-1">File upload is planned for phase 2.</p>
            </div>
            <div>
              <label htmlFor="image_url" className="block text-sm font-medium text-[#334155] mb-1">
                Image URL
              </label>
              <input
                id="image_url"
                type="text"
                placeholder="https://..."
                value={form.image_url}
                onChange={(e) => updateField('image_url', e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-[#334155] placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Sort order + is_active */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="sort_order" className="block text-sm font-medium text-[#334155] mb-1">
                Sort Order
              </label>
              <input
                id="sort_order"
                type="number"
                min={0}
                value={form.sort_order}
                onChange={(e) => updateField('sort_order', parseInt(e.target.value) || 0)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white text-[#334155] focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="flex items-center gap-3 pt-6">
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => updateField('is_active', e.target.checked)}
                  className="sr-only"
                />
                <div
                  className={`w-9 h-5 rounded-full transition-colors ${
                    form.is_active ? 'bg-green-500' : 'bg-gray-300'
                  }`}
                >
                  <div
                    className={`h-3.5 w-3.5 mt-[3px] rounded-full bg-white transition-transform ${
                      form.is_active ? 'translate-x-4.5' : 'translate-x-0.5'
                    }`}
                  />
                </div>
              </label>
              <span className="text-sm text-[#334155]">Active</span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3 pt-4 border-t border-gray-200">
            <Button type="submit" variant="primary" size="md" disabled={loading}>
              {loading ? 'Saving...' : isEdit ? 'Update Word' : 'Create Word'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={() => navigate('/admin/words')}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}
