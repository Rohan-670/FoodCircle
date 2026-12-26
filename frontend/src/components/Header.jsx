import React, { useState, useEffect, useRef } from 'react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { Button } from './ui';
import Logo from './Logo';

const ALL_NAV_ITEMS = [
  { id: 'landing', label: 'Home', icon: '🏠', desc: 'Overview & live food locator', roles: null },
  { id: 'listings', label: 'Surplus Catalog', icon: '📦', desc: 'Browse available food batches', roles: null },
  { id: 'donor-dashboard', label: 'Donate Food', icon: '🍲', desc: 'Publish surplus & manage claims', roles: ['DONOR', 'ADMIN'] },
  { id: 'ngo-dashboard', label: 'NGO Portal', icon: '🤝', desc: 'Matched allocations & requests', roles: ['NGO', 'ADMIN'] },
  { id: 'volunteer-dashboard', label: 'Live Tracking', icon: '🛵', desc: 'Real-time map & live GPS', roles: ['VOLUNTEER', 'ADMIN'] },
  { id: 'leaderboard', label: 'Leaderboard', icon: '🏆', desc: 'Top surplus food donors', roles: null },
  { id: 'admin-dashboard', label: 'Admin Panel', icon: '🛡️', desc: 'Verifications & audit trail', roles: ['ADMIN'] },
];

export function Header({ currentPage, onNavigate }) {
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  const visibleNavItems = ALL_NAV_ITEMS.filter(
    (item) => !item.roles || (user && item.roles.includes(user.role))
  );

  const activeItem = ALL_NAV_ITEMS.find((i) => i.id === currentPage);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const handleSelectPage = (pageId) => {
    setMenuOpen(false);
    onNavigate(pageId);
  };

  const handleSignOut = () => {
    setMenuOpen(false);
    logout();
    onNavigate('landing');
  };

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <button
          type="button"
          className="brand-link"
          onClick={() => handleSelectPage('landing')}
          title="FoodCircle — Surplus Food Donation & NGO Coordination"
        >
          <Logo size={38} />
          <span className="brand-text-block">
            <span className="brand-name">FoodCircle</span>
            <span className="brand-sub">Food Rescue Network</span>
          </span>
        </button>

        <div className="header-actions">
          {activeItem && activeItem.id !== 'landing' && (
            <span className="fc-current-page-pill" title="Current section">
              {activeItem.icon} {activeItem.label}
            </span>
          )}

          <Button
            variant="ghost"
            size="sm"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
          >
            {theme === 'light' ? 'Dark' : 'Light'}
          </Button>

          {user ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={() => handleSelectPage('settings')}
                className="fc-account-pill"
              >
                <span className="fc-account-dot" />
                <span>{user.organizationName || user.fullName || 'My Account'}</span>
                <span className="fc-account-role">({user.role})</span>
              </button>

              <Button variant="ghost" size="sm" onClick={handleSignOut}>
                Sign Out
              </Button>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleSelectPage('login')}
              >
                Sign In
              </Button>
              <Button
                size="sm"
                onClick={() => handleSelectPage('signup')}
              >
                Register
              </Button>
            </div>
          )}

          {/* Collapsible Three-Dots Menu */}
          <div className="fc-menu-container" ref={menuRef}>
            <button
              type="button"
              className={`fc-menu-trigger ${menuOpen ? 'is-open' : ''}`}
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              title="Open menu"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <circle cx="12" cy="5" r="2" />
                <circle cx="12" cy="12" r="2" />
                <circle cx="12" cy="19" r="2" />
              </svg>
            </button>

            {menuOpen && (
              <nav
                className="fc-menu-dropdown"
                role="menu"
                aria-label="Main navigation menu"
              >
                <div className="fc-menu-header">Navigation</div>
                {visibleNavItems.map((item) => {
                  const isActive = currentPage === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      className={`fc-menu-item ${isActive ? 'is-active' : ''}`}
                      onClick={() => handleSelectPage(item.id)}
                    >
                      <span className="fc-menu-icon">{item.icon}</span>
                      <span className="fc-menu-text">
                        <span className="fc-menu-label">{item.label}</span>
                        <span className="fc-menu-desc">{item.desc}</span>
                      </span>
                      {isActive && <span className="fc-menu-active-dot" />}
                    </button>
                  );
                })}

                <div className="fc-menu-divider" />
                <button
                  type="button"
                  role="menuitem"
                  className={`fc-menu-item ${currentPage === 'settings' ? 'is-active' : ''}`}
                  onClick={() => handleSelectPage('settings')}
                >
                  <span className="fc-menu-icon">⚙️</span>
                  <span className="fc-menu-text">
                    <span className="fc-menu-label">Profile &amp; Settings</span>
                    <span className="fc-menu-desc">Account, theme &amp; alerts</span>
                  </span>
                </button>
              </nav>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

export default Header;
