import { Route, Routes } from 'react-router'
import Layout from './components/Layout'
import AccountPage from './pages/AccountPage'
import CalibratePage from './pages/CalibratePage'
import Home from './pages/Home'
import LivePage from './pages/LivePage'
import RecordsPage from './pages/RecordsPage'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="calibrate" element={<CalibratePage />} />
        <Route path="live" element={<LivePage />} />
        <Route path="records" element={<RecordsPage />} />
        <Route path="account" element={<AccountPage />} />
        <Route path="*" element={<Home />} />
      </Route>
    </Routes>
  )
}
