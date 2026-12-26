import React, { useState, useEffect, useCallback } from 'react';
import DashboardLayout from '../layouts/DashboardLayout';
import { Card, Badge, Button, Input, Modal } from '../components/ui';
import * as adminService from '../services/adminService';
import { syncFromDatabase } from '../data/store';

function getProfileInfo(user) {
  if (user.role === 'NGO' && user.ngoProfile) {
    return {
      profileId: user.ngoProfile.id,
      displayName: user.ngoProfile.organizationName || user.fullName,
      subtitle: `${user.ngoProfile.serviceArea || 'N/A'} • ${user.ngoProfile.registrationNumber || 'No Reg#'}`,
      verificationStatus: user.ngoProfile.verificationStatus || 'PENDING',
    };
  }
  if (user.role === 'DONOR' && user.donorProfile) {
    return {
      profileId: user.donorProfile.id,
      displayName: user.donorProfile.organizationName || user.fullName,
      subtitle: `${user.donorProfile.businessType || 'Donor'} • ${user.donorProfile.address || ''}`,
      verificationStatus: user.donorProfile.verificationStatus || 'PENDING',
    };
  }
  if (user.role === 'VOLUNTEER' && user.volunteerProfile) {
    return {
      profileId: user.volunteerProfile.id,
      displayName: user.fullName,
      subtitle: `${user.volunteerProfile.serviceArea || 'Courier'} • ${user.volunteerProfile.vehicleType || 'No vehicle listed'}`,
      verificationStatus: user.volunteerProfile.verificationStatus || 'PENDING',
    };
  }
  return {
    profileId: null,
    displayName: user.fullName,
    subtitle: user.email,
    verificationStatus: user.role === 'ADMIN' ? 'APPROVED' : 'PENDING',
  };
}

