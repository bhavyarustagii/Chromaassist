import { Route, Routes } from 'react-router'
import Layout from './components/Layout'
import CalibratePage from './pages/CalibratePage'
import Home from './pages/Home'
import LivePage from './pages/LivePage'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="calibrate" element={<CalibratePage />} />
        <Route path="live" element={<LivePage />} />
        <Route path="*" element={<Home />} />
      </Route>
    </Routes>
  )
}
