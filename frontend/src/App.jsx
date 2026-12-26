import React, { useState, useEffect } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { syncFromDatabase } from './data/store';
import MainLayout from './layouts/MainLayout';
import { PageContainer, Card, Button } from './components/ui';
import LandingPage from './pages/LandingPage';
import SignupPage from './pages/SignupPage';
import LoginPage from './pages/LoginPage';
import DonorDashboardPage from './pages/DonorDashboardPage';
import NgoDashboardPage from './pages/NgoDashboardPage';
import VolunteerDashboardPage from './pages/VolunteerDashboardPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import DonationListingPage from './pages/DonationListingPage';
import DonationDetailsPage from './pages/DonationDetailsPage';
import ProfileSettingsPage from './pages/ProfileSettingsPage';
import LeaderboardPage from './pages/LeaderboardPage';
import './styles/App.css';

function AccessRestricted({ requiredRole, onNavigate, isAuthenticated }) {
  return (
    <PageContainer
      eyebrow="Access Control"
      title="Access Restricted"
      subtitle={
        isAuthenticated
          ? `This section is only available to ${requiredRole} accounts.`
          : `Please sign in with a ${requiredRole} account to access this section.`
      }
    >
      <Card title="Permission Required">
        <p style={{ fontSize: '0.92rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
          FoodCircle restricts administrative and role-specific panels based on your authenticated account role.
        </p>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          {!isAuthenticated && (
            <Button onClick={() => onNavigate('login')}>Sign In</Button>
          )}
          <Button variant="secondary" onClick={() => onNavigate('landing')}>
            ← Return Home
          </Button>
        </div>
      </Card>
    </PageContainer>
  );
}

function AppContent() {
  const { user } = useAuth();
  const [currentPage, setCurrentPage] = useState('landing');
  const [selectedDonationId, setSelectedDonationId] = useState('fc-batch-101');

  useEffect(() => {
    syncFromDatabase();
  }, []);

  const handleNavigate = (page, donationId = null) => {
    if (donationId) {
      setSelectedDonationId(donationId);
    }
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const role = user?.role;
  const isAuthenticated = Boolean(user);

  const renderPage = () => {
    switch (currentPage) {
      case 'signup':
        return <SignupPage onNavigate={handleNavigate} />;
      case 'login':
        return <LoginPage onNavigate={handleNavigate} />;
      case 'donor-dashboard':
        if (role !== 'DONOR' && role !== 'ADMIN') {
          return (
            <AccessRestricted
              requiredRole="DONOR"
              isAuthenticated={isAuthenticated}
              onNavigate={handleNavigate}
            />
          );
        }
        return <DonorDashboardPage onNavigate={handleNavigate} />;
      case 'ngo-dashboard':
        if (role !== 'NGO' && role !== 'ADMIN') {
          return (
            <AccessRestricted
              requiredRole="NGO"
              isAuthenticated={isAuthenticated}
              onNavigate={handleNavigate}
            />
          );
        }
        return <NgoDashboardPage onNavigate={handleNavigate} />;
      case 'volunteer-dashboard':
        if (role !== 'VOLUNTEER' && role !== 'ADMIN') {
          return (
            <AccessRestricted
              requiredRole="VOLUNTEER"
              isAuthenticated={isAuthenticated}
              onNavigate={handleNavigate}
            />
          );
        }
        return <VolunteerDashboardPage onNavigate={handleNavigate} />;
      case 'leaderboard':
        return <LeaderboardPage onNavigate={handleNavigate} />;
      case 'admin-dashboard':
        if (role !== 'ADMIN') {
          return (
            <AccessRestricted
              requiredRole="ADMIN"
              isAuthenticated={isAuthenticated}
              onNavigate={handleNavigate}
            />
          );
        }
        return <AdminDashboardPage onNavigate={handleNavigate} />;
      case 'listings':
        return <DonationListingPage onNavigate={handleNavigate} />;
      case 'details':
        return (
          <DonationDetailsPage
            donationId={selectedDonationId}
            onNavigate={handleNavigate}
          />
        );
      case 'settings':
        return <ProfileSettingsPage onNavigate={handleNavigate} />;
      case 'landing':
      default:
        return <LandingPage onNavigate={handleNavigate} />;
    }
  };

  return (
    <MainLayout currentPage={currentPage} onNavigate={handleNavigate}>
      {renderPage()}
    </MainLayout>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
