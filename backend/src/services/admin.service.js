const { prisma } = require('../config/database');
const { sanitizeUser } = require('../utils/userSerializer');
const notificationService = require('./notification.service');
const AppError = require('../utils/AppError');

function buildPagination(page, limit, total) {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

async function recordAuditLog(txOrPrisma, adminId, action, targetType, targetId, details = null) {
  return txOrPrisma.auditLog.create({
    data: {
      adminId,
      action,
      targetType,
      targetId,
      details,
    },
  });
}

/**
 * Admin Dashboard Metrics
 */
async function getDashboardStats() {
  const [
    totalUsers,
    totalDonors,
    totalNgos,
    totalVolunteers,
    availableDonations,
    completedDonations,
    cancelledAndExpiredDonations,
    activeDeliveries,
    pendingNgos,
    pendingDonors,
    pendingVolunteers,
    blockedUsers,
    openReports,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { role: 'DONOR' } }),
    prisma.user.count({ where: { role: 'NGO' } }),
    prisma.user.count({ where: { role: 'VOLUNTEER' } }),
    prisma.donation.count({ where: { status: { in: ['AVAILABLE', 'REQUESTED'] } } }),
    prisma.donation.count({ where: { status: 'DELIVERED' } }),
    prisma.donation.count({ where: { status: { in: ['CANCELLED', 'EXPIRED'] } } }),
    prisma.delivery.count({
      where: {
        status: {
          in: [
            'PENDING_VOLUNTEER',
            'VOLUNTEER_ASSIGNED',
            'PICKUP_CONFIRMED',
            'IN_TRANSIT',
          ],
        },
      },
    }),
    prisma.nGOProfile.count({ where: { verificationStatus: 'PENDING' } }),
    prisma.donorProfile.count({ where: { verificationStatus: 'PENDING' } }),
    prisma.volunteerProfile.count({ where: { verificationStatus: 'PENDING' } }),
    prisma.user.count({ where: { isBlockedForever: true } }),
    prisma.donationReport.count({ where: { status: 'OPEN' } }),
  ]);

  return {
    totalUsers,
    totalDonors,
    totalNgos,
    totalVolunteers,
    availableDonations,
    completedDonations,
    cancelledAndExpiredDonations,
    activeDeliveries,
    pendingVerifications: pendingNgos + pendingDonors + pendingVolunteers,
    pendingNgos,
    pendingDonors,
    pendingVolunteers,
    blockedUsers,
    openReports,
  };
}

/**
 * Paginated and filtered user list (sanitized; no passwordHash).
 */
async function listUsers({ page = 1, limit = 20, role, isActive, search } = {}) {
  const where = {};
  if (role) where.role = role;
  if (isActive !== undefined) where.isActive = isActive;
  if (search) {
    where.OR = [
      { fullName: { contains: search } },
      { email: { contains: search } },
    ];
  }

  const skip = (page - 1) * limit;
  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip,
      take: limit,
      include: {
        donorProfile: true,
        ngoProfile: true,
        volunteerProfile: true,
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.user.count({ where }),
  ]);

  return {
    users: users.map(sanitizeUser),
    pagination: buildPagination(page, limit, total),
  };
}

/**
 * Suspend or reactivate an account and record an audit log entry.
 */
async function updateUserAccountStatus(targetUserId, isActive, currentAdminId) {
  if (targetUserId === currentAdminId && !isActive) {
    throw new AppError('Administrators cannot suspend their own account.', 400);
  }

  const existing = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!existing) {
    throw new AppError('User not found.', 404);
  }

  if (existing.isBlockedForever && isActive) {
    throw new AppError('This account is permanently blocked and cannot be reactivated.', 400);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: targetUserId },
      data: { isActive },
      include: {
        donorProfile: true,
        ngoProfile: true,
        volunteerProfile: true,
      },
    });

    await recordAuditLog(
      tx,
      currentAdminId,
      isActive ? 'ACCOUNT_REACTIVATED' : 'ACCOUNT_SUSPENDED',
      'USER',
      targetUserId,
      { email: existing.email, role: existing.role, isActive }
    );

    return user;
  });

  return sanitizeUser(updated);
}

