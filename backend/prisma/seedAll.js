const dotenv = require('dotenv');
const { PrismaClient } = require('@prisma/client');
const { hashPassword } = require('../src/utils/password');

dotenv.config();

const prisma = new PrismaClient();

async function ensureDonor({ email, fullName, phone, orgName, businessType, address, lat, lng }) {
  const passwordHash = await hashPassword('FoodCircle123!');
  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      passwordHash,
      fullName,
      phone,
      role: 'DONOR',
      isActive: true,
    },
  });

  return prisma.donorProfile.upsert({
    where: { userId: user.id },
    update: { organizationName: orgName, businessType, address, latitude: lat, longitude: lng, isVerified: true, verificationStatus: 'APPROVED' },
    create: {
      userId: user.id,
      organizationName: orgName,
      businessType,
      address,
      latitude: lat,
      longitude: lng,
      isVerified: true,
      verificationStatus: 'APPROVED',
    },
  });
}

async function ensureNgo({ email, fullName, phone, orgName, regNo, address, serviceArea, lat, lng, capacity }) {
  const passwordHash = await hashPassword('FoodCircle123!');
  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      passwordHash,
      fullName,
      phone,
      role: 'NGO',
      isActive: true,
    },
  });

  return prisma.nGOProfile.upsert({
    where: { userId: user.id },
    update: { organizationName: orgName, contactPerson: fullName, address, serviceArea, latitude: lat, longitude: lng, capacity, isVerified: true, verificationStatus: 'APPROVED' },
    create: {
      userId: user.id,
      organizationName: orgName,
      contactPerson: fullName,
      registrationNumber: regNo,
      address,
      serviceArea,
      latitude: lat,
      longitude: lng,
      capacity,
      preferredCategories: ['Cooked Meals', 'Bakery & Bread', 'Fresh Produce'],
      isVerified: true,
      verificationStatus: 'APPROVED',
    },
  });
}

