import React, { useState, useEffect } from 'react';
import { PageContainer, Badge, Button } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { getDonorLeaderboard } from '../data/store';

export function LandingPage({ onNavigate }) {
  const { user } = useAuth();
  const role = user?.role;
  const [topDonors, setTopDonors] = useState(() => getDonorLeaderboard('ALL').slice(0, 3));
  const [expandedFaq, setExpandedFaq] = useState(null);

  useEffect(() => {
    const sync = () => {
      setTopDonors(getDonorLeaderboard('ALL').slice(0, 3));
    };
    sync();
    window.addEventListener('fc-store-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('fc-store-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const toggleFaq = (index) => {
    setExpandedFaq(expandedFaq === index ? null : index);
  };

  return (
    <PageContainer showMockBanner={false}>
      {/* Hero Section */}
      <section className="hero-banner-accent hero-dot-grid" style={{ padding: '2.75rem 2rem' }}>
        <div style={{ maxWidth: '760px', margin: '0 auto', textAlign: 'center' }}>
          <h1 className="hero-title-lead" style={{ fontSize: 'clamp(2rem, 4.2vw, 2.9rem)', margin: '0 0 0.9rem' }}>
            Connecting surplus food with <span className="hero-title-highlight">those who need it</span>.
          </h1>

          <p className="hero-lead" style={{ fontSize: '1.05rem', maxWidth: '60ch', margin: '0 auto 1.5rem' }}>
            FoodCircle is a smart platform for coordinating surplus food donations, NGO requirements, volunteers, and live delivery tracking.
          </p>

          <div className="hero-cta-pills" style={{ justifyContent: 'center', marginTop: '0' }}>
            <Button
              size="lg"
              className="btn-pill"
              onClick={() => onNavigate('donor-dashboard')}
            >
              Donate Surplus
            </Button>
            <Button
              variant="secondary"
              size="lg"
              className="btn-pill"
              onClick={() => onNavigate('ngo-dashboard')}
            >
              Find Food
            </Button>
            <Button
              variant="ghost"
              size="lg"
              className="btn-pill"
              onClick={() => onNavigate('volunteer-dashboard')}
            >
              Live Map
            </Button>
            <Button
              variant="ghost"
              size="lg"
              className="btn-pill"
              onClick={() => onNavigate('leaderboard')}
            >
              Leaderboard
            </Button>
          </div>
        </div>
      </section>

      {/* 4 Clean Role Pathways */}
      <section style={{ marginBottom: '2.5rem' }}>
        <div style={{ marginBottom: '1.25rem' }}>
          <span className="page-eyebrow">Workflows</span>
          <h2 style={{ fontSize: '1.75rem' }}>Built for each role in the chain</h2>
        </div>

        <div className="grid-4">
          <div className="pathway-card">
            <div>
              <div className="pathway-icon-bubble">🍲</div>
              <h3 style={{ fontSize: '1.15rem', marginBottom: '0.35rem' }}>Donors</h3>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.45, marginBottom: '0.85rem' }}>
                Post surplus batches in seconds with pickup time, storage conditions, and volume.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onNavigate('donor-dashboard')}
            >
              Donor Hub →
            </Button>
          </div>

          <div className="pathway-card pathway-saffron">
            <div>
              <div className="pathway-icon-bubble bubble-saffron">🤝</div>
              <h3 style={{ fontSize: '1.15rem', marginBottom: '0.35rem' }}>NGOs</h3>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.45, marginBottom: '0.85rem' }}>
                Browse nearby donations matched transparently by distance, category, and capacity.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onNavigate('ngo-dashboard')}
            >
              NGO Portal →
            </Button>
          </div>

          <div className="pathway-card">
            <div>
              <div className="pathway-icon-bubble">🛵</div>
              <h3 style={{ fontSize: '1.15rem', marginBottom: '0.35rem' }}>Volunteers</h3>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.45, marginBottom: '0.85rem' }}>
                Accept delivery tasks, follow live routes, and confirm pickups and deliveries directly.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onNavigate('volunteer-dashboard')}
            >
              Task Board →
            </Button>
          </div>

          {role === 'ADMIN' && (
            <div className="pathway-card">
              <div>
                <div className="pathway-icon-bubble">🛡️</div>
                <h3 style={{ fontSize: '1.15rem', marginBottom: '0.35rem' }}>Admins</h3>
                <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.45, marginBottom: '0.85rem' }}>
                  Verify organization accounts, manage permissions, and review real-time audit logs.
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onNavigate('admin-dashboard')}
              >
                Admin Hub →
              </Button>
            </div>
          )}
        </div>
      </section>

      {/* Top Food Rescue Donors Leaderboard Preview */}
      <section style={{ marginBottom: '3rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
          <div>
            <span className="page-eyebrow">Community Leaders</span>
            <h2 style={{ fontSize: '1.75rem' }}>Top Surplus Food Donors</h2>
          </div>
          <Button variant="secondary" size="sm" onClick={() => onNavigate('leaderboard')}>
            View Full Leaderboard →
          </Button>
        </div>

        <div className="grid-3">
          {topDonors.map((donor) => (
            <div
              key={donor.donorName}
              className="ui-card fc-hover-lift"
              style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--color-saffron)' }}>
                  #{donor.rank} {donor.rank === 1 ? '🥇' : donor.rank === 2 ? '🥈' : '🥉'}
                </span>
                <Badge tone="mint">{donor.badge}</Badge>
              </div>
              <div>
                <h3 style={{ fontSize: '1.1rem', marginBottom: '0.15rem' }}>{donor.donorName}</h3>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  {donor.donorType} • {donor.city}
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-color)', paddingTop: '0.6rem', fontSize: '0.86rem' }}>
                <span><strong style={{ color: 'var(--color-forest)' }}>{donor.totalServings.toLocaleString()}</strong> servings</span>
                <span><strong>{donor.totalKg.toLocaleString()} kg</strong> rescued</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Clean, Minimal FAQ */}
      <section style={{ marginBottom: '2.5rem' }}>
        <div style={{ marginBottom: '1rem' }}>
          <span className="page-eyebrow">FAQ</span>
          <h2 style={{ fontSize: '1.65rem' }}>Common Questions</h2>
        </div>

        <div className="faq-accordion">
          {[
            {
              q: 'How does the transparent matching score work?',
              a: 'FoodCircle calculates an explainable score based on Distance (30%), Food Category (20%), Quantity (20%), Urgency (15%), and NGO Capacity (15%). Matches are never accepted automatically without confirmation.',
            },
            {
              q: 'How are food pickups and deliveries tracked?',
              a: 'Volunteers can optionally share their real-time device GPS location on the interactive map and update delivery stages from pickup to confirmed drop-off at the NGO.',
            },
            {
              q: 'How are organizations verified on the platform?',
              a: 'NGOs and donors submit their registration documents during onboarding. Platform administrators verify records before authorizing distribution privileges.',
            },
          ].map((item, idx) => {
            const isOpen = expandedFaq === idx;
            return (
              <div key={item.q} className="faq-row">
                <button
                  type="button"
                  className="faq-trigger"
                  onClick={() => toggleFaq(idx)}
                  aria-expanded={isOpen}
                >
                  <span>{item.q}</span>
                  <span style={{ fontSize: '1.1rem', color: 'var(--color-forest)', fontWeight: 700 }}>
                    {isOpen ? '−' : '+'}
                  </span>
                </button>
                {isOpen && <div className="faq-content">{item.a}</div>}
              </div>
            );
          })}
        </div>
      </section>
    </PageContainer>
  );
}

export default LandingPage;