/**
 * Verify or reject an NGO with notes, verification history, and audit log.
 */
async function verifyNgoProfile(ngoId, decision, adminId) {
  const existing = await prisma.nGOProfile.findUnique({ where: { id: ngoId } });
  if (!existing) {
    throw new AppError('NGO profile not found.', 404);
  }

  const status =
    decision.status || (decision.isVerified ? 'APPROVED' : 'REJECTED');
  const isVerified = status === 'APPROVED';
  const notes = decision.notes || null;

  return prisma.$transaction(async (tx) => {
    const ngoProfile = await tx.nGOProfile.update({
      where: { id: ngoId },
      data: {
        isVerified,
        verificationStatus: status,
        verificationNotes: notes,
      },
    });

    await tx.verificationRecord.create({
      data: {
        targetType: 'NGO',
        targetProfileId: ngoId,
        status,
        notes,
        reviewedByAdminId: adminId,
      },
    });

    await recordAuditLog(
      tx,
      adminId,
      status === 'APPROVED' ? 'NGO_VERIFIED' : 'NGO_REJECTED',
      'NGO_PROFILE',
      ngoId,
      { organizationName: existing.organizationName, status, notes }
    );

    if (existing.userId) {
      await notificationService.createNotification(
        {
          userId: existing.userId,
          type: 'VERIFICATION_RESULT',
          title: `NGO Verification ${status}`,
          message: `Your NGO verification was ${status.toLowerCase()}.${
            notes ? ` Notes: ${notes}` : ''
          }`,
        },
        tx
      );
    }

    return ngoProfile;
  });
}

/**
 * Verify or reject a Donor profile with notes, verification history, and audit log.
 */
async function verifyDonorProfile(donorId, decision, adminId) {
  const existing = await prisma.donorProfile.findUnique({ where: { id: donorId } });
  if (!existing) {
    throw new AppError('Donor profile not found.', 404);
  }

  const status =
    decision.status || (decision.isVerified ? 'APPROVED' : 'REJECTED');
  const isVerified = status === 'APPROVED';
  const notes = decision.notes || null;

  return prisma.$transaction(async (tx) => {
    const donorProfile = await tx.donorProfile.update({
      where: { id: donorId },
      data: {
        isVerified,
        verificationStatus: status,
        verificationNotes: notes,
      },
    });

    await tx.verificationRecord.create({
      data: {
        targetType: 'DONOR',
        targetProfileId: donorId,
        status,
        notes,
        reviewedByAdminId: adminId,
      },
    });

    await recordAuditLog(
      tx,
      adminId,
      status === 'APPROVED' ? 'DONOR_VERIFIED' : 'DONOR_REJECTED',
      'DONOR_PROFILE',
      donorId,
      { organizationName: existing.organizationName, status, notes }
    );

    if (existing.userId) {
      await notificationService.createNotification(
        {
          userId: existing.userId,
          type: 'VERIFICATION_RESULT',
          title: `Donor Verification ${status}`,
          message: `Your Donor verification was ${status.toLowerCase()}.${
            notes ? ` Notes: ${notes}` : ''
          }`,
        },
        tx
      );
    }

    return donorProfile;
  });
}

/**
 * Paginated verification history.
 */
async function getVerificationHistory({
  page = 1,
  limit = 20,
  targetType,
  targetProfileId,
} = {}) {
  const where = {};
  if (targetType) where.targetType = targetType;
  if (targetProfileId) where.targetProfileId = targetProfileId;

  const skip = (page - 1) * limit;
  const [records, total] = await Promise.all([
    prisma.verificationRecord.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.verificationRecord.count({ where }),
  ]);

  return {
    records,
    pagination: buildPagination(page, limit, total),
  };
}

