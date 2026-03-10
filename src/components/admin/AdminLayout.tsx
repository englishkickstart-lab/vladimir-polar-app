import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'

const navItems = [
  { to: '/admin/dashboard', label: 'Dashboard' },
  { to: '/admin/words', label: 'Words' },
  { to: '/admin/student', label: 'Student' },
  { to: '/admin/recordings', label: 'Recordings' },
  { to: '/admin/progress', label: 'Progress' },
]

export function AdminLayout() {
  const { signOut } = useAuth()
  const navigate = useNavigate()

  async function handleLogout() {
    await signOut()
    navigate('/login')
  }

  return (
    <div className="min-h-screen bg-[#F1F5F9]">
      {/* Top Navigation */}
      <nav className="bg-[#1E293B] text-gray-300 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between h-14">
            {/* Left: Brand */}
            <div className="flex items-center gap-6 overflow-x-auto">
              <span className="text-white font-bold text-lg whitespace-nowrap tracking-tight">
                PolarSpeak Admin
              </span>

              {/* Nav Links */}
              <div className="hidden sm:flex items-center gap-1">
                {navItems.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `px-3 py-1.5 text-sm rounded transition-colors whitespace-nowrap ${
                        isActive
                          ? 'text-white font-bold border-b-2 border-white'
                          : 'text-gray-400 hover:text-gray-200'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
              </div>
            </div>

            {/* Right: Logout */}
            <button
              onClick={handleLogout}
              className="text-sm text-gray-400 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              Logout
            </button>
          </div>

          {/* Mobile Nav */}
          <div className="sm:hidden flex items-center gap-1 pb-2 overflow-x-auto">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `px-3 py-1.5 text-xs rounded transition-colors whitespace-nowrap ${
                    isActive
                      ? 'text-white font-bold border-b-2 border-white'
                      : 'text-gray-400 hover:text-gray-200'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </div>
        </div>
      </nav>

      {/* Content Area */}
      <main className="max-w-7xl mx-auto px-6 py-6">
        <Outlet />
      </main>
    </div>
  )
}
