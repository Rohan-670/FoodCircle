import {
  INITIAL_DONATIONS,
  INITIAL_VOLUNTEER_TASKS,
  INITIAL_ADMIN_VERIFICATIONS,
  INITIAL_AUDIT_LOGS,
  VERIFIED_FOOD_BANKS,
  DONOR_BASELINE_LEDGER,
} from './mockData.js';

const DONATIONS_KEY = 'fc_donations_v5';
const REQUESTS_KEY = 'fc_requests_v5';
const DELIVERIES_KEY = 'fc_deliveries_v5';
const VERIFICATIONS_KEY = 'fc_verifications_v5';
const AUDIT_LOGS_KEY = 'fc_audit_logs_v5';
const LEADERBOARD_KEY = 'fc_leaderboard_v5';
const NGOS_KEY = 'fc_ngos_v5';
const DB_SYNC_FLAG_KEY = 'fc_db_synced_v5';

function loadOrInit(key, defaultData) {
  try {
    const item = localStorage.getItem(key);
    if (item) return JSON.parse(item);
  } catch {
    // fallback in non-browser or restricted environments
  }
  return defaultData;
}

function save(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('fc-store-updated', { detail: { key } }));
    }
  } catch {
    // fallback
  }
}

export function getStoredDonations() {
  return loadOrInit(DONATIONS_KEY, INITIAL_DONATIONS);
}

export function addStoredDonation(donation) {
  const list = getStoredDonations();
  const enriched = {
    lat: 12.9716 + (Math.random() - 0.5) * 0.03,
    lng: 77.5946 + (Math.random() - 0.5) * 0.03,
    weightKg: donation.weightKg || Math.round((Number(donation.quantity) || 10) * 0.45),
    donorType: donation.donorType || 'Commercial Kitchen',
    donorVerified: true,
    ...donation,
  };
  const updated = [enriched, ...list];
  save(DONATIONS_KEY, updated);
  return updated;
}

export function updateStoredDonationStatus(id, status) {
  const list = getStoredDonations();
  const updated = list.map((d) => (d.id === id ? { ...d, status } : d));
  save(DONATIONS_KEY, updated);
  return updated;
}

export function getStoredRequests() {
  const initial = [
    {
      id: 'req-1',
      donationId: 'fc-batch-101',
      batch: 'Vegetable Pulao & Lentil Curry Trays',
      ngoName: 'Asha Kiran Food Relief Hub',
      servings: 65,
      sla: '~25 mins',
      status: 'PENDING',
    },
    {
      id: 'req-2',
      donationId: 'fc-batch-102',
      batch: 'Whole-Grain Artisan Loaves & Rolls',
      ngoName: 'Annapurna Relief Food Bank',
      servings: 40,
      sla: '~35 mins',
      status: 'PENDING',
    },
  ];
  return loadOrInit(REQUESTS_KEY, initial);
}

export function addStoredRequest(request) {
  const list = getStoredRequests();
  // Prevent duplicate pending requests for the same batch & NGO
  const exists = list.some(
    (r) => r.batch === request.batch && r.ngoName === request.ngoName && r.status !== 'REJECTED'
  );
  if (exists) return list;
  const updated = [request, ...list];
  save(REQUESTS_KEY, updated);
  return updated;
}

export function updateStoredRequest(id, status) {
  const list = getStoredRequests();
  const updated = list.map((r) => (r.id === id ? { ...r, status } : r));
  save(REQUESTS_KEY, updated);
  return updated;
}

export function getStoredDeliveries() {
  return loadOrInit(DELIVERIES_KEY, INITIAL_VOLUNTEER_TASKS);
}