/**
 * Paginated reported donations list.
 */
async function listReports({ page = 1, limit = 20, status } = {}) {
  const where = {};
  if (status) where.status = status;

  const skip = (page - 1) * limit;
  const [reports, total] = await Promise.all([
    prisma.donationReport.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        donation: {
          select: {
            id: true,
            title: true,
            status: true,
            foodCategory: true,
            expiresAt: true,
          },
        },
      },
    }),
    prisma.donationReport.count({ where }),
  ]);

  return {
    reports,
    pagination: buildPagination(page, limit, total),
  };
}

/**
 * Admin reviews a reported donation (optionally cancelling an unsafe donation).
 */
async function reviewReport(reportId, { status, adminNotes, cancelDonation }, adminId) {
  const existing = await prisma.donationReport.findUnique({
    where: { id: reportId },
    include: { donation: true },
  });

  if (!existing) {
    throw new AppError('Donation report not found.', 404);
  }

  return prisma.$transaction(async (tx) => {
    const updatedReport = await tx.donationReport.update({
      where: { id: reportId },
      data: {
        status,
        adminNotes: adminNotes || null,
        reviewedByAdminId: adminId,
        reviewedAt: new Date(),
      },
    });

    if (
      cancelDonation &&
      existing.donation &&
      ['AVAILABLE', 'REQUESTED', 'ACCEPTED'].includes(existing.donation.status)
    ) {
      await tx.donation.update({
        where: { id: existing.donationId },
        data: { status: 'CANCELLED' },
      });
    }

    await recordAuditLog(
      tx,
      adminId,
      'DONATION_REPORT_REVIEWED',
      'DONATION_REPORT',
      reportId,
      {
        donationId: existing.donationId,
        status,
        cancelDonation: Boolean(cancelDonation),
        adminNotes: adminNotes || null,
      }
    );

    return updatedReport;
  });
}

/**
 * Paginated and filtered donations view for Admin.
 */
async function listDonations({ page = 1, limit = 20, status, foodCategory } = {}) {
  const where = {};
  if (status) where.status = status;
  if (foodCategory) {
    where.foodCategory = { contains: foodCategory };
  }

  const skip = (page - 1) * limit;
  const [donations, total] = await Promise.all([
    prisma.donation.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        donor: { select: { id: true, organizationName: true, isVerified: true } },
      },
    }),
    prisma.donation.count({ where }),
  ]);

  return {
    donations,
    pagination: buildPagination(page, limit, total),
  };
}

/**
 * Paginated and filtered deliveries view for Admin (strips raw QR tokens).
 */
async function listDeliveries({ page = 1, limit = 20, status } = {}) {
  const where = {};
  if (status) where.status = status;

  const skip = (page - 1) * limit;
  const [deliveries, total] = await Promise.all([
    prisma.delivery.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        donation: { select: { id: true, title: true, status: true } },
        volunteer: {
          select: {
            id: true,
            user: { select: { fullName: true } },
          },
        },
      },
    }),
    prisma.delivery.count({ where }),
  ]);

  const sanitized = deliveries.map(({ pickupQrToken, deliveryQrToken, ...rest }) => rest);

  return {
    deliveries: sanitized,
    pagination: buildPagination(page, limit, total),
  };
}

/**
 * Paginated and filtered audit logs.
 */
async function listAuditLogs({ page = 1, limit = 20, action, targetType } = {}) {
  const where = {};
  if (action) where.action = { contains: action };
  if (targetType) where.targetType = { contains: targetType };

  const skip = (page - 1) * limit;
  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.auditLog.count({ where }),
  ]);

  return {
    logs,
    pagination: buildPagination(page, limit, total),
  };
}

/**
 * Verify or reject a Volunteer profile with notes, verification history, and audit log.
 */