export function AdminDashboardPage() {
  const [section, setSection] = useState('users');
  const [users, setUsers] = useState([]);
  const [donations, setDonations] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [stats, setStats] = useState(null);
  const [roleFilter, setRoleFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Confirm modal state for Block Forever / Delete
  const [actionModal, setActionModal] = useState(null); // { type: 'block' | 'delete', user }
  const [blockReason, setBlockReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const showSuccess = (msg) => {
    setErrorMsg('');
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 4500);
  };

  const showError = (msg) => {
    setFeedback('');
    setErrorMsg(msg);
    setTimeout(() => setErrorMsg(''), 5000);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [statsRes, usersRes, donRes, logRes] = await Promise.all([
        adminService.getDashboardStats(),
        adminService.getUsers({ page: 1, limit: 100, role: roleFilter, search }),
        adminService.getDonations({ page: 1, limit: 50 }),
        adminService.getAuditLogs({ page: 1, limit: 30 }),
      ]);
      setStats(statsRes.stats || null);
      setUsers(usersRes.users || []);
      setDonations(donRes.donations || []);
      setAuditLogs(logRes.logs || []);
    } catch (err) {
      showError(err.message || 'Failed to load admin data from database.');
    } finally {
      setLoading(false);
    }
  }, [roleFilter, search]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleVerifyDecision = async (targetUser, status) => {
    const info = getProfileInfo(targetUser);
    if (!info.profileId) {
      showError('Profile record not found for this user.');
      return;
    }

    try {
      const notes = status === 'APPROVED' ? 'Approved by administrator' : 'Rejected by administrator';
      if (targetUser.role === 'NGO') {
        await adminService.verifyNgo(info.profileId, { status, notes });
      } else if (targetUser.role === 'DONOR') {
        await adminService.verifyDonor(info.profileId, { status, notes });
      } else if (targetUser.role === 'VOLUNTEER') {
        await adminService.verifyVolunteer(info.profileId, { status, notes });
      }
      showSuccess(`${targetUser.role} "${info.displayName}" marked as ${status}.`);
      await loadAll();
      syncFromDatabase();
    } catch (err) {
      showError(err.message || 'Failed to update verification status.');
    }
  };

  const handleConfirmAction = async () => {
    if (!actionModal) return;
    setSubmitting(true);
    try {
      if (actionModal.type === 'block') {
        await adminService.blockUserForever(
          actionModal.user.id,
          blockReason.trim() || 'Permanently blocked by administrator'
        );
        showSuccess(`"${actionModal.user.fullName}" (${actionModal.user.email}) has been permanently blocked.`);
      } else if (actionModal.type === 'delete') {
        await adminService.deleteUser(actionModal.user.id);
        showSuccess(`"${actionModal.user.fullName}" (${actionModal.user.email}) has been permanently deleted.`);
      }
      setActionModal(null);
      setBlockReason('');
      await loadAll();
      syncFromDatabase();
    } catch (err) {
      showError(err.message || 'Action failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const pendingAccounts = users.filter((u) => {
    if (u.role === 'ADMIN' || u.isBlockedForever) return false;
    return getProfileInfo(u).verificationStatus === 'PENDING';
  });

  const manageableUsers = users.filter((u) => u.role !== 'ADMIN');

  const sidebarItems = [
    { id: 'users', label: 'Manage Accounts', count: manageableUsers.length },
    { id: 'verifications', label: 'Verification Queue', count: stats?.pendingVerifications ?? pendingAccounts.length },
    { id: 'donations', label: 'Network Donations', count: donations.length },
    { id: 'audit', label: 'Audit Trail', count: auditLogs.length },
  ];

  const metrics = [
    { label: 'Total Accounts', value: String(stats?.totalUsers ?? users.length), note: `${stats?.totalDonors ?? 0}D • ${stats?.totalNgos ?? 0}N • ${stats?.totalVolunteers ?? 0}V` },
    { label: 'Pending Verifications', value: String(stats?.pendingVerifications ?? pendingAccounts.length), note: 'NGOs, Donors, Volunteers' },
    { label: 'Blocked Forever', value: String(stats?.blockedUsers ?? 0), note: 'Permanent bans' },
    { label: 'Active Deliveries', value: String(stats?.activeDeliveries ?? 0), note: 'Live GPS tracking' },
  ];

  return (
    <DashboardLayout
      roleLabel="Admin"
      title="Admin Panel &amp; Account Control"
      subtitle="Verify NGOs, Donors, and Volunteers, permanently block violators, or delete accounts directly from the database."
      sidebarItems={sidebarItems}
      activeSection={section}
      onSectionChange={setSection}
      metrics={metrics}
      actions={
        <Button variant="secondary" size="sm" onClick={loadAll} disabled={loading}>
          {loading ? 'Refreshing...' : '↻ Refresh DB'}
        </Button>
      }
    >
      {feedback && (
        <div style={{ backgroundColor: 'var(--color-mint)', border: '1px solid var(--color-mint-border)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-sm)', fontSize: '0.88rem', color: 'var(--color-forest)', fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <span>✓ {feedback}</span>
          <button type="button" onClick={() => setFeedback('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontWeight: 'bold' }}>×</button>
        </div>
      )}

      {errorMsg && (
        <div style={{ backgroundColor: 'rgba(239, 68, 68, 0.14)', border: '1px solid rgba(239, 68, 68, 0.35)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-sm)', fontSize: '0.88rem', color: '#ef4444', fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <span>⚠ {errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontWeight: 'bold' }}>×</button>
        </div>
      )}

      {section === 'users' && (
        <Card
          title="All Registered Accounts (NGOs, Donors, Volunteers)"
          subtitle="Verify accounts, reject applications, block users forever, or delete them permanently."
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
            <div className="geo-pills">
              {[
                { val: '', label: 'All Roles' },
                { val: 'NGO', label: 'NGOs' },
                { val: 'DONOR', label: 'Donors' },
                { val: 'VOLUNTEER', label: 'Volunteers' },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  className={`geo-filter-pill ${roleFilter === opt.val ? 'is-active' : ''}`}
                  onClick={() => setRoleFilter(opt.val)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div style={{ minWidth: '240px' }}>
              <Input
                id="admin-user-search"
                label="Search User"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name or email..."
              />
            </div>
          </div>

          <div className="table-wrap">
            <table className="editorial-table">
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Role</th>
                  <th>Verification</th>
                  <th>Status</th>
                  <th>Admin Actions</th>
                </tr>
              </thead>
              <tbody>
                {manageableUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: '1.25rem' }}>
                      {loading ? 'Loading accounts from database...' : 'No matching accounts found.'}
                    </td>
                  </tr>
                ) : (
                  manageableUsers.map((u) => {
                    const info = getProfileInfo(u);
                    return (
                      <tr key={u.id}>
                        <td>
                          <strong>{info.displayName}</strong>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                            {u.email} • {u.phone || 'No phone'}
                          </div>
                        </td>
                        <td>
                          <Badge tone="neutral">{u.role}</Badge>
                        </td>
                        <td>
                          <Badge
                            tone={
                              info.verificationStatus === 'APPROVED'
                                ? 'forest'
                                : info.verificationStatus === 'REJECTED'
                                ? 'terracotta'
                                : 'mint'
                            }
                          >
                            {info.verificationStatus}
                          </Badge>
                        </td>
                        <td>
                          {u.isBlockedForever ? (
                            <Badge tone="terracotta">Blocked Forever</Badge>
                          ) : u.isActive ? (
                            <Badge tone="mint">Active</Badge>
                          ) : (
                            <Badge tone="neutral">Suspended</Badge>
                          )}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                            {!u.isBlockedForever && info.verificationStatus !== 'APPROVED' && (
                              <Button
                                size="sm"
                                onClick={() => handleVerifyDecision(u, 'APPROVED')}
                              >
                                Verify
                              </Button>
                            )}
                            {!u.isBlockedForever && info.verificationStatus !== 'REJECTED' && (
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => handleVerifyDecision(u, 'REJECTED')}
                              >
                                Reject
                              </Button>
                            )}
                            {!u.isBlockedForever && (
                              <Button
                                variant="secondary"
                                size="sm"
                                style={{ color: '#c2410c', borderColor: 'rgba(234, 88, 12, 0.4)' }}
                                onClick={() => setActionModal({ type: 'block', user: u })}
                              >
                                Block Forever
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              style={{ color: '#dc2626' }}
                              onClick={() => setActionModal({ type: 'delete', user: u })}
                            >
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {section === 'verifications' && (
        <Card
          title="Pending Verification Queue"
          subtitle="Approve or reject newly registered NGOs, Donors, and Volunteers."
        >
          {pendingAccounts.length === 0 ? (
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              No pending verification requests. All accounts have been reviewed.
            </p>
          ) : (
            <div className="form-stack">
              {pendingAccounts.map((u) => {
                const info = getProfileInfo(u);
                return (
                  <div
                    key={u.id}
                    className="info-strip"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '0.75rem',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <strong>{info.displayName}</strong>
                        <Badge tone="forest">{u.role}</Badge>
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                        {u.email} • {info.subtitle}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <Button size="sm" onClick={() => handleVerifyDecision(u, 'APPROVED')}>
                        Approve &amp; Verify
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => handleVerifyDecision(u, 'REJECTED')}>
                        Reject
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        style={{ color: '#dc2626' }}
                        onClick={() => setActionModal({ type: 'delete', user: u })}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {section === 'donations' && (
        <Card title="Network Food Batches" subtitle="Live surplus donations stored in SQLite database.">
          <div className="table-wrap">
            <table className="editorial-table">
              <thead>
                <tr>
                  <th>Batch / Donor</th>
                  <th>Category</th>
                  <th>Quantity</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {donations.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <strong>{d.title}</strong>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {d.donor?.organizationName || 'Donor'}
                      </div>
                    </td>
                    <td>{d.foodCategory}</td>
                    <td><strong>{d.quantity} {d.unit}</strong></td>
                    <td><Badge tone="mint">{d.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {section === 'audit' && (
        <Card title="Immutable Audit Trail" subtitle="Every verification, permanent block, and deletion logged in SQLite.">
          <div className="table-wrap">
            <table className="editorial-table">
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Target</th>
                  <th>Details</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td>
                      <Badge
                        tone={
                          log.action.includes('BLOCKED') || log.action.includes('DELETED') || log.action.includes('REJECTED')
                            ? 'terracotta'
                            : 'forest'
                        }
                      >
                        {log.action}
                      </Badge>
                    </td>
                    <td>{log.targetType}</td>
                    <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                      {log.details ? JSON.stringify(log.details) : log.targetId}
                    </td>
                    <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Confirmation Modal for Permanent Block or Delete */}
      <Modal
        isOpen={Boolean(actionModal)}
        onClose={() => {
          setActionModal(null);
          setBlockReason('');
        }}
        title={
          actionModal?.type === 'block'
            ? 'Permanently Block Account?'
            : 'Permanently Delete Account?'
        }
        footer={
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <Button
              variant="secondary"
              onClick={() => {
                setActionModal(null);
                setBlockReason('');
              }}
            >
              Cancel
            </Button>
            <Button
              disabled={submitting}
              style={{ backgroundColor: actionModal?.type === 'delete' ? '#dc2626' : '#c2410c', color: '#ffffff' }}
              onClick={handleConfirmAction}
            >
              {submitting
                ? 'Processing...'
                : actionModal?.type === 'block'
                ? 'Confirm Block Forever'
                : 'Confirm Permanent Delete'}
            </Button>
          </div>
        }
      >
        {actionModal && (
          <div className="form-stack">
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              {actionModal.type === 'block' ? (
                <>
                  You are about to <strong>permanently block</strong> <strong>{actionModal.user.fullName}</strong> ({actionModal.user.email}, {actionModal.user.role}).
                  They will never be able to sign in again or re-register with this email.
                </>
              ) : (
                <>
                  You are about to <strong>permanently delete</strong> <strong>{actionModal.user.fullName}</strong> ({actionModal.user.email}, {actionModal.user.role}) and all associated profile records from the database. This cannot be undone.
                </>
              )}
            </p>

            {actionModal.type === 'block' && (
              <Input
                id="block-reason-input"
                label="Reason for Permanent Block"
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="e.g. Repeated policy violations or fraudulent listing"
              />
            )}
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}

export default AdminDashboardPage;
