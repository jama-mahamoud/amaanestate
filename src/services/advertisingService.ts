import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  AdvertisingInquiry,
  AdvertisingInquiryStatus,
  AdvertisingServiceType,
} from '../types';

export interface SubmitAdvertisingInquiryPayload {
  fullName: string;
  companyName: string;
  businessEmail: string;
  websiteUrl?: string;
  country: string;
  serviceInterest: AdvertisingServiceType;
  estimatedBudget: string;
  campaignDetails: string;
  sourcePath?: string;
}

export interface SubmitAdvertisingInquiryResult {
  success: boolean;
  inquiry?: AdvertisingInquiry;
  schemaPending?: boolean;
  storageMode?: string;
  isDuplicate?: boolean;
  error?: string;
}

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (isSupabaseConfigured && supabase) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.access_token) {
      headers.Authorization = `Bearer ${session.access_token}`;
    }
  }
  return headers;
}

export async function submitAdvertisingInquiry(
  payload: SubmitAdvertisingInquiryPayload
): Promise<SubmitAdvertisingInquiryResult> {
  try {
    const res = await fetch('/api/advertising-inquiries', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        success: false,
        isDuplicate: res.status === 409 || data?.code === 'DUPLICATE_INQUIRY',
        error: data?.error || 'Unable to submit your advertising inquiry. Please verify all fields.',
      };
    }

    return {
      success: true,
      inquiry: data?.inquiry as AdvertisingInquiry | undefined,
      schemaPending: Boolean(data?.schemaPending),
      storageMode: data?.storageMode,
    };
  } catch {
    return {
      success: false,
      error: 'Network error while submitting your inquiry. Please try again or email info@amaanestate.com.',
    };
  }
}

export async function getAdminAdvertisingInquiries(): Promise<{
  inquiries: AdvertisingInquiry[];
  schemaPending: boolean;
}> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch('/api/advertising-inquiries', { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Unable to load advertising inquiries.');
  }
  return {
    inquiries: Array.isArray(data?.inquiries) ? data.inquiries : [],
    schemaPending: Boolean(data?.schemaPending),
  };
}

export async function updateAdminAdvertisingInquiry(
  id: string,
  updates: {
    status?: AdvertisingInquiryStatus;
    admin_notes?: string;
    quoted_amount?: string;
  }
): Promise<{ success: boolean; inquiry?: AdvertisingInquiry; error?: string }> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(`/api/advertising-inquiries/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(updates),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { success: false, error: data?.error || 'Unable to update advertising inquiry.' };
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('partnership_stats_updated'));
  }
  return { success: true, inquiry: data?.inquiry as AdvertisingInquiry | undefined };
}

export async function deleteAdminAdvertisingInquiry(
  id: string
): Promise<{ success: boolean; error?: string }> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(`/api/advertising-inquiries/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { success: false, error: data?.error || 'Unable to delete advertising inquiry.' };
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('partnership_stats_updated'));
  }
  return { success: true };
}

export interface PublicPartnershipStats {
  registeredCompanies: number;
  businessPartners: number;
  activeCampaigns: number;
  showPlusSuffix?: boolean;
  updatedAt?: string;
}

export async function getPublicPartnershipStats(): Promise<PublicPartnershipStats | null> {
  try {
    const res = await fetch('/api/public/partnership-stats', {
      cache: 'no-store',
    });
    if (!res.ok) {
      return null;
    }
    const data = await res.json().catch(() => null);
    if (!data || typeof data !== 'object') {
      return null;
    }
    const toSafeCount = (val: unknown): number => {
      const n = Number(val);
      return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
    };
    return {
      registeredCompanies: toSafeCount((data as any).registeredCompanies),
      businessPartners: toSafeCount((data as any).businessPartners),
      activeCampaigns: toSafeCount((data as any).activeCampaigns),
      showPlusSuffix: Boolean((data as any).showPlusSuffix ?? true),
      updatedAt: typeof (data as any).updatedAt === 'string' ? (data as any).updatedAt : undefined,
    };
  } catch {
    return null;
  }
}