async function verifyVolunteerProfile(volunteerId, decision, adminId) {
  const existing = await prisma.volunteerProfile.findUnique({
    where: { id: volunteerId },
    include: { user: { select: { fullName: true, email: true } } },
  });
  if (!existing) {
    throw new AppError('Volunteer profile not found.', 404);
  }

  const status =
    decision.status || (decision.isVerified ? 'APPROVED' : 'REJECTED');
  const isVerified = status === 'APPROVED';
  const notes = decision.notes || null;

  return prisma.$transaction(async (tx) => {
    const volunteerProfile = await tx.volunteerProfile.update({
      where: { id: volunteerId },
      data: {
        isVerified,
        verificationStatus: status,
        verificationNotes: notes,
      },
    });

    await tx.verificationRecord.create({
      data: {
        targetType: 'VOLUNTEER',
        targetProfileId: volunteerId,
        status,
        notes,
        reviewedByAdminId: adminId,
      },
    });

    await recordAuditLog(
      tx,
      adminId,
      status === 'APPROVED' ? 'VOLUNTEER_VERIFIED' : 'VOLUNTEER_REJECTED',
      'VOLUNTEER_PROFILE',
      volunteerId,
      { fullName: existing.user?.fullName, email: existing.user?.email, status, notes }
    );

    if (existing.userId) {
      await notificationService.createNotification(
        {
          userId: existing.userId,
          type: 'VERIFICATION_RESULT',
          title: `Volunteer Verification ${status}`,
          message: `Your volunteer verification was ${status.toLowerCase()}.${
            notes ? ` Notes: ${notes}` : ''
          }`,
        },
        tx
      );
    }

    return volunteerProfile;
  });
}

/**
 * Permanently block a user account (cannot log in, cannot reactivate, email remains reserved).
 */
async function blockUserForever(targetUserId, reason, currentAdminId) {
  if (targetUserId === currentAdminId) {
    throw new AppError('Administrators cannot permanently block their own account.', 400);
  }

  const existing = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!existing) {
    throw new AppError('User not found.', 404);
  }

  if (existing.role === 'ADMIN') {
    throw new AppError('Cannot permanently block another administrator account.', 403);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: targetUserId },
      data: {
        isActive: false,
        isBlockedForever: true,
        blockedAt: new Date(),
        blockedReason: reason || 'Permanently blocked by administrator',
      },
      include: {
        donorProfile: true,
        ngoProfile: true,
        volunteerProfile: true,
      },
    });

    await recordAuditLog(
      tx,
      currentAdminId,
      'USER_BLOCKED_FOREVER',
      'USER',
      targetUserId,
      { email: existing.email, role: existing.role, reason: reason || 'Permanently blocked by administrator' }
    );

    return user;
  });

  return sanitizeUser(updated);
}

/**
 * Permanently delete a user account and cascaded records from the database.
 */
async function deleteUserPermanently(targetUserId, currentAdminId) {
  if (targetUserId === currentAdminId) {
    throw new AppError('Administrators cannot delete their own account.', 400);
  }

  const existing = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!existing) {
    throw new AppError('User not found.', 404);
  }

  if (existing.role === 'ADMIN') {
    throw new AppError('Cannot delete another administrator account.', 403);
  }

  await prisma.$transaction(async (tx) => {
    await tx.user.delete({ where: { id: targetUserId } });

    await recordAuditLog(
      tx,
      currentAdminId,
      'USER_DELETED',
      'USER',
      targetUserId,
      { email: existing.email, fullName: existing.fullName, role: existing.role }
    );
  });

  return { id: targetUserId, email: existing.email, role: existing.role, deleted: true };
}

module.exports = {
  getDashboardStats,
  listUsers,
  updateUserAccountStatus,
  verifyNgoProfile,
  verifyDonorProfile,
  verifyVolunteerProfile,
  blockUserForever,
  deleteUserPermanently,
  getVerificationHistory,
  listReports,
  reviewReport,
  listDonations,
  listDeliveries,
  listAuditLogs,
};