export function createDeliveryFromAcceptance(donation, ngoName) {
  const deliveries = getStoredDeliveries();
  const alreadyExists = deliveries.some((t) => t.title === donation.title && t.ngoName === ngoName);
  if (alreadyExists) return deliveries;

  const targetNgo =
    VERIFIED_FOOD_BANKS.find((fb) => ngoName.toLowerCase().includes(fb.name.split(' ')[0].toLowerCase())) ||
    VERIFIED_FOOD_BANKS[0];

  const newTask = {
    id: `task-${Date.now()}`,
    title: donation.title,
    donorName: donation.donorName,
    ngoName,
    pickupAddress: donation.pickupAddress,
    deliveryAddress: targetNgo.address,
    pickupLat: donation.lat || 12.9719,
    pickupLng: donation.lng || 77.6012,
    deliveryLat: targetNgo.lat,
    deliveryLng: targetNgo.lng,
    distanceKm: donation.distanceKm || 2.4,
    etaMinutes: donation.slaMinutes || 18,
    category: donation.category,
    status: 'PENDING_VOLUNTEER',
    timelineStep: 0,
  };

  const updated = [newTask, ...deliveries];
  save(DELIVERIES_KEY, updated);
  return updated;
}

export function updateStoredDelivery(id, updates) {
  const list = getStoredDeliveries();
  const updated = list.map((t) => (t.id === id ? { ...t, ...updates } : t));
  save(DELIVERIES_KEY, updated);
  return updated;
}

export function getStoredVerifications() {
  return loadOrInit(VERIFICATIONS_KEY, INITIAL_ADMIN_VERIFICATIONS);
}

export function updateStoredVerification(id, status) {
  const list = getStoredVerifications();
  const updated = list.map((v) => (v.id === id ? { ...v, status } : v));
  save(VERIFICATIONS_KEY, updated);
  return updated;
}

export function getStoredAuditLogs() {
  return loadOrInit(AUDIT_LOGS_KEY, INITIAL_AUDIT_LOGS);
}

export function addStoredAuditLog(action, target, admin = 'System Administrator') {
  const list = getStoredAuditLogs();
  const newEntry = {
    id: `aud-${Date.now()}`,
    action,
    target,
    admin,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };
  const updated = [newEntry, ...list];
  save(AUDIT_LOGS_KEY, updated);
  return updated;
}

/**
 * Dynamically computes NGO match recommendations for all active surplus batches.
 */
export function getDynamicNgoRecommendations() {
  const donations = getStoredDonations().filter(
    (d) => d.status === 'AVAILABLE' || d.status === 'REQUESTED'
  );

  return donations.map((d) => {
    const dist = d.distanceKm || 2.5;
    const distanceScore = Math.max(40, Math.round(100 - dist * 8));
    const categoryScore = d.category === 'Cooked Meals' || d.category === 'Bakery & Bread' ? 100 : 88;
    const quantityScore = Math.min(100, Math.max(60, Math.round((Number(d.quantity) / 60) * 100)));
    const urgencyScore = d.urgency === 'CRITICAL' ? 100 : d.urgency === 'HIGH' ? 88 : 70;
    const capacityScore = 92;

    const totalScore = Math.round(
      distanceScore * 0.3 +
        categoryScore * 0.2 +
        quantityScore * 0.2 +
        urgencyScore * 0.15 +
        capacityScore * 0.15
    );

    return {
      id: `rec-${d.id}`,
      donation: d,
      score: totalScore,
      distanceKm: dist,
      breakdown: {
        distance: distanceScore,
        category: categoryScore,
        quantity: quantityScore,
        urgency: urgencyScore,
        capacity: capacityScore,
      },
      reasons: [
        `${dist} km from your Central Ward distribution center`,
        `Matches category: ${d.category} (${d.dietary})`,
        `${d.quantity} ${d.unit} available within storage buffer`,
        `${d.hoursRemaining}h remaining before safe collection deadline`,
      ],
    };
  }).sort((a, b) => b.score - a.score);
}

/**
 * Computes the live Donor Leaderboard sorted descending by total servings donated.
 * Automatically incorporates new batches posted by any donor organization.
 */
