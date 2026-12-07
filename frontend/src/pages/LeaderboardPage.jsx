import React, { useState, useEffect, useMemo } from 'react';
import { PageContainer, Card, Badge, Button, Input } from '../components/ui';
import { getDonorLeaderboard } from '../data/store';

const PODIUM_STYLES = {
  1: {
    medal: '🥇',
    label: '1st Place',
    border: '2px solid #f59e0b',
    accentBg: 'linear-gradient(135deg, rgba(245, 158, 11, 0.14), rgba(6, 87, 26, 0.06))',
    badgeTone: 'terracotta',
  },
  2: {
    medal: '🥈',
    label: '2nd Place',
    border: '1.5px solid #94a3b8',
    accentBg: 'linear-gradient(135deg, rgba(148, 163, 184, 0.14), rgba(6, 87, 26, 0.04))',
    badgeTone: 'mint',
  },
  3: {
    medal: '🥉',
    label: '3rd Place',
    border: '1.5px solid #d97706',
    accentBg: 'linear-gradient(135deg, rgba(217, 119, 6, 0.12), rgba(6, 87, 26, 0.04))',
    badgeTone: 'sage',
  },
};

export function LeaderboardPage({ onNavigate }) {
  const [category, setCategory] = useState('ALL');
  const [search, setSearch] = useState('');
  const [leaders, setLeaders] = useState(() => getDonorLeaderboard('ALL'));

  useEffect(() => {
    const sync = () => setLeaders(getDonorLeaderboard(category));
    sync();
    window.addEventListener('fc-store-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('fc-store-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, [category]);

  const filteredLeaders = useMemo(() => {
    if (!search.trim()) return leaders;
    const q = search.toLowerCase();
    return leaders.filter(
      (item) =>
        item.donorName.toLowerCase().includes(q) ||
        item.donorType.toLowerCase().includes(q) ||
        item.city.toLowerCase().includes(q)
    );
  }, [leaders, search]);

  const topThree = leaders.slice(0, 3);
  const totalMealsAcrossLeaders = leaders.reduce((acc, l) => acc + l.totalServings, 0);
  const totalKgAcrossLeaders = leaders.reduce((acc, l) => acc + l.totalKg, 0);

  return (
    <PageContainer
      eyebrow="Community Impact Rankings"
      title="Donor Leaderboard"
      subtitle="Recognizing commercial kitchens, grocers, and bakeries leading surplus food rescue."
      actions={
        <Button onClick={() => onNavigate('donor-dashboard')}>
          + Donate Surplus &amp; Climb Ranks
        </Button>
      }
    >
      {/* Summary Strip */}
      <div className="impact-kpi-bar" style={{ marginBottom: '2rem' }}>
        <div className="impact-kpi-card fc-animate-in">
          <div className="impact-kpi-num">{leaders.length}</div>
          <div className="impact-kpi-sub">Active Donors</div>
          <div className="impact-kpi-detail">Verified partner kitchens</div>
        </div>
        <div className="impact-kpi-card fc-animate-in">
          <div className="impact-kpi-num">{totalMealsAcrossLeaders.toLocaleString()}</div>
          <div className="impact-kpi-sub">Total Servings</div>
          <div className="impact-kpi-detail">Cumulative meals rescued</div>
        </div>
        <div className="impact-kpi-card fc-animate-in">
          <div className="impact-kpi-num">{totalKgAcrossLeaders.toLocaleString()} kg</div>
          <div className="impact-kpi-sub">Surplus Weight</div>
          <div className="impact-kpi-detail">Diverted from landfill</div>
        </div>
        <div className="impact-kpi-card fc-animate-in">
          <div className="impact-kpi-num">{topThree[0]?.donorName.split(' ')[0] || '—'}</div>
          <div className="impact-kpi-sub">Current #1 Leader</div>
          <div className="impact-kpi-detail">
            {topThree[0] ? `${topThree[0].totalServings.toLocaleString()} servings` : 'No entries'}
          </div>
        </div>
      </div>

      {/* Top 3 Podium */}
      {topThree.length > 0 && (
        <section style={{ marginBottom: '2.25rem' }}>
          <div className="grid-3">
            {topThree.map((donor) => {
              const styleCfg = PODIUM_STYLES[donor.rank] || PODIUM_STYLES[3];
              return (
                <div
                  key={donor.donorName}
                  className="ui-card fc-animate-in fc-hover-lift"
                  style={{
                    border: styleCfg.border,
                    background: styleCfg.accentBg,
                    padding: '1.35rem',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '0.85rem',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
                      <span style={{ fontSize: '1.65rem' }}>{styleCfg.medal}</span>
                      <Badge tone={styleCfg.badgeTone}>{styleCfg.label}</Badge>
                    </div>

                    <h3 style={{ fontSize: '1.18rem', marginBottom: '0.2rem' }}>{donor.donorName}</h3>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                      {donor.donorType} • {donor.city}
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, 1fr)',
                      gap: '0.5rem',
                      backgroundColor: 'var(--bg-surface)',
                      padding: '0.75rem',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-color)',
                      textAlign: 'center',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--color-forest)' }}>
                        {donor.totalServings.toLocaleString()}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Servings</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 700 }}>
                        {donor.totalKg.toLocaleString()} kg
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Weight</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 700 }}>
                        {donor.totalBatches}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Batches</div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.78rem' }}>
                    <Badge tone="mint">{donor.badge}</Badge>
                    {donor.verified && (
                      <span style={{ color: 'var(--color-forest)', fontWeight: 600 }}>✓ Verified Partner</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Filter & Full Rankings Table */}
      <Card
        title="Full Contributor Standings"
        subtitle="Ranked automatically by verified surplus servings donated. New batches update standings immediately."
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            flexWrap: 'wrap',
            gap: '1rem',
            marginBottom: '1.25rem',
          }}
        >
          <div className="geo-pills">
            {['ALL', 'Cooked Meals', 'Bakery & Bread', 'Fresh Produce', 'Dairy & Beverages'].map((cat) => (
              <button
                key={cat}
                type="button"
                className={`geo-filter-pill ${category === cat ? 'is-active' : ''}`}
                onClick={() => setCategory(cat)}
              >
                {cat === 'ALL' ? 'All Categories' : cat}
              </button>
            ))}
          </div>

          <div style={{ minWidth: '240px' }}>
            <Input
              id="leaderboard-search"
              label="Find Donor"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search organization or city..."
            />
          </div>
        </div>

        <div className="table-wrap">
          <table className="editorial-table">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Donor Organization</th>
                <th>Category</th>
                <th>Batches</th>
                <th>Weight Rescued</th>
                <th>Total Servings</th>
                <th>Recognition</th>
              </tr>
            </thead>
            <tbody>
              {filteredLeaders.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: '1.5rem' }}>
                    No donors match this filter.
                  </td>
                </tr>
              ) : (
                filteredLeaders.map((donor) => (
                  <tr key={donor.donorName}>
                    <td>
                      <strong
                        style={{
                          fontSize: '1rem',
                          color: donor.rank <= 3 ? 'var(--color-saffron)' : 'var(--text-primary)',
                        }}
                      >
                        #{donor.rank}
                      </strong>
                    </td>
                    <td>
                      <strong>{donor.donorName}</strong>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {donor.donorType} • {donor.city}
                      </div>
                    </td>
                    <td style={{ fontSize: '0.84rem' }}>{donor.primaryCategory}</td>
                    <td>{donor.totalBatches}</td>
                    <td>{donor.totalKg.toLocaleString()} kg</td>
                    <td>
                      <strong style={{ color: 'var(--color-forest)', fontSize: '0.96rem' }}>
                        {donor.totalServings.toLocaleString()}
                      </strong>
                    </td>
                    <td>
                      <Badge tone={donor.rank === 1 ? 'terracotta' : donor.rank <= 3 ? 'forest' : 'mint'}>
                        {donor.badge}
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </PageContainer>
  );
}

export default LeaderboardPage;
