import React, { useState, useEffect, useMemo } from 'react';
import DashboardLayout from '../layouts/DashboardLayout';
import { Card, Badge, Button } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { getStoredDeliveries, updateStoredDelivery, syncFromDatabase } from '../data/store';
import { acceptTask as acceptDeliveryApi, updateDeliveryStatus as updateDeliveryStatusApi } from '../services/deliveryService';
import LiveDeliveryTracker from '../components/LiveDeliveryTracker';

const WORKFLOW_STEPS = [
  'ACCEPTED',
  'VOLUNTEER_ASSIGNED',
  'PICKUP_CONFIRMED',
  'IN_TRANSIT',
  'DELIVERY_CONFIRMED',
];

export function VolunteerDashboardPage({ onNavigate }) {
  const { user } = useAuth();
  const [section, setSection] = useState('assigned');
  const [deliveries, setDeliveries] = useState([]);
  const [activeTask, setActiveTask] = useState(null);
  const [timelineStep, setTimelineStep] = useState(1);
  const [feedback, setFeedback] = useState('');

  const myVolunteerProfileId = user?.volunteerProfile?.id || null;
  const isMyDelivery = (d) => {
    if (!d) return false;
    if (user?.role === 'ADMIN') return true;
    if (myVolunteerProfileId && d.volunteerId === myVolunteerProfileId) return true;
    if (user?.id && d.volunteerUserId === user.id) return true;
    return false;
  };

  useEffect(() => {
    const load = () => {
      const list = getStoredDeliveries();
      setDeliveries(list);
      setActiveTask((prev) => {
        if (prev) {
          const refreshed = list.find((t) => t.id === prev.id);
          if (refreshed) return refreshed;
        }
        const mine = list.filter((t) => {
          if (t.status === 'PENDING_VOLUNTEER' || t.status === 'DELIVERY_CONFIRMED') return false;
          if (user?.role === 'ADMIN') return true;
          return (
            (myVolunteerProfileId && t.volunteerId === myVolunteerProfileId) ||
            (user?.id && t.volunteerUserId === user.id)
          );
        });
        const assigned = mine[0] || null;
        if (assigned) setTimelineStep(assigned.timelineStep ?? 1);
        return assigned;
      });
    };

    load();
    syncFromDatabase().then(load);
    window.addEventListener('fc-store-updated', load);
    return () => window.removeEventListener('fc-store-updated', load);
  }, [user?.id, user?.role, myVolunteerProfileId]);

  const availableTasks = useMemo(
    () => deliveries.filter((t) => t.status === 'PENDING_VOLUNTEER'),
    [deliveries]
  );

  const completedDeliveries = useMemo(
    () =>
      deliveries.filter(
        (t) => t.status === 'DELIVERY_CONFIRMED' && isMyDelivery(t)
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deliveries, user?.id, user?.role, myVolunteerProfileId]
  );

  const applyStatusUpdate = async (task, nextStatus, nextStep) => {
    const nowIso = new Date().toISOString();
    const patch = {
      status: nextStatus,
      timelineStep: nextStep,
      volunteerId: task.volunteerId || myVolunteerProfileId,
      volunteerUserId: task.volunteerUserId || user?.id || null,
      volunteerName: task.volunteerName || user?.fullName || null,
      ...(nextStatus === 'DELIVERY_CONFIRMED' ? { deliveredAt: nowIso } : {}),
    };

    setTimelineStep(nextStep);
    setActiveTask({ ...task, ...patch });
    const updatedList = updateStoredDelivery(task.id, patch);
    setDeliveries(updatedList);

    try {
      await updateDeliveryStatusApi(task.id, nextStatus);
      await syncFromDatabase();
    } catch {
      // Keeps local state updated even if offline or non-DB task ID
    }

    setFeedback(
      nextStatus === 'DELIVERY_CONFIRMED'
        ? 'Delivery completed and added to your Completed Deliveries count.'
        : `Status updated to: ${nextStatus}`
    );
    setTimeout(() => setFeedback(''), 4000);
  };

  const handleAdvanceStep = () => {
    if (!activeTask || timelineStep >= WORKFLOW_STEPS.length - 1) return;
    const nextStep = timelineStep + 1;
    applyStatusUpdate(activeTask, WORKFLOW_STEPS[nextStep], nextStep);
  };

  const handleAcceptTask = async (task) => {
    const patch = {
      status: 'VOLUNTEER_ASSIGNED',
      timelineStep: 1,
      volunteerId: myVolunteerProfileId,
      volunteerUserId: user?.id || null,
      volunteerName: user?.fullName || null,
    };

    const updatedList = updateStoredDelivery(task.id, patch);
    setDeliveries(updatedList);
    setActiveTask({ ...task, ...patch });
    setTimelineStep(1);
    setSection('assigned');

    try {
      await acceptDeliveryApi(task.id);
      await syncFromDatabase();
    } catch {
      // Keeps optimistic local assignment if already claimed locally
    }

    setFeedback(`Task "${task.title}" accepted! You are now assigned to pickup.`);
    setTimeout(() => setFeedback(''), 4000);
  };

  const sidebarItems = [
    { id: 'assigned', label: 'Active Delivery', count: activeTask && activeTask.status !== 'DELIVERY_CONFIRMED' ? 1 : 0 },
    { id: 'available', label: 'Available Tasks', count: availableTasks.length },
    { id: 'history', label: 'Completed Deliveries', count: completedDeliveries.length },
  ];

  const volunteerName =
    user?.fullName || user?.name || user?.email?.split('@')[0] || 'Volunteer';
  const courierCode = user?.id
    ? `FC-${String(user.id).slice(0, 8).toUpperCase()}`
    : 'Courier';
  const serviceWard = user?.serviceArea || user?.address || 'Active Dispatch';

  return (
    <DashboardLayout
      roleLabel="Volunteer"
      title={`${volunteerName} — Dispatch`}
      subtitle={`Courier ID: ${courierCode} • ${serviceWard}`}
      sidebarItems={sidebarItems}
      activeSection={section}
      onSectionChange={setSection}
    >
      {feedback && (
        <div style={{ backgroundColor: 'var(--color-mint)', border: '1px solid var(--color-mint-border)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-sm)', fontSize: '0.88rem', color: 'var(--color-forest)', fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>✓ {feedback}</span>
          <button type="button" onClick={() => setFeedback('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontWeight: 'bold' }}>×</button>
        </div>
      )}

      {section === 'assigned' && !activeTask && (
        <Card title="No Active Delivery">
          <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '0.85rem' }}>
            You have no active delivery assigned right now. Accept a task from Available Tasks to start live tracking.
          </p>
          <Button size="sm" onClick={() => setSection('available')}>
            View Available Tasks ({availableTasks.length})
          </Button>
        </Card>
      )}

      {section === 'assigned' && activeTask && (
        <div className="form-stack">
          {/* Slide 5 Live Delivery Tracking Interactive Console */}
          <LiveDeliveryTracker
            task={activeTask}
            autoStartGps={user?.role === 'VOLUNTEER'}
            onUpdateStatus={(newStatus) => {
              const stepIdx = WORKFLOW_STEPS.indexOf(newStatus);
              if (stepIdx !== -1) {
                applyStatusUpdate(activeTask, newStatus, stepIdx);
              }
            }}
          />

          <Card
            title={activeTask.title}
            subtitle={`${activeTask.distanceKm} km route • ETA ~${activeTask.etaMinutes} mins`}
            badge={<Badge tone="forest">{WORKFLOW_STEPS[timelineStep]}</Badge>}
          >
            <div style={{ display: 'grid', gap: '0.45rem', fontSize: '0.9rem', marginBottom: '1rem' }}>
              <div><strong>Pickup:</strong> {activeTask.pickupAddress} ({activeTask.donorName})</div>
              <div><strong>Drop-off:</strong> {activeTask.deliveryAddress} ({activeTask.ngoName})</div>
            </div>

            {/* Visual Step Timeline */}
            <div className="info-strip" style={{ marginBottom: '1.25rem' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.45rem' }}>
                Delivery Workflow Progress
              </div>
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                {WORKFLOW_STEPS.map((step, idx) => {
                  const isCurrent = idx === timelineStep;
                  const isDone = idx < timelineStep;
                  return (
                    <Badge
                      key={step}
                      tone={isCurrent ? 'forest' : isDone ? 'mint' : 'neutral'}
                    >
                      {idx + 1}. {step}
                    </Badge>
                  );
                })}
              </div>
            </div>

            {/* Step Progression Actions */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem', marginTop: '0.5rem' }}>
              <div style={{ backgroundColor: 'var(--bg-muted)', padding: '1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
                <strong style={{ fontSize: '0.86rem' }}>Advance Workflow Step</strong>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.35rem 0 0.75rem' }}>
                  Update the live handover state as you complete pickup and delivery.
                </p>
                {timelineStep < WORKFLOW_STEPS.length - 1 ? (
                  <Button size="sm" onClick={handleAdvanceStep}>
                    Advance to: {WORKFLOW_STEPS[timelineStep + 1]} →
                  </Button>
                ) : (
                  <Badge tone="mint">✓ Delivery Fully Completed</Badge>
                )}
              </div>
            </div>

          </Card>
        </div>
      )}

      {section === 'available' && (
        <Card title="Available Tasks in Corridor" subtitle="Unassigned food batches ready for courier pickup.">
          {availableTasks.length === 0 ? (
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>No other open tasks in your area right now.</p>
          ) : (
            <div className="table-wrap">
              <table className="editorial-table">
                <thead>
                  <tr>
                    <th>Batch</th>
                    <th>Pickup</th>
                    <th>Drop-off</th>
                    <th>Distance</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {availableTasks.map((t) => (
                    <tr key={t.id}>
                      <td><strong>{t.title}</strong></td>
                      <td>{t.pickupAddress}</td>
                      <td>{t.deliveryAddress}</td>
                      <td>{t.distanceKm} km</td>
                      <td>
                        <Button size="sm" onClick={() => handleAcceptTask(t)}>
                          Accept Delivery
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {section === 'history' && (
        <Card
          title="Completed Deliveries"
          badge={<Badge tone="forest">{completedDeliveries.length} Completed</Badge>}
        >
          {completedDeliveries.length === 0 ? (
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              You have not completed any deliveries yet. Completed tasks will appear here automatically.
            </p>
          ) : (
            <div className="table-wrap">
              <table className="editorial-table">
                <thead>
                  <tr>
                    <th>Batch</th>
                    <th>Pickup</th>
                    <th>Drop-off</th>
                    <th>Completed</th>
                  </tr>
                </thead>
                <tbody>
                  {completedDeliveries.map((d) => (
                    <tr key={d.id}>
                      <td><strong>{d.title}</strong></td>
                      <td>{d.pickupAddress}</td>
                      <td>{d.deliveryAddress}</td>
                      <td>
                        {d.deliveredAt
                          ? new Date(d.deliveredAt).toLocaleString()
                          : 'Confirmed'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </DashboardLayout>
  );
}

export default VolunteerDashboardPage;
