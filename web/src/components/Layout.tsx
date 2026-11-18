import { NavLink, Outlet } from 'react-router'

const LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/calibrate', label: 'Calibrate', end: false },
  { to: '/live', label: 'Live view', end: false },
]

export default function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="skip-link">Skip to content</a>
      <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 px-4 py-3">
        <span className="font-display text-xl font-semibold">ChromaAssist</span>
        <nav aria-label="Main" className="flex flex-wrap">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className="navlink">
              {l.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Outlet />
      </main>
      <footer className="mt-8 border-t border-white/15">
        <p className="mx-auto max-w-6xl px-4 py-6 text-sm text-muted">
          ChromaAssist is an assistive tool. It is not a medical device and does not diagnose, treat or cure colour vision
          deficiency. Camera frames are processed in your browser and never uploaded.
        </p>
      </footer>
    </div>
  )
}
