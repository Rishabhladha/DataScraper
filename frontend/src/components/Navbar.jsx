import { NavLink } from 'react-router-dom';

/**
 * Navbar — Minimal top bar with logo and page links.
 * No subtitle, no emoji. Clean and quiet.
 */
export default function Navbar() {
  return (
    <nav className="navbar">
      <div className="navbar-brand">
        <div className="navbar-logo">J</div>
        <div className="navbar-title">JobPulse</div>
      </div>

      <div className="navbar-links">
        <NavLink
          to="/"
          end
          className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
        >
          Jobs
        </NavLink>
        <NavLink
          to="/dashboard"
          className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
        >
          Operations
        </NavLink>
      </div>
    </nav>
  );
}
