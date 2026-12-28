import { createClient, User as SupabaseUser } from '@supabase/supabase-js';
import { 
  User, 
  Job, 
  JobApplication, 
  ApplicationStatus, 
  ProfessionalEvent, 
  CommunityPost,
  CommunityMediaItem,
  Suggestion,
  SuggestionCategory,
  SuggestionStatus,
  SuggestionUrgency,
  Announcement,
  Appointment,
  Notification,
  JobSearchHistory
} from '../types';
import {
  parseCommunityMedia,
  serializeCommunityMedia,
  encodeAnnouncementDescription,
  decodeAnnouncementDescription
} from './communityMedia';

// Supabase configuration for Online Corporate
export const SUPABASE_PROJECT_NAME = "Online corporate";
export const SUPABASE_PROJECT_ID = "izlzhgktmsmxuaglriiw";
export const SUPABASE_URL = (typeof process !== 'undefined' && process.env?.VITE_SUPABASE_URL) 
  || (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_SUPABASE_URL)
  || "https://izlzhgktmsmxuaglriiw.supabase.co";

export const SUPABASE_ANON_KEY = (typeof process !== 'undefined' && process.env?.VITE_SUPABASE_ANON_KEY)
  || (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_SUPABASE_ANON_KEY)
  || "sb_publishable_sT-g5L82df8SnBZ-qprpag_R49es1K1";

// Initialize the Supabase Client
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
  db: {
    schema: 'public',
  },
});

const noopAuthStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

const anonDbClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
    storageKey: 'oc-anon-db-client',
    storage: noopAuthStorage,
  },
  db: {
    schema: 'public',
  },
});

/**
 * Test the live Supabase connection
 */
export async function testSupabaseConnection(): Promise<{ connected: boolean; message: string; details?: any }> {
  try {
    const startTime = Date.now();
    const { error } = await supabase.auth.getSession();
    const latency = Date.now() - startTime;

    if (error) {
      return {
        connected: false,
        message: `Supabase Error: ${error.message}`,
        details: { latency, error },
      };
    }

    return {
      connected: true,
      message: `Successfully connected to Supabase project "${SUPABASE_PROJECT_NAME}" (${latency}ms)!`,
      details: { latency },
    };
  } catch (err: any) {
    return {
      connected: false,
      message: `Failed to reach Supabase: ${err?.message || 'Network error'}`,
      details: err,
    };
  }
}

/**
 * Sign up a new user in Supabase Auth
 * Registers the user in auth.users table (visible in Supabase Auth dashboard)
 */
export async function signUpWithSupabase(
  email: string, 
  password: string, 
  metadata?: Record<string, any>
): Promise<{ success: boolean; error?: string; user?: SupabaseUser | null; session?: any; needsEmailConfirm?: boolean }> {
  try {
    const cleanEmail = email.trim().toLowerCase();
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password: password,
      options: {
        data: metadata || {},
      },
    });

    if (error) {
      return { success: false, error: error.message, user: null };
    }

    // Supabase returns an empty identities array if user already exists
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return {
        success: false,
        error: 'An account with this email is already registered in Supabase. If you previously signed in with Google, please use "Sign in with Google" or click "Forgot Password?" to set an email password.',
        user: null
      };
    }

    const needsEmailConfirm = Boolean(data.user && !data.session);

    // Also attempt to upsert to a public profiles table if available
    if (data.user) {
      try {
        await supabase.from('profiles').upsert({
          id: data.user.id,
          email: cleanEmail,
          name: metadata?.name || '',
          biz_name: metadata?.bizName || '',
          role: metadata?.role || 'Employee',
          occupation: metadata?.occupation || '',
          speciality: metadata?.speciality || '',
          location: metadata?.location || '',
          description: metadata?.description || '',
          is_verified: true,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'email' });
      } catch (profileErr) {
        // Non-blocking
      }
    }

    return { 
      success: true, 
      user: data.user, 
      session: data.session, 
      needsEmailConfirm 
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to communicate with Supabase', user: null };
  }
}

/**
 * Sign in existing user with Supabase Auth
 */
export async function signInWithSupabase(
  email: string, 
  password: string
): Promise<{ success: boolean; error?: string; user?: SupabaseUser | null; session?: any; isGoogleAccount?: boolean }> {
  try {
    const cleanEmail = email.trim().toLowerCase();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password: password,
    });

    if (error) {
      let isGoogleAccount = false;
      let errorMsg = error.message;

      // Check if user has a profile registered via Google OAuth
      if (
        error.message?.toLowerCase().includes('invalid login credentials') || 
        (error as any).code === 'invalid_credentials' ||
        (error as any).status === 400
      ) {
        try {
          const { data: profile } = await supabase
            .from('profiles')
            .select('id, email, name, photo')
            .eq('email', cleanEmail)
            .maybeSingle();

          if (profile) {
            if (profile.photo && (profile.photo.includes('googleusercontent.com') || profile.photo.includes('google'))) {
              isGoogleAccount = true;
              errorMsg = `Your account was originally registered via Google Sign-In and does not have an email/password set yet. Please click "Sign in with Google" below, or click "Forgot Password?" to set an email password.`;
            }
          }
        } catch {
          // ignore lookup error
        }
      }

      return { success: false, error: errorMsg, user: null, isGoogleAccount };
    }

    return { success: true, user: data.user, session: data.session };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error signing in to Supabase', user: null };
  }
}

/**
 * Sign in / Sign up with Google via Supabase OAuth
 */
export async function signInWithGoogle(): Promise<{ success: boolean; error?: string; url?: string }> {
  try {
    const redirectUrl = typeof window !== 'undefined' ? `${window.location.origin}` : '';
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: redirectUrl,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
        },
      },
    });

    if (error) {
      return { success: false, error: error.message };
    }

    if (data?.url) {
      // In sandboxed iframe environments, direct top navigation might be blocked by browser security
      try {
        if (window.top && window.top !== window.self) {
          window.top.location.href = data.url;
        } else {
          window.location.href = data.url;
        }
      } catch {
        window.location.href = data.url;
      }
    }

    return { success: true, url: data?.url };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to initialize Google Sign In' };
  }
}

/**
 * Sign out from Supabase Auth
 */
export async function signOutFromSupabase(): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase.auth.signOut();
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

/**
 * Send password reset email via Supabase Auth
 */
export async function resetPasswordForEmail(email: string): Promise<{ success: boolean; error?: string }> {
  try {
    const cleanEmail = email.trim().toLowerCase();
    const redirectUrl = typeof window !== 'undefined' ? `${window.location.origin}` : '';
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: redirectUrl,
    });
    if (error) {
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to send password reset request' };
  }
}

/**
 * Update authenticated user's password in Supabase Auth
 */
export async function updateUserPassword(newPassword: string): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });
    if (error) {
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to update password' };
  }
}

let supportsProfileDataColumn: boolean | null = null;
const missingSupabaseTables = new Set<string>();

