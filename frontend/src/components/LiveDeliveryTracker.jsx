import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { io } from 'socket.io-client';
import { Card, Button } from './ui';
import DeliveryMap from './DeliveryMap';
import { useAuth } from '../context/AuthContext';
import { updateVolunteerLocation, stopVolunteerLocation } from '../services/deliveryService';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

function getSocketOrigin() {
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL.replace(/\/api\/v1\/?$/, '');
  }
  if (typeof window !== 'undefined' && window.location.hostname.includes('vercel.app')) {
    return 'https://foodcircle-s4sq.onrender.com';
  }
  return undefined;
}

function formatClockTime(isoOrDate) {
  const date = isoOrDate ? new Date(isoOrDate) : new Date();
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

const STAGES = [
  { key: 'ACCEPTED', label: 'Accepted', icon: '📋' },
  { key: 'VOLUNTEER_ASSIGNED', label: 'Volunteer Assigned', icon: '🛵' },
  { key: 'PICKUP_CONFIRMED', label: 'Picked Up', icon: '📦' },
  { key: 'IN_TRANSIT', label: 'In Transit', icon: '🚚' },
  { key: 'DELIVERY_CONFIRMED', label: 'Delivered', icon: '✅' },
];

function calculateDistanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

/**
 * Real Delivery Tracking & GPS Console
 * - Shows actual Pickup and NGO Delivery coordinates on Leaflet/Google/OSM.
 * - Uses ONLY real device Geolocation (navigator.geolocation.watchPosition).
 * - Syncs live coordinates to the database + Socket.IO + 4s HTTP polling for real-time display.
 * - No simulated courier movement or artificial ETA timers.
 */
export function LiveDeliveryTracker({
  task,
  onUpdateStatus,
  autoStartGps = false,
}) {
  const { user, isAuthenticated } = useAuth();
  const [currentStageIdx, setCurrentStageIdx] = useState(
    typeof task?.timelineStep === 'number' ? task.timelineStep : 0
  );
  const [isSharingGps, setIsSharingGps] = useState(false);
  const [realCoords, setRealCoords] = useState(() =>
    task?.isLocationSharing && task?.lastVolunteerLat != null && task?.lastVolunteerLng != null
      ? {
          lat: Number(Number(task.lastVolunteerLat).toFixed(6)),
          lng: Number(Number(task.lastVolunteerLng).toFixed(6)),
        }
      : null
  );
  const [gpsAccuracy, setGpsAccuracy] = useState(null);
  const [remoteSharing, setRemoteSharing] = useState(Boolean(task?.isLocationSharing));
  const [remoteVolunteerName, setRemoteVolunteerName] = useState(task?.volunteerName || null);
  const [broadcastState, setBroadcastState] = useState('idle'); // 'idle' | 'syncing' | 'live' | 'local-only'
  const [gpsStatus, setGpsStatus] = useState(
    task?.isLocationSharing && task?.lastVolunteerLat != null
      ? 'Receiving live volunteer GPS'
      : 'Waiting for volunteer GPS permission'
  );
  const [lastUpdated, setLastUpdated] = useState(() =>
    task?.lastLocationUpdatedAt ? formatClockTime(task.lastLocationUpdatedAt) : null
  );

  const watchIdRef = useRef(null);
  const lastPushAtRef = useRef(0);
  const userStoppedRef = useRef(false);
  const isCompleted =
    currentStageIdx >= 4 || ['DELIVERY_CONFIRMED', 'CANCELLED', 'FAILED'].includes(task?.status);

  const pLat = task?.pickupLat ?? 12.9719;
  const pLng = task?.pickupLng ?? 77.6012;
  const dLat = task?.deliveryLat ?? 12.9612;
  const dLng = task?.deliveryLng ?? 77.5892;

  const routeGeometry = useMemo(
    () => [
      [pLat, pLng],
      [dLat, dLng],
    ],
    [pLat, pLng, dLat, dLng]
  );

  useEffect(() => {
    if (typeof task?.timelineStep === 'number') {
      setCurrentStageIdx(task.timelineStep);
    }
    setRemoteVolunteerName(task?.volunteerName || null);
    if (!isSharingGps && task?.isLocationSharing && task?.lastVolunteerLat != null && task?.lastVolunteerLng != null) {
      setRemoteSharing(true);
      setRealCoords({
        lat: Number(Number(task.lastVolunteerLat).toFixed(6)),
        lng: Number(Number(task.lastVolunteerLng).toFixed(6)),
      });
      if (task?.lastLocationUpdatedAt) {
        setLastUpdated(formatClockTime(task.lastLocationUpdatedAt));
      }
      setGpsStatus('Receiving live volunteer GPS');
    }
  }, [task?.id, task?.timelineStep, task?.volunteerName, task?.isLocationSharing, task?.lastVolunteerLat, task?.lastVolunteerLng, task?.lastLocationUpdatedAt, isSharingGps]);

  const stopLocalWatch = useCallback(async (notifyServer = true) => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsSharingGps(false);
    setGpsAccuracy(null);
    setBroadcastState('idle');
    if (notifyServer && task?.id && isAuthenticated && user?.role === 'VOLUNTEER') {
      try {
        await stopVolunteerLocation(task.id);
      } catch {
        // Ignore if task is not assigned or already completed
      }
    }
  }, [task?.id, isAuthenticated, user?.role]);

  const pushCoordsToBackend = useCallback(async (lat, lng) => {
    if (!task?.id || !isAuthenticated || user?.role !== 'VOLUNTEER') {
      setBroadcastState('local-only');
      return;
    }
    const now = Date.now();
    if (now - lastPushAtRef.current < 3000) return;
    lastPushAtRef.current = now;

    setBroadcastState((prev) => (prev === 'live' ? 'live' : 'syncing'));
    try {
      await updateVolunteerLocation(task.id, {
        latitude: lat,
        longitude: lng,
        consentGranted: true,
      });
      setBroadcastState('live');
      setGpsStatus('Broadcasting live GPS in real time');
    } catch (err) {
      setBroadcastState('local-only');
      setGpsStatus(`Live on this device (${err.message})`);
    }
  }, [task?.id, isAuthenticated, user?.role]);

  const startLocalWatch = useCallback(() => {
    if (isCompleted) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('Geolocation is not supported by this browser.');
      return;
    }
    if (watchIdRef.current !== null) return;

    userStoppedRef.current = false;
    setGpsStatus('Requesting device GPS permission...');
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setIsSharingGps(true);
        setRealCoords({ lat, lng });
        setGpsAccuracy(typeof pos.coords.accuracy === 'number' ? pos.coords.accuracy : null);
        setLastUpdated(formatClockTime(pos.timestamp || Date.now()));
        setRemoteVolunteerName(user?.fullName || task?.volunteerName || 'You');
        setGpsStatus('Live device GPS active');
        pushCoordsToBackend(lat, lng);
      },
      (err) => {
        setIsSharingGps(false);
        setBroadcastState('idle');
        setGpsStatus(`GPS unavailable: ${err.message}. Click "Share My Live GPS" to retry.`);
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 }
    );
  }, [isCompleted, pushCoordsToBackend, user?.fullName, task?.volunteerName]);

  // Auto-enable real-time GPS sharing for volunteers on active tasks
  useEffect(() => {
    if (autoStartGps && task?.id && !isCompleted && !userStoppedRef.current && user?.role === 'VOLUNTEER') {
      startLocalWatch();
    }
    return () => {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [autoStartGps, task?.id, isCompleted, user?.role, startLocalWatch]);

  // Stop broadcasting automatically when delivery completes
  useEffect(() => {
    if (isCompleted && isSharingGps) {
      stopLocalWatch(true);
      setGpsStatus('Delivery completed — live GPS sharing stopped');
    }
  }, [isCompleted, isSharingGps, stopLocalWatch]);

  // Real-time Socket.IO listener for instant updates from the volunteer's device
  useEffect(() => {
    if (!task?.id || !isAuthenticated) return;

    const socketOrigin = getSocketOrigin();
    const socket = io(socketOrigin, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 5,
    });

    socket.on('connect', () => {
      socket.emit('delivery:join', { deliveryId: task.id });
    });

    socket.on('delivery:location_updated', (payload) => {
      if (payload?.deliveryId !== task.id) return;
      if (payload.latitude != null && payload.longitude != null) {
        setRemoteSharing(true);
        if (!isSharingGps) {
          setRealCoords({
            lat: Number(Number(payload.latitude).toFixed(6)),
            lng: Number(Number(payload.longitude).toFixed(6)),
          });
          setLastUpdated(formatClockTime(payload.updatedAt));
          setGpsStatus('Receiving live volunteer GPS (real-time)');
        }
      }
    });

    socket.on('delivery:location_stopped', (payload) => {
      if (payload?.deliveryId !== task.id) return;
      setRemoteSharing(false);
      if (!isSharingGps) {
        setRealCoords(null);
        setGpsStatus('Volunteer stopped sharing live location');
      }
    });

    return () => {
      socket.emit('delivery:leave', { deliveryId: task.id });
      socket.disconnect();
    };
  }, [task?.id, isAuthenticated, isSharingGps]);

  // Live 4-second HTTP polling fallback (works seamlessly through Vercel -> Render proxy)
  useEffect(() => {
    if (!task?.id || isCompleted || isSharingGps) return;
    let cancelled = false;

    const pollLocation = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/catalog/deliveries/${task.id}/location`);
        if (!res.ok || cancelled) return;
        const json = await res.json();
        const loc = json?.data;
        if (!loc || cancelled) return;

        if (loc.volunteerName) setRemoteVolunteerName(loc.volunteerName);
        if (loc.isLocationSharing && loc.latitude != null && loc.longitude != null) {
          setRemoteSharing(true);
          setRealCoords({
            lat: Number(Number(loc.latitude).toFixed(6)),
            lng: Number(Number(loc.longitude).toFixed(6)),
          });
          setLastUpdated(formatClockTime(loc.updatedAt));
          setGpsStatus('Receiving live volunteer GPS (auto-sync)');
        } else {
          setRemoteSharing(false);
          if (!isSharingGps) {
            setRealCoords(null);
            setGpsStatus('Waiting for volunteer to share live GPS');
          }
        }
      } catch {
        // Silent retry on next interval
      }
    };

    pollLocation();
    const timer = setInterval(pollLocation, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [task?.id, isCompleted, isSharingGps]);

  const handleToggleRealGps = () => {
    if (isSharingGps) {
      userStoppedRef.current = true;
      stopLocalWatch(true);
      setRealCoords(null);
      setRemoteSharing(false);
      setGpsStatus('Live GPS sharing stopped');
      return;
    }
    startLocalWatch();
  };

  if (!task) {
    return (
      <Card title="Live Delivery Tracker">
        <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
          No active delivery task selected. Accept an available pickup task to begin tracking.
        </p>
      </Card>
    );
  }

  const routeDistanceKm = calculateDistanceKm(pLat, pLng, dLat, dLng);
  const showLiveMarker = (isSharingGps || remoteSharing) && Boolean(realCoords) && !isCompleted;
  const remainingDistanceKm = realCoords
    ? calculateDistanceKm(realCoords.lat, realCoords.lng, dLat, dLng)
    : routeDistanceKm;
  const estimatedMinutes = Math.max(1, Math.round((remainingDistanceKm / 25) * 60));

  const stageProgressPct = Math.round((currentStageIdx / (STAGES.length - 1)) * 100);
  const currentStage = STAGES[currentStageIdx] || STAGES[0];

  const handleNextStage = () => {
    if (currentStageIdx < STAGES.length - 1) {
      const nextIdx = currentStageIdx + 1;
      setCurrentStageIdx(nextIdx);
      if (onUpdateStatus) onUpdateStatus(STAGES[nextIdx].key);
    }
  };

  const handlePrevStage = () => {
    if (currentStageIdx > 0) {
      const prevIdx = currentStageIdx - 1;
      setCurrentStageIdx(prevIdx);
      if (onUpdateStatus) onUpdateStatus(STAGES[prevIdx].key);
    }
  };

  return (
    <div className="live-delivery-tracker-widget" style={{ display: 'grid', gap: '1.25rem' }}>
      <div
        style={{
          background: 'linear-gradient(180deg, #102a1d 0%, #091a12 100%)',
          borderRadius: 'var(--radius-lg, 16px)',
          padding: '1.35rem',
          color: '#ffffff',
          position: 'relative',
          overflow: 'hidden',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '1rem',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span
                style={{
                  width: '9px',
                  height: '9px',
                  borderRadius: '50%',
                  backgroundColor: isCompleted ? '#34d399' : showLiveMarker ? '#22c55e' : '#94a3b8',
                  display: 'inline-block',
                }}
              />
              <span
                style={{
                  fontSize: '0.75rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                  color: '#a7f3d0',
                  fontWeight: 700,
                }}
              >
                {isCompleted
                  ? 'Delivery Confirmed'
                  : isSharingGps
                  ? broadcastState === 'live'
                    ? 'Broadcasting Live Volunteer GPS'
                    : 'Live Device GPS Active'
                  : showLiveMarker
                  ? 'Live Volunteer GPS Connected'
                  : 'Route Map — Waiting for Volunteer GPS'}
              </span>
            </div>
            <div style={{ fontSize: '1.22rem', fontWeight: 700, marginTop: '3px' }}>
              {task.title}
            </div>
            <div style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.75)' }}>
              {task.donorName} → {task.ngoName}
            </div>
          </div>

          <div
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.1)',
              padding: '0.55rem 1rem',
              borderRadius: 'var(--radius-md, 10px)',
              textAlign: 'right',
              border: '1px solid rgba(255, 255, 255, 0.16)',
            }}
          >
            <div style={{ fontSize: '0.7rem', color: '#a7f3d0', textTransform: 'uppercase', fontWeight: 600 }}>
              {realCoords ? 'Distance from GPS' : 'Route Distance'}
            </div>
            <div style={{ fontSize: '1.15rem', fontWeight: 700, color: '#ffffff' }}>
              {currentStageIdx >= 4 ? 'Delivered ✓' : `${remainingDistanceKm} km • ~${estimatedMinutes} min`}
            </div>
            <div style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.72)' }}>
              {realCoords
                ? `GPS: ${realCoords.lat}, ${realCoords.lng}`
                : 'No live GPS coordinate yet'}
            </div>
          </div>
        </div>

        {/* Real Leaflet Map */}
        <div style={{ marginBottom: '1rem' }}>
          <DeliveryMap
            height="320px"
            pickup={{ lat: pLat, lng: pLng, name: task.donorName, address: task.pickupAddress }}
            delivery={{ lat: dLat, lng: dLng, name: task.ngoName, address: task.deliveryAddress }}
            volunteerLocation={{
              isSharing: showLiveMarker,
              lat: realCoords?.lat,
              lng: realCoords?.lng,
              accuracy: isSharingGps ? gpsAccuracy : null,
              updatedAt: lastUpdated,
              name: remoteVolunteerName || 'Volunteer Live GPS',
            }}
            route={{
              geometry: routeGeometry,
              completedGeometry: currentStageIdx >= 4 ? routeGeometry : null,
              available: true,
            }}
          />
        </div>

        {/* Actual Stage Completion Progress Bar */}
        <div style={{ marginBottom: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#a7f3d0', marginBottom: '0.35rem' }}>
            <span>Handover Stage Progress</span>
            <strong>{stageProgressPct}%</strong>
          </div>
          <div style={{ height: '6px', backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: '999px', overflow: 'hidden' }}>
            <div
              style={{
                width: `${stageProgressPct}%`,
                height: '100%',
                backgroundColor: currentStageIdx >= 4 ? '#22c55e' : '#fe7801',
                borderRadius: '999px',
              }}
            />
          </div>
        </div>

        {/* 5-Stage Handover Steps */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(105px, 1fr))',
            gap: '0.5rem',
            marginTop: '0.75rem',
          }}
        >
          {STAGES.map((s, idx) => {
            const isDone = idx < currentStageIdx;
            const isCurrent = idx === currentStageIdx;
            return (
              <div
                key={s.key}
                style={{
                  textAlign: 'center',
                  padding: '0.55rem 0.35rem',
                  borderRadius: 'var(--radius-sm, 6px)',
                  backgroundColor: isCurrent
                    ? 'rgba(254, 120, 1, 0.28)'
                    : isDone
                    ? 'rgba(34, 197, 94, 0.18)'
                    : 'rgba(255, 255, 255, 0.06)',
                  border: isCurrent
                    ? '1px solid #fe7801'
                    : isDone
                    ? '1px solid #22c55e'
                    : '1px solid transparent',
                }}
              >
                <div style={{ fontSize: '1.05rem', marginBottom: '0.18rem' }}>{s.icon}</div>
                <div
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: isCurrent ? 700 : 500,
                    color: isCurrent ? '#ffffff' : isDone ? '#a7f3d0' : 'rgba(255,255,255,0.55)',
                  }}
                >
                  {s.label}
                </div>
              </div>
            );
          })}
        </div>

        {/* Stage Action Controls */}
        <div
          style={{
            marginTop: '1rem',
            padding: '0.9rem 1rem',
            borderRadius: 'var(--radius-md, 10px)',
            backgroundColor: 'rgba(255, 255, 255, 0.08)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.85rem',
          }}
        >
          <div>
            <strong style={{ fontSize: '0.94rem', color: '#ffffff' }}>
              Current Stage: {currentStage.label}
            </strong>
            <div style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.74)', marginTop: '2px' }}>
              {lastUpdated ? `Last GPS update: ${lastUpdated}` : gpsStatus}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handlePrevStage}
              disabled={currentStageIdx === 0}
              style={{
                backgroundColor: 'rgba(255,255,255,0.12)',
                border: 'none',
                color: '#ffffff',
                padding: '0.42rem 0.75rem',
                borderRadius: 'var(--radius-sm)',
                cursor: currentStageIdx === 0 ? 'not-allowed' : 'pointer',
                fontSize: '0.78rem',
              }}
            >
              ← Prev
            </button>
            <button
              type="button"
              onClick={handleNextStage}
              disabled={currentStageIdx >= STAGES.length - 1}
              style={{
                backgroundColor: currentStageIdx >= STAGES.length - 1 ? '#16a34a' : '#fe7801',
                border: 'none',
                color: '#ffffff',
                fontWeight: 600,
                padding: '0.42rem 0.9rem',
                borderRadius: 'var(--radius-sm)',
                cursor: currentStageIdx >= STAGES.length - 1 ? 'not-allowed' : 'pointer',
                fontSize: '0.78rem',
              }}
            >
              {currentStageIdx >= STAGES.length - 1 ? 'Completed ✓' : 'Update Stage →'}
            </button>
          </div>
        </div>
      </div>

      {/* Real GPS Controls */}
      <Card title="Real-Time Volunteer GPS Tracking">
          <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
              <span>Live Tracking:</span>
              <strong style={{ color: showLiveMarker ? 'var(--color-forest)' : 'inherit' }}>
                {isSharingGps
                  ? broadcastState === 'live'
                    ? '● Broadcasting to Server'
                    : '● Active on This Device'
                  : showLiveMarker
                  ? '● Receiving Live Updates'
                  : 'Off / Waiting'}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
              <span>Sync Channel:</span>
              <strong>Socket.IO + Live 4s Auto-Sync</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
              <span>Map Engine:</span>
              <strong>{import.meta.env.VITE_MAP_API_KEY ? 'Google Maps / OSM' : 'OpenStreetMap / CARTO'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
              <span>Position Source:</span>
              <strong>
                {realCoords
                  ? isSharingGps
                    ? `Device GPS${gpsAccuracy ? ` (±${Math.round(gpsAccuracy)}m)` : ''}`
                    : 'Volunteer Live GPS'
                  : 'Awaiting Permission'}
              </strong>
            </div>

          <Button
              variant={isSharingGps ? 'primary' : 'secondary'}
              size="sm"
              onClick={handleToggleRealGps}
              disabled={isCompleted}
            >
              {isSharingGps ? 'Stop Sharing GPS' : 'Share My Live GPS'}
            </Button>
          </div>
      </Card>
    </div>
  );
}

export default LiveDeliveryTracker;
