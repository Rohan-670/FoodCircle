import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Card, Button } from './ui';
import DeliveryMap from './DeliveryMap';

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
 * - Shows actual Pickup and NGO Delivery coordinates on Leaflet/OpenStreetMap.
 * - Uses ONLY real device Geolocation (navigator.geolocation.watchPosition) when enabled.
 * - No simulated courier movement or artificial ETA timers.
 */
export function LiveDeliveryTracker({
  task,
  onUpdateStatus,
}) {
  const [currentStageIdx, setCurrentStageIdx] = useState(
    typeof task?.timelineStep === 'number' ? task.timelineStep : 0
  );
  const [isSharingGps, setIsSharingGps] = useState(false);
  const [realCoords, setRealCoords] = useState(null);
  const [gpsStatus, setGpsStatus] = useState('Not sharing live location');
  const [lastUpdated, setLastUpdated] = useState(null);
  const watchIdRef = useRef(null);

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
  }, [task?.id, task?.timelineStep]);

  // Cleanup active geolocation watch on unmount
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, []);

  const handleToggleRealGps = () => {
    if (isSharingGps) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setIsSharingGps(false);
      setRealCoords(null);
      setGpsStatus('Live GPS sharing stopped');
      return;
    }

    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is not supported by this browser.');
      return;
    }

    setGpsStatus('Requesting device GPS permission...');
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setIsSharingGps(true);
        setRealCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setLastUpdated(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        setGpsStatus('Live device GPS active');
      },
      (err) => {
        setIsSharingGps(false);
        setRealCoords(null);
        setGpsStatus(`GPS unavailable: ${err.message}`);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );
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
                  backgroundColor: currentStageIdx >= 4 ? '#34d399' : isSharingGps ? '#fe7801' : '#94a3b8',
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
                {currentStageIdx >= 4
                  ? 'Delivery Confirmed'
                  : isSharingGps
                  ? 'Live Device GPS Active'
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
              isSharing: isSharingGps && Boolean(realCoords) && currentStageIdx < 4,
              lat: realCoords?.lat,
              lng: realCoords?.lng,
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
      <Card title="Real Device GPS Sharing">
          <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
              <span>GPS Status:</span>
              <strong style={{ color: isSharingGps ? 'var(--color-forest)' : 'inherit' }}>
                {isSharingGps ? '● Sharing Live' : 'Off'}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
              <span>Map Engine:</span>
              <strong>{import.meta.env.VITE_MAP_API_KEY ? 'Google Maps / OSM' : 'OpenStreetMap / CARTO'}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
              <span>Position Source:</span>
              <strong>{realCoords ? 'Device Geolocation API' : 'Awaiting Permission'}</strong>
            </div>

          <Button
              variant={isSharingGps ? 'primary' : 'secondary'}
              size="sm"
              onClick={handleToggleRealGps}
            >
              {isSharingGps ? 'Stop Sharing GPS' : 'Share My Live GPS'}
            </Button>
          </div>
      </Card>
    </div>
  );
}

export default LiveDeliveryTracker;