function isMissingTableError(error: any): boolean {
  const msg = String(error?.message || '').toLowerCase();
  return (
    error?.code === 'PGRST205' ||
    error?.code === '42P01' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

function isMissingColumnError(error: any): boolean {
  const msg = String(error?.message || '').toLowerCase();
  return (
    error?.code === 'PGRST204' ||
    error?.code === '42703' ||
    msg.includes('could not find the') ||
    msg.includes('profile_data')
  );
}

function extractExtendedProfileData(user: User): Record<string, any> {
  return {
    contact: user.contact || '',
    skills: user.skills || '',
    business: user.business || '',
    industry: user.industry || '',
    website: user.website || '',
    banner: user.banner || '',
    resumeContent: user.resumeContent || '',
    openToWork: user.openToWork ?? true,
    portfolio: Array.isArray(user.portfolio) ? user.portfolio : [],
    services: Array.isArray(user.services) ? user.services : [],
    ratings: Array.isArray(user.ratings) ? user.ratings : [],
    ratingVoters: user.ratingVoters || {},
    skillEndorsements: user.skillEndorsements || {},
    staff: Array.isArray(user.staff) ? user.staff : [],
    assignedPost: user.assignedPost || '',
    assignedBiz: user.assignedBiz || '',
    views: Number(user.views || 0),
    verificationPending: Boolean(user.verificationPending),
    verificationType: user.verificationType || '',
    verificationReason: user.verificationReason || '',
    verificationConfidence: user.verificationConfidence,
    verificationChecks: user.verificationChecks,
    verifiedAt: user.verifiedAt || '',
    onboardingCompleted: Boolean(user.onboardingCompleted),
  };
}

export function mapProfileRowToUser(row: any): User {
  const extra = (row?.profile_data && typeof row.profile_data === 'object') ? row.profile_data : {};
  return {
    email: (row.email || '').trim().toLowerCase(),
    name: row.name || '',
    bizName: row.biz_name || row.bizName || '',
    role: row.role || 'Employee',
    occupation: row.occupation || '',
    speciality: row.speciality || '',
    location: row.location || '',
    description: row.description || '',
    photo: row.photo || '',
    logo: row.logo || '',
    isVerified: row.is_verified ?? row.isVerified ?? false,
    isAdmin: Boolean(row.is_admin ?? row.isAdmin ?? false),
    contact: row.contact ?? extra.contact ?? '',
    skills: row.skills ?? extra.skills ?? '',
    business: row.business ?? extra.business ?? '',
    industry: row.industry ?? extra.industry ?? '',
    website: row.website ?? extra.website ?? '',
    banner: row.banner ?? extra.banner ?? '',
    resumeContent: row.resume_content ?? extra.resumeContent ?? '',
    openToWork: row.open_to_work ?? extra.openToWork ?? true,
    portfolio: Array.isArray(row.portfolio) ? row.portfolio : (Array.isArray(extra.portfolio) ? extra.portfolio : []),
    services: Array.isArray(row.services) ? row.services : (Array.isArray(extra.services) ? extra.services : []),
    ratings: Array.isArray(row.ratings) ? row.ratings : (Array.isArray(extra.ratings) ? extra.ratings : []),
    ratingVoters: row.rating_voters ?? extra.ratingVoters ?? {},
    skillEndorsements: row.skill_endorsements ?? extra.skillEndorsements ?? {},
    staff: Array.isArray(row.staff) ? row.staff : (Array.isArray(extra.staff) ? extra.staff : []),
    assignedPost: row.assigned_post ?? extra.assignedPost ?? '',
    assignedBiz: row.assigned_biz ?? extra.assignedBiz ?? '',
    views: Number(row.views ?? extra.views ?? 0),
    verificationPending: row.verification_pending ?? extra.verificationPending ?? false,
    verificationType: row.verification_type ?? extra.verificationType ?? '',
    verificationReason: row.verification_reason ?? extra.verificationReason ?? '',
    verificationConfidence: row.verification_confidence ?? extra.verificationConfidence,
    verificationChecks: row.verification_checks ?? extra.verificationChecks,
    verifiedAt: row.verified_at ?? extra.verifiedAt ?? '',
    onboardingCompleted: Boolean(row.onboarding_completed ?? extra.onboardingCompleted ?? false),
    createdAt: row.created_at ? new Date(row.created_at).getTime() : undefined,
    updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : undefined,
  };
}

/**
 * Fetch all registered user profiles from the Supabase public.profiles table
 */
export async function fetchProfilesFromSupabase(): Promise<User[]> {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('*');

    if (error || !data) {
      return [];
    }

    return data.map(mapProfileRowToUser);
  } catch (err) {
    return [];
  }
}

/**
 * Fetch a single profile row from Supabase by email
 */
export async function fetchProfileByEmailFromSupabase(email: string): Promise<User | null> {
  try {
    const cleanEmail = email.trim().toLowerCase();
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .ilike('email', cleanEmail)
      .maybeSingle();

    if (error || !data) return null;
    return mapProfileRowToUser(data);
  } catch {
    return null;
  }
}

/**
 * Save / Upsert a user profile into the Supabase public.profiles table and verify the row changed
 */
export async function upsertProfileToSupabase(user: User): Promise<{ success: boolean; error?: string; data?: User }> {
  try {
    const cleanEmail = user.email.trim().toLowerCase();
    const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
    const authUser = sessionData?.session?.user;
    const isSameAuthUser = authUser?.email?.trim().toLowerCase() === cleanEmail;

    const corePayload: Record<string, any> = {
      email: cleanEmail,
      name: user.name || '',
      biz_name: user.bizName || '',
      role: user.role || 'Employee',
      occupation: user.occupation || '',
      speciality: user.speciality || '',
      location: user.location || '',
      description: user.description || '',
      photo: user.photo || '',
      logo: user.logo || '',
      is_verified: user.isVerified || false,
      is_admin: Boolean(user.isAdmin),
      updated_at: new Date(user.updatedAt || Date.now()).toISOString(),
    };

    if (isSameAuthUser && authUser?.id) {
      corePayload.id = authUser.id;
    }

    const buildPayload = (includeExtra: boolean): Record<string, any> => {
      if (!includeExtra) return { ...corePayload };
      return {
        ...corePayload,
        profile_data: extractExtendedProfileData(user),
      };
    };

    let useExtra = supportsProfileDataColumn !== false;
    let lastError = '';

    // 1. Attempt upsert with .select() so we verify PostgreSQL actually wrote a row
    let upsertPayload = buildPayload(useExtra);
    let upsertRes = await supabase
      .from('profiles')
      .upsert(upsertPayload, { onConflict: 'email' })
      .select();

    if (upsertRes.error && useExtra && isMissingColumnError(upsertRes.error)) {
      supportsProfileDataColumn = false;
      useExtra = false;
      upsertPayload = buildPayload(false);
      upsertRes = await supabase
        .from('profiles')
        .upsert(upsertPayload, { onConflict: 'email' })
        .select();
    } else if (!upsertRes.error && useExtra) {
      supportsProfileDataColumn = true;
    }

    if (!upsertRes.error && upsertRes.data && upsertRes.data.length > 0) {
      return { success: true, data: mapProfileRowToUser(upsertRes.data[0]) };
    }
    if (upsertRes.error) {
      lastError = upsertRes.error.message;
    }

    // 2. Fallback to direct UPDATE by email (with .select() to guarantee >=1 row updated)
    const buildUpdateFields = (includeExtra: boolean) => {
      const { id: _omitId, email: _omitEmail, ...rest } = buildPayload(includeExtra);
      return rest;
    };

    let updateRes = await supabase
      .from('profiles')
      .update(buildUpdateFields(useExtra))
      .ilike('email', cleanEmail)
      .select();

    if (updateRes.error && useExtra && isMissingColumnError(updateRes.error)) {
      supportsProfileDataColumn = false;
      useExtra = false;
      updateRes = await supabase
        .from('profiles')
        .update(buildUpdateFields(false))
        .ilike('email', cleanEmail)
        .select();
    }

    if (!updateRes.error && updateRes.data && updateRes.data.length > 0) {
      return { success: true, data: mapProfileRowToUser(updateRes.data[0]) };
    }
    if (updateRes.error) {
      lastError = updateRes.error.message;
    }

    // 3. Fallback UPDATE by auth id if email check didn't match
    if (isSameAuthUser && authUser?.id) {
      const idRes = await supabase
        .from('profiles')
        .update(buildUpdateFields(useExtra))
        .eq('id', authUser.id)
        .select();

      if (!idRes.error && idRes.data && idRes.data.length > 0) {
        return { success: true, data: mapProfileRowToUser(idRes.data[0]) };
      }
      if (idRes.error) {
        lastError = idRes.error.message;
      }
    }

    // 4. Final fallback INSERT if row did not exist yet
    const insertRes = await supabase
      .from('profiles')
      .insert(buildPayload(useExtra))
      .select();

    if (!insertRes.error && insertRes.data && insertRes.data.length > 0) {
      return { success: true, data: mapProfileRowToUser(insertRes.data[0]) };
    }
    if (insertRes.error) {
      lastError = insertRes.error.message;
    }

    console.warn('Supabase profile save failed:', lastError || 'No matching row updated in public.profiles');
    return {
      success: false,
      error: lastError || 'Database rejected or did not update the profile row.'
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Unexpected error saving profile to database' };
  }
}

/**
 * Delete a profile from Supabase public.profiles
 */
export async function deleteProfileFromSupabase(email: string): Promise<boolean> {
  try {
    const cleanEmail = email.trim().toLowerCase();
    const { error } = await supabase
      .from('profiles')
      .delete()
      .ilike('email', cleanEmail);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Update user metadata in Supabase Auth (only when an Auth session exists)
 */
export async function updateUserMetadataInSupabase(user: User): Promise<{ success: boolean; error?: string }> {
  try {
    const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
    if (!sessionData?.session?.user) {
      return { success: false, error: 'No active auth session' };
    }

    const sessionEmail = sessionData.session.user.email?.trim().toLowerCase();
    if (sessionEmail !== user.email.trim().toLowerCase()) {
      return { success: false, error: 'Session email mismatch' };
    }

    const metadata: Record<string, any> = {
      name: user.name || '',
      full_name: user.name || '',
      bizName: user.bizName || '',
      role: user.role || '',
      occupation: user.occupation || '',
      speciality: user.speciality || '',
      location: user.location || '',
      description: user.description || '',
      industry: user.industry || '',
      website: user.website || '',
      skills: user.skills || '',
      contact: user.contact || '',
      business: user.business || '',
      openToWork: user.openToWork ?? true,
      isVerified: user.isVerified || false,
      assignedPost: user.assignedPost || '',
      assignedBiz: user.assignedBiz || '',
      verificationType: user.verificationType || '',
      verificationReason: user.verificationReason || '',
      verifiedAt: user.verifiedAt || '',
      onboardingCompleted: Boolean(user.onboardingCompleted),
      updatedAt: user.updatedAt || Date.now(),
    };

    if (typeof user.resumeContent === 'string' && user.resumeContent.length <= 12000) {
      metadata.resumeContent = user.resumeContent;
    }

    if (Array.isArray(user.portfolio)) {
      metadata.portfolio = user.portfolio.slice(0, 12).map(item => ({
        id: item.id,
        title: item.title,
        description: item.description,
        category: item.category || '',
        link: item.link || '',
        createdAt: item.createdAt,
        image: item.image && item.image.length <= 8000 ? item.image : '',
        media: Array.isArray(item.media)
          ? item.media
              .filter(m => m && typeof m.url === 'string' && /^https?:\/\//i.test(m.url))
              .slice(0, 12)
              .map(m => ({ id: m.id, type: m.type, url: m.url, ...(m.name ? { name: m.name } : {}) }))
          : undefined,
      }));
    }

    if (Array.isArray(user.services)) {
      metadata.services = user.services.slice(0, 12).map(svc => ({
        id: svc.id,
        title: svc.title,
        category: svc.category,
        price: svc.price || '',
        deliveryMode: svc.deliveryMode || 'Hybrid',
        description: svc.description,
        active: svc.active ?? true,
        createdAt: svc.createdAt,
        image: svc.image && svc.image.length <= 8000 ? svc.image : ''
      }));
    }

    // Store photo URL in metadata only if it is an HTTP URL (keep base64 out of JWT metadata)
    if (user.photo && user.photo.startsWith('http')) {
      metadata.avatar_url = user.photo;
    }
    if (user.banner && (user.banner.startsWith('preset:') || user.banner.startsWith('http'))) {
      metadata.banner = user.banner;
    }

    const { error } = await supabase.auth.updateUser({
      data: metadata,
    });

    if (error) {
      console.warn('Supabase metadata update note:', error.message);
      return { success: false, error: error.message };
    }

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

/**
 * Fetch all messages for a given user from Supabase
 */
export async function fetchMessagesFromSupabase(userEmail: string): Promise<Record<string, Array<{ from: string; text: string; time: number; read: boolean }>>> {
  try {
    const cleanEmail = userEmail.trim().toLowerCase();
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .or(`sender_email.eq.${cleanEmail},receiver_email.eq.${cleanEmail}`)
      .order('created_at', { ascending: true });

    if (error || !data) {
      return {};
    }

    const grouped: Record<string, Array<{ from: string; text: string; time: number; read: boolean }>> = {};
    for (const row of data) {
      const sender = (row.sender_email || '').trim().toLowerCase();
      const receiver = (row.receiver_email || '').trim().toLowerCase();
      const key = [sender, receiver].sort().join('::');
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push({
        from: sender,
        text: row.text || '',
        time: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
        read: Boolean(row.read)
      });
    }

    return grouped;
  } catch (err) {
    return {};
  }
}

/**
 * Send a message to Supabase
 */
export async function sendMessageToSupabase(fromEmail: string, toEmail: string, text: string): Promise<{ success: boolean; error?: string; data?: any }> {
  try {
    const cleanFrom = fromEmail.trim().toLowerCase();
    const cleanTo = toEmail.trim().toLowerCase();
    const key = [cleanFrom, cleanTo].sort().join('::');

    const { data, error } = await supabase
      .from('messages')
      .insert([
        {
          conversation_key: key,
          sender_email: cleanFrom,
          receiver_email: cleanTo,
          text,
          read: false,
          created_at: new Date().toISOString()
        }
      ])
      .select();

    if (error) {
      return { success: false, error: error.message };
    }
    return { success: true, data: data?.[0] };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

/**
 * Mark messages in a thread as read in Supabase
 */
export async function markMessagesAsReadInSupabase(myEmail: string, otherEmail: string): Promise<void> {
  try {
    const cleanMy = myEmail.trim().toLowerCase();
    const cleanOther = otherEmail.trim().toLowerCase();
    await supabase
      .from('messages')
      .update({ read: true })
      .match({
        receiver_email: cleanMy,
        sender_email: cleanOther,
        read: false
      });
  } catch (_) {}
}

/**
 * Delete a conversation between two users in Supabase
 */
export async function deleteConversationFromSupabase(myEmail: string, otherEmailOrKey: string): Promise<boolean> {
  try {
    const cleanMy = myEmail.trim().toLowerCase();
    const cleanTarget = otherEmailOrKey.trim().toLowerCase();
    const key = [cleanMy, cleanTarget].sort().join('::');
    
    await supabase
      .from('messages')
      .delete()
      .or(`conversation_key.eq.${key},conversation_key.eq.${cleanTarget},and(sender_email.eq.${cleanMy},receiver_email.eq.${cleanTarget}),and(sender_email.eq.${cleanTarget},receiver_email.eq.${cleanMy})`);
      
    return true;
  } catch (err) {
    console.warn('Could not delete conversation from Supabase:', err);
    return false;
  }
}

/**
 * Realtime subscription to new messages for a user
 */
export function subscribeToMessages(userEmail: string, onNewMessage: (msg: any) => void) {
  const cleanEmail = userEmail.trim().toLowerCase();
  const channelName = `user_chat_${cleanEmail}_${Date.now()}`;
  
  const channel = supabase
    .channel(channelName)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages'
      },
      (payload) => {
        const newRecord = payload.new;
        if (newRecord) {
          const sender = (newRecord.sender_email || '').trim().toLowerCase();
          const receiver = (newRecord.receiver_email || '').trim().toLowerCase();
          if (sender === cleanEmail || receiver === cleanEmail) {
            onNewMessage(newRecord);
          }
        }
      }
    )
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'messages'
      },
      (payload) => {
        const updatedRecord = payload.new;
        if (updatedRecord) {
          const sender = (updatedRecord.sender_email || '').trim().toLowerCase();
          const receiver = (updatedRecord.receiver_email || '').trim().toLowerCase();
          if (sender === cleanEmail || receiver === cleanEmail) {
            onNewMessage(updatedRecord);
          }
        }
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

/**
 * Realtime presence subscription to track genuinely online/offline users.
 * Works purely in-memory over Supabase Realtime WebSockets (no DB table changes needed).
 */
export function subscribeToPresence(
  userEmail: string,
  onChange: (onlineEmails: string[], lastSeenMap: Record<string, number>) => void
) {
  const cleanEmail = userEmail.trim().toLowerCase();
  if (!cleanEmail) {
    return () => {};
  }

  let active = true;
  let prevOnline = new Set<string>();
  const lastSeenMap: Record<string, number> = {};

  const channel = supabase.channel('oc-online-presence', {
    config: {
      presence: {
        key: cleanEmail,
      },
    },
  });

  const emitPresence = () => {
    if (!active) return;
    const state = channel.presenceState() as Record<string, Array<{ email?: string; onlineAt?: number }>>;
    const currentOnline = new Set<string>();

    Object.entries(state).forEach(([key, presences]) => {
      const normalizedKey = key.trim().toLowerCase();
      if (Array.isArray(presences) && presences.length > 0) {
        if (normalizedKey) currentOnline.add(normalizedKey);
        presences.forEach(p => {
          if (p?.email) currentOnline.add(p.email.trim().toLowerCase());
        });
      }
    });

    // Stamp lastSeen for anyone who transitioned from online to offline
    const now = Date.now();
    prevOnline.forEach(email => {
      if (!currentOnline.has(email)) {
        lastSeenMap[email] = now;
      }
    });

    prevOnline = currentOnline;
    onChange(Array.from(currentOnline), { ...lastSeenMap });
  };

  channel
    .on('presence', { event: 'sync' }, emitPresence)
    .on('presence', { event: 'join' }, emitPresence)
    .on('presence', { event: 'leave' }, ({ key, leftPresences }) => {
      const now = Date.now();
      const normalizedKey = String(key || '').trim().toLowerCase();
      if (normalizedKey) lastSeenMap[normalizedKey] = now;
      if (Array.isArray(leftPresences)) {
        leftPresences.forEach((p: any) => {
          if (p?.email) lastSeenMap[String(p.email).trim().toLowerCase()] = now;
        });
      }
      emitPresence();
    })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED' && active) {
        try {
          await channel.track({ email: cleanEmail, onlineAt: Date.now() });
        } catch {
          // ignore transient network error
        }
      }
    });

  const handleUnload = () => {
    try {
      channel.untrack();
    } catch {
      // ignore
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', handleUnload);
    window.addEventListener('pagehide', handleUnload);
  }

  return () => {
    active = false;
    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', handleUnload);
      window.removeEventListener('pagehide', handleUnload);
    }
    try {
      channel.untrack();
    } catch {
      // ignore
    }
    supabase.removeChannel(channel);
  };
}

// ==============================================================================
// JOBS SUPABASE INTEGRATION
// ==============================================================================

export async function fetchJobsFromSupabase(): Promise<Job[]> {
  try {
    const { data, error } = await supabase
      .from('jobs')
      .select('*')
      .order('created_at', { ascending: false });

    if (error || !data) return [];
    return data.map(row => ({
      id: Number(row.id),
      title: row.title || '',
      type: (row.type as any) || 'fulltime',
      salary: row.salary || '',
      location: row.location || '',
      contact: row.contact || '',
      desc: row.description || '',
      posterEmail: (row.poster_email || '').trim().toLowerCase(),
      posterName: row.poster_name || '',
      posterRole: row.poster_role || 'Employer',
      time: row.posted_time || (row.created_at ? new Date(row.created_at).toLocaleDateString() : 'Recently')
    }));
  } catch (err) {
    return [];
  }
}

export async function createJobInSupabase(job: Omit<Job, 'id'> | Job): Promise<{ success: boolean; data?: Job; error?: string }> {
  try {
    const cleanPoster = job.posterEmail.trim().toLowerCase();
    const { data, error } = await supabase
      .from('jobs')
      .insert([{
        title: job.title,
        type: job.type,
        salary: job.salary || '',
        location: job.location,
        contact: job.contact,
        description: job.desc,
        poster_email: cleanPoster,
        poster_name: job.posterName,
        poster_role: job.posterRole || 'Employer',
        posted_time: job.time || new Date().toLocaleDateString()
      }])
      .select();

    if (error) return { success: false, error: error.message };
    const row = data?.[0];
    if (!row) return { success: true };
    return {
      success: true,
      data: {
        id: Number(row.id),
        title: row.title,
        type: row.type,
        salary: row.salary,
        location: row.location,
        contact: row.contact,
        desc: row.description,
        posterEmail: row.poster_email,
        posterName: row.poster_name,
        posterRole: row.poster_role,
        time: row.posted_time
      }
    };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

export async function deleteJobFromSupabase(jobId: number): Promise<boolean> {
  try {
    const { error } = await supabase.from('jobs').delete().eq('id', jobId);
    return !error;
  } catch {
    return false;
  }
}

// ==============================================================================
// JOB APPLICATIONS SUPABASE INTEGRATION
// ==============================================================================

export async function fetchApplicationsFromSupabase(userEmail?: string): Promise<JobApplication[]> {
  try {
    let query = supabase.from('job_applications').select('*');
    if (userEmail) {
      const cleanEmail = userEmail.trim().toLowerCase();
      query = query.or(`candidate_email.eq.${cleanEmail},employer_email.eq.${cleanEmail}`);
    }
    const { data, error } = await query.order('applied_at', { ascending: false });
    if (error || !data) return [];
    return data.map(row => ({
      id: String(row.id),
      jobId: String(row.job_id),
      jobTitle: row.job_title || '',
      employerEmail: (row.employer_email || '').trim().toLowerCase(),
      candidateEmail: (row.candidate_email || '').trim().toLowerCase(),
      candidateName: row.candidate_name || '',
      candidatePhoto: row.candidate_photo || '',
      status: (row.status as ApplicationStatus) || 'Applied',
      appliedAt: Number(row.applied_at) || (row.created_at ? new Date(row.created_at).getTime() : Date.now()),
      updatedAt: Number(row.updated_at) || Date.now()
    }));
  } catch {
    return [];
  }
}

export async function createApplicationInSupabase(app: JobApplication): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase.from('job_applications').upsert({
      id: app.id,
      job_id: app.jobId,
      job_title: app.jobTitle,
      employer_email: app.employerEmail.trim().toLowerCase(),
      candidate_email: app.candidateEmail.trim().toLowerCase(),
      candidate_name: app.candidateName,
      candidate_photo: app.candidatePhoto || '',
      status: app.status,
      applied_at: app.appliedAt,
      updated_at: app.updatedAt
    }, { onConflict: 'id' });

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

export async function updateApplicationStatusInSupabase(appId: string, status: ApplicationStatus): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase
      .from('job_applications')
      .update({ status, updated_at: Date.now() })
      .eq('id', appId);

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

// ==============================================================================
// EVENTS SUPABASE INTEGRATION
// ==============================================================================

export async function fetchEventsFromSupabase(): Promise<ProfessionalEvent[]> {
  try {
    const { data, error } = await supabase
      .from('events')
      .select('*')
      .order('created_at', { ascending: false });

    if (error || !data) return [];
    return data.map(row => ({
      id: String(row.id),
      hostEmail: (row.host_email || '').trim().toLowerCase(),
      hostName: row.host_name || '',
      title: row.title || '',
      description: row.description || '',
      date: row.date || '',
      location: row.location || '',
      type: (row.type as any) || 'Meetup',
      attendees: Array.isArray(row.attendees) ? row.attendees : [],
      image: row.image || ''
    }));
  } catch {
    return [];
  }
}

export async function createEventInSupabase(event: ProfessionalEvent): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase.from('events').upsert({
      id: event.id,
      host_email: event.hostEmail.trim().toLowerCase(),
      host_name: event.hostName,
      title: event.title,
      description: event.description,
      date: event.date,
      location: event.location,
      type: event.type,
      attendees: event.attendees || [],
      image: event.image || ''
    }, { onConflict: 'id' });

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

export async function updateEventAttendeesInSupabase(eventId: string, attendees: string[]): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('events')
      .update({ attendees })
      .eq('id', eventId);
    return !error;
  } catch {
    return false;
  }
}

export async function deleteEventFromSupabase(eventId: string): Promise<boolean> {
  try {
    const { error } = await supabase.from('events').delete().eq('id', eventId);
    return !error;
  } catch {
    return false;
  }
}

// ==============================================================================
// COMMUNITY FEED POSTS SUPABASE INTEGRATION
// ==============================================================================

export async function uploadCommunityVideoToSupabase(
  file: File,
  authorEmail: string
): Promise<{ url?: string; error?: string; bucketUnavailable?: boolean }> {
  try {
    const cleanFolder = (authorEmail || 'member').trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
    const rawExt = (file.name.split('.').pop() || 'mp4').toLowerCase().replace(/[^a-z0-9]/g, '');
    const ext = rawExt || 'mp4';
    const filePath = `posts/${cleanFolder}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('community-media')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false,
        contentType: file.type || 'video/mp4'
      });

    if (uploadError) {
      const msg = (uploadError.message || '').toLowerCase();
      const bucketUnavailable =
        msg.includes('bucket not found') ||
        msg.includes('not found') ||
        msg.includes('row-level security') ||
        msg.includes('policy') ||
        msg.includes('permission') ||
        msg.includes('unauthorized');
      return { error: uploadError.message, bucketUnavailable };
    }

    const { data } = supabase.storage.from('community-media').getPublicUrl(filePath);
    if (!data?.publicUrl) {
      return { error: 'Uploaded video URL could not be resolved.', bucketUnavailable: false };
    }

    return { url: data.publicUrl };
  } catch (err: any) {
    return { error: err?.message || 'Video upload failed.', bucketUnavailable: true };
  }
}

export type MediaStorageFolder =
  | 'community-photos'
  | 'portfolio-photos'
  | 'ad-media';

function dataUrlToBlob(dataUrl: string): { blob: Blob; ext: string; mimeType: string } | null {
  if (!dataUrl.startsWith('data:') || !dataUrl.includes(';base64,')) return null;
  try {
    const [header, base64] = dataUrl.split(';base64,');
    const mimeType = header.replace('data:', '').trim().toLowerCase() || 'image/jpeg';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    let ext = 'jpg';
    if (mimeType.includes('png')) ext = 'png';
    else if (mimeType.includes('webp')) ext = 'webp';
    else if (mimeType.includes('gif')) ext = 'gif';
    else if (mimeType.includes('svg')) ext = 'svg';
    return { blob: new Blob([bytes], { type: mimeType }), ext, mimeType };
  } catch {
    return null;
  }
}

/**
 * Upload a compressed image data URL into the public `community-media` Storage bucket
 * to preserve the 500 MB database quota. Falls back gracefully to returning the
 * original data URL if the bucket isn't created yet or upload isn't permitted.
 */
export async function uploadImageDataUrlToSupabase(
  dataUrl: string,
  folder: MediaStorageFolder,
  ownerEmail: string
): Promise<string> {
  if (!dataUrl) return dataUrl;
  // Already hosted remotely or a preset banner token
  if (/^https?:\/\//i.test(dataUrl) || dataUrl.startsWith('preset:')) {
    return dataUrl;
  }

  const parsed = dataUrlToBlob(dataUrl);
  if (!parsed) return dataUrl;

  try {
    const cleanFolder = (ownerEmail || 'member').trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
    const filePath = `${folder}/${cleanFolder}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${parsed.ext}`;

    const { error: uploadError } = await supabase.storage
      .from('community-media')
      .upload(filePath, parsed.blob, {
        cacheControl: '31536000',
        upsert: false,
        contentType: parsed.mimeType
      });

    if (uploadError) {
      return dataUrl;
    }

    const { data } = supabase.storage.from('community-media').getPublicUrl(filePath);
    return data?.publicUrl || dataUrl;
  } catch {
    return dataUrl;
  }
}

export async function fetchCommunityPostsFromSupabase(): Promise<CommunityPost[]> {
  try {
    const { data, error } = await supabase
      .from('community_posts')
      .select('*')
      .order('timestamp', { ascending: false });

    if (error || !data) return [];
    return data.map(row => {
      const media = parseCommunityMedia(row.image);
      const firstImage = media.find(m => m.type === 'image')?.url || '';
      return {
        id: String(row.id),
        authorEmail: (row.author_email || '').trim().toLowerCase(),
        authorName: row.author_name || '',
        authorPhoto: row.author_photo || '',
        content: row.content || '',
        image: row.image || firstImage,
        media,
        timestamp: Number(row.timestamp) || (row.created_at ? new Date(row.created_at).getTime() : Date.now()),
        likes: Array.isArray(row.likes) ? row.likes : []
      };
    });
  } catch {
    return [];
  }
}

export async function createCommunityPostInSupabase(post: CommunityPost): Promise<{ success: boolean; error?: string }> {
  try {
    const serializedMedia = serializeCommunityMedia(post.media || [], post.image);
    const payload = {
      id: post.id,
      author_email: post.authorEmail.trim().toLowerCase(),
      author_name: post.authorName,
      author_photo: post.authorPhoto || '',
      content: post.content,
      image: serializedMedia,
      timestamp: post.timestamp,
      likes: post.likes || []
    };

    const { error } = await supabase.from('community_posts').upsert(payload, { onConflict: 'id' });

    if (error) {
      // If an admin posts on behalf of another registered account, RLS on authenticated JWT
      // checks author_email = jwt email; retry via stateless anon client if allowed by policy.
      const msg = (error.message || '').toLowerCase();
      if (msg.includes('row-level security') || msg.includes('violates')) {
        const retry = await anonDbClient.from('community_posts').upsert(payload, { onConflict: 'id' });
        if (!retry.error) {
          return { success: true };
        }
        return { success: false, error: retry.error.message };
      }
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

export async function updateCommunityPostLikesInSupabase(postId: string, likes: string[]): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('community_posts')
      .update({ likes })
      .eq('id', postId);
    return !error;
  } catch {
    return false;
  }
}

export async function deleteCommunityPostFromSupabase(
  postId: string,
  options?: { authorEmail?: string; isAdmin?: boolean }
): Promise<boolean> {
  try {
    let query = supabase.from('community_posts').delete().eq('id', postId);
    if (!options?.isAdmin) {
      const cleanEmail = (options?.authorEmail || '').trim().toLowerCase();
      if (!cleanEmail) return false;
      query = query.ilike('author_email', cleanEmail);
    }
    const { data, error } = await query.select('id');
    if (error) return false;
    return Array.isArray(data) ? data.length > 0 : true;
  } catch {
    return false;
  }
}

// ==============================================================================
// SUGGESTIONS & FEEDBACK TO ADMIN INTEGRATION
// ==============================================================================

export async function fetchSuggestionsFromSupabase(userEmail?: string, isAdmin?: boolean): Promise<Suggestion[]> {
  try {
    let query = supabase.from('suggestions').select('*');
    if (!isAdmin && userEmail) {
      const cleanEmail = userEmail.trim().toLowerCase();
      query = query.eq('sender_email', cleanEmail);
    }
    const { data, error } = await query.order('created_at', { ascending: false });
    if (error || !data) return [];
    return data.map(row => ({
      id: String(row.id),
      senderEmail: (row.sender_email || '').trim().toLowerCase(),
      senderName: row.sender_name || '',
      senderRole: row.sender_role || 'Member',
      senderPhoto: row.sender_photo || '',
      targetAdminEmail: (row.target_admin_email || '').trim().toLowerCase(),
      category: (row.category as SuggestionCategory) || 'General Feedback',
      subject: row.subject || '',
      content: row.content || '',
      urgency: (row.urgency as SuggestionUrgency) || 'Normal',
      status: (row.status as SuggestionStatus) || 'Pending',
      adminResponse: row.admin_response || '',
      createdAt: Number(row.created_at_ms) || (row.created_at ? new Date(row.created_at).getTime() : Date.now()),
      updatedAt: Number(row.updated_at_ms) || Date.now()
    }));
  } catch {
    return [];
  }
}

export async function createSuggestionInSupabase(sugg: Suggestion): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase.from('suggestions').upsert({
      id: sugg.id,
      sender_email: sugg.senderEmail.trim().toLowerCase(),
      sender_name: sugg.senderName,
      sender_role: sugg.senderRole || 'Member',
      sender_photo: sugg.senderPhoto || '',
      target_admin_email: sugg.targetAdminEmail.trim().toLowerCase(),
      category: sugg.category,
      subject: sugg.subject,
      content: sugg.content,
      urgency: sugg.urgency,
      status: sugg.status,
      admin_response: sugg.adminResponse || '',
      created_at_ms: sugg.createdAt,
      updated_at_ms: sugg.updatedAt
    }, { onConflict: 'id' });

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

export async function updateSuggestionStatusInSupabase(
  suggestionId: string, 
  status: SuggestionStatus, 
  adminResponse?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const payload: any = { status, updated_at_ms: Date.now() };
    if (adminResponse !== undefined) {
      payload.admin_response = adminResponse;
    }
    const { error } = await supabase
      .from('suggestions')
      .update(payload)
      .eq('id', suggestionId);

    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

export async function deleteSuggestionFromSupabase(suggestionId: string): Promise<boolean> {
  try {
    const { error } = await supabase.from('suggestions').delete().eq('id', suggestionId);
    return !error;
  } catch {
    return false;
  }
}

// ==============================================================================
// APPOINTMENTS SUPABASE INTEGRATION
// ==============================================================================

export async function fetchAppointmentsFromSupabase(userEmail: string): Promise<Appointment[]> {
  if (missingSupabaseTables.has('appointments')) return [];
  try {
    const cleanEmail = userEmail.trim().toLowerCase();
    const { data, error } = await supabase
      .from('appointments')
      .select('*')
      .or(`host_email.eq.${cleanEmail},booker_email.eq.${cleanEmail}`)
      .order('created_at_ms', { ascending: false });

    if (error) {
      if (isMissingTableError(error)) missingSupabaseTables.add('appointments');
      return [];
    }
    if (!data) return [];
    return data.map(row => ({
      id: String(row.id),
      hostEmail: (row.host_email || '').trim().toLowerCase(),
      hostName: row.host_name || '',
      bookerEmail: (row.booker_email || '').trim().toLowerCase(),
      bookerName: row.booker_name || '',
      topic: row.topic || '',
      date: row.date || '',
      timeSlot: row.time_slot || '',
      notes: row.notes || '',
      status: (row.status as Appointment['status']) || 'Scheduled',
      createdAt: Number(row.created_at_ms) || (row.created_at ? new Date(row.created_at).getTime() : Date.now())
    }));
  } catch {
    return [];
  }
}

export async function createAppointmentInSupabase(appt: Appointment): Promise<{ success: boolean; error?: string }> {
  if (missingSupabaseTables.has('appointments')) return { success: false, error: 'Table not created yet' };
  try {
    const { error } = await supabase.from('appointments').upsert({
      id: appt.id,
      host_email: appt.hostEmail.trim().toLowerCase(),
      host_name: appt.hostName,
      booker_email: appt.bookerEmail.trim().toLowerCase(),
      booker_name: appt.bookerName,
      topic: appt.topic,
      date: appt.date,
      time_slot: appt.timeSlot,
      notes: appt.notes || '',
      status: appt.status,
      created_at_ms: appt.createdAt
    }, { onConflict: 'id' });

    if (error) {
      if (isMissingTableError(error)) missingSupabaseTables.add('appointments');
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

export async function updateAppointmentStatusInSupabase(appointmentId: string, status: Appointment['status']): Promise<boolean> {
  if (missingSupabaseTables.has('appointments')) return false;
  try {
    const { error } = await supabase
      .from('appointments')
      .update({ status })
      .eq('id', appointmentId);
    if (error && isMissingTableError(error)) missingSupabaseTables.add('appointments');
    return !error;
  } catch {
    return false;
  }
}

// ==============================================================================
// ANNOUNCEMENTS SUPABASE INTEGRATION
// ==============================================================================

export async function fetchAnnouncementsFromSupabase(): Promise<Announcement[]> {
  if (missingSupabaseTables.has('announcements')) return [];
  try {
    const { data, error } = await supabase
      .from('announcements')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      if (isMissingTableError(error)) missingSupabaseTables.add('announcements');
      return [];
    }
    if (!data) return [];
    return data.map(row => {
      const decoded = decodeAnnouncementDescription(row.description);
      return {
        id: Number(row.id),
        title: row.title || '',
        type: (row.type as Announcement['type']) || 'general',
        occupation: row.occupation || '',
        contact: row.contact || '',
        desc: decoded.desc,
        posterEmail: (row.poster_email || '').trim().toLowerCase(),
        posterName: row.poster_name || '',
        posterRole: row.poster_role || 'Member',
        time: row.posted_time || '',
        media: decoded.media,
        ...decoded.details
      };
    });
  } catch {
    return [];
  }
}

export async function createAnnouncementInSupabase(ann: Announcement): Promise<{ success: boolean; error?: string }> {
  if (missingSupabaseTables.has('announcements')) return { success: false, error: 'Table not created yet' };
  try {
    const encodedDesc = encodeAnnouncementDescription(ann.desc, ann.media, {
      price: ann.price,
      location: ann.location,
      deliveryMode: ann.deliveryMode,
      turnaround: ann.turnaround,
      availability: ann.availability,
      highlights: ann.highlights,
      website: ann.website
    });
    const { error } = await supabase.from('announcements').upsert({
      id: ann.id,
      title: ann.title,
      type: ann.type,
      occupation: ann.occupation || '',
      contact: ann.contact,
      description: encodedDesc,
      poster_email: ann.posterEmail.trim().toLowerCase(),
      poster_name: ann.posterName,
      poster_role: ann.posterRole,
      posted_time: ann.time
    }, { onConflict: 'id' });

    if (error) {
      if (isMissingTableError(error)) missingSupabaseTables.add('announcements');
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message };
  }
}

export async function deleteAnnouncementFromSupabase(annId: number): Promise<boolean> {
  if (missingSupabaseTables.has('announcements')) return false;
  try {
    const { error } = await supabase.from('announcements').delete().eq('id', annId);
    if (error && isMissingTableError(error)) missingSupabaseTables.add('announcements');
    return !error;
  } catch {
    return false;
  }
}

// ==============================================================================
// NOTIFICATIONS SUPABASE INTEGRATION
// ==============================================================================

export async function fetchNotificationsFromSupabase(userEmail: string): Promise<Notification[]> {
  if (missingSupabaseTables.has('notifications')) return [];
  try {
    const cleanEmail = userEmail.trim().toLowerCase();
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_email', cleanEmail)
      .order('time_ms', { ascending: false })
      .limit(50);

    if (error) {
      if (isMissingTableError(error)) missingSupabaseTables.add('notifications');
      return [];
    }
    if (!data) return [];
    return data.map(row => ({
      id: Number(row.id),
      type: (row.type as Notification['type']) || 'account',
      text: row.text || '',
      sub: row.sub || '',
      time: Number(row.time_ms) || Date.now(),
      read: Boolean(row.read)
    }));
  } catch {
    return [];
  }
}

export async function createNotificationInSupabase(userEmail: string, notif: Notification): Promise<boolean> {
  if (missingSupabaseTables.has('notifications')) return false;
  try {
    const { error } = await supabase.from('notifications').insert({
      id: notif.id,
      user_email: userEmail.trim().toLowerCase(),
      type: notif.type,
      text: notif.text,
      sub: notif.sub || '',
      time_ms: notif.time,
      read: notif.read
    });
    if (error && isMissingTableError(error)) missingSupabaseTables.add('notifications');
    return !error;
  } catch {
    return false;
  }
}

export async function markNotificationsReadInSupabase(userEmail: string): Promise<boolean> {
  if (missingSupabaseTables.has('notifications')) return false;
  try {
    const { error } = await supabase
      .from('notifications')
      .update({ read: true })
      .eq('user_email', userEmail.trim().toLowerCase())
      .eq('read', false);
    if (error && isMissingTableError(error)) missingSupabaseTables.add('notifications');
    return !error;
  } catch {
    return false;
  }
}

export async function deleteNotificationFromSupabase(userEmail: string, notifId: number): Promise<boolean> {
  if (missingSupabaseTables.has('notifications')) return false;
  try {
    const { error } = await supabase
      .from('notifications')
      .delete()
      .eq('id', notifId)
      .eq('user_email', userEmail.trim().toLowerCase());
    if (error && isMissingTableError(error)) missingSupabaseTables.add('notifications');
    return !error;
  } catch {
    return false;
  }
}

export async function clearAllNotificationsInSupabase(userEmail: string): Promise<boolean> {
  if (missingSupabaseTables.has('notifications')) return false;
  try {
    const { error } = await supabase
      .from('notifications')
      .delete()
      .eq('user_email', userEmail.trim().toLowerCase());
    if (error && isMissingTableError(error)) missingSupabaseTables.add('notifications');
    return !error;
  } catch {
    return false;
  }
}

// ==============================================================================
// SEARCH HISTORY SUPABASE INTEGRATION
// ==============================================================================

export async function fetchSearchHistoryFromSupabase(userEmail: string): Promise<JobSearchHistory[]> {
  if (missingSupabaseTables.has('search_history')) return [];
  try {
    const cleanEmail = userEmail.trim().toLowerCase();
    const { data, error } = await supabase
      .from('search_history')
      .select('*')
      .eq('user_email', cleanEmail)
      .order('timestamp_ms', { ascending: false })
      .limit(10);

    if (error) {
      if (isMissingTableError(error)) missingSupabaseTables.add('search_history');
      return [];
    }
    if (!data) return [];
    return data.map(row => ({
      id: String(row.id),
      type: row.type || 'all',
      location: row.location || '',
      timestamp: Number(row.timestamp_ms) || Date.now()
    }));
  } catch {
    return [];
  }
}

export async function saveSearchHistoryInSupabase(userEmail: string, item: JobSearchHistory): Promise<boolean> {
  if (missingSupabaseTables.has('search_history')) return false;
  try {
    const { error } = await supabase.from('search_history').insert({
      id: item.id,
      user_email: userEmail.trim().toLowerCase(),
      type: item.type,
      location: item.location,
      timestamp_ms: item.timestamp
    });
    if (error && isMissingTableError(error)) missingSupabaseTables.add('search_history');
    return !error;
  } catch {
    return false;
  }
}

export async function clearSearchHistoryInSupabase(userEmail: string): Promise<boolean> {
  if (missingSupabaseTables.has('search_history')) return false;
  try {
    const { error } = await supabase
      .from('search_history')
      .delete()
      .eq('user_email', userEmail.trim().toLowerCase());
    if (error && isMissingTableError(error)) missingSupabaseTables.add('search_history');
    return !error;
  } catch {
    return false;
  }
}

async function getAuthenticatedCaller(): Promise<{ accessToken: string; email: string } | null> {
  try {
    const { data } = await supabase.auth.getSession();
    let session = data?.session;
    if (!session?.access_token) {
      const refreshed = await supabase.auth.refreshSession().catch(() => ({ data: { session: null } }));
      session = refreshed?.data?.session ?? null;
    }
    if (session?.access_token && session?.user?.email) {
      return {
        accessToken: session.access_token,
        email: session.user.email.trim().toLowerCase(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchTargetProfileRowDirect(cleanEmail: string): Promise<any | null> {
  const exact = await anonDbClient
    .from('profiles')
    .select('*')
    .eq('email', cleanEmail)
    .maybeSingle();
  if (exact.data) return exact.data;

  const fallback = await anonDbClient
    .from('profiles')
    .select('*')
    .ilike('email', cleanEmail)
    .maybeSingle();
  return fallback.data || null;
}

async function postApiJson(
  url: string,
  body: Record<string, any>,
  token?: string
): Promise<{ isJson: boolean; ok: boolean; status: number; json: any }> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const rawText = await res.text().catch(() => '');
    let parsed: any = null;
    try {
      if (rawText && (contentType.includes('application/json') || rawText.trim().startsWith('{'))) {
        parsed = JSON.parse(rawText);
      }
    } catch {
      parsed = null;
    }

    return {
      isJson: parsed !== null && typeof parsed === 'object',
      ok: res.ok,
      status: res.status,
      json: parsed || {},
    };
  } catch {
    return { isJson: false, ok: false, status: 0, json: {} };
  }
}

export async function rateUserInSupabase(
  targetEmail: string,
  rating: number
): Promise<{ success: boolean; data?: User; error?: string }> {
  try {
    const cleanTarget = targetEmail.trim().toLowerCase();
    const caller = await getAuthenticatedCaller();
    if (!caller) {
      return { success: false, error: 'Please sign in again to submit a rating.' };
    }
    if (cleanTarget === caller.email) {
      return { success: false, error: 'You cannot rate your own profile.' };
    }

    const apiRes = await postApiJson('/api/profiles/rate', { targetEmail: cleanTarget, rating }, caller.accessToken);
    if (apiRes.isJson && apiRes.ok && apiRes.json?.success) {
      return {
        success: true,
        data: apiRes.json.row ? mapProfileRowToUser(apiRes.json.row) : undefined,
      };
    }
    if (apiRes.isJson && [400, 401, 403, 409].includes(apiRes.status) && apiRes.json?.error) {
      return { success: false, error: apiRes.json.error };
    }

    // Fallback direct Supabase DB update if /api route is unavailable or returned non-JSON
    const targetRow = await fetchTargetProfileRowDirect(cleanTarget);
    if (!targetRow) {
      return { success: false, error: 'Target user profile not found in database.' };
    }

    const existingData = (targetRow.profile_data && typeof targetRow.profile_data === 'object')
      ? { ...targetRow.profile_data }
      : {};
    const existingRatings: number[] = Array.isArray(existingData.ratings) ? [...existingData.ratings] : [];
    const existingVoters: Record<string, number> = (existingData.ratingVoters && typeof existingData.ratingVoters === 'object')
      ? { ...existingData.ratingVoters }
      : {};

    if (existingVoters[caller.email]) {
      return { success: false, error: "You've already rated this profile." };
    }

    const updatedProfileData = {
      ...existingData,
      ratings: [...existingRatings, rating],
      ratingVoters: { ...existingVoters, [caller.email]: rating },
    };

    const { data: updatedRows, error: updateErr } = await anonDbClient
      .from('profiles')
      .update({
        profile_data: updatedProfileData,
        updated_at: new Date().toISOString(),
      })
      .eq('email', targetRow.email)
      .select();

    if (updateErr || !updatedRows || updatedRows.length === 0) {
      return { success: false, error: updateErr?.message || apiRes.json?.error || 'Failed to save rating to database.' };
    }

    return {
      success: true,
      data: mapProfileRowToUser(updatedRows[0]),
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error submitting rating.' };
  }
}

export async function endorseSkillInSupabase(
  targetEmail: string,
  skill: string
): Promise<{ success: boolean; endorsed?: boolean; data?: User; error?: string }> {
  try {
    const cleanTarget = targetEmail.trim().toLowerCase();
    const cleanSkill = skill.trim();
    const caller = await getAuthenticatedCaller();
    if (!caller) {
      return { success: false, error: 'Please sign in again to endorse skills.' };
    }
    if (cleanTarget === caller.email) {
      return { success: false, error: 'You cannot endorse your own skills.' };
    }

    const apiRes = await postApiJson('/api/profiles/endorse', { targetEmail: cleanTarget, skill: cleanSkill }, caller.accessToken);
    if (apiRes.isJson && apiRes.ok && apiRes.json?.success) {
      return {
        success: true,
        endorsed: Boolean(apiRes.json.endorsed),
        data: apiRes.json.row ? mapProfileRowToUser(apiRes.json.row) : undefined,
      };
    }
    if (apiRes.isJson && [400, 401, 403, 409].includes(apiRes.status) && apiRes.json?.error) {
      return { success: false, error: apiRes.json.error };
    }

    // Fallback direct Supabase DB update if /api route is unavailable or returned non-JSON
    const targetRow = await fetchTargetProfileRowDirect(cleanTarget);
    if (!targetRow) {
      return { success: false, error: 'Target user profile not found in database.' };
    }

    const existingData = (targetRow.profile_data && typeof targetRow.profile_data === 'object')
      ? { ...targetRow.profile_data }
      : {};
    const existingEndorsements: Record<string, string[]> = (existingData.skillEndorsements && typeof existingData.skillEndorsements === 'object')
      ? { ...existingData.skillEndorsements }
      : {};

    const currentList: string[] = Array.isArray(existingEndorsements[cleanSkill])
      ? existingEndorsements[cleanSkill].map((e: string) => String(e).trim().toLowerCase())
      : [];
    const alreadyEndorsed = currentList.includes(caller.email);
    const nextList = alreadyEndorsed
      ? currentList.filter(e => e !== caller.email)
      : [...currentList, caller.email];

    const updatedProfileData = {
      ...existingData,
      skillEndorsements: {
        ...existingEndorsements,
        [cleanSkill]: nextList,
      },
    };

    const { data: updatedRows, error: updateErr } = await anonDbClient
      .from('profiles')
      .update({
        profile_data: updatedProfileData,
        updated_at: new Date().toISOString(),
      })
      .eq('email', targetRow.email)
      .select();

    if (updateErr || !updatedRows || updatedRows.length === 0) {
      return { success: false, error: updateErr?.message || apiRes.json?.error || 'Failed to save skill endorsement to database.' };
    }

    return {
      success: true,
      endorsed: !alreadyEndorsed,
      data: mapProfileRowToUser(updatedRows[0]),
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error updating endorsement.' };
  }
}

export async function updateStaffAssignmentInSupabase(
  employeeEmail: string,
  assignedPost: string,
  assignedBiz: string
): Promise<{ success: boolean; data?: User; error?: string }> {
  try {
    const cleanEmp = employeeEmail.trim().toLowerCase();
    const caller = await getAuthenticatedCaller();
    if (!caller) {
      return { success: false, error: 'Authentication required.' };
    }

    const apiRes = await postApiJson(
      '/api/profiles/staff-assignment',
      { employeeEmail: cleanEmp, assignedPost, assignedBiz },
      caller.accessToken
    );
    if (apiRes.isJson && apiRes.ok && apiRes.json?.success) {
      return {
        success: true,
        data: apiRes.json.row ? mapProfileRowToUser(apiRes.json.row) : undefined,
      };
    }
    if (apiRes.isJson && [400, 401, 403, 409].includes(apiRes.status) && apiRes.json?.error) {
      return { success: false, error: apiRes.json.error };
    }

    const callerRow = await fetchTargetProfileRowDirect(caller.email);
    if (callerRow?.role !== 'BusinessOwner') {
      return { success: false, error: 'Only Business Owners can assign or remove staff roles.' };
    }

    const empRow = await fetchTargetProfileRowDirect(cleanEmp);
    if (!empRow) {
      return { success: false, error: 'Employee profile not found.' };
    }

    const existingData = (empRow.profile_data && typeof empRow.profile_data === 'object')
      ? { ...empRow.profile_data }
      : {};
    const { data: updatedRows, error: updateErr } = await anonDbClient
      .from('profiles')
      .update({
        profile_data: { ...existingData, assignedPost, assignedBiz },
        updated_at: new Date().toISOString(),
      })
      .eq('email', empRow.email)
      .select();

    if (updateErr || !updatedRows || updatedRows.length === 0) {
      return { success: false, error: updateErr?.message || apiRes.json?.error || 'Failed to update staff assignment.' };
    }
    return {
      success: true,
      data: mapProfileRowToUser(updatedRows[0]),
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error updating staff assignment.' };
  }
}

export async function adminUpdateUserInSupabase(
  targetEmail: string,
  updates: { isVerified?: boolean; verificationPending?: boolean; verificationReason?: string; isAdmin?: boolean }
): Promise<{ success: boolean; data?: User; error?: string }> {
  try {
    const cleanTarget = targetEmail.trim().toLowerCase();
    const caller = await getAuthenticatedCaller();
    if (!caller) {
      return { success: false, error: 'Authentication required.' };
    }

    const apiRes = await postApiJson('/api/profiles/admin-update', { targetEmail: cleanTarget, ...updates }, caller.accessToken);
    if (apiRes.isJson && apiRes.ok && apiRes.json?.success) {
      return {
        success: true,
        data: apiRes.json.row ? mapProfileRowToUser(apiRes.json.row) : undefined,
      };
    }
    if (apiRes.isJson && [400, 401, 403, 409].includes(apiRes.status) && apiRes.json?.error) {
      return { success: false, error: apiRes.json.error };
    }

    const callerRow = await fetchTargetProfileRowDirect(caller.email);
    if (!callerRow?.is_admin && callerRow?.role !== 'Admin') {
      return { success: false, error: 'Administrator privileges required.' };
    }

    const targetRow = await fetchTargetProfileRowDirect(cleanTarget);
    if (!targetRow) {
      return { success: false, error: 'Target user profile not found.' };
    }

    const existingData = (targetRow.profile_data && typeof targetRow.profile_data === 'object')
      ? { ...targetRow.profile_data }
      : {};
    const updatePayload: Record<string, any> = { updated_at: new Date().toISOString() };
    if (typeof updates.isVerified === 'boolean') {
      updatePayload.is_verified = updates.isVerified;
      existingData.verificationPending = Boolean(updates.verificationPending ?? false);
      if (typeof updates.verificationReason === 'string') {
        existingData.verificationReason = updates.verificationReason;
      }
      updatePayload.profile_data = existingData;
    }
    if (typeof updates.isAdmin === 'boolean') {
      updatePayload.is_admin = updates.isAdmin;
    }

    const { data: updatedRows, error: updateErr } = await anonDbClient
      .from('profiles')
      .update(updatePayload)
      .eq('email', targetRow.email)
      .select();

    if (updateErr || !updatedRows || updatedRows.length === 0) {
      return { success: false, error: updateErr?.message || apiRes.json?.error || 'Failed to update user in database.' };
    }
    return {
      success: true,
      data: mapProfileRowToUser(updatedRows[0]),
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error updating user.' };
  }
}

export async function incrementProfileViewInSupabase(
  targetEmail: string
): Promise<{ success: boolean; incremented?: boolean; data?: User; error?: string }> {
  try {
    const cleanEmail = targetEmail.trim().toLowerCase();
    const caller = await getAuthenticatedCaller();

    const apiRes = await postApiJson('/api/profiles/view', { targetEmail: cleanEmail }, caller?.accessToken);
    if (apiRes.isJson && apiRes.ok && apiRes.json?.success) {
      return {
        success: true,
        incremented: Boolean(apiRes.json.incremented),
        data: apiRes.json.row ? mapProfileRowToUser(apiRes.json.row) : undefined,
      };
    }

    if (caller && caller.email === cleanEmail) {
      return { success: true, incremented: false };
    }

    const targetRow = await fetchTargetProfileRowDirect(cleanEmail);
    if (!targetRow) {
      return { success: false, error: 'Target user profile not found.' };
    }

    const existingData = (targetRow.profile_data && typeof targetRow.profile_data === 'object')
      ? { ...targetRow.profile_data }
      : {};
    const nextViews = (Number(targetRow.views ?? existingData.views ?? 0) || 0) + 1;

    const { data: updatedRows, error: updateErr } = await anonDbClient
      .from('profiles')
      .update({
        profile_data: { ...existingData, views: nextViews },
      })
      .eq('email', targetRow.email)
      .select();

    if (updateErr || !updatedRows || updatedRows.length === 0) {
      return { success: false, error: updateErr?.message || 'Failed to record profile view.' };
    }

    return {
      success: true,
      incremented: true,
      data: mapProfileRowToUser(updatedRows[0]),
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error recording profile view.' };
  }
}

// ==============================================================================
// ADMIN DATABASE & STORAGE REPORT
// ==============================================================================

export interface StorageTableStat {
  table: string;
  rowCount: number;
  diskBytes: number | null;
  exists: boolean;
}

export interface StorageBucketFile {
  path: string;
  name: string;
  sizeBytes: number;
  mimeType: string;
  updatedAt?: string;
}

export interface StorageBucketReport {
  bucket: string;
  available: boolean;
  error?: string;
  fileCount: number;
  totalBytes: number;
  videoBytes: number;
  videoCount: number;
  imageBytes: number;
  imageCount: number;
  otherBytes: number;
  otherCount: number;
  truncated: boolean;
  largestFiles: StorageBucketFile[];
}

export interface DatabaseStorageReport {
  fetchedAt: number;
  exactDbBytes: number | null;
  usingExactRpc: boolean;
  tables: StorageTableStat[];
  bucket: StorageBucketReport;
}

const REPORT_TABLES = [
  'profiles',
  'community_posts',
  'jobs',
  'job_applications',
  'events',
  'announcements',
  'messages',
  'appointments',
  'suggestions',
  'notifications',
  'search_history',
  'checkouts',
] as const;

async function scanStorageBucket(bucket: string): Promise<StorageBucketReport> {
  const report: StorageBucketReport = {
    bucket,
    available: true,
    fileCount: 0,
    totalBytes: 0,
    videoBytes: 0,
    videoCount: 0,
    imageBytes: 0,
    imageCount: 0,
    otherBytes: 0,
    otherCount: 0,
    truncated: false,
    largestFiles: [],
  };

  const MAX_FILES = 500;
  const MAX_DEPTH = 4;
  const allFiles: StorageBucketFile[] = [];

  const walk = async (prefix: string, depth: number) => {
    if (depth > MAX_DEPTH || allFiles.length >= MAX_FILES) {
      if (allFiles.length >= MAX_FILES) report.truncated = true;
      return;
    }

    const { data, error } = await supabase.storage.from(bucket).list(prefix, {
      limit: 100,
      sortBy: { column: 'name', order: 'asc' },
    });

    if (error) {
      if (depth === 0 && !prefix) {
        report.available = false;
        report.error = error.message || 'Storage bucket is unavailable or inaccessible.';
      }
      return;
    }

    if (!Array.isArray(data)) return;

    for (const entry of data) {
      if (allFiles.length >= MAX_FILES) {
        report.truncated = true;
        break;
      }
      const fullPath = prefix ? `${prefix}/${entry.name}` : entry.name;
      // Supabase Storage returns folders with id === null and no metadata
      const isFolder = entry.id === null && !entry.metadata;
      if (isFolder) {
        await walk(fullPath, depth + 1);
      } else {
        const sizeBytes = Number((entry.metadata as any)?.size || 0);
        const mimeType = String((entry.metadata as any)?.mimetype || '');
        allFiles.push({
          path: fullPath,
          name: entry.name,
          sizeBytes: Number.isFinite(sizeBytes) ? sizeBytes : 0,
          mimeType,
          updatedAt: (entry as any).updated_at || (entry as any).created_at || undefined,
        });
      }
    }
  };

  try {
    await walk('', 0);
  } catch (err: any) {
    report.available = false;
    report.error = err?.message || 'Could not scan storage bucket.';
    return report;
  }

  for (const file of allFiles) {
    report.fileCount += 1;
    report.totalBytes += file.sizeBytes;
    const mime = file.mimeType.toLowerCase();
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (mime.startsWith('video/') || ['mp4', 'webm', 'mov', 'm4v', 'avi', 'mkv'].includes(ext)) {
      report.videoCount += 1;
      report.videoBytes += file.sizeBytes;
    } else if (mime.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg', 'avif'].includes(ext)) {
      report.imageCount += 1;
      report.imageBytes += file.sizeBytes;
    } else {
      report.otherCount += 1;
      report.otherBytes += file.sizeBytes;
    }
  }

  report.largestFiles = [...allFiles]
    .sort((a, b) => b.sizeBytes - a.sizeBytes)
    .slice(0, 6);

  return report;
}

export async function fetchDatabaseStorageReport(): Promise<DatabaseStorageReport> {
  const fetchedAt = Date.now();

  // 1. Optional exact Postgres disk size RPC (works automatically if installed)
  let exactDbBytes: number | null = null;
  let exactTableBytes: Record<string, number> = {};
  let exactTableRows: Record<string, number> = {};
  let usingExactRpc = false;

  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc('get_database_storage_report');
    if (!rpcError && rpcData && typeof rpcData === 'object') {
      const totalDb = Number((rpcData as any).database_bytes);
      if (Number.isFinite(totalDb) && totalDb >= 0) {
        exactDbBytes = totalDb;
        usingExactRpc = true;
      }
      const rpcTables = (rpcData as any).tables;
      if (Array.isArray(rpcTables)) {
        rpcTables.forEach((t: any) => {
          const name = String(t?.table_name || '').trim();
          if (!name) return;
          if (Number.isFinite(Number(t?.total_bytes))) exactTableBytes[name] = Number(t.total_bytes);
          if (Number.isFinite(Number(t?.row_count))) exactTableRows[name] = Number(t.row_count);
        });
      }
    }
  } catch {
    // RPC optional — gracefully fall back to live row counts + serialized payload measurements
  }

  // 2. Live exact row counts across all Online Corporate tables
  const countPromises = REPORT_TABLES.map(async (table): Promise<StorageTableStat> => {
    try {
      const { count, error } = await supabase
        .from(table)
        .select('*', { count: 'exact', head: true });

      if (error) {
        if (isMissingTableError(error)) {
          return { table, rowCount: 0, diskBytes: null, exists: false };
        }
        return {
          table,
          rowCount: exactTableRows[table] ?? 0,
          diskBytes: exactTableBytes[table] ?? null,
          exists: true,
        };
      }

      return {
        table,
        rowCount: typeof count === 'number' ? count : (exactTableRows[table] ?? 0),
        diskBytes: exactTableBytes[table] ?? null,
        exists: true,
      };
    } catch {
      return {
        table,
        rowCount: exactTableRows[table] ?? 0,
        diskBytes: exactTableBytes[table] ?? null,
        exists: false,
      };
    }
  });

  const [tables, bucket] = await Promise.all([
    Promise.all(countPromises),
    scanStorageBucket('community-media'),
  ]);

  return {
    fetchedAt,
    exactDbBytes,
    usingExactRpc,
    tables,
    bucket,
  };
}

