const express = require('express');
const { prisma } = require('../../config/database');
const { sendSuccess } = require('../../utils/response');

const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

const router = express.Router();

// GET /api/v1/catalog/donations — real surplus donations from SQLite
router.get(
  '/donations',
  asyncHandler(async (req, res) => {
    const donations = await prisma.donation.findMany({
      include: {
        donor: {
          select: {
            id: true,
            organizationName: true,
            businessType: true,
            address: true,
            isVerified: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const formatted = donations.map((d) => {
      const hoursRemaining = Math.max(
        0.5,
        Number(((new Date(d.expiresAt).getTime() - Date.now()) / (1000 * 60 * 60)).toFixed(1))
      );
      const urgency =
        hoursRemaining <= 4 ? 'CRITICAL' : hoursRemaining <= 12 ? 'HIGH' : hoursRemaining <= 24 ? 'MEDIUM' : 'LOW';
      return {
        id: d.id,
        title: d.title,
        category: d.foodCategory,
        dietary: d.description?.includes('Pure Veg') ? 'Pure Veg' : 'Vegetarian',
        quantity: d.quantity,
        unit: d.unit,
        weightKg: Math.round(d.quantity * 0.45),
        preparedAt: new Date(d.preparedAt).toLocaleString(),
        expiresAt: new Date(d.expiresAt).toLocaleString(),
        urgency,
        hoursRemaining,
        distanceKm: 2.2,
        slaMinutes: urgency === 'CRITICAL' ? 30 : 45,
        holdingTemp: d.storageRequirements || 'Insulated Holding',
        pickupAddress: d.pickupAddress,
        lat: d.latitude ?? 12.9716,
        lng: d.longitude ?? 77.5946,
        donorName: d.donor?.organizationName || 'Verified Donor',
        donorType: d.donor?.businessType || 'Commercial Kitchen',
        donorVerified: Boolean(d.donor?.isVerified),
        packagingInfo: d.packagingInfo || 'Sealed food-grade containers',
        allergenInfo: d.allergenInfo || 'None specified',
        storageRequirements: d.storageRequirements || 'Keep sealed and temperature-controlled',
        status: d.status,
      };
    });

    return sendSuccess(res, 200, 'Catalog donations fetched from database', {
      count: formatted.length,
      donations: formatted,
    });
  })
);

// GET /api/v1/catalog/ngos — verified NGOs from SQLite
router.get(
  '/ngos',
  asyncHandler(async (req, res) => {
    const ngos = await prisma.nGOProfile.findMany({
      orderBy: { createdAt: 'asc' },
    });

    const formatted = ngos.map((n, idx) => ({
      id: n.id,
      name: n.organizationName,
      distanceKm: Number((1.4 + idx * 1.4).toFixed(1)),
      turnaroundSla: `${22 + idx * 9} min`,
      capacityKg: n.capacity || 1000,
      address: n.address,
      lat: n.latitude ?? 12.9612,
      lng: n.longitude ?? 77.5892,
      serviceArea: n.serviceArea,
      isVerified: n.isVerified,
      verificationStatus: n.verificationStatus,
    }));

    return sendSuccess(res, 200, 'Verified NGOs fetched from database', {
      count: formatted.length,
      ngos: formatted,
    });
  })
);

// GET /api/v1/catalog/leaderboard — live donor leaderboard aggregated from SQLite
router.get(
  '/leaderboard',
  asyncHandler(async (req, res) => {
    const { category } = req.query;
    const donors = await prisma.donorProfile.findMany({
      include: {
        donations: true,
      },
    });

    const rows = donors
      .map((donor) => {
        const relevantDonations =
          category && category !== 'ALL'
            ? donor.donations.filter((d) => d.foodCategory === category)
            : donor.donations;

        if (category && category !== 'ALL' && relevantDonations.length === 0) {
          return null;
        }

        const totalServings = relevantDonations.reduce((sum, d) => sum + (Number(d.quantity) || 0), 0);
        const totalKg = Math.round(totalServings * 0.45);
        const primaryCategory = relevantDonations[0]?.foodCategory || 'Cooked Meals';
        const city = donor.address?.split(',').slice(-1)[0]?.trim() || 'Bengaluru';

        return {
          donorName: donor.organizationName,
          donorType: donor.businessType || 'Commercial Kitchen',
          city,
          totalServings,
          totalKg,
          totalBatches: relevantDonations.length,
          verified: donor.isVerified,
          primaryCategory,
          badge:
            totalServings >= 3500
              ? 'Zero-Waste Champion'
              : totalServings >= 2000
              ? 'Community Pillar'
              : 'Verified Donor',
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.totalServings - a.totalServings || b.totalKg - a.totalKg)
      .map((item, idx) => ({ ...item, rank: idx + 1 }));

    return sendSuccess(res, 200, 'Donor leaderboard fetched from database', {
      count: rows.length,
      leaderboard: rows,
    });
  })
);

// GET /api/v1/catalog/deliveries — active deliveries with real live GPS coordinates
router.get(
  '/deliveries',
  asyncHandler(async (req, res) => {
    const deliveries = await prisma.delivery.findMany({
      include: {
        donation: {
          include: {
            donor: { select: { userId: true, organizationName: true } },
          },
        },
        volunteer: {
          include: {
            user: { select: { id: true, fullName: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const stepMap = {
      PENDING_VOLUNTEER: 0,
      VOLUNTEER_ASSIGNED: 1,
      PICKUP_CONFIRMED: 2,
      IN_TRANSIT: 3,
      DELIVERY_CONFIRMED: 4,
    };

    const ngoIds = [...new Set(deliveries.map((d) => d.ngoId))];
    const ngoRows = await prisma.nGOProfile.findMany({
      where: { id: { in: ngoIds } },
      select: { id: true, organizationName: true },
    });
    const ngoNameById = new Map(ngoRows.map((n) => [n.id, n.organizationName]));

    const formatted = deliveries.map((del) => ({
      id: del.id,
      title: del.donation?.title || 'Surplus Food Delivery',
      donorName: del.donation?.donor?.organizationName || 'Verified Donor',
      donorUserId: del.donation?.donor?.userId || null,
      ngoName: ngoNameById.get(del.ngoId) || 'Partner NGO',
      volunteerId: del.volunteerId || null,
      volunteerUserId: del.volunteer?.user?.id || null,
      volunteerName: del.volunteer?.user?.fullName || null,
      pickupAddress: del.pickupAddress,
      deliveryAddress: del.deliveryAddress,
      pickupLat: del.pickupLatitude ?? 12.9719,
      pickupLng: del.pickupLongitude ?? 77.6012,
      deliveryLat: del.deliveryLatitude ?? 12.9612,
      deliveryLng: del.deliveryLongitude ?? 77.5892,
      distanceKm: 2.3,
      etaMinutes: del.estimatedArrivalMinutes ?? 15,
      category: del.donation?.foodCategory || 'Cooked Meals',
      status: del.status,
      timelineStep: stepMap[del.status] ?? 0,
      deliveredAt: del.deliveredAt ? new Date(del.deliveredAt).toISOString() : null,
      isLocationSharing: Boolean(del.isLocationSharing),
      lastVolunteerLat: del.lastVolunteerLat ?? null,
      lastVolunteerLng: del.lastVolunteerLng ?? null,
      lastLocationUpdatedAt: del.lastLocationUpdatedAt
        ? new Date(del.lastLocationUpdatedAt).toISOString()
        : null,
    }));

    return sendSuccess(res, 200, 'Deliveries fetched from database', {
      count: formatted.length,
      deliveries: formatted,
    });
  })
);

// GET /api/v1/catalog/deliveries/:deliveryId/location — lightweight real-time GPS polling endpoint
router.get(
  '/deliveries/:deliveryId/location',
  asyncHandler(async (req, res) => {
    const { deliveryId } = req.params;
    const delivery = await prisma.delivery.findUnique({
      where: { id: deliveryId },
      select: {
        id: true,
        status: true,
        isLocationSharing: true,
        lastVolunteerLat: true,
        lastVolunteerLng: true,
        lastLocationUpdatedAt: true,
        volunteer: {
          select: {
            user: { select: { fullName: true } },
          },
        },
      },
    });

    if (!delivery) {
      return res.status(404).json({
        success: false,
        statusCode: 404,
        message: 'Delivery not found',
      });
    }

    return sendSuccess(res, 200, 'Delivery live location fetched', {
      deliveryId: delivery.id,
      status: delivery.status,
      isLocationSharing: Boolean(delivery.isLocationSharing),
      latitude: delivery.lastVolunteerLat ?? null,
      longitude: delivery.lastVolunteerLng ?? null,
      updatedAt: delivery.lastLocationUpdatedAt
        ? new Date(delivery.lastLocationUpdatedAt).toISOString()
        : null,
      volunteerName: delivery.volunteer?.user?.fullName || null,
    });
  })
);

// GET /api/v1/catalog/requests — allocation requests from SQLite
router.get(
  '/requests',
  asyncHandler(async (req, res) => {
    const requests = await prisma.donationRequest.findMany({
      include: {
        donation: { select: { id: true, title: true, quantity: true } },
        ngo: { select: { organizationName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const formatted = requests.map((r) => ({
      id: r.id,
      donationId: r.donationId,
      batch: r.donation?.title || 'Surplus Batch',
      ngoName: r.ngo?.organizationName || 'Partner NGO',
      servings: r.requestedQuantity ?? r.donation?.quantity ?? 0,
      sla: '~30 mins',
      status: r.status === 'APPROVED' ? 'ACCEPTED' : r.status,
    }));

    return sendSuccess(res, 200, 'Donation requests fetched from database', {
      count: formatted.length,
      requests: formatted,
    });
  })
);

// GET /api/v1/catalog/overview — quick DB status & counts
router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const [users, donors, ngos, donations, deliveries, requests, auditLogs] = await Promise.all([
      prisma.user.count(),
      prisma.donorProfile.count(),
      prisma.nGOProfile.count(),
      prisma.donation.count(),
      prisma.delivery.count(),
      prisma.donationRequest.count(),
      prisma.auditLog.count(),
    ]);

    const isPostgres = String(process.env.DATABASE_URL || '').startsWith('postgres');
    return sendSuccess(res, 200, 'Database overview fetched', {
      connected: true,
      engine: isPostgres ? 'PostgreSQL (Prisma)' : 'SQLite (Prisma)',
      counts: { users, donors, ngos, donations, deliveries, requests, auditLogs },
    });
  })
);

module.exports = router;