async function main() {
  console.log('🌱 Seeding FoodCircle SQLite database...');

  // 1. Seed Donors
  const saffron = await ensureDonor({
    email: 'donor@saffron.com',
    fullName: 'Ananya Sharma',
    phone: '+91 98765 43210',
    orgName: 'Saffron Courtyard Banquets',
    businessType: 'Hotel & Banquets',
    address: '42 Residency Road, Central Ward, Bengaluru',
    lat: 12.9719,
    lng: 77.6012,
  });

  const metro = await ensureDonor({
    email: 'donor@metrocold.com',
    fullName: 'Vikram Nair',
    phone: '+91 98450 11223',
    orgName: 'Metro Cold Chain Express',
    businessType: 'Cold-Chain Distributor',
    address: '112 Outer Ring Road, Koramangala, Bengaluru',
    lat: 12.9352,
    lng: 77.6245,
  });

  const greenfield = await ensureDonor({
    email: 'donor@greenfield.com',
    fullName: 'Kavitha Rao',
    phone: '+91 98801 33445',
    orgName: 'Greenfield Grocers Wholesale',
    businessType: 'Wholesale Market',
    address: '88 Cooperative Market Yard, Malleswaram, Bengaluru',
    lat: 13.0031,
    lng: 77.5643,
  });

  const hearthstone = await ensureDonor({
    email: 'donor@hearthstone.com',
    fullName: 'Arjun Shetty',
    phone: '+91 97400 55667',
    orgName: 'Hearthstone Bakehouse',
    businessType: 'Artisan Bakery',
    address: '19 Maple Avenue, Indiranagar, Bengaluru',
    lat: 12.9784,
    lng: 77.6408,
  });

  const oberoi = await ensureDonor({
    email: 'donor@oberoikitchens.com',
    fullName: 'Meera Menon',
    phone: '+91 99001 77889',
    orgName: 'Oberoi Grand Kitchens',
    businessType: 'Hospitality',
    address: '37 MG Road, Central Ward, Bengaluru',
    lat: 12.9732,
    lng: 77.6197,
  });

  const namma = await ensureDonor({
    email: 'donor@nammafresh.com',
    fullName: 'Suresh Gowda',
    phone: '+91 96112 99001',
    orgName: 'Namma Fresh Supermart',
    businessType: 'Retail Grocery',
    address: '14 4th Block, Jayanagar, Bengaluru',
    lat: 12.9299,
    lng: 77.5824,
  });

  // 2. Seed Verified NGOs
  const ashaKiran = await ensureNgo({
    email: 'ngo@ashakiran.org',
    fullName: 'Rohan Mehta',
    phone: '+91 98111 22334',
    orgName: 'Asha Kiran Food Relief Hub',
    regNo: 'NGO-BLR-2026-001',
    address: '18 St. Marks Road, Central Ward, Bengaluru',
    serviceArea: 'Central Ward',
    lat: 12.9612,
    lng: 77.5892,
    capacity: 1650,
  });

  const annapurna = await ensureNgo({
    email: 'ngo@annapurna.org',
    fullName: 'Priya Iyer',
    phone: '+91 98222 33445',
    orgName: 'Annapurna Relief Food Bank',
    regNo: 'NGO-BLR-2026-002',
    address: '88 Mission Road, South Zone, Bengaluru',
    serviceArea: 'South Zone',
    lat: 12.9592,
    lng: 77.5965,
    capacity: 2800,
  });

  await ensureNgo({
    email: 'ngo@sevadeep.org',
    fullName: 'Deepak Kulkarni',
    phone: '+91 98333 44556',
    orgName: 'Seva Deep Children Orphanage Network',
    regNo: 'NGO-BLR-2026-003',
    address: '24 Sunshine Enclave, East District, Bengaluru',
    serviceArea: 'East District',
    lat: 12.9822,
    lng: 77.6380,
    capacity: 800,
  });

  // 3. Seed Volunteer
  const volPassword = await hashPassword('FoodCircle123!');
  const volUser = await prisma.user.upsert({
    where: { email: 'volunteer@foodcircle.org' },
    update: {},
    create: {
      email: 'volunteer@foodcircle.org',
      passwordHash: volPassword,
      fullName: 'Charlie Verma',
      phone: '+91 99000 11223',
      role: 'VOLUNTEER',
      isActive: true,
    },
  });

  const volunteer = await prisma.volunteerProfile.upsert({
    where: { userId: volUser.id },
    update: {},
    create: {
      userId: volUser.id,
      address: 'Central Ward, Bengaluru',
      serviceArea: 'Central & South Wards',
      vehicleType: 'Two-Wheeler Thermal Carrier',
      isAvailable: true,
      currentLatitude: 12.9685,
      currentLongitude: 77.5962,
    },
  });

  // 4. Seed Real Donations (only if empty to stay idempotent)
  const existingDonations = await prisma.donation.count();
  if (existingDonations === 0) {
    const now = Date.now();
    const hr = 60 * 60 * 1000;

    const d1 = await prisma.donation.create({
      data: {
        donorId: saffron.id,
        title: 'Vegetable Pulao & Lentil Curry Trays',
        description: 'Pure Veg freshly prepared banquet meal trays.',
        foodCategory: 'Cooked Meals',
        quantity: 65,
        unit: 'servings',
        preparedAt: new Date(now - 1 * hr),
        expiresAt: new Date(now + 3 * hr),
        pickupAddress: saffron.address,
        latitude: saffron.latitude,
        longitude: saffron.longitude,
        packagingInfo: 'Sealed food-grade aluminum pans',
        allergenInfo: 'Contains dairy (ghee)',
        storageRequirements: '64°C Hot Holding',
        status: 'AVAILABLE',
      },
    });

    // Historical delivered batch for realistic leaderboard totals in DB
    await prisma.donation.create({
      data: {
        donorId: saffron.id,
        title: 'Corporate Lunch Surplus Trays (Annual Archive)',
        description: 'Pure Veg verified historical rescue volume.',
        foodCategory: 'Cooked Meals',
        quantity: 4215,
        unit: 'servings',
        preparedAt: new Date(now - 72 * hr),
        expiresAt: new Date(now - 68 * hr),
        pickupAddress: saffron.address,
        latitude: saffron.latitude,
        longitude: saffron.longitude,
        storageRequirements: 'Hot Holding (>60°C)',
        status: 'DELIVERED',
      },
    });

    const d2 = await prisma.donation.create({
      data: {
        donorId: hearthstone.id,
        title: 'Whole-Grain Artisan Loaves & Rolls',
        description: 'Freshly baked vegetarian loaves packed in kraft sleeves.',
        foodCategory: 'Bakery & Bread',
        quantity: 40,
        unit: 'loaves',
        preparedAt: new Date(now - 4 * hr),
        expiresAt: new Date(now + 18 * hr),
        pickupAddress: hearthstone.address,
        latitude: hearthstone.latitude,
        longitude: hearthstone.longitude,
        packagingInfo: 'Kraft paper sleeves',
        allergenInfo: 'Contains wheat & sesame',
        storageRequirements: 'Ambient Dry (22°C)',
        status: 'REQUESTED',
      },
    });

    await prisma.donation.create({
      data: {
        donorId: hearthstone.id,
        title: 'Daily Bakery Distribution Archive',
        description: 'Verified historical bakery donations.',
        foodCategory: 'Bakery & Bread',
        quantity: 2110,
        unit: 'loaves',
        preparedAt: new Date(now - 96 * hr),
        expiresAt: new Date(now - 72 * hr),
        pickupAddress: hearthstone.address,
        latitude: hearthstone.latitude,
        longitude: hearthstone.longitude,
        storageRequirements: 'Ambient Dry',
        status: 'DELIVERED',
      },
    });

    await prisma.donation.create({
      data: {
        donorId: greenfield.id,
        title: 'Fresh Produce: Tomatoes, Spinach & Apples',
        description: 'Pure Veg farm-fresh surplus produce crates.',
        foodCategory: 'Fresh Produce',
        quantity: 35,
        unit: 'kg',
        preparedAt: new Date(now - 2 * hr),
        expiresAt: new Date(now + 36 * hr),
        pickupAddress: greenfield.address,
        latitude: greenfield.latitude,
        longitude: greenfield.longitude,
        packagingInfo: 'Ventilated reusable crates',
        storageRequirements: 'Cool Ambient (18°C)',
        status: 'AVAILABLE',
      },
    });

    await prisma.donation.create({
      data: {
        donorId: greenfield.id,
        title: 'Market Yard Surplus Produce Archive',
        description: 'Pure Veg verified historical produce volume.',
        foodCategory: 'Fresh Produce',
        quantity: 3385,
        unit: 'kg',
        preparedAt: new Date(now - 120 * hr),
        expiresAt: new Date(now - 96 * hr),
        pickupAddress: greenfield.address,
        latitude: greenfield.latitude,
        longitude: greenfield.longitude,
        storageRequirements: 'Cool Ambient',
        status: 'DELIVERED',
      },
    });

    const d4 = await prisma.donation.create({
      data: {
        donorId: metro.id,
        title: 'Packaged UHT Toned Milk & Yogurt Cups',
        description: 'Factory-sealed chilled dairy packs.',
        foodCategory: 'Dairy & Beverages',
        quantity: 80,
        unit: 'packs',
        preparedAt: new Date(now - 3 * hr),
        expiresAt: new Date(now + 6 * hr),
        pickupAddress: metro.address,
        latitude: metro.latitude,
        longitude: metro.longitude,
        packagingInfo: 'Insulated cold totes',
        allergenInfo: 'Contains dairy',
        storageRequirements: 'Cold Chain (<5°C)',
        status: 'ACCEPTED',
      },
    });

    await prisma.donation.create({
      data: {
        donorId: metro.id,
        title: 'Cold-Chain Dairy Rescue Archive',
        description: 'Verified historical dairy rescue volume.',
        foodCategory: 'Dairy & Beverages',
        quantity: 3810,
        unit: 'packs',
        preparedAt: new Date(now - 140 * hr),
        expiresAt: new Date(now - 120 * hr),
        pickupAddress: metro.address,
        latitude: metro.latitude,
        longitude: metro.longitude,
        storageRequirements: 'Cold Chain (<5°C)',
        status: 'DELIVERED',
      },
    });

    await prisma.donation.create({
      data: {
        donorId: oberoi.id,
        title: 'Hospitality Banquet Rescue Archive',
        description: 'Pure Veg verified historical cooked meals.',
        foodCategory: 'Cooked Meals',
        quantity: 1940,
        unit: 'servings',
        preparedAt: new Date(now - 150 * hr),
        expiresAt: new Date(now - 146 * hr),
        pickupAddress: oberoi.address,
        latitude: oberoi.latitude,
        longitude: oberoi.longitude,
        storageRequirements: 'Hot Holding (>60°C)',
        status: 'DELIVERED',
      },
    });

    await prisma.donation.create({
      data: {
        donorId: namma.id,
        title: 'Retail Grocery Fresh Rescue Archive',
        description: 'Pure Veg verified historical produce.',
        foodCategory: 'Fresh Produce',
        quantity: 1460,
        unit: 'kg',
        preparedAt: new Date(now - 160 * hr),
        expiresAt: new Date(now - 130 * hr),
        pickupAddress: namma.address,
        latitude: namma.latitude,
        longitude: namma.longitude,
        storageRequirements: 'Cool Ambient',
        status: 'DELIVERED',
      },
    });

    // 5. Seed Requests
    await prisma.donationRequest.create({
      data: {
        donationId: d1.id,
        ngoId: ashaKiran.id,
        requestedQuantity: 65,
        notes: 'Ready for evening shelter dinner service.',
        status: 'PENDING',
      },
    });

    await prisma.donationRequest.create({
      data: {
        donationId: d2.id,
        ngoId: annapurna.id,
        requestedQuantity: 40,
        notes: 'Dry storage confirmed.',
        status: 'PENDING',
      },
    });

    // 6. Seed Active Deliveries
    await prisma.delivery.create({
      data: {
        donationId: d1.id,
        ngoId: ashaKiran.id,
        volunteerId: volunteer.id,
        status: 'IN_TRANSIT',
        pickupAddress: saffron.address,
        pickupLatitude: saffron.latitude,
        pickupLongitude: saffron.longitude,
        deliveryAddress: ashaKiran.address,
        deliveryLatitude: ashaKiran.latitude,
        deliveryLongitude: ashaKiran.longitude,
        estimatedArrivalMinutes: 11,
      },
    });

    await prisma.delivery.create({
      data: {
        donationId: d4.id,
        ngoId: annapurna.id,
        status: 'PENDING_VOLUNTEER',
        pickupAddress: metro.address,
        pickupLatitude: metro.latitude,
        pickupLongitude: metro.longitude,
        deliveryAddress: annapurna.address,
        deliveryLatitude: annapurna.latitude,
        deliveryLongitude: annapurna.longitude,
        estimatedArrivalMinutes: 16,
      },
    });

    // 7. Seed Audit Log
    await prisma.auditLog.create({
      data: {
        adminId: 'system-seed',
        action: 'ORGANIZATION_VERIFIED',
        targetType: 'NGO',
        targetId: ashaKiran.id,
        details: { organization: ashaKiran.organizationName },
      },
    });
  }

  const [users, donations, ngos, deliveries, requests] = await Promise.all([
    prisma.user.count(),
    prisma.donation.count(),
    prisma.nGOProfile.count(),
    prisma.delivery.count(),
    prisma.donationRequest.count(),
  ]);
  console.log(`✅ Database seeded! Users: ${users}, NGOs: ${ngos}, Donations: ${donations}, Requests: ${requests}, Deliveries: ${deliveries}`);
}

main()
  .catch((err) => {
    console.error('❌ Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
