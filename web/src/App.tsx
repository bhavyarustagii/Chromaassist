import { Navigate, Route, Routes } from 'react-router'
import LivePage from './pages/LivePage'

export default function App() {
  return (
    <Routes>
      <Route path="/live" element={<LivePage />} />
      <Route path="*" element={<Navigate to="/live" replace />} />
    </Routes>
  )
}
