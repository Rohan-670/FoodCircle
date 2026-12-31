import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createPinIcon(emoji, bgColor, label, isPulsing = false) {
  return L.divIcon({
    className: 'fc-map-pin-wrapper',
    html: `
      <div class="fc-map-pin ${isPulsing ? 'fc-map-pin-pulse' : ''}" style="background:${bgColor};">
        <span class="fc-map-pin-emoji">${emoji}</span>
        ${label ? `<span class="fc-map-pin-label">${label}</span>` : ''}
      </div>
    `,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    popupAnchor: [0, -18],
  });
}

/**
 * Real-time interactive OpenStreetMap / Leaflet map component.
 * Smoothly updates live volunteer coordinates without flickering or resetting zoom.
 */
export function DeliveryMap({
  pickup,
  delivery,
  volunteerLocation,
  route,
  height = '360px',
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const staticLayersRef = useRef([]);
  const volunteerMarkerRef = useRef(null);
  const accuracyCircleRef = useRef(null);
  const trailLineRef = useRef(null);
  const trailCoordsRef = useRef([]);
  const hasFittedBoundsRef = useRef(false);
  const followVolunteerRef = useRef(true);

  // Initialize map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const defaultCenter =
      pickup?.lat != null && pickup?.lng != null
        ? [pickup.lat, pickup.lng]
        : [12.9716, 77.5946];

    const map = L.map(mapContainerRef.current, {
      zoomControl: true,
      scrollWheelZoom: false,
    }).setView(defaultCenter, 13);

    const apiKey = import.meta.env.VITE_MAP_API_KEY;
    const fallbackUrl = 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
    const tileUrl = apiKey
      ? `https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}&key=${encodeURIComponent(apiKey)}`
      : fallbackUrl;

    const tileLayer = L.tileLayer(tileUrl, {
      attribution: apiKey ? '&copy; Google Maps &bull; FoodCircle' : '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 19,
    });

    let switchedToFallback = false;
    tileLayer.on('tileerror', () => {
      if (!switchedToFallback && apiKey) {
        switchedToFallback = true;
        tileLayer.setUrl(fallbackUrl);
      }
    });

    tileLayer.addTo(map);

    map.on('dragstart', () => {
      followVolunteerRef.current = false;
    });

    mapInstanceRef.current = map;

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        volunteerMarkerRef.current = null;
        accuracyCircleRef.current = null;
        trailLineRef.current = null;
        trailCoordsRef.current = [];
        hasFittedBoundsRef.current = false;
        followVolunteerRef.current = true;
      }
    };
  }, []);

  // Update static pickup, delivery, and route polyline layers
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    staticLayersRef.current.forEach((layer) => map.removeLayer(layer));
    staticLayersRef.current = [];

    const bounds = [];

    if (pickup?.lat != null && pickup?.lng != null) {
      const marker = L.marker([pickup.lat, pickup.lng], {
        icon: createPinIcon('🍲', '#06571a', 'Pickup'),
      })
        .bindPopup(
          `<div style="font-family:Inter,sans-serif;font-size:13px;">
            <strong style="color:#06571a;">Pickup Kitchen</strong><br/>
            <span>${pickup.name || 'Donor Kitchen'}</span><br/>
            <small style="color:#475569;">${pickup.address || ''}</small>
          </div>`
        )
        .addTo(map);
      staticLayersRef.current.push(marker);
      bounds.push([pickup.lat, pickup.lng]);
    }

    if (delivery?.lat != null && delivery?.lng != null) {
      const marker = L.marker([delivery.lat, delivery.lng], {
        icon: createPinIcon('🤝', '#fe7801', 'NGO'),
      })
        .bindPopup(
          `<div style="font-family:Inter,sans-serif;font-size:13px;">
            <strong style="color:#ea580c;">Recipient NGO</strong><br/>
            <span>${delivery.name || 'Community Kitchen'}</span><br/>
            <small style="color:#475569;">${delivery.address || ''}</small>
          </div>`
        )
        .addTo(map);
      staticLayersRef.current.push(marker);
      bounds.push([delivery.lat, delivery.lng]);
    }

    if (route?.geometry && route.geometry.length > 1) {
      // Background full planned path
      const plannedLine = L.polyline(route.geometry, {
        color: '#94a3b8',
        weight: 4,
        opacity: 0.55,
        dashArray: '8, 8',
      }).addTo(map);
      staticLayersRef.current.push(plannedLine);

      // Completed / active highlight path
      if (route.completedGeometry && route.completedGeometry.length > 1) {
        const activeLine = L.polyline(route.completedGeometry, {
          color: '#06571a',
          weight: 5,
          opacity: 0.9,
        }).addTo(map);
        staticLayersRef.current.push(activeLine);
      }
    }

    if (!hasFittedBoundsRef.current && bounds.length > 0) {
      if (bounds.length > 1) {
        map.fitBounds(bounds, { padding: [48, 48] });
      } else {
        map.setView(bounds[0], 14);
      }
      hasFittedBoundsRef.current = true;
    }
  }, [pickup, delivery, route]);

  // Smoothly update live volunteer marker, accuracy halo, and real movement trail
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    if (
      volunteerLocation?.isSharing &&
      volunteerLocation?.lat != null &&
      volunteerLocation?.lng != null
    ) {
      const pos = [volunteerLocation.lat, volunteerLocation.lng];
      const updatedLabel = volunteerLocation.updatedAt
        ? `<br/><small style="color:#475569;">Updated: ${escapeHtml(volunteerLocation.updatedAt)}</small>`
        : '';
      const accuracyLabel =
        typeof volunteerLocation.accuracy === 'number'
          ? `<br/><small style="color:#475569;">Accuracy: ±${Math.round(volunteerLocation.accuracy)}m</small>`
          : '';
      const volName = escapeHtml(volunteerLocation.name || 'Volunteer Live GPS');
      const popupHtml = `<div style="font-family:Inter,sans-serif;font-size:13px;">
        <strong>${volName}</strong><br/>
        <span style="color:#06571a;">● Live</span><br/>
        <small style="color:#334155;">${volunteerLocation.lat}, ${volunteerLocation.lng}</small>${accuracyLabel}${updatedLabel}
      </div>`;

      // Record real movement trail when coordinates change
      const prev = trailCoordsRef.current[trailCoordsRef.current.length - 1];
      const moved =
        !prev ||
        Math.abs(prev[0] - pos[0]) > 0.00001 ||
        Math.abs(prev[1] - pos[1]) > 0.00001;
      if (moved) {
        trailCoordsRef.current = [...trailCoordsRef.current, pos].slice(-200);
      }

      if (trailCoordsRef.current.length > 1) {
        if (!trailLineRef.current) {
          trailLineRef.current = L.polyline(trailCoordsRef.current, {
            color: '#16a34a',
            weight: 5,
            opacity: 0.9,
            lineCap: 'round',
            lineJoin: 'round',
          }).addTo(map);
        } else {
          trailLineRef.current.setLatLngs(trailCoordsRef.current);
        }
      }

      if (typeof volunteerLocation.accuracy === 'number' && volunteerLocation.accuracy > 0) {
        const radius = Math.min(volunteerLocation.accuracy, 500);
        if (!accuracyCircleRef.current) {
          accuracyCircleRef.current = L.circle(pos, {
            radius,
            color: '#16a34a',
            weight: 1.5,
            opacity: 0.5,
            fillColor: '#22c55e',
            fillOpacity: 0.14,
          }).addTo(map);
        } else {
          accuracyCircleRef.current.setLatLng(pos);
          accuracyCircleRef.current.setRadius(radius);
        }
      } else if (accuracyCircleRef.current) {
        map.removeLayer(accuracyCircleRef.current);
        accuracyCircleRef.current = null;
      }

      if (!volunteerMarkerRef.current) {
        volunteerMarkerRef.current = L.marker(pos, {
          icon: createPinIcon('🛵', '#16a34a', 'Live', false),
          zIndexOffset: 1000,
        })
          .bindPopup(popupHtml)
          .addTo(map);
        map.setView(pos, Math.max(map.getZoom(), 15), { animate: true });
      } else {
        volunteerMarkerRef.current.setLatLng(pos);
        volunteerMarkerRef.current.setPopupContent(popupHtml);
        if (followVolunteerRef.current && moved) {
          map.panTo(pos, { animate: true, duration: 0.6 });
        }
      }
    } else {
      if (volunteerMarkerRef.current) {
        map.removeLayer(volunteerMarkerRef.current);
        volunteerMarkerRef.current = null;
      }
      if (accuracyCircleRef.current) {
        map.removeLayer(accuracyCircleRef.current);
        accuracyCircleRef.current = null;
      }
      if (trailLineRef.current) {
        map.removeLayer(trailLineRef.current);
        trailLineRef.current = null;
      }
      trailCoordsRef.current = [];
      followVolunteerRef.current = true;
    }
  }, [volunteerLocation]);

  const handleRecenterVolunteer = () => {
    const map = mapInstanceRef.current;
    if (
      map &&
      volunteerLocation?.isSharing &&
      volunteerLocation?.lat != null &&
      volunteerLocation?.lng != null
    ) {
      followVolunteerRef.current = true;
      map.setView([volunteerLocation.lat, volunteerLocation.lng], Math.max(map.getZoom(), 16), {
        animate: true,
      });
      volunteerMarkerRef.current?.openPopup();
    }
  };

  return (
    <div style={{ position: 'relative' }}>
      <div
        ref={mapContainerRef}
        style={{
          height,
          width: '100%',
          borderRadius: 'var(--radius-md, 12px)',
          border: '1px solid var(--border-color)',
          zIndex: 1,
          overflow: 'hidden',
        }}
      />
      {volunteerLocation?.isSharing &&
        volunteerLocation?.lat != null &&
        volunteerLocation?.lng != null && (
          <button
            type="button"
            onClick={handleRecenterVolunteer}
            style={{
              position: 'absolute',
              top: '12px',
              right: '12px',
              zIndex: 400,
              backgroundColor: 'rgba(15, 23, 42, 0.88)',
              color: '#ffffff',
              border: '1px solid rgba(255, 255, 255, 0.25)',
              borderRadius: '999px',
              padding: '0.35rem 0.75rem',
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Locate Volunteer
          </button>
        )}
    </div>
  );
}

export default DeliveryMap;
