import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import JobsPage from './pages/JobsPage';
import DashboardPage from './pages/DashboardPage';

/**
 * App — Root component with routing.
 * Two pages: Jobs (browse listings) and Dashboard (scraper health & controls).
 */
export default function App() {
  return (
    <BrowserRouter>
      <div className="app-layout">
        <Navbar />
        <main className="main-content">
          <Routes>
            <Route path="/" element={<JobsPage />} />
            <Route path="/dashboard" element={<DashboardPage />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
