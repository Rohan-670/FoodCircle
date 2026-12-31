import React, { useState, useEffect } from 'react';
import DashboardLayout from '../layouts/DashboardLayout';
import { Card, Badge, Button } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { MOCK_METRO_HUBS } from '../data/mockData';
import {
  getDynamicNgoRecommendations,
  addStoredRequest,
  getStoredRequests,
  getStoredDeliveries,
  getStoredDonations,
  updateStoredDonationStatus,
} from '../data/store';

export function NgoDashboardPage({ onNavigate }) {
  const { user } = useAuth();
  const ngoOrg = user?.role === 'NGO' && user?.organizationName ? user.organizationName : 'Asha Kiran Food Relief Hub';
  const [section, setSection] = useState('recommended');
  const [recommendations, setRecommendations] = useState([]);
  const [donations, setDonations] = useState([]);
  const [myRequests, setMyRequests] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [selectedHub, setSelectedHub] = useState('blr-central');
  const [selectedRadius, setSelectedRadius] = useState('5 km');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    const sync = () => {
      setRecommendations(getDynamicNgoRecommendations());
      setDonations(getStoredDonations());
      setMyRequests(getStoredRequests());
      setDeliveries(getStoredDeliveries());
    };
    sync();
    window.addEventListener('fc-store-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('fc-store-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const handleRequestBatch = (rec) => {
    const newReq = {
      id: `req-${Date.now()}`,
      donationId: rec.donation.id,
      batch: rec.donation.title,
      ngoName: ngoOrg,
      servings: rec.donation.quantity,
      sla: `~${rec.donation.slaMinutes || 30} mins`,
      status: 'PENDING',
    };

    const updatedRequests = addStoredRequest(newReq);
    setMyRequests(updatedRequests);
    updateStoredDonationStatus(rec.donation.id, 'REQUESTED');
    setRecommendations(getDynamicNgoRecommendations());

    setFeedback(`Allocation request submitted for "${rec.donation.title}". Waiting for kitchen confirmation.`);
    setTimeout(() => setFeedback(''), 4500);
  };

  const filteredSurplus = donations.filter((d) => {
    if (selectedCategory !== 'ALL' && d.category !== selectedCategory) return false;
    if (selectedRadius === '5 km' && (d.distanceKm || 0) > 5) return false;
    if (selectedRadius === '10 km' && (d.distanceKm || 0) > 10) return false;
    return true;
  });

  const inboundDeliveries = deliveries.filter((d) => d.status !== 'DELIVERY_CONFIRMED');

  const sidebarItems = [
    { id: 'recommended', label: 'Matched Batches', count: recommendations.length },
    { id: 'available', label: 'Available Batches', count: filteredSurplus.length },
    { id: 'accepted', label: 'My Requests', count: myRequests.length },
    { id: 'deliveries', label: 'Incoming Deliveries', count: inboundDeliveries.length },
  ];

  const metrics = [
    { label: 'NGO Status', value: 'Verified', note: 'Central Ward Facility' },
    { label: 'Storage Buffer', value: '1,400 kg', note: 'Available capacity' },
    { label: 'Matched Batches', value: String(recommendations.length), note: 'Score ≥ 75/100' },
    { label: 'Daily Target', value: '650 meals', note: 'Shelter community' },
  ];

  return (
    <DashboardLayout
      roleLabel="NGO"
      title={ngoOrg}
      subtitle="Review algorithmic donation recommendations and manage active allocations."
      sidebarItems={sidebarItems}
      activeSection={section}
      onSectionChange={setSection}
      metrics={metrics}
      actions={
        <Button variant="secondary" onClick={() => onNavigate('listings')}>
          Surplus Catalog
        </Button>
      }
    >
      {feedback && (
        <div style={{ backgroundColor: 'var(--color-mint)', border: '1px solid var(--color-mint-border)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-sm)', fontSize: '0.88rem', color: 'var(--color-forest)', fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>✓ {feedback}</span>
          <button type="button" onClick={() => setFeedback('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontWeight: 'bold' }}>×</button>
        </div>
      )}

      {section === 'recommended' && (
        <div className="form-stack">
          {recommendations.map((rec) => {
            const hasRequested = myRequests.some((r) => r.batch === rec.donation.title);
            return (
              <Card
                key={rec.id}
                title={rec.donation.title}
                subtitle={`${rec.donation.donorName} • ${rec.distanceKm} km away`}
                badge={<Badge tone="forest">Match: {rec.score}/100</Badge>}
                footer={
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                      Weights: Distance 30% • Category 20% • Qty 20% • Urgency 15% • Capacity 15%
                    </span>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => onNavigate('details', rec.donation.id)}
                      >
                        Inspect Details
                      </Button>
                      <Button
                        size="sm"
                        disabled={hasRequested}
                        onClick={() => handleRequestBatch(rec)}
                      >
                        {hasRequested ? '✓ Request Submitted' : 'Request Allocation'}
                      </Button>
                    </div>
                  </div>
                }
              >
                <div style={{ display: 'grid', gap: '0.65rem' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '0.5rem', backgroundColor: 'var(--bg-muted)', padding: '0.5rem 0.75rem', borderRadius: 'var(--radius-sm)', fontSize: '0.78rem' }}>
                    <div>Distance: <strong>{rec.breakdown.distance}%</strong></div>
                    <div>Category: <strong>{rec.breakdown.category}%</strong></div>
                    <div>Quantity: <strong>{rec.breakdown.quantity}%</strong></div>
                    <div>Urgency: <strong>{rec.breakdown.urgency}%</strong></div>
                    <div>Capacity: <strong>{rec.breakdown.capacity}%</strong></div>
                  </div>

                  <ul style={{ paddingLeft: '1.2rem', fontSize: '0.86rem', color: 'var(--text-secondary)', display: 'grid', gap: '0.25rem' }}>
                    {rec.reasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {section === 'available' && (
        <section className="geo-locator-shell" style={{ margin: 0 }}>
          <div className="geo-locator-header">
            <div>
              <h2 style={{ fontSize: '1.35rem', color: '#ffffff', margin: 0 }}>
                Live Surplus Locator
              </h2>
              <p style={{ fontSize: '0.84rem', opacity: 0.9, marginTop: '0.2rem' }}>
                Nearby surplus batches available for immediate pickup.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center' }}>
              <select
                value={selectedHub}
                onChange={(e) => setSelectedHub(e.target.value)}
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.15)',
                  color: '#ffffff',
                  border: '1px solid rgba(255, 255, 255, 0.3)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '0.45rem 0.75rem',
                  fontSize: '0.84rem',
                  cursor: 'pointer',
                }}
              >
                {MOCK_METRO_HUBS.map((hub) => (
                  <option key={hub.id} value={hub.id} style={{ color: '#0f172a' }}>
                    {hub.name}
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                style={{ backgroundColor: 'var(--color-saffron)', color: '#ffffff', border: 'none' }}
                onClick={() => setSelectedRadius('5 km')}
              >
                Near Me
              </Button>
            </div>
          </div>

          <div className="geo-controls-strip">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                Radius:
              </span>
              <div className="geo-pills">
                {['5 km', '10 km', '25 km'].map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`geo-filter-pill ${selectedRadius === r ? 'is-active' : ''}`}
                    onClick={() => setSelectedRadius(r)}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                Category:
              </span>
              <div className="geo-pills">
                {['ALL', 'Cooked Meals', 'Bakery & Bread', 'Fresh Produce', 'Dairy & Beverages'].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`geo-filter-pill ${selectedCategory === cat ? 'is-active' : ''}`}
                    onClick={() => setSelectedCategory(cat)}
                  >
                    {cat === 'ALL' ? 'All' : cat}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.65rem' }}>
              Available Batches ({filteredSurplus.length})
            </div>

            {filteredSurplus.length === 0 ? (
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                No surplus batches match these filters.
              </p>
            ) : (
              filteredSurplus.map((item) => (
                <div key={item.id} className="geo-item-card">
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.15rem' }}>
                      <strong>{item.title}</strong>
                      <Badge tone={item.urgency === 'CRITICAL' ? 'terracotta' : 'mint'}>
                        {item.urgency}
                      </Badge>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      {item.pickupAddress} • {item.donorName}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>Quantity</div>
                    <div style={{ fontSize: '0.86rem', fontWeight: 600 }}>
                      {item.quantity} {item.unit}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>Distance</div>
                    <div style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--color-forest)' }}>
                      {item.distanceKm} km
                    </div>
                  </div>

                  <div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => onNavigate('details', item.id)}
                    >
                      View Details →
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {section === 'accepted' && (
        <Card title="My Allocation Requests" subtitle="Track your requested and accepted food batches.">
          {myRequests.length === 0 ? (
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>No active requests.</p>
          ) : (
            <div className="table-wrap">
              <table className="editorial-table">
                <thead>
                  <tr>
                    <th>Batch</th>
                    <th>Servings</th>
                    <th>Estimated Arrival</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {myRequests.map((r) => (
                    <tr key={r.id}>
                      <td><strong>{r.batch}</strong></td>
                      <td>{r.servings}</td>
                      <td>{r.sla}</td>
                      <td>
                        <Badge tone={r.status === 'ACCEPTED' ? 'forest' : 'mint'}>
                          {r.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {section === 'deliveries' && (
        <div className="form-stack">
          {inboundDeliveries.length === 0 ? (
            <Card title="Incoming Deliveries">
              <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                No active inbound deliveries right now.
              </p>
            </Card>
          ) : (
            inboundDeliveries.map((del) => (
              <Card
                key={del.id}
                title={del.title}
                subtitle={`From ${del.donorName} • ${del.distanceKm} km`}
                badge={<Badge tone="terracotta">{del.status}</Badge>}
              >
                <div style={{ fontSize: '0.88rem', display: 'grid', gap: '0.65rem' }}>
                  <p style={{ color: 'var(--text-secondary)' }}>
                    Pickup from <strong>{del.pickupAddress}</strong> → Drop-off at <strong>{del.deliveryAddress}</strong>
                  </p>
                  <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onNavigate('volunteer-dashboard')}
                    >
                      Track on Live Map →
                    </Button>
                    <span style={{ fontSize: '0.82rem', color: 'var(--color-forest)', fontWeight: 600 }}>
                      ● ETA: ~{del.etaMinutes} minutes
                    </span>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      )}
    </DashboardLayout>
  );
}

export default NgoDashboardPage;
