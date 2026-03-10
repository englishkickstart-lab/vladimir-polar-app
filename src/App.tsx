import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from '@/contexts/AuthContext'
import Login from '@/pages/auth/Login'
import StudentLayout from '@/components/student/StudentLayout'
import { AdminLayout } from '@/components/admin/AdminLayout'
import Dashboard from '@/pages/student/Dashboard'
import Session from '@/pages/student/Session'
import Words from '@/pages/student/Words'
import Progress from '@/pages/student/Progress'
import AdminDashboard from '@/pages/admin/AdminDashboard'
import WordList from '@/pages/admin/WordList'
import WordForm from '@/pages/admin/WordForm'
import StudentView from '@/pages/admin/StudentView'
import Recordings from '@/pages/admin/Recordings'
import AdminProgress from '@/pages/admin/AdminProgress'

function ProtectedRoute({ children, requiredRole }: { children: React.ReactNode; requiredRole?: 'student' | 'admin' }) {
  const { user, profile, loading } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-[#2563EB] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-500 text-lg">Loading...</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/auth/login" replace />
  }

  if (requiredRole && profile?.role !== requiredRole) {
    const redirect = profile?.role === 'admin' ? '/admin/dashboard' : '/app/dashboard'
    return <Navigate to={redirect} replace />
  }

  return <>{children}</>
}

function RootRedirect() {
  const { user, profile, loading } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
        <div className="w-12 h-12 border-4 border-[#2563EB] border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!user) return <Navigate to="/auth/login" replace />
  if (profile?.role === 'admin') return <Navigate to="/admin/dashboard" replace />
  return <Navigate to="/app/dashboard" replace />
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/auth/login" element={<Login />} />

      {/* Student routes */}
      <Route
        path="/app"
        element={
          <ProtectedRoute requiredRole="student">
            <StudentLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="session" element={<Session />} />
        <Route path="words" element={<Words />} />
        <Route path="progress" element={<Progress />} />
      </Route>

      {/* Admin routes */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute requiredRole="admin">
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<AdminDashboard />} />
        <Route path="words" element={<WordList />} />
        <Route path="words/new" element={<WordForm />} />
        <Route path="words/:id" element={<WordForm />} />
        <Route path="student" element={<StudentView />} />
        <Route path="recordings" element={<Recordings />} />
        <Route path="progress" element={<AdminProgress />} />
      </Route>

      {/* Catch all */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}
