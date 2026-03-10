# PolarSpeak — A2 Spoken Vocabulary Web App

A personalised vocabulary learning app built for a pilot student preparing for an international scientific conference in Japan. Teaches spoken vocabulary through a 5-stage learning loop with spaced repetition.

## Tech Stack

- **Frontend**: React + TypeScript + Vite + Tailwind CSS v4
- **Backend**: Supabase (Auth, Postgres, Storage)
- **Charts**: Recharts
- **Audio**: Browser MediaRecorder API

## Setup

### 1. Supabase Project

1. Create a project at [supabase.com](https://supabase.com)
2. Run the schema migration in SQL Editor: `supabase/migrations/001_schema.sql`
3. Seed the vocabulary data (see below)
4. Create a Storage bucket called `recordings` (public)

### 2. Environment Variables

```bash
cp .env.example .env
```

Fill in your Supabase project URL and anon key:

```
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

### 3. Install & Run

```bash
npm install
npm run dev
```

### 4. Create User Accounts

Create two users via Supabase Auth dashboard:
- **Admin account**: Set role to `admin` in the `users` table
- **Student account**: Set role to `student` in the `users` table

### 5. Seed Vocabulary Data

Option A — Run the seed SQL directly in Supabase SQL Editor.

Option B — Generate seed SQL from TypeScript data:
```bash
npx tsx supabase/seed.ts > supabase/seed.sql
```
Then run the generated SQL in Supabase.

## Project Structure

```
src/
  components/
    ui/          # Reusable UI components
    student/     # Student layout
    admin/       # Admin layout
  contexts/      # Auth context
  hooks/         # useRecorder hook
  lib/           # Supabase client, SRS algorithm
  pages/
    auth/        # Login page
    student/     # Dashboard, Session, Words, Progress
    admin/       # Dashboard, Words, WordForm, Student, Recordings, Progress
  data/          # Seed words, motivational messages
  types/         # TypeScript types
supabase/
  migrations/    # Database schema SQL
  seed.ts        # Seed data generator
```

## Features

- **5-Stage Learning Loop**: Meet → Understand → Say → Use → Lock
- **SM-2 Spaced Repetition**: Proven algorithm for optimal review scheduling
- **Voice Recording**: Browser-based recording with playback
- **Admin Dashboard**: Word management, student progress tracking, recording review
- **150 Vocabulary Items**: Across 6 topic clusters (Conference, Science, Travel, Social, Hotel, Japan)
