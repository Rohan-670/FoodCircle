import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import * as authService from '../services/authService';

const AuthContext = createContext(null);

function normalizeUser(apiUser) {
  if (!apiUser) return null;
  const org =
    apiUser.organizationName ||
    apiUser.donorProfile?.organizationName ||
    apiUser.ngoProfile?.organizationName ||
    (apiUser.role === 'ADMIN' ? 'FoodCircle Governance' : undefined);
  const address =
    apiUser.address ||
    apiUser.donorProfile?.address ||
    apiUser.ngoProfile?.address ||
    apiUser.volunteerProfile?.address ||
    '';
  const serviceArea =
    apiUser.serviceArea ||
    apiUser.ngoProfile?.serviceArea ||
    apiUser.volunteerProfile?.serviceArea ||
    '';

  return {
    ...apiUser,
    organizationName: org,
    address,
    serviceArea,
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadSession = useCallback(async () => {
    try {
      const data = await authService.getProfile();
      if (data?.user) {
        const normalized = normalizeUser(data.user);
        setUser(normalized);
        localStorage.setItem('foodcircle_session', JSON.stringify(normalized));
        setIsLoading(false);
        return;
      }
    } catch {
      // Not authenticated via HTTP-only cookie
    }

    setUser(null);
    localStorage.removeItem('foodcircle_session');
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const register = async (formData) => {
    const role = formData.role || 'DONOR';
    let payload;

    if (role === 'DONOR') {
      payload = {
        role: 'DONOR',
        fullName: formData.fullName?.trim(),
        email: formData.email?.trim().toLowerCase(),
        password: formData.password,
        phone: formData.phone?.trim(),
        organizationName: formData.organizationName?.trim(),
        businessType: formData.businessType?.trim() || 'General',
        address: formData.address?.trim(),
      };
    } else if (role === 'NGO') {
      payload = {
        role: 'NGO',
        organizationName: formData.organizationName?.trim(),
        contactPerson: formData.contactPerson?.trim(),
        email: formData.email?.trim().toLowerCase(),
        password: formData.password,
        phone: formData.phone?.trim(),
        address: formData.address?.trim(),
        serviceArea: formData.serviceArea?.trim(),
      };
    } else {
      payload = {
        role: 'VOLUNTEER',
        fullName: formData.fullName?.trim(),
        email: formData.email?.trim().toLowerCase(),
        password: formData.password,
        phone: formData.phone?.trim(),
        serviceArea: formData.serviceArea?.trim() || undefined,
        address: formData.address?.trim() || undefined,
        isAvailable: formData.availability !== 'UNAVAILABLE',
      };
    }

    // Store strictly in the real SQLite database via /api/v1/auth/register
    const data = await authService.register(payload);
    if (!data?.user) {
      throw new Error('Registration did not return a valid user record.');
    }

    const normalized = normalizeUser(data.user);
    setUser(normalized);
    localStorage.setItem('foodcircle_session', JSON.stringify(normalized));
    return normalized;
  };

  const login = async (credentials) => {
    // Authenticate strictly against the real SQLite database via /api/v1/auth/login
    const data = await authService.login({
      email: credentials.email?.trim().toLowerCase(),
      password: credentials.password,
    });
    if (!data?.user) {
      throw new Error('Invalid email or password.');
    }

    const normalized = normalizeUser(data.user);
    setUser(normalized);
    localStorage.setItem('foodcircle_session', JSON.stringify(normalized));
    return normalized;
  };

  const logout = async () => {
    try {
      await authService.logout();
    } catch {
      // ignore network error on sign out
    } finally {
      setUser(null);
      localStorage.removeItem('foodcircle_session');
    }
  };

  const updateProfile = async (updates) => {
    const data = await authService.updateProfile(updates);
    if (data?.user) {
      const normalized = normalizeUser(data.user);
      setUser(normalized);
      localStorage.setItem('foodcircle_session', JSON.stringify(normalized));
      return normalized;
    }
    return user;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: Boolean(user),
        register,
        login,
        logout,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