export function getDonorLeaderboard(categoryFilter = 'ALL') {
  const dbSynced = loadOrInit(DB_SYNC_FLAG_KEY, false);
  const dbLeaders = loadOrInit(LEADERBOARD_KEY, null);
  if (dbSynced && Array.isArray(dbLeaders) && dbLeaders.length > 0) {
    const filtered =
      categoryFilter === 'ALL'
        ? dbLeaders
        : dbLeaders.filter((item) => item.primaryCategory === categoryFilter);
    return filtered
      .sort((a, b) => b.totalServings - a.totalServings || b.totalKg - a.totalKg)
      .map((item, idx) => ({ ...item, rank: idx + 1 }));
  }

  const donations = getStoredDonations();
  const map = new Map();

  // Baseline verified contributors used only before first DB hydration
  for (const entry of DONOR_BASELINE_LEDGER) {
    if (categoryFilter !== 'ALL' && entry.primaryCategory !== categoryFilter) {
      continue;
    }
    map.set(entry.donorName, {
      donorName: entry.donorName,
      donorType: entry.donorType,
      city: entry.city,
      totalServings: entry.baseServings,
      totalKg: entry.baseKg,
      totalBatches: entry.baseBatches,
      verified: entry.verified,
      badge: entry.badge,
      primaryCategory: entry.primaryCategory,
      recentBatchTitle: null,
    });
  }

  // Merge live donations from store
  for (const d of donations) {
    if (categoryFilter !== 'ALL' && d.category !== categoryFilter) {
      continue;
    }
    const qty = Number(d.quantity) || 0;
    const kg = Number(d.weightKg) || Math.round(qty * 0.45);
    const existing = map.get(d.donorName);
    if (existing) {
      existing.totalServings += qty;
      existing.totalKg += kg;
      existing.totalBatches += 1;
      if (!existing.recentBatchTitle) existing.recentBatchTitle = d.title;
    } else {
      map.set(d.donorName, {
        donorName: d.donorName,
        donorType: d.donorType || 'Community Donor',
        city: d.pickupAddress?.split(',').slice(-1)[0]?.trim() || 'Bengaluru',
        totalServings: qty,
        totalKg: kg,
        totalBatches: 1,
        verified: Boolean(d.donorVerified),
        badge: qty >= 100 ? 'Rising Impact Star' : 'Active Contributor',
        primaryCategory: d.category || 'Cooked Meals',
        recentBatchTitle: d.title,
      });
    }
  }

  return Array.from(map.values())
    .sort((a, b) => b.totalServings - a.totalServings || b.totalKg - a.totalKg)
    .map((item, idx) => ({
      ...item,
      rank: idx + 1,
    }));
}

export function getStoredNgos() {
  return loadOrInit(NGOS_KEY, VERIFIED_FOOD_BANKS);
}

/**
 * Hydrates frontend store directly from the live SQLite database via /api/v1/catalog/*.
 */
export async function syncFromDatabase() {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return false;
  const apiBase = import.meta.env.VITE_API_BASE_URL || '/api/v1';
  try {
    const [donRes, delRes, reqRes, ngoRes, lbRes] = await Promise.all([
      fetch(`${apiBase}/catalog/donations`),
      fetch(`${apiBase}/catalog/deliveries`),
      fetch(`${apiBase}/catalog/requests`),
      fetch(`${apiBase}/catalog/ngos`),
      fetch(`${apiBase}/catalog/leaderboard`),
    ]);

    if (!donRes.ok || !lbRes.ok) return false;

    const [donJson, delJson, reqJson, ngoJson, lbJson] = await Promise.all([
      donRes.json(),
      delRes.ok ? delRes.json() : Promise.resolve(null),
      reqRes.ok ? reqRes.json() : Promise.resolve(null),
      ngoRes.ok ? ngoRes.json() : Promise.resolve(null),
      lbRes.json(),
    ]);

    if (donJson?.data?.donations?.length) {
      save(DONATIONS_KEY, donJson.data.donations);
    }
    if (delJson?.data?.deliveries?.length) {
      save(DELIVERIES_KEY, delJson.data.deliveries);
    }
    if (reqJson?.data?.requests?.length) {
      save(REQUESTS_KEY, reqJson.data.requests);
    }
    if (ngoJson?.data?.ngos?.length) {
      save(NGOS_KEY, ngoJson.data.ngos);
    }
    if (lbJson?.data?.leaderboard?.length) {
      save(LEADERBOARD_KEY, lbJson.data.leaderboard);
      save(DB_SYNC_FLAG_KEY, true);
    }

    window.dispatchEvent(new CustomEvent('fc-store-updated', { detail: { key: 'db_sync' } }));
    return true;
  } catch {
    return false;
  }
}
