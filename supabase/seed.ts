// Run this script to generate the seed SQL from the words data
// Usage: npx tsx supabase/seed.ts > supabase/seed.sql

import { seedWords } from '../src/data/words'

console.log('-- PolarSpeak Seed Data: 150 Vocabulary Words')
console.log('-- Generated from src/data/words.ts\n')

console.log('INSERT INTO public.ps_words (word, phonetics, part_of_speech, definition_simple, context_sentence, spoken_prompt, mc_correct, mc_wrong_1, mc_wrong_2, topic_tag, sort_order, is_active)')
console.log('VALUES')

const values = seedWords.map((w, i) => {
  const esc = (s: string) => s.replace(/'/g, "''")
  const comma = i < seedWords.length - 1 ? ',' : ';'
  return `  ('${esc(w.word)}', '${esc(w.phonetics)}', '${esc(w.part_of_speech)}', '${esc(w.definition_simple)}', '${esc(w.context_sentence)}', '${esc(w.spoken_prompt)}', '${esc(w.mc_correct)}', '${esc(w.mc_wrong_1)}', '${esc(w.mc_wrong_2)}', '${esc(w.topic_tag)}', ${w.sort_order}, ${w.is_active})${comma}`
})

values.forEach(v => console.log(v))
