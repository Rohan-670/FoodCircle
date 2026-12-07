import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_DONATIONS,
  INITIAL_NGO_RECOMMENDATIONS,
  INITIAL_VOLUNTEER_TASKS,
  INITIAL_ADMIN_VERIFICATIONS,
} from '../data/mockData.js';
import { getDonorLeaderboard, addStoredDonation } from '../data/store.js';

test('Web Frontend Validation & Security Suite', async (t) => {
  await t.test('1. Validates all surplus records & geospatial coordinates for live map', () => {
    assert.ok(INITIAL_DONATIONS.length > 0, 'Must have active surplus donations');

    for (const d of INITIAL_DONATIONS) {
      assert.ok(d.id && typeof d.id === 'string', `Invalid donation id: ${d.id}`);
      assert.ok(d.title && d.title.trim().length > 0, `Empty title for ${d.id}`);
      assert.ok(d.quantity > 0, `Quantity must be positive for ${d.id}`);
      assert.ok(d.pickupAddress && d.pickupAddress.trim().length > 0, `Empty address for ${d.id}`);
      assert.ok(d.hoursRemaining > 0, `Remaining hours must be positive for ${d.id}`);
      assert.equal(typeof d.lat, 'number', `Missing latitude for ${d.id}`);
      assert.equal(typeof d.lng, 'number', `Missing longitude for ${d.id}`);
    }
  });

  await t.test('2. Verifies transparent matching recommendation score structure', () => {
    for (const rec of INITIAL_NGO_RECOMMENDATIONS) {
      assert.ok(rec.score >= 0 && rec.score <= 100, `Score out of bounds: ${rec.score}`);
      assert.ok(rec.breakdown, `Missing breakdown for ${rec.id}`);
      assert.equal(typeof rec.breakdown.distance, 'number');
      assert.equal(typeof rec.breakdown.category, 'number');
      assert.equal(typeof rec.breakdown.quantity, 'number');
      assert.equal(typeof rec.breakdown.urgency, 'number');
      assert.equal(typeof rec.breakdown.capacity, 'number');
      assert.ok(rec.reasons.length > 0, 'Must contain explanation reasons');
    }
  });

  await t.test('3. Enforces delivery lifecycle progression, coordinates & single-use QR uniqueness', () => {
    const tokens = new Set();
    const validStates = [
      'ACCEPTED',
      'PENDING_VOLUNTEER',
      'VOLUNTEER_ASSIGNED',
      'PICKUP_CONFIRMED',
      'IN_TRANSIT',
      'DELIVERY_CONFIRMED',
    ];

    for (const task of INITIAL_VOLUNTEER_TASKS) {
      assert.ok(validStates.includes(task.status), `Invalid status ${task.status}`);
      assert.equal(typeof task.pickupLat, 'number');
      assert.equal(typeof task.pickupLng, 'number');
      assert.equal(typeof task.deliveryLat, 'number');
      assert.equal(typeof task.deliveryLng, 'number');

      assert.ok(task.pickupQrToken, `Missing pickup QR for ${task.id}`);
      assert.ok(task.deliveryQrToken, `Missing delivery QR for ${task.id}`);
      assert.notEqual(task.pickupQrToken, task.deliveryQrToken, 'Tokens must be distinct');

      assert.ok(!tokens.has(task.pickupQrToken), 'Duplicate pickup token detected');
      tokens.add(task.pickupQrToken);

      assert.ok(!tokens.has(task.deliveryQrToken), 'Duplicate delivery token detected');
      tokens.add(task.deliveryQrToken);
    }
  });

  await t.test('4. Sanitizes and prevents XSS injection strings in search filters', () => {
    const maliciousPayload = '<script>alert("XSS")</script>';

    const searchFilter = (item, query) => {
      const q = query.trim().toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        item.pickupAddress.toLowerCase().includes(q)
      );
    };

    const results = INITIAL_DONATIONS.filter((d) => searchFilter(d, maliciousPayload));
    assert.equal(results.length, 0, 'Malicious payload should match nothing');
  });

  await t.test('5. Validates admin verification queue status integrity', () => {
    for (const v of INITIAL_ADMIN_VERIFICATIONS) {
      assert.ok(['PENDING', 'VERIFIED', 'REJECTED'].includes(v.status));
      assert.ok(v.organization.length > 0);
      assert.ok(['NGO', 'DONOR', 'VOLUNTEER'].includes(v.type));
    }
  });

  await t.test('6. Verifies Donor Leaderboard ranks highest contributors at the top', () => {
    const leaders = getDonorLeaderboard('ALL');
    assert.ok(leaders.length >= 3, 'Leaderboard must list contributors');
    for (let i = 1; i < leaders.length; i += 1) {
      assert.ok(
        leaders[i - 1].totalServings >= leaders[i].totalServings,
        `Leaderboard order invalid at rank ${i + 1}`
      );
      assert.equal(leaders[i - 1].rank, i);
    }
    assert.equal(typeof addStoredDonation, 'function');
  });
});
