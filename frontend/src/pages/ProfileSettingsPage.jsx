import React, { useState, useEffect } from 'react';
import {
  PageContainer,
  Card,
  Input,
  Button,
  Badge,
} from '../components/ui';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

export function ProfileSettingsPage({ onNavigate }) {
  const { theme, toggleTheme } = useTheme();
  const { user, updateProfile } = useAuth();
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const [profile, setProfile] = useState({
    fullName: user?.fullName || '',
    email: user?.email || '',
    phone: user?.phone || '',
    organization: user?.organizationName || '',
    address: user?.address || '',
  });

  useEffect(() => {
    if (user) {
      setProfile({
        fullName: user.fullName || '',
        email: user.email || '',
        phone: user.phone || '',
        organization: user.organizationName || '',
        address: user.address || '',
      });
    }
  }, [user]);

  const [prefs, setPrefs] = useState({
    requestAlerts: true,
    deliveryAlerts: true,
    expiryAlerts: true,
    verificationAlerts: true,
  });

  if (!user) {
    return (
      <PageContainer
        eyebrow="Account Settings"
        title="Sign In Required"
        subtitle="Please sign in to view or update your registered account details."
      >
        <Card title="Authentication Required">
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            <Button onClick={() => onNavigate?.('login')}>Sign In</Button>
            <Button variant="secondary" onClick={() => onNavigate?.('signup')}>Register</Button>
          </div>
        </Card>
      </PageContainer>
    );
  }

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    try {
      const updates = {
        fullName: profile.fullName.trim(),
        phone: profile.phone.trim(),
        address: profile.address.trim() || undefined,
      };
      if (user.role === 'DONOR' || user.role === 'NGO') {
        updates.organizationName = profile.organization.trim();
      }
      await updateProfile(updates);
      setFeedback('Your profile details have been saved to the database.');
      setTimeout(() => setFeedback(''), 4000);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageContainer
      eyebrow="Account Settings"
      title="Profile &amp; Preferences"
      subtitle="Manage your contact details, organization address, and notification preferences."
    >
      {feedback && (
        <div style={{ backgroundColor: 'var(--color-mint)', border: '1px solid var(--color-mint-border)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-sm)', fontSize: '0.88rem', color: 'var(--color-forest)', fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
          <span>✓ {feedback}</span>
          <button type="button" onClick={() => setFeedback('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontWeight: 'bold' }}>×</button>
        </div>
      )}

      {errorMsg && (
        <div style={{ backgroundColor: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(239, 68, 68, 0.35)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-sm)', fontSize: '0.88rem', color: '#ef4444', fontWeight: 600, marginBottom: '1.5rem' }}>
          ⚠ {errorMsg}
        </div>
      )}

      <div className="grid-2">
        <Card
          title="Registered Account Details"
          badge={<Badge tone="mint">{user.role}</Badge>}
        >
          <form onSubmit={handleSave} className="form-stack">
            <Input
              id="profile-name"
              label="Full Name"
              value={profile.fullName}
              onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
            />

            {(user.role === 'DONOR' || user.role === 'NGO') && (
              <Input
                id="profile-org"
                label="Organization / Kitchen Name"
                value={profile.organization}
                onChange={(e) => setProfile({ ...profile, organization: e.target.value })}
              />
            )}

            <div className="form-grid-2">
              <Input
                id="profile-email"
                label="Email Address"
                value={profile.email}
                disabled
              />
              <Input
                id="profile-phone"
                label="Phone Number"
                value={profile.phone}
                onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              />
            </div>

            <Input
              id="profile-addr"
              label="Physical Address / Facility Location"
              value={profile.address}
              onChange={(e) => setProfile({ ...profile, address: e.target.value })}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </form>
        </Card>

        <div className="form-stack">
          <Card title="Interface Appearance">
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
              Switch between Light and Dark interface modes according to your preference.
            </p>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <strong>Active Theme</strong>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  Currently using {theme === 'light' ? 'Light Mode' : 'Dark Mode'}
                </div>
              </div>
              <Button variant="secondary" onClick={toggleTheme}>
                Switch to {theme === 'light' ? 'Dark' : 'Light'} Mode
              </Button>
            </div>
          </Card>

          <Card title="Notification Preferences">
            <div style={{ display: 'grid', gap: '0.75rem', fontSize: '0.88rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={prefs.requestAlerts}
                  onChange={(e) => setPrefs({ ...prefs, requestAlerts: e.target.checked })}
                />
                <span>Instant alerts when an NGO requests a food batch</span>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={prefs.deliveryAlerts}
                  onChange={(e) => setPrefs({ ...prefs, deliveryAlerts: e.target.checked })}
                />
                <span>Live dispatch and courier handover updates</span>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={prefs.expiryAlerts}
                  onChange={(e) => setPrefs({ ...prefs, expiryAlerts: e.target.checked })}
                />
                <span>Urgent countdown alerts when food approaches expiry deadline</span>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={prefs.verificationAlerts}
                  onChange={(e) => setPrefs({ ...prefs, verificationAlerts: e.target.checked })}
                />
                <span>Account verification status changes</span>
              </label>
            </div>
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}

export default ProfileSettingsPage;
