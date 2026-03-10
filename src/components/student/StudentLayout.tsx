import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import Button from '@/components/ui/Button'

const navLinks = [
  { to: '/app/dashboard', label: 'Dashboard' },
  { to: '/app/session', label: "Today's Session" },
  { to: '/app/words', label: 'My Words' },
  { to: '/app/progress', label: 'My Progress' },
]

export default function StudentLayout() {
  const { profile, signOut } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)

  const firstName = profile?.full_name?.split(' ')[0] ?? 'Student'

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Top nav bar */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 flex items-center justify-between h-14">
          {/* App name */}
          <NavLink
            to="/app/dashboard"
            className="text-xl font-bold text-[#1A3A5C] tracking-tight"
          >
            PolarSpeak
          </NavLink>

          {/* Desktop nav */}
          <nav className="hidden md:flex items-center gap-1">
            {navLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  `px-3 py-2 text-[15px] rounded-lg transition-colors ${
                    isActive
                      ? 'font-bold text-[#1A3A5C] underline underline-offset-4 decoration-2 decoration-[#2563EB]'
                      : 'text-gray-600 hover:text-[#1A3A5C] hover:bg-gray-50'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>

          {/* Desktop right side */}
          <div className="hidden md:flex items-center gap-3">
            <span className="text-sm text-gray-500">{firstName}</span>
            <Button variant="ghost" size="sm" onClick={signOut}>
              Log out
            </Button>
          </div>

          {/* Mobile hamburger */}
          <button
            type="button"
            className="md:hidden flex flex-col justify-center items-center w-10 h-10 gap-1.5 rounded-lg hover:bg-gray-100 transition-colors"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          >
            <span
              className={`block w-5 h-0.5 bg-gray-700 transition-transform duration-200 ${
                menuOpen ? 'translate-y-[4px] rotate-45' : ''
              }`}
            />
            <span
              className={`block w-5 h-0.5 bg-gray-700 transition-opacity duration-200 ${
                menuOpen ? 'opacity-0' : ''
              }`}
            />
            <span
              className={`block w-5 h-0.5 bg-gray-700 transition-transform duration-200 ${
                menuOpen ? '-translate-y-[4px] -rotate-45' : ''
              }`}
            />
          </button>
        </div>

        {/* Mobile dropdown menu */}
        {menuOpen && (
          <nav className="md:hidden border-t border-gray-100 bg-white px-4 pb-4 pt-2">
            {navLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) =>
                  `block px-3 py-2.5 rounded-lg text-base transition-colors ${
                    isActive
                      ? 'font-bold text-[#1A3A5C] bg-blue-50'
                      : 'text-gray-600 hover:bg-gray-50'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
            <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between">
              <span className="text-sm text-gray-500">{firstName}</span>
              <Button variant="ghost" size="sm" onClick={signOut}>
                Log out
              </Button>
            </div>
          </nav>
        )}
      </header>

      {/* Page content */}
      <main className="max-w-5xl mx-auto px-4 py-8">
        <Outlet />
      </main>
    </div>
  )
}
