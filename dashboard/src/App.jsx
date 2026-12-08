import { Navigate, Route, Routes } from 'react-router-dom'
import { RequireAuth } from './auth/RequireAuth.jsx'
import { Layout } from './components/Layout.jsx'
import Devices from './pages/Devices.jsx'
import Enrollment from './pages/Enrollment.jsx'
import History from './pages/History.jsx'
import Live from './pages/Live.jsx'
import Login from './pages/Login.jsx'
import SectionDay from './pages/SectionDay.jsx'
import Sections from './pages/Sections.jsx'
import Students from './pages/Students.jsx'
import Teachers from './pages/Teachers.jsx'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<Navigate to="/sections" replace />} />
        <Route path="sections" element={<Sections />} />
        <Route path="sections/:id" element={<SectionDay />} />
        <Route path="live" element={<Live />} />
        <Route path="history" element={<History />} />
        <Route element={<RequireAuth adminOnly />}>
          <Route path="students" element={<Students />} />
          <Route path="enrollment" element={<Enrollment />} />
          <Route path="devices" element={<Devices />} />
          <Route path="teachers" element={<Teachers />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
