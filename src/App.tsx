/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { 
  Briefcase, 
  MessageSquare, 
  Bell, 
  UserCircle, 
  LogIn,
  LogOut, 
  Search, 
  Menu, 
  X,
  ChevronDown,
  Check,
  Copy,
  RefreshCw,
  Sun,
  Moon,
  Plus,
  Home as HomeIcon,
  MapPin,
  DollarSign,
  Calendar,
  CheckCircle,
  Clock,
  Trash2,
  Send,
  Star,
  Users,
  Building,
  Settings,
  Camera,
  LayoutGrid,
  ThumbsUp,
  ExternalLink,
  Award,
  Globe,
  CalendarDays,
  ShieldCheck,
  FileBadge,
  Copyright,
  ShieldAlert,
  UserCheck,
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  Sparkles,
  Shield,
  Sliders,
  UserX,
  Maximize2,
  BarChart2,
  FileText,
  XCircle,
  Filter,
  CreditCard,
  Database,
  Loader2,
  Receipt,
  Lightbulb,
  Wrench,
  Megaphone,
  Tag,
  Pencil,
  Film,
  Images,
  Video,
  Play,
  ChevronLeft,
  ChevronRight,
  Link2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAppStorage } from './useAppStorage';
import { User, Job, Announcement, Notification, UserRole, PortfolioItem, ServiceItem, CommunityPost, CommunityMediaItem, ProfessionalEvent, Appointment } from './types';
import { 
  signUpWithSupabase, 
  signInWithSupabase, 
  signInWithGoogle,
  resetPasswordForEmail,
  updateUserPassword,
  fetchProfileByEmailFromSupabase,
  uploadImageDataUrlToSupabase,
  uploadCommunityVideoToSupabase
} from './lib/supabase';
import { VerifiedBadge } from './components/VerifiedBadge';
import { AIDocumentVerificationModal } from './components/AIDocumentVerificationModal';
import { SuggestionArea } from './components/SuggestionArea';
import { CommunityFeed } from './components/CommunityFeed';
import { PortfolioManager, PortfolioGallery } from './components/PortfolioSection';
import { AdminAnalytics } from './components/AdminAnalytics';
import { AdminStorageReport } from './components/AdminStorageReport';
import { HomeDirectory, HomeCategoryFilter } from './components/HomeDirectory';
import { ServiceAdDetailModal } from './components/ServiceAdDetailModal';
import { PrivacyPolicyContent, PrivacyPolicyModal } from './components/PrivacyPolicy';
import { TermsAndConditionsContent, TermsAndConditionsModal } from './components/TermsAndConditions';
import { JobsBoard } from './components/JobsBoard';
import { PostJobModal } from './components/PostJobModal';
import {
  getPostMedia,
  isDirectVideoUrl,
  getEmbedVideoUrl,
  formatFileSize,
  MAX_INLINE_VIDEO_BYTES,
  MAX_STORAGE_VIDEO_BYTES,
  MAX_AD_IMAGES
} from './lib/communityMedia';

// --- Sub-components (Simplified for now, can be extracted later) ---

const Badge = ({ children, className = "" }: { children: React.ReactNode, className?: string }) => (
  <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${className}`}>
    {children}
  </span>
);

const calcRating = (ratings: number[] = []) => {
  if (ratings.length === 0) return 0;
  return (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1);
};

const normalizeWebsiteUrl = (raw?: string): { value: string; error?: string } => {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { value: '' };

  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    return { value: '', error: 'Please enter a valid web link (e.g. mybusiness.com or https://mybusiness.com).' };
  }

  const hasProtocol = /^https?:\/\//i.test(trimmed);
  const candidate = hasProtocol ? trimmed : `https://${trimmed.replace(/^\/+/, '')}`;

  try {
    const parsed = new URL(candidate);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { value: '', error: 'Website link must start with http:// or https://.' };
    }
    const host = parsed.hostname;
    if (!host || (!host.includes('.') && host !== 'localhost') || /\s/.test(trimmed)) {
      return { value: '', error: 'Please enter a valid link like mybusiness.com or https://mybusiness.com.' };
    }
    return { value: candidate };
  } catch {
    return { value: '', error: 'Please enter a valid link like mybusiness.com or https://mybusiness.com.' };
  }
};

const getSafeExternalUrl = (raw?: string): string | null => {
  const { value, error } = normalizeWebsiteUrl(raw);
  if (error || !value) return null;
  return value;
};

const QUICK_ENDORSE_SKILLS = [
  'Communication',
  'Leadership',
  'Reliability',
  'Customer Service',
  'Problem Solving',
  'Quality Work'
];

const getProfileSkillsList = (profile?: User | null): { skill: string; endorsers: string[] }[] => {
  if (!profile) return [];
  const rawSkills = String(profile.skills || '')
    .split(/[,;\n]+/)
    .map(s => s.trim())
    .filter(Boolean);
  const endorsementEntries = Object.entries(profile.skillEndorsements || {});
  const seen = new Set<string>();
  const merged: { skill: string; endorsers: string[] }[] = [];

  const getEndorsersFor = (label: string): string[] => {
    const keyLower = label.toLowerCase();
    const all: string[] = [];
    endorsementEntries.forEach(([k, v]) => {
      if (k.trim().toLowerCase() === keyLower && Array.isArray(v)) {
        v.forEach(email => {
          const clean = String(email || '').trim().toLowerCase();
          if (clean && !all.includes(clean)) all.push(clean);
        });
      }
    });
    return all;
  };

  for (const s of rawSkills) {
    const lower = s.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    merged.push({ skill: s, endorsers: getEndorsersFor(s) });
  }

  for (const [k] of endorsementEntries) {
    const cleanKey = k.trim();
    const lower = cleanKey.toLowerCase();
    if (!cleanKey || seen.has(lower)) continue;
    const endorsers = getEndorsersFor(cleanKey);
    if (endorsers.length === 0) continue;
    seen.add(lower);
    merged.push({ skill: cleanKey, endorsers });
  }

  return merged;
};

const getPresenceStatus = (
  email: string | null | undefined,
  onlineList: string[],
  lastSeenMap: Record<string, number>
): { isOnline: boolean; label: string } => {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean) return { isOnline: false, label: 'Offline' };
  if (onlineList.includes(clean)) return { isOnline: true, label: 'Online' };
  const lastSeen = lastSeenMap[clean];
  if (lastSeen) {
    return {
      isOnline: false,
      label: `Offline • Last seen at ${new Date(lastSeen).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    };
  }
  return { isOnline: false, label: 'Offline' };
};

const BANNER_PRESETS = [
  {
    id: 'preset:navy-gold',
    label: 'Executive Gold',
    className: 'bg-gradient-to-br from-[#0f1923] via-[#1c2b3c] to-[#3a2f18]'
  },
  {
    id: 'preset:royal-blue',
    label: 'Sapphire',
    className: 'bg-gradient-to-br from-[#0d1b3e] via-[#1e3a6e] to-[#0f1923]'
  },
  {
    id: 'preset:emerald',
    label: 'Emerald',
    className: 'bg-gradient-to-br from-[#0c241d] via-[#144736] to-[#0f1923]'
  },
  {
    id: 'preset:burgundy',
    label: 'Crimson',
    className: 'bg-gradient-to-br from-[#2d121c] via-[#531c2e] to-[#1a1520]'
  },
  {
    id: 'preset:obsidian',
    label: 'Obsidian',
    className: 'bg-gradient-to-br from-[#14171c] via-[#2b313c] to-[#12151a]'
  },
  {
    id: 'preset:sunrise',
    label: 'Amber Horizon',
    className: 'bg-gradient-to-br from-[#1a2232] via-[#4a3519] to-[#8a6523]'
  }
];

const ProfileBanner = ({
  banner,
  role,
  children
}: {
  banner?: string;
  role?: string;
  children?: React.ReactNode;
}) => {
  const isImage = Boolean(banner && (banner.startsWith('data:image/') || /^https?:\/\//i.test(banner)));
  const preset = BANNER_PRESETS.find(p => p.id === banner) || BANNER_PRESETS[0];

  return (
    <div className={`relative w-full h-full overflow-hidden ${isImage ? 'bg-oc-navy' : preset.className}`}>
      {isImage ? (
        <>
          <img src={banner} alt="Profile banner" className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-black/20" />
        </>
      ) : (
        <>
          {/* Subtle architectural dot pattern & gold light sweep */}
          <div
            className="absolute inset-0 opacity-[0.14]"
            style={{
              backgroundImage: 'radial-gradient(rgba(232, 204, 122, 0.85) 1px, transparent 1px)',
              backgroundSize: '18px 18px'
            }}
          />
          <div className="absolute -top-12 -right-10 w-56 h-56 rounded-full bg-oc-gold/20 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-16 left-1/3 w-48 h-48 rounded-full bg-white/10 blur-2xl pointer-events-none" />
          <div className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-transparent via-oc-gold/60 to-transparent" />
          {role && (
            <div className="absolute bottom-3 right-5 text-[10px] font-bold uppercase tracking-[0.22em] text-oc-gold-light/70 select-none pointer-events-none hidden sm:block">
              {role === 'BusinessOwner' ? 'Business Identity' : role === 'Employer' ? 'Employer Profile' : 'Professional Card'}
            </div>
          )}
        </>
      )}
      {children}
    </div>
  );
};

export default function App() {
  const {
    currentUser,
    users,
    announcements,
    jobs,
    notifications,
    messages,
    onlineUsers,
    lastSeenByEmail,
    communityPosts,
    events,
    applications,
    isLoading,
    login,
    logout,
    updateCurrentUser,
    addNotificationTo,
    setAnnouncements,
    addAnnouncement,
    setJobs,
    addJob,
    addCommunityPost,
    likePost,
    addEvent,
    joinEvent,
    createJobApplication,
    updateApplicationStatus,
    appointments,
    bookAppointment,
    cancelAppointment,
    sendMessage,
    markThreadAsRead,
    markNotifsRead,
    deleteNotification,
    clearAllNotifications,
    saveUser,
    searchHistory,
    saveJobSearch,
    clearSearchHistory,
    deleteUser,
    rateUser,
    endorseUserSkill,
    assignStaffPost,
    recordProfileView,
    toggleUserVerified,
    deleteJob,
    deleteAnnouncement,
    deleteCommunityPost,
    deleteEvent,
    broadcastNotification,
    suggestions,
    submitSuggestion,
    updateSuggestionStatus,
    deleteSuggestion,
    isPasswordRecovery,
    setIsPasswordRecovery,
    needsRoleOnboarding,
    setNeedsRoleOnboarding
  } = useAppStorage();

  const [activePage, setActivePage] = useState<'home' | 'jobs' | 'messages' | 'notifications' | 'card' | 'discover' | 'community' | 'events' | 'applications' | 'about' | 'admin' | 'suggestions' | 'privacy' | 'terms'>('about');
  const [isGuestMode, setIsGuestMode] = useState(false);
  const [guestPromptAction, setGuestPromptAction] = useState<string | null>(null);
  const [activeConversation, setActiveConversation] = useState<string | null>(null);
  const [messageInput, setMessageInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const requireAuth = (actionLabel = 'use this feature'): boolean => {
    if (currentUser) return true;
    setGuestPromptAction(actionLabel);
    return false;
  };

  const enterGuestMode = () => {
    setGuestPromptAction(null);
    setIsGuestMode(true);
    setActivePage('home');
    setIsSidebarOpen(false);
  };

  const exitGuestToAuth = (mode: 'login' | 'signup' = 'login') => {
    setGuestPromptAction(null);
    setViewingProfile(null);
    setSelectedServiceAd(null);
    setIsGuestMode(false);
    setAuthMode(mode);
    setAuthError('');
    setActivePage('home');
    setIsSidebarOpen(false);
  };

  // Password Reset & Recovery State
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotMsg, setForgotMsg] = useState('');
  const [forgotError, setForgotError] = useState('');

  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [recoveryError, setRecoveryError] = useState('');
  const [recoverySuccess, setRecoverySuccess] = useState('');

  // Auto-scroll chat to latest message
  useEffect(() => {
    if (activePage === 'messages' && activeConversation) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activePage, activeConversation, messages]);

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(() => {
    try {
      return localStorage.getItem('oc_dark') === 'true';
    } catch {
      return false;
    }
  });

  // Admin Controls State
  const [adminTab, setAdminTab] = useState<'analytics' | 'storage' | 'verifications' | 'users' | 'jobs' | 'community' | 'broadcast' | 'suggestions'>('analytics');
  const [confirmClearAllNotifs, setConfirmClearAllNotifs] = useState(false);
  const [adminSearchQuery, setAdminSearchQuery] = useState('');
  const [adminRoleFilter, setAdminRoleFilter] = useState<'all' | 'Employee' | 'Employer' | 'BusinessOwner'>('all');
  const [adminDocPreview, setAdminDocPreview] = useState<{ user: User } | null>(null);
  const [showBroadcastModal, setShowBroadcastModal] = useState(false);
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastFeedback, setBroadcastFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [staffFeedback, setStaffFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [declineReasonModal, setDeclineReasonModal] = useState<{ email: string; name: string } | null>(null);
  const [declineReasonInput, setDeclineReasonInput] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [hideCommunityWarning, setHideCommunityWarning] = useState(() => {
    try {
      return localStorage.getItem('oc_hide_community_warning') === 'true';
    } catch {
      return false;
    }
  });
  const [authError, setAuthError] = useState('');
  const [authSuccessMsg, setAuthSuccessMsg] = useState('');
  const [isAuthLoading, setIsAuthLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [setupError, setSetupError] = useState('');
  const [setupPhoto, setSetupPhoto] = useState('');
  const [setupSkills, setSetupSkills] = useState<string[]>([]);
  const [setupSkillInput, setSetupSkillInput] = useState('');
  const [setupServices, setSetupServices] = useState<ServiceItem[]>([]);
  const [setupServiceTitle, setSetupServiceTitle] = useState('');
  const [setupServiceCategory, setSetupServiceCategory] = useState('Consulting');
  const [setupServicePrice, setSetupServicePrice] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [roleSelection, setRoleSelection] = useState<UserRole | null>(null);

  const addSetupSkill = (raw: string) => {
    const parts = raw
      .split(/[,;\n]+/)
      .map(s => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    setSetupSkills(prev => {
      const next = [...prev];
      parts.forEach(p => {
        if (!next.some(existing => existing.toLowerCase() === p.toLowerCase())) {
          next.push(p);
        }
      });
      return next;
    });
    setSetupSkillInput('');
  };

  const addSetupService = () => {
    const cleanTitle = setupServiceTitle.trim();
    if (!cleanTitle) return;
    const item: ServiceItem = {
      id: `svc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      title: cleanTitle,
      category: setupServiceCategory || 'Consulting',
      price: setupServicePrice.trim(),
      deliveryMode: 'Hybrid',
      description: '',
      active: true,
      createdAt: Date.now()
    };
    setSetupServices(prev => [...prev, item]);
    setSetupServiceTitle('');
    setSetupServicePrice('');
  };
  
  // Appointment / Meeting Booking State
  const [bookingTarget, setBookingTarget] = useState<User | null>(null);
  const [bookingTopic, setBookingTopic] = useState('15-min Discovery Call');
  const [bookingDate, setBookingDate] = useState('');
  const [bookingTimeSlot, setBookingTimeSlot] = useState('10:00 AM - 10:30 AM');
  const [bookingNotes, setBookingNotes] = useState('');
  const [bookingSuccess, setBookingSuccess] = useState<Appointment | null>(null);
  const [showMyBookingsModal, setShowMyBookingsModal] = useState(false);
  
  // Profile Editing State
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileSaveFeedback, setProfileSaveFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [editForm, setEditForm] = useState<Partial<User>>({});

  // Services Offered & Service Ads State
  const [newServiceItem, setNewServiceItem] = useState<Partial<ServiceItem>>({
    title: '',
    category: 'Consulting',
    price: '',
    deliveryMode: 'Hybrid',
    description: '',
    image: '',
    active: true
  });
  const [isAddingService, setIsAddingService] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [isSavingService, setIsSavingService] = useState(false);
  const [serviceFeedback, setServiceFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [annType, setAnnType] = useState<'service' | 'hiring' | 'looking' | 'general'>('service');
  const [annTitle, setAnnTitle] = useState('');
  const [annCategoryOrPrice, setAnnCategoryOrPrice] = useState('');
  const [annContact, setAnnContact] = useState('');
  const [annDesc, setAnnDesc] = useState('');
  const [isPostingAnn, setIsPostingAnn] = useState(false);
  const [annError, setAnnError] = useState('');
  const [annMedia, setAnnMedia] = useState<CommunityMediaItem[]>([]);
  const [annMediaProcessing, setAnnMediaProcessing] = useState(false);
  const [annMediaStatus, setAnnMediaStatus] = useState('');
  const [showAnnVideoLink, setShowAnnVideoLink] = useState(false);
  const [annVideoLinkDraft, setAnnVideoLinkDraft] = useState('');
  const [annPrice, setAnnPrice] = useState('');
  const [annLocation, setAnnLocation] = useState('');
  const [annDeliveryMode, setAnnDeliveryMode] = useState('');
  const [annTurnaround, setAnnTurnaround] = useState('');
  const [annAvailability, setAnnAvailability] = useState('');
  const [annHighlights, setAnnHighlights] = useState('');
  const [annWebsite, setAnnWebsite] = useState('');
  const [selectedServiceAd, setSelectedServiceAd] = useState<Announcement | null>(null);
  const [annLightbox, setAnnLightbox] = useState<{ ad: Announcement; index: number } | null>(null);

  // Event State
  const [showAddEventModal, setShowAddEventModal] = useState(false);
  const [eventForm, setEventForm] = useState<Partial<ProfessionalEvent>>({ type: 'Webinar', date: '', location: '', title: '', description: '' });

  // Staff Management State
  const [staffEmailInput, setStaffEmailInput] = useState('');
  const [hierarchyView, setHierarchyView] = useState<'table' | 'chart'>('table');
  const [assigningStaff, setAssigningStaff] = useState<{email: string, name: string} | null>(null);
  
  const [showRoleModal, setShowRoleModal] = useState(false);
  const [showSetupModal, setShowSetupModal] = useState(false);
  const [showJobModal, setShowJobModal] = useState(false);
  const [showAnnModal, setShowAnnModal] = useState(false);
  const [showProfileVerificationForm, setShowProfileVerificationForm] = useState(false);
  const [viewingProfile, setViewingProfile] = useState<User | null>(null);

  const isMainAdmin = Boolean(currentUser?.isAdmin || currentUser?.role === 'Admin');

  const pendingVerificationsCount = useMemo(() => {
    return (Object.values(users) as User[]).filter(u => u.verificationPending || (u.verificationDoc && !u.isVerified)).length;
  }, [users]);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchType, setSearchType] = useState<'all' | 'people' | 'businesses' | 'services' | 'jobs'>('all');
  const [homeCategory, setHomeCategory] = useState<HomeCategoryFilter>('all');
  const [isSearchTypeOpen, setIsSearchTypeOpen] = useState(false);
  const searchTypeRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchTypeRef.current && !searchTypeRef.current.contains(event.target as Node)) {
        setIsSearchTypeOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Job Filter State
  const [jobTypeFilter, setJobTypeFilter] = useState('all');
  const [jobLocationFilter, setJobLocationFilter] = useState('');
  
  // Job Application State
  const [applyingForJob, setApplyingForJob] = useState<Job | null>(null);
  const [isApplying, setIsApplying] = useState(false);
  const [attachResume, setAttachResume] = useState(true);

  // Rating & Endorsement State
  const [submittingRating, setSubmittingRating] = useState(false);
  const [submittingEndorseSkill, setSubmittingEndorseSkill] = useState<string | null>(null);
  const [endorseSelectedSkill, setEndorseSelectedSkill] = useState<string>('');
  const [customEndorseSkill, setCustomEndorseSkill] = useState<string>('');
  const [endorseFeedback, setEndorseFeedback] = useState<string | null>(null);
  const [interactionError, setInteractionError] = useState<string | null>(null);

  useEffect(() => {
    setInteractionError(null);
    setEndorseFeedback(null);
    setCustomEndorseSkill('');
    const skills = getProfileSkillsList(viewingProfile);
    setEndorseSelectedSkill(skills.length > 0 ? skills[0].skill : '__custom__');
  }, [viewingProfile?.email]);

  const viewedProfilesSessionRef = useRef<Set<string>>(new Set());

  const openProfileView = async (targetOrEmail: User | string | undefined | null) => {
    if (!targetOrEmail) return;
    const rawEmail = typeof targetOrEmail === 'string' ? targetOrEmail : targetOrEmail.email;
    const cleanEmail = rawEmail?.trim().toLowerCase();
    if (!cleanEmail) return;

    let profileToShow: User | null =
      users[cleanEmail] || (typeof targetOrEmail !== 'string' ? targetOrEmail : null);

    if (!profileToShow) {
      profileToShow = await fetchProfileByEmailFromSupabase(cleanEmail);
    }
    if (!profileToShow) return;

    setViewingProfile(profileToShow);

    const myEmail = currentUser?.email?.trim().toLowerCase();
    if (currentUser && cleanEmail !== myEmail && !viewedProfilesSessionRef.current.has(cleanEmail)) {
      viewedProfilesSessionRef.current.add(cleanEmail);
      const res = await recordProfileView(cleanEmail);
      if (res.success && res.user) {
        setViewingProfile(curr =>
          curr?.email?.trim().toLowerCase() === cleanEmail ? res.user! : curr
        );
      }
    }
  };

  const hasInitiallyRoutedRef = useRef(false);
  const [pendingSignup, setPendingSignup] = useState<{ email: string; password: string } | null>(null);

  useEffect(() => {
    if (!showSetupModal) return;
    if (currentUser && !pendingSignup) {
      setSetupPhoto(currentUser.photo || currentUser.logo || '');
      const existingSkills = String(currentUser.skills || '')
        .split(/[,;\n]+/)
        .map(s => s.trim())
        .filter(Boolean);
      setSetupSkills(existingSkills);
      setSetupSkillInput('');
      setSetupServices(Array.isArray(currentUser.services) ? currentUser.services : []);
    } else {
      setSetupPhoto('');
      setSetupSkills([]);
      setSetupSkillInput('');
      setSetupServices([]);
    }
    setSetupServiceTitle('');
    setSetupServiceCategory('Consulting');
    setSetupServicePrice('');
  }, [showSetupModal, currentUser?.email]);

  // Handle initial route and new user onboarding
  React.useEffect(() => {
    const path = window.location.pathname;

    if (currentUser) {
      setIsGuestMode(false);
      setGuestPromptAction(null);
      if (path === '/privacy' && !hasInitiallyRoutedRef.current) {
        hasInitiallyRoutedRef.current = true;
        setActivePage('privacy');
      } else if (path === '/terms' && !hasInitiallyRoutedRef.current) {
        hasInitiallyRoutedRef.current = true;
        setActivePage('terms');
      } else if (path !== '/about' && activePage === 'about' && !hasInitiallyRoutedRef.current) {
        hasInitiallyRoutedRef.current = true;
        setActivePage('home');
      }
      return;
    }

    if (path === '/privacy') {
      setActivePage('privacy');
    } else if (path === '/terms') {
      setActivePage('terms');
    } else if (path === '/about' && !isGuestMode) {
      setActivePage('about');
    } else if (!isGuestMode) {
      setActivePage('about');
    }
  }, [currentUser]);

  React.useEffect(() => {
    if (currentUser && needsRoleOnboarding && !showSetupModal) {
      setShowRoleModal(true);
    }
  }, [currentUser, needsRoleOnboarding, showSetupModal]);

  const toggleDarkMode = () => {
    const newVal = !isDarkMode;
    setIsDarkMode(newVal);
    try {
      localStorage.setItem('oc_dark', String(newVal));
    } catch {}
  };

  // Sync dark mode class and color-scheme to document root for phone/mobile browsers
  React.useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      document.body.classList.add('dark');
      document.documentElement.style.colorScheme = 'dark';
    } else {
      document.documentElement.classList.remove('dark');
      document.body.classList.remove('dark');
      document.documentElement.style.colorScheme = 'light';
    }
    let metaTheme = document.querySelector('meta[name="theme-color"]');
    if (!metaTheme) {
      metaTheme = document.createElement('meta');
      metaTheme.setAttribute('name', 'theme-color');
      document.head.appendChild(metaTheme);
    }
    metaTheme.setAttribute('content', isDarkMode ? '#0f1923' : '#faf8f4');
  }, [isDarkMode]);

  const handleAuth = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setAuthError('');
    setAuthSuccessMsg('');

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      setAuthError('Please enter an email address.');
      return;
    }

    if (!password) {
      setAuthError('Please enter your password.');
      return;
    }

    if (authMode === 'login') {
      setIsAuthLoading(true);
      
      // 1. Authenticate via Supabase Auth
      try {
        const supResult = await signInWithSupabase(cleanEmail, password);
        
        if (supResult.success && supResult.user) {
          const supMeta = supResult.user.user_metadata || {};
          const dbProfile = (await fetchProfileByEmailFromSupabase(cleanEmail)) || users[cleanEmail];
          const loggedUser: User = dbProfile
            ? {
                ...dbProfile,
                email: cleanEmail,
                name: dbProfile.name || supMeta.name || supMeta.full_name || '',
                bizName: dbProfile.bizName ?? supMeta.bizName ?? '',
                role: dbProfile.role || (supMeta.role as UserRole) || 'Employee',
                occupation: dbProfile.occupation ?? supMeta.occupation ?? '',
                speciality: dbProfile.speciality ?? supMeta.speciality ?? '',
                location: dbProfile.location ?? supMeta.location ?? '',
                description: dbProfile.description ?? supMeta.description ?? '',
                contact: dbProfile.contact || supMeta.contact || '',
                skills: dbProfile.skills || supMeta.skills || '',
                business: dbProfile.business || supMeta.business || '',
                industry: dbProfile.industry || supMeta.industry || '',
                website: dbProfile.website || supMeta.website || '',
                resumeContent: dbProfile.resumeContent || supMeta.resumeContent || '',
                openToWork: dbProfile.openToWork ?? supMeta.openToWork ?? true,
                portfolio: (dbProfile.portfolio && dbProfile.portfolio.length > 0)
                  ? dbProfile.portfolio
                  : (Array.isArray(supMeta.portfolio) ? supMeta.portfolio : []),
                photo: dbProfile.photo || supMeta.avatar_url || supMeta.picture || '',
                logo: dbProfile.logo || dbProfile.photo || supMeta.avatar_url || supMeta.picture || '',
                isVerified: dbProfile.isVerified ?? supMeta.isVerified ?? true,
                isAdmin: Boolean(dbProfile.isAdmin || supMeta.isAdmin || supMeta.is_admin),
              }
            : {
                email: cleanEmail,
                name: supMeta.name || supMeta.full_name || '',
                bizName: supMeta.bizName || '',
                role: (supMeta.role as UserRole) || 'Employee',
                occupation: supMeta.occupation || '',
                speciality: supMeta.speciality || '',
                location: supMeta.location || '',
                description: supMeta.description || '',
                contact: supMeta.contact || '',
                skills: supMeta.skills || '',
                business: supMeta.business || '',
                industry: supMeta.industry || '',
                website: supMeta.website || '',
                resumeContent: supMeta.resumeContent || '',
                openToWork: supMeta.openToWork ?? true,
                portfolio: Array.isArray(supMeta.portfolio) ? supMeta.portfolio : [],
                photo: supMeta.avatar_url || supMeta.picture || '',
                logo: supMeta.avatar_url || supMeta.picture || '',
                isVerified: supMeta.isVerified ?? true,
                isAdmin: Boolean(supMeta.isAdmin || supMeta.is_admin || false),
              };

          if (!dbProfile) {
            await saveUser(loggedUser);
          }
          login(cleanEmail, loggedUser);
          setEmail('');
          setPassword('');
          setConfirmPassword('');
          setAuthError('');
          setIsAuthLoading(false);
          setActivePage('home');
          return;
        }

        setIsAuthLoading(false);
        if (supResult.error) {
          if (supResult.isGoogleAccount) {
            setAuthError(supResult.error);
          } else if (supResult.error.toLowerCase().includes('email not confirmed')) {
            setAuthError('Email not confirmed in Supabase. Please check your confirmation link or turn off "Confirm email" in Supabase Auth Settings.');
          } else if (supResult.error.toLowerCase().includes('invalid login credentials')) {
            setAuthError('Invalid credentials. If you previously registered using Google Sign-In, please click "Sign in with Google" or click "Forgot Password?" to set an email password.');
          } else {
            setAuthError(supResult.error);
          }
        } else {
          setAuthError('No account found with this email. Switch to "Sign Up" to create one.');
        }
      } catch (err: any) {
        setIsAuthLoading(false);
        setAuthError(err?.message || 'Login failed. Please try again.');
      }
    } else {
      // Sign Up mode
      if (!cleanEmail.includes('@') || !cleanEmail.includes('.')) {
        setAuthError('Please enter a valid email address (e.g. user@example.com).');
        return;
      }
      if (password.length < 6) {
        setAuthError('Password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('Passwords do not match. Please verify your password.');
        return;
      }
      if (!acceptedPrivacy) {
        setAuthError('Please read and agree to the Terms and Conditions and Privacy Policy before continuing.');
        return;
      }

      setPendingSignup({ email: cleanEmail, password });
      setAuthError('');
      setShowRoleModal(true);
    }
  };

  const handleGoogleSignIn = async () => {
    if (authMode === 'signup' && !acceptedPrivacy) {
      setAuthError('Please read and agree to the Terms and Conditions and Privacy Policy before continuing.');
      return;
    }
    setAuthError('');
    setAuthSuccessMsg('');
    setIsGoogleLoading(true);
    try {
      const res = await signInWithGoogle();
      if (!res.success && res.error) {
        setAuthError(res.error);
        setIsGoogleLoading(false);
      }
    } catch (err: any) {
      setAuthError(err?.message || 'Failed to initialize Google Sign In');
      setIsGoogleLoading(false);
    }
  };

  const handleSendPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    setForgotMsg('');
    const clean = forgotEmail.trim().toLowerCase();
    if (!clean || !clean.includes('@')) {
      setForgotError('Please enter a valid email address.');
      return;
    }
    setForgotLoading(true);
    const res = await resetPasswordForEmail(clean);
    setForgotLoading(false);
    if (res.success) {
      setForgotMsg('Password reset link sent! Check your inbox or spam folder.');
    } else {
      setForgotError(res.error || 'Failed to send password reset link.');
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError('');
    setRecoverySuccess('');
    if (newPassword.length < 6) {
      setRecoveryError('Password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setRecoveryError('Passwords do not match.');
      return;
    }
    setRecoveryLoading(true);
    const res = await updateUserPassword(newPassword);
    setRecoveryLoading(false);
    if (res.success) {
      setRecoverySuccess('Password successfully updated! You can now continue.');
      setTimeout(() => {
        setIsPasswordRecovery(false);
        setNewPassword('');
        setConfirmNewPassword('');
      }, 2000);
    } else {
      setRecoveryError(res.error || 'Failed to update password.');
    }
  };

  const compressImageFile = (file: File, maxSize: number, onResult: (dataUrl: string) => void) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        try {
          let { width, height } = img;
          if (width > height && width > maxSize) {
            height = Math.round((height * maxSize) / width);
            width = maxSize;
          } else if (height > maxSize) {
            width = Math.round((width * maxSize) / height);
            height = maxSize;
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            onResult(canvas.toDataURL('image/jpeg', 0.85));
            return;
          }
        } catch (e) {
          // Fallback to original dataUrl
        }
        onResult(dataUrl);
      };
      img.onerror = () => {
        onResult(dataUrl);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleProfilePhotoUpload = (file: File) => {
    compressImageFile(file, 400, (compressed) => {
      setEditForm(prev => ({ ...prev, photo: compressed, logo: compressed }));
    });
  };

  const handleBannerUpload = (file: File) => {
    compressImageFile(file, 1200, (compressed) => {
      setEditForm(prev => ({ ...prev, banner: compressed }));
    });
  };

  const startEditing = () => {
    if (!currentUser) return;
    setProfileSaveFeedback(null);
    setEditForm({
      name: currentUser.name || (currentUser.role !== 'BusinessOwner' ? currentUser.bizName || '' : ''),
      occupation: currentUser.occupation || '',
      location: currentUser.location || '',
      description: currentUser.description || '',
      resumeContent: currentUser.resumeContent || '',
      photo: currentUser.photo || currentUser.logo || '',
      logo: currentUser.logo || currentUser.photo || '',
      banner: currentUser.banner || '',
      speciality: currentUser.speciality || '',
      industry: currentUser.industry || '',
      website: currentUser.website || '',
      bizName: currentUser.bizName || (currentUser.role === 'BusinessOwner' ? currentUser.name || '' : ''),
      business: currentUser.business || '',
      skills: currentUser.skills || '',
      contact: currentUser.contact || '',
      openToWork: currentUser.openToWork ?? true
    });
    setIsEditingProfile(true);
  };

  const handleSaveProfile = async () => {
    if (!currentUser) return;
    setIsSavingProfile(true);
    setProfileSaveFeedback(null);
    try {
      const updates: Partial<User> = { ...editForm };
      if (updates.website !== undefined) {
        const websiteCheck = normalizeWebsiteUrl(updates.website);
        if (websiteCheck.error) {
          setProfileSaveFeedback({
            type: 'error',
            message: websiteCheck.error
          });
          return;
        }
        updates.website = websiteCheck.value;
      }
      if (currentUser.role === 'BusinessOwner') {
        const biz = (updates.bizName ?? updates.name ?? '').trim();
        updates.bizName = biz;
        updates.name = biz;
      } else {
        updates.name = (updates.name ?? updates.bizName ?? '').trim();
        updates.bizName = '';
      }

      const res = await updateCurrentUser(updates);
      if (res && !res.success) {
        setProfileSaveFeedback({
          type: 'error',
          message: res.error || 'Could not save profile changes to the database. Please try again.'
        });
        return;
      }

      setIsEditingProfile(false);
      addNotificationTo(currentUser.email, {
        type: 'account',
        text: 'Profile Updated',
        sub: 'Your card details have been saved to the database.'
      });
      setProfileSaveFeedback({
        type: 'success',
        message: 'Profile updated and saved to database!'
      });
      setTimeout(() => setProfileSaveFeedback(null), 5000);
    } catch (err: any) {
      setProfileSaveFeedback({
        type: 'error',
        message: err?.message || 'Failed to save profile changes. Please try again.'
      });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleRateUser = async (targetEmail: string, rating: number) => {
    if (!currentUser || submittingRating) return;
    const cleanTarget = targetEmail.trim().toLowerCase();
    const cleanVoter = currentUser.email.trim().toLowerCase();
    const targetUser = users[cleanTarget] || viewingProfile;
    if (!targetUser) return;

    const currentVoters = targetUser.ratingVoters || {};
    if (currentVoters[cleanVoter] || currentVoters[currentUser.email]) {
      setInteractionError("You've already rated this profile.");
      return;
    }

    setInteractionError(null);
    setSubmittingRating(true);
    try {
      const res = await rateUser(cleanTarget, rating);
      if (!res.success || !res.user) {
        setInteractionError(res.error || 'Failed to save rating to database.');
        return;
      }

      setViewingProfile(res.user);
      addNotificationTo(cleanTarget, {
        type: 'account',
        text: 'New Rating!',
        sub: `${currentUser.bizName || currentUser.name} gave you ${rating} stars!`
      });
    } finally {
      setSubmittingRating(false);
    }
  };

  const handleEndorse = async (targetEmail: string, skill: string) => {
    const cleanSkill = skill.trim();
    if (!currentUser || submittingEndorseSkill) return;
    if (!cleanSkill) {
      setInteractionError('Please choose or enter a skill to endorse.');
      return;
    }
    const cleanTarget = targetEmail.trim().toLowerCase();
    setInteractionError(null);
    setEndorseFeedback(null);
    setSubmittingEndorseSkill(cleanSkill);
    try {
      const res = await endorseUserSkill(cleanTarget, cleanSkill);
      if (!res.success || !res.user) {
        setInteractionError(res.error || 'Failed to save skill endorsement to database.');
        return;
      }

      setViewingProfile(res.user);
      setEndorseSelectedSkill(cleanSkill);
      setCustomEndorseSkill('');
      setEndorseFeedback(
        res.endorsed
          ? `You endorsed "${cleanSkill}".`
          : `Removed your endorsement for "${cleanSkill}".`
      );
      if (res.endorsed) {
        addNotificationTo(cleanTarget, {
          type: 'account',
          text: 'Skill Endorsed!',
          sub: `${currentUser.bizName || currentUser.name} endorsed you for ${cleanSkill}!`
        });
      }
    } finally {
      setSubmittingEndorseSkill(null);
    }
  };

  const [isVerifyingAI, setIsVerifyingAI] = useState(false);
  const [verificationFeedback, setVerificationFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const handleVerificationCompleted = (result: {
    verified: boolean;
    reason: string;
    docType: string;
    confidence?: number;
    checks?: { name: string; passed: boolean; detail: string }[];
    docBase64: string;
  }) => {
    if (!currentUser) return;
    if (result.verified) {
      updateCurrentUser({
        isVerified: true,
        verificationPending: false,
        verificationType: result.docType,
        verificationReason: result.reason,
        verificationConfidence: result.confidence,
        verificationChecks: result.checks,
        verificationDoc: result.docBase64,
        verifiedAt: new Date().toISOString()
      });
      addNotificationTo(currentUser.email, {
        type: 'account',
        text: 'Profile Verified!',
        sub: `Your ${result.docType} was verified by Gemini AI. Your profile now proudly displays the Verified Member badge.`
      });
    }
  };

  const requestVerification = async (doc: string, type: string) => {
    if (!currentUser) return;
    
    setIsVerifyingAI(true);
    setVerificationFeedback(null);
    updateCurrentUser({ 
      verificationPending: true,
      verificationDoc: doc,
      verificationType: type
    });

    try {
      const response = await fetch('/api/verify-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ docBase64: doc, docType: type })
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || 'Verification server error');
      }
      
      const result = await response.json();
      
      if (result.verified && (result.confidence === undefined || result.confidence > 0.5)) {
        updateCurrentUser({ 
          isVerified: true, 
          verificationPending: false,
          verificationReason: result.reason || 'Verified by AI'
        });
        addNotificationTo(currentUser.email, {
          type: 'account',
          text: 'Profile Verified!',
          sub: result.reason || 'AI has successfully verified your professional document.'
        });
        setVerificationFeedback({
          type: 'success',
          message: result.reason || 'Document successfully verified! Your profile now has the Verified Member badge.'
        });
        setTimeout(() => {
          setShowProfileVerificationForm(false);
          setVerificationFeedback(null);
        }, 2200);
      } else {
        updateCurrentUser({ 
          isVerified: false, 
          verificationPending: false,
          verificationReason: result.reason || 'Verification could not be confirmed'
        });
        addNotificationTo(currentUser.email, {
          type: 'account',
          text: 'Verification Declined',
          sub: result.reason || 'The provided document could not be verified by our AI.'
        });
        setVerificationFeedback({
          type: 'error',
          message: result.reason || 'Could not verify document authenticity. Please upload a clear photo of a valid National ID or Passport.'
        });
      }
    } catch (error: any) {
      console.error('Verification error:', error);
      updateCurrentUser({ 
        verificationPending: false 
      });
      setVerificationFeedback({
        type: 'error',
        message: error.message || "AI Verification service error. Please ensure the document image is clear."
      });
    } finally {
      setIsVerifyingAI(false);
    }
  };

  const selectRole = (role: UserRole) => {
    setRoleSelection(role);
    setShowRoleModal(false);
    setShowSetupModal(true);
  };

  const finalizeSetup = async (data: any) => {
    const role = roleSelection || 'Employee';
    const isOAuthOnboarding = Boolean(currentUser && !pendingSignup);

    const websiteCheck = normalizeWebsiteUrl(data.website);
    if (role === 'BusinessOwner' && websiteCheck.error) {
      setSetupError(websiteCheck.error);
      return;
    }
    const cleanWebsite = role === 'BusinessOwner' ? websiteCheck.value : '';

    // Include any skill typed into the input box even if user didn't click Add
    const finalSkillList = [...setupSkills];
    setupSkillInput
      .split(/[,;\n]+/)
      .map(s => s.trim())
      .filter(Boolean)
      .forEach(s => {
        if (!finalSkillList.some(existing => existing.toLowerCase() === s.toLowerCase())) {
          finalSkillList.push(s);
        }
      });
    const finalSkillsStr = role === 'Employee' ? finalSkillList.join(', ') : '';

    // Include any service typed into the input box even if user didn't click Add Service
    const finalServicesList: ServiceItem[] = [...setupServices];
    if (role === 'BusinessOwner' && setupServiceTitle.trim()) {
      finalServicesList.push({
        id: `svc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        title: setupServiceTitle.trim(),
        category: setupServiceCategory || 'Consulting',
        price: setupServicePrice.trim(),
        deliveryMode: 'Hybrid',
        description: '',
        active: true,
        createdAt: Date.now()
      });
    }

    const chosenPhoto = setupPhoto || '';

    if (isOAuthOnboarding && currentUser) {
      setSetupError('');
      setIsAuthLoading(true);
      try {
        const cleanDisplayName = String(
          data.bizName || data.name || currentUser.bizName || currentUser.name || ''
        ).trim();

        const updates: Partial<User> = {
          role,
          name: role === 'BusinessOwner'
            ? cleanDisplayName
            : String(data.name || currentUser.name || '').trim(),
          bizName: role === 'BusinessOwner' ? cleanDisplayName : '',
          location: String(data.location || '').trim(),
          occupation: role === 'BusinessOwner' ? '' : String(data.occupation || '').trim(),
          speciality: role === 'BusinessOwner' ? String(data.speciality || '').trim() : '',
          business: role === 'Employer' ? String(data.business || '').trim() : '',
          industry: role === 'BusinessOwner' ? String(data.industry || '').trim() : '',
          website: cleanWebsite,
          description: String(data.description || '').trim(),
          ...(chosenPhoto ? { photo: chosenPhoto, ...(role === 'BusinessOwner' ? { logo: chosenPhoto } : {}) } : {}),
          ...(role === 'Employee' ? { skills: finalSkillsStr } : {}),
          ...(role === 'BusinessOwner' ? { services: finalServicesList } : {}),
          onboardingCompleted: true,
          updatedAt: Date.now(),
        };

        const res = await updateCurrentUser(updates);
        if (!res.success) {
          setSetupError(res.error || 'Failed to save your role and profile to the database. Please try again.');
          return;
        }

        setNeedsRoleOnboarding(false);
        setShowSetupModal(false);
        setShowRoleModal(false);
        setActivePage('home');
        addNotificationTo(currentUser.email, {
          type: 'account',
          text: 'Welcome to Online Corporate!',
          sub: `Your ${role === 'BusinessOwner' ? 'Business Owner' : role} account is set up and synced with Supabase.`
        });
      } catch (err: any) {
        setSetupError(err?.message || 'Failed to complete account setup. Please try again.');
      } finally {
        setIsAuthLoading(false);
      }
      return;
    }

    const tempEmail = (pendingSignup?.email || email).trim().toLowerCase();
    const tempPassword = pendingSignup?.password || password;
    if (!tempEmail || !tempPassword) {
      setSetupError('Please enter your email and password first.');
      return;
    }
    
    setSetupError('');
    setIsAuthLoading(true);
    
    const profileMeta = {
      role: role,
      name: data.name || (role === 'BusinessOwner' ? data.bizName : ''),
      bizName: data.bizName || (role === 'BusinessOwner' ? data.name : ''),
      location: data.location || '',
      occupation: data.occupation || '',
      speciality: data.speciality || '',
      business: data.business || '',
      industry: data.industry || '',
      website: cleanWebsite,
      description: data.description || '',
      skills: finalSkillsStr,
      services: role === 'BusinessOwner' ? finalServicesList : [],
      onboardingCompleted: true,
    };

    // Register user in Supabase Auth (Visible in Supabase Dashboard -> Authentication -> Users)
    let supRes: any;
    try {
      supRes = await signUpWithSupabase(tempEmail, tempPassword, profileMeta);
    } catch (e: any) {
      console.warn('Supabase registration exception:', e);
      supRes = { success: false, error: e?.message || 'Failed to communicate with Supabase' };
    }

    if (supRes && !supRes.success && supRes.error) {
      const errLower = supRes.error.toLowerCase();
      if (errLower.includes('already registered') || errLower.includes('already in use') || errLower.includes('already exists')) {
        setSetupError(supRes.error || 'This email is already registered in Supabase. Please close this modal and use "Sign In" or click "Forgot Password?" to set an email password.');
        setIsAuthLoading(false);
        return;
      } else if (errLower.includes('password')) {
        setSetupError(`Password error: ${supRes.error}`);
        setIsAuthLoading(false);
        return;
      } else if (errLower.includes('rate limit')) {
        setSetupError('Supabase email rate limit reached. Please wait a moment or disable "Confirm email" in Supabase Dashboard -> Authentication -> Providers -> Email.');
        setIsAuthLoading(false);
        return;
      } else if (errLower.includes('signup disabled') || errLower.includes('not allowed')) {
        setSetupError('Signups are disabled in your Supabase Auth settings. Go to Supabase Dashboard -> Authentication -> Providers -> Email and ensure "Enable Email provider" is turned ON.');
        setIsAuthLoading(false);
        return;
      } else {
        setSetupError(supRes.error);
        setIsAuthLoading(false);
        return;
      }
    }

    const existing = users[tempEmail] || {};
    const newUser: User = {
      ...existing,
      email: tempEmail,
      role: role,
      ...data,
      website: cleanWebsite,
      ...(chosenPhoto ? { photo: chosenPhoto, ...(role === 'BusinessOwner' ? { logo: chosenPhoto } : {}) } : {}),
      ...(role === 'Employee' ? { skills: finalSkillsStr } : {}),
      ...(role === 'BusinessOwner' ? { services: finalServicesList } : {}),
      views: existing.views || 0,
      openToWork: true,
      isVerified: true,
      isAdmin: Boolean(existing.isAdmin || false),
      onboardingCompleted: true,
      updatedAt: Date.now()
    };
    
    await saveUser(newUser);
    login(tempEmail, newUser);
    setPendingSignup(null);
    setIsAuthLoading(false);
    setShowSetupModal(false);
    setActivePage('home');

    if (supRes?.needsEmailConfirm) {
      addNotificationTo(tempEmail, {
        type: 'account',
        text: 'Account Created & Synced to Supabase',
        sub: 'If email confirmation is enabled in Supabase, check your inbox or sign in directly.'
      });
    } else {
      addNotificationTo(tempEmail, {
        type: 'account',
        text: 'Welcome to Online Corporate!',
        sub: 'Your account has been registered and synced with Supabase.'
      });
    }
  };

  const addStaffMember = () => {
    if (!currentUser) return;
    const email = staffEmailInput.trim().toLowerCase();
    if (!email) {
      setStaffFeedback({ type: 'error', text: 'Please enter an employee email address.' });
      return;
    }
    const emp = users[email];
    
    if (!emp) {
      setStaffFeedback({ type: 'error', text: 'No account found with that email.' });
      return;
    }
    if (emp.role !== 'Employee') {
      setStaffFeedback({ type: 'error', text: 'That account is not an Employee.' });
      return;
    }
    
    const existingStaff = currentUser.staff || [];
    if (existingStaff.find(s => s.email === email)) {
      setStaffFeedback({ type: 'error', text: 'Already in your staff list.' });
      return;
    }

    const newStaff = [...existingStaff, { email, name: emp.name || email, post: '' }];
    updateCurrentUser({ staff: newStaff });
    setStaffEmailInput('');
    setStaffFeedback({ type: 'success', text: `${emp.name || email} added to your staff list.` });
    
    // Notify employee
    addNotificationTo(email, {
      type: 'assign',
      text: `You've been added to ${currentUser.bizName || 'a business'} staff`,
      sub: currentUser.bizName || 'Company Update'
    });
  };

  const updateStaffPost = (email: string, post: string) => {
    if (!currentUser) return;
    const cleanEmp = email.trim().toLowerCase();
    const newStaff = (currentUser.staff || []).map(s => 
      s.email.trim().toLowerCase() === cleanEmp ? { ...s, post } : s
    );
    updateCurrentUser({ staff: newStaff });
    assignStaffPost(cleanEmp, post, currentUser.bizName || currentUser.email);

    addNotificationTo(cleanEmp, {
      type: 'assign',
      text: `You've been assigned the post: ${post}`,
      sub: currentUser.bizName || 'Company Update'
    });
    setAssigningStaff(null);
  };

  const removeStaffMember = (email: string) => {
    if (!currentUser) return;
    if (!confirm('Are you sure you want to remove this employee?')) return;
    const cleanEmp = email.trim().toLowerCase();
    const newStaff = (currentUser.staff || []).filter(s => s.email.trim().toLowerCase() !== cleanEmp);
    updateCurrentUser({ staff: newStaff });
    assignStaffPost(cleanEmp, '', '');
  };

  const usersList = useMemo(() => Object.values(users) as User[], [users]);

  const serviceAds = useMemo(() => {
    return announcements.filter(a => a.type === 'service');
  }, [announcements]);

  const totalActiveServicesCount = useMemo(() => {
    const profileServices = usersList.reduce((acc, u) => acc + (u.services || []).filter(s => s.active !== false).length, 0);
    return profileServices + serviceAds.length;
  }, [usersList, serviceAds]);

  const searchResults = useMemo(() => {
    if (!searchQuery) return [];
    const query = searchQuery.toLowerCase();
    let results: any[] = [];

    if (searchType === 'all' || searchType === 'people') {
      const people = usersList.filter(u => 
        (u.role === 'Employee' || u.role === 'Employer') &&
        [u.name, u.occupation, u.speciality, u.location].some(v => v?.toLowerCase().includes(query))
      ).map(u => ({ ...u, type: 'person' }));
      results = [...results, ...people];
    }

    if (searchType === 'all' || searchType === 'businesses') {
      const businesses = usersList.filter(u => 
        u.role === 'BusinessOwner' &&
        [u.bizName, u.speciality, u.location].some(v => v?.toLowerCase().includes(query))
      ).map(u => ({ ...u, type: 'business' }));
      results = [...results, ...businesses];
    }

    if (searchType === 'all' || searchType === 'services') {
      const userServices = usersList.flatMap(u =>
        (u.services || [])
          .filter(s => s.active !== false && [s.title, s.category, s.description, s.price, u.bizName, u.name, u.location].some(v => v?.toLowerCase().includes(query)))
          .map(s => ({
            id: `svc_res_${u.email}_${s.id}`,
            type: 'user_service',
            service: s,
            owner: u
          }))
      );
      const adResults = serviceAds
        .filter(a => [a.title, a.desc, a.occupation, a.posterName].some(v => v?.toLowerCase().includes(query)))
        .map(a => ({ ...a, type: 'service_ad' }));
      results = [...results, ...adResults, ...userServices];
    }

    if (searchType === 'all' || searchType === 'jobs') {
      const jobResults = jobs.filter(j => 
        [j.title, j.desc, j.location, j.posterName].some(v => v?.toLowerCase().includes(query))
      ).map(j => ({ ...j, type: 'job' }));
      results = [...results, ...jobResults];
    }

    return results.slice(0, 12);
  }, [searchQuery, searchType, usersList, jobs, serviceAds]);

  const filteredJobs = useMemo(() => {
    return jobs.filter(job => {
      const matchesType = jobTypeFilter === 'all' || job.type === jobTypeFilter;
      const matchesLocation = !jobLocationFilter || job.location?.toLowerCase().includes(jobLocationFilter.toLowerCase());
      return matchesType && matchesLocation;
    });
  }, [jobs, jobTypeFilter, jobLocationFilter]);

  const renderGuestGate = (title: string, description: string) => (
    <div className="max-w-md mx-auto my-12 bg-white dark:bg-oc-navy p-8 rounded-3xl border border-oc-gold/20 text-center space-y-5 shadow-xl">
      <div className="w-16 h-16 bg-oc-gold/10 text-oc-gold rounded-2xl flex items-center justify-center mx-auto">
        <Lock size={28} />
      </div>
      <div className="space-y-2">
        <h2 className="text-xl font-serif font-bold text-oc-navy dark:text-white">{title}</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">{description}</p>
      </div>
      <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
        <button
          type="button"
          onClick={() => exitGuestToAuth('login')}
          className="flex-1 px-5 py-2.5 bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy font-bold rounded-xl text-xs hover:opacity-90 transition-all shadow cursor-pointer"
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => exitGuestToAuth('signup')}
          className="flex-1 px-5 py-2.5 bg-oc-gold/10 hover:bg-oc-gold/20 text-oc-navy dark:text-oc-gold border border-oc-gold/25 font-bold rounded-xl text-xs transition-all cursor-pointer"
        >
          Create Account
        </button>
      </div>
      <button
        type="button"
        onClick={() => setActivePage('home')}
        className="text-xs font-semibold text-gray-400 hover:text-oc-gold transition-colors cursor-pointer"
      >
        Back to browsing
      </button>
    </div>
  );

  if (isLoading) return <div className="flex items-center justify-center h-screen">Loading...</div>;

  if (!currentUser && !isGuestMode && activePage !== 'about' && activePage !== 'privacy' && activePage !== 'terms') {
    return (
      <div className={`min-h-screen flex flex-col justify-between p-4 relative ${isDarkMode ? 'dark bg-oc-navy-mid text-gray-100' : 'bg-oc-cream text-oc-navy-mid'}`}>
        {/* Top Header Controls */}
        <div className="max-w-md w-full mx-auto flex items-center justify-between pt-4">
          <div className="flex items-center gap-2">
            <Building className="text-oc-gold w-6 h-6" />
            <span className="font-serif font-bold text-lg text-oc-navy dark:text-oc-gold">Online Corporate</span>
          </div>
          <button 
            type="button"
            onClick={toggleDarkMode} 
            className="p-2 rounded-xl bg-white/50 dark:bg-white/10 hover:bg-oc-gold/20 transition-all text-sm flex items-center gap-1.5"
            title="Toggle theme"
          >
            {isDarkMode ? <Sun size={16} className="text-oc-gold" /> : <Moon size={16} className="text-oc-navy" />}
          </button>
        </div>

        {/* Main Card Container */}
        <div className="my-auto py-8">
          <motion.div 
            initial={{ opacity: 0, y: 15 }} 
            animate={{ opacity: 1, y: 0 }} 
            className="bg-white dark:bg-oc-navy p-8 rounded-3xl shadow-2xl w-full max-w-md mx-auto border border-oc-gold/15 relative overflow-hidden"
          >
            <div className="text-center mb-6">
              <div className="w-12 h-12 bg-oc-gold/10 rounded-2xl flex items-center justify-center mx-auto mb-3 text-oc-gold">
                <Building size={24} />
              </div>
              <h1 className="text-2xl font-serif font-bold text-oc-navy dark:text-oc-gold-light mb-1">
                {authMode === 'login' ? 'Welcome Back' : 'Join Online Corporate'}
              </h1>
              <p className="text-xs text-oc-navy-mid/60 dark:text-gray-400">
                {authMode === 'login' 
                  ? 'Access your corporate network & opportunities' 
                  : 'Connect with businesses, employers & top professionals'}
              </p>
            </div>
            
            {/* Tab Switcher */}
            <div className="flex bg-oc-cream dark:bg-white/5 p-1 rounded-2xl mb-6 border border-oc-gold/10">
              <button 
                type="button"
                className={`flex-1 py-2.5 text-xs font-bold rounded-xl transition-all ${
                  authMode === 'login' 
                    ? 'bg-oc-navy text-oc-gold dark:bg-oc-gold dark:text-oc-navy shadow-md' 
                    : 'text-gray-500 dark:text-gray-400 hover:text-oc-navy dark:hover:text-white'
                }`}
                onClick={() => { setAuthMode('login'); setAuthError(''); }}
              >
                Sign In
              </button>
              <button 
                type="button"
                className={`flex-1 py-2.5 text-xs font-bold rounded-xl transition-all ${
                  authMode === 'signup' 
                    ? 'bg-oc-navy text-oc-gold dark:bg-oc-gold dark:text-oc-navy shadow-md' 
                    : 'text-gray-500 dark:text-gray-400 hover:text-oc-navy dark:hover:text-white'
                }`}
                onClick={() => { setAuthMode('signup'); setAuthError(''); }}
              >
                Sign Up
              </button>
            </div>

            {/* Error Message Alert */}
            {authError && (
              <motion.div 
                initial={{ opacity: 0, y: -5 }} 
                animate={{ opacity: 1, y: 0 }}
                className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs flex flex-col gap-2"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{authError}</span>
                </div>
                {(authError.includes('Google') || authError.includes('Forgot Password')) && (
                  <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-red-500/20">
                    <button
                      type="button"
                      onClick={() => {
                        setForgotEmail(email || '');
                        setForgotError('');
                        setForgotMsg('');
                        setShowForgotModal(true);
                      }}
                      className="px-2.5 py-1 bg-red-500/20 hover:bg-red-500/30 text-red-700 dark:text-red-300 font-semibold rounded-lg text-[11px] transition-colors cursor-pointer"
                    >
                      Set / Reset Password
                    </button>
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      className="px-2.5 py-1 bg-oc-navy/10 dark:bg-white/10 hover:bg-oc-navy/20 text-oc-navy dark:text-white font-semibold rounded-lg text-[11px] transition-colors cursor-pointer"
                    >
                      Sign in with Google
                    </button>
                  </div>
                )}
              </motion.div>
            )}

            {/* Success Message Alert */}
            {authSuccessMsg && (
              <motion.div 
                initial={{ opacity: 0, y: -5 }} 
                animate={{ opacity: 1, y: 0 }}
                className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs flex items-center gap-2"
              >
                <CheckCircle size={16} className="flex-shrink-0" />
                <span>{authSuccessMsg}</span>
              </motion.div>
            )}

            {/* Auth Form */}
            <form onSubmit={handleAuth} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3.5 text-gray-400 w-4 h-4" />
                  <input 
                    type="email" 
                    required
                    disabled={isAuthLoading}
                    placeholder="e.g. user@example.com" 
                    className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 focus:border-oc-gold rounded-xl pl-10 pr-4 py-3 text-sm focus:ring-2 focus:ring-oc-gold/20 outline-none transition-all disabled:opacity-60"
                    value={email}
                    onChange={e => { setEmail(e.target.value); setAuthError(''); }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    Password
                  </label>
                  {authMode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setForgotEmail(email || '');
                        setForgotError('');
                        setForgotMsg('');
                        setShowForgotModal(true);
                      }}
                      className="text-[11px] font-semibold text-oc-gold hover:underline cursor-pointer"
                    >
                      Forgot Password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3.5 text-gray-400 w-4 h-4" />
                  <input 
                    type={showPassword ? "text" : "password"}
                    required
                    disabled={isAuthLoading}
                    placeholder={authMode === 'signup' ? 'Create password (min 6 chars)' : 'Enter your password'} 
                    className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 focus:border-oc-gold rounded-xl pl-10 pr-10 py-3 text-sm focus:ring-2 focus:ring-oc-gold/20 outline-none transition-all disabled:opacity-60"
                    value={password}
                    onChange={e => { setPassword(e.target.value); setAuthError(''); }}
                  />
                  <button 
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {authMode === 'signup' && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-3.5 text-gray-400 w-4 h-4" />
                      <input 
                        type={showPassword ? "text" : "password"}
                        required
                        disabled={isAuthLoading}
                        placeholder="Re-enter password" 
                        className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 focus:border-oc-gold rounded-xl pl-10 pr-10 py-3 text-sm focus:ring-2 focus:ring-oc-gold/20 outline-none transition-all disabled:opacity-60"
                        value={confirmPassword}
                        onChange={e => { setConfirmPassword(e.target.value); setAuthError(''); }}
                      />
                    </div>
                  </div>

                  {/* Required Terms & Privacy Acceptance */}
                  <div className={`p-3 rounded-xl border transition-colors ${
                    acceptedPrivacy
                      ? 'bg-emerald-500/5 border-emerald-500/30'
                      : 'bg-oc-cream/80 dark:bg-white/5 border-oc-gold/20'
                  }`}>
                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={acceptedPrivacy}
                        onChange={e => {
                          setAcceptedPrivacy(e.target.checked);
                          if (e.target.checked) setAuthError('');
                        }}
                        className="mt-0.5 w-4 h-4 rounded accent-oc-gold cursor-pointer shrink-0"
                        required
                      />
                      <span className="text-xs text-gray-600 dark:text-gray-300 leading-snug">
                        I agree to the{' '}
                        <button
                          type="button"
                          onClick={e => {
                            e.preventDefault();
                            setShowTermsModal(true);
                          }}
                          className="font-bold text-oc-gold hover:underline cursor-pointer"
                        >
                          Terms and Conditions
                        </button>{' '}
                        and{' '}
                        <button
                          type="button"
                          onClick={e => {
                            e.preventDefault();
                            setShowPrivacyModal(true);
                          }}
                          className="font-bold text-oc-gold hover:underline cursor-pointer"
                        >
                          Privacy Policy
                        </button>
                        .
                      </span>
                    </label>
                  </div>
                </motion.div>
              )}

              <button 
                type="submit" 
                disabled={isAuthLoading || (authMode === 'signup' && !acceptedPrivacy)}
                className="w-full bg-oc-navy hover:bg-oc-navy-mid text-oc-gold font-bold py-3.5 rounded-xl transition-all shadow-lg shadow-oc-navy/20 flex items-center justify-center gap-2 mt-2 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                {isAuthLoading ? (
                  <>
                    <Loader2 size={18} className="animate-spin text-oc-gold" />
                    <span>{authMode === 'login' ? 'Signing In...' : 'Creating Account...'}</span>
                  </>
                ) : (
                  <span>{authMode === 'login' ? 'Sign In' : 'Continue'}</span>
                )}
              </button>
            </form>

            {/* Divider */}
            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-oc-gold/15"></div>
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="px-3 bg-white dark:bg-oc-navy text-[11px] font-bold tracking-wider text-gray-400 uppercase">
                  Or continue with
                </span>
              </div>
            </div>

            {/* Google Sign In Button */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isGoogleLoading || isAuthLoading}
              className="w-full bg-white dark:bg-white/5 hover:bg-gray-50 dark:hover:bg-white/10 text-oc-navy dark:text-white border border-gray-200 dark:border-oc-gold/20 font-bold py-3 px-4 rounded-xl transition-all shadow-sm hover:shadow flex items-center justify-center gap-3 disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed group"
            >
              {isGoogleLoading ? (
                <>
                  <Loader2 size={18} className="animate-spin text-oc-gold" />
                  <span className="text-xs font-semibold">Connecting to Google...</span>
                </>
              ) : (
                <>
                  <svg className="w-5 h-5 flex-shrink-0" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span className="text-xs font-semibold">
                    {authMode === 'login' ? 'Sign in with Google' : 'Sign up with Google'}
                  </span>
                </>
              )}
            </button>

            {/* Guest Browsing Option */}
            <div className="mt-4 pt-4 border-t border-oc-gold/10 text-center space-y-2">
              <button
                type="button"
                onClick={enterGuestMode}
                className="w-full py-3 px-4 rounded-xl bg-oc-cream dark:bg-white/5 hover:bg-oc-gold/15 text-oc-navy dark:text-oc-gold-light border border-oc-gold/20 font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Eye size={15} className="text-oc-gold" />
                <span>Continue as Guest</span>
              </button>
              <p className="text-[11px] text-gray-400">
                Browse businesses, jobs, community &amp; events — no sign in required.
              </p>
            </div>
          </motion.div>
        </div>

        {/* Footer info */}
        <div className="text-center text-[11px] text-gray-400 py-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
          <span>&copy; 2026 Online Corporate.</span>
          <span>&bull;</span>
          <button
            type="button"
            onClick={() => setShowTermsModal(true)}
            className="text-oc-gold hover:underline font-semibold cursor-pointer"
          >
            Terms &amp; Conditions
          </button>
          <span>&bull;</span>
          <button
            type="button"
            onClick={() => setShowPrivacyModal(true)}
            className="text-oc-gold hover:underline font-semibold cursor-pointer"
          >
            Privacy Policy
          </button>
        </div>

        {/* Forgot Password Modal */}
        <AnimatePresence>
          {showForgotModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="bg-white dark:bg-oc-navy p-6 rounded-3xl shadow-2xl w-full max-w-sm border border-oc-gold/20"
              >
                <div className="flex justify-between items-center mb-4">
                  <h3 className="font-serif font-bold text-lg text-oc-navy dark:text-oc-gold">Reset Password</h3>
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(false)}
                    className="p-1 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-white"
                  >
                    <X size={18} />
                  </button>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
                  Enter your registered email address and we will send a password reset link to your inbox.
                </p>

                {forgotError && (
                  <div className="mb-3 p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
                    <AlertCircle size={14} className="shrink-0" />
                    <span>{forgotError}</span>
                  </div>
                )}

                {forgotMsg && (
                  <div className="mb-3 p-2.5 rounded-xl bg-green-500/10 border border-green-500/30 text-green-600 dark:text-green-400 text-xs flex items-center gap-2">
                    <CheckCircle size={14} className="shrink-0" />
                    <span>{forgotMsg}</span>
                  </div>
                )}

                <form onSubmit={handleSendPasswordReset} className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-3.5 text-gray-400 w-4 h-4" />
                      <input
                        type="email"
                        required
                        disabled={forgotLoading}
                        placeholder="e.g. user@example.com"
                        value={forgotEmail}
                        onChange={e => { setForgotEmail(e.target.value); setForgotError(''); }}
                        className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 focus:border-oc-gold rounded-xl pl-10 pr-4 py-2.5 text-sm focus:ring-2 focus:ring-oc-gold/20 outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setShowForgotModal(false)}
                      className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-white/10 text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/5"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={forgotLoading}
                      className="flex-1 py-2.5 rounded-xl bg-oc-navy text-oc-gold font-bold text-xs hover:bg-oc-navy-mid flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      {forgotLoading ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          <span>Sending...</span>
                        </>
                      ) : (
                        <span>Send Reset Link</span>
                      )}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Password Recovery Modal */}
        <AnimatePresence>
          {isPasswordRecovery && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="bg-white dark:bg-oc-navy p-6 rounded-3xl shadow-2xl w-full max-w-sm border border-oc-gold/20"
              >
                <div className="flex items-center gap-2 mb-2">
                  <Lock className="text-oc-gold w-5 h-5" />
                  <h3 className="font-serif font-bold text-lg text-oc-navy dark:text-oc-gold">Set New Password</h3>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
                  Please enter your new password to complete your account recovery.
                </p>

                {recoveryError && (
                  <div className="mb-3 p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
                    <AlertCircle size={14} className="shrink-0" />
                    <span>{recoveryError}</span>
                  </div>
                )}

                {recoverySuccess && (
                  <div className="mb-3 p-2.5 rounded-xl bg-green-500/10 border border-green-500/30 text-green-600 dark:text-green-400 text-xs flex items-center gap-2">
                    <CheckCircle size={14} className="shrink-0" />
                    <span>{recoverySuccess}</span>
                  </div>
                )}

                <form onSubmit={handleUpdatePassword} className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
                      New Password (min 6 characters)
                    </label>
                    <input
                      type="password"
                      required
                      disabled={recoveryLoading}
                      placeholder="Enter new password"
                      value={newPassword}
                      onChange={e => { setNewPassword(e.target.value); setRecoveryError(''); }}
                      className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 focus:border-oc-gold rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-oc-gold/20 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-1">
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      required
                      disabled={recoveryLoading}
                      placeholder="Re-enter new password"
                      value={confirmNewPassword}
                      onChange={e => { setConfirmNewPassword(e.target.value); setRecoveryError(''); }}
                      className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 focus:border-oc-gold rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-oc-gold/20 outline-none"
                    />
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setIsPasswordRecovery(false)}
                      className="flex-1 py-2.5 rounded-xl border border-gray-200 dark:border-white/10 text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/5"
                    >
                      Dismiss
                    </button>
                    <button
                      type="submit"
                      disabled={recoveryLoading}
                      className="flex-1 py-2.5 rounded-xl bg-oc-navy text-oc-gold font-bold text-xs hover:bg-oc-navy-mid flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      {recoveryLoading ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          <span>Updating...</span>
                        </>
                      ) : (
                        <span>Save Password</span>
                      )}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Role Selector Modal Overlay if in setup */}
        <AnimatePresence>
          {showRoleModal && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
              <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-white dark:bg-oc-navy p-8 rounded-3xl w-full max-w-sm shadow-2xl border border-oc-gold/20 text-center">
                <h2 className="text-2xl font-serif font-bold text-oc-navy dark:text-oc-gold-light mb-2">Choose Your Role</h2>
                <p className="text-xs text-gray-400 mb-6">Select how you want to interact with Online Corporate</p>
                <div className="space-y-3">
                  {[
                    { id: 'Employee', label: 'Employee / Job Seeker', emoji: '👷', desc: 'Find work, apply to jobs & post services' },
                    { id: 'Employer', label: 'Employer / HR Manager', emoji: '💼', desc: 'Post job vacancies & recruit talent' },
                    { id: 'BusinessOwner', label: 'Business Owner', emoji: '🏢', desc: 'Register company profile & manage staff' },
                  ].map(r => (
                    <button 
                      key={r.id}
                      type="button"
                      onClick={() => selectRole(r.id as UserRole)}
                      className="w-full flex items-center gap-3 bg-oc-cream dark:bg-white/5 p-4 rounded-2xl hover:bg-oc-gold hover:text-oc-navy transition-all text-left border border-oc-gold/10 group"
                    >
                      <span className="text-2xl">{r.emoji}</span>
                      <div>
                        <div className="font-bold text-sm">{r.label}</div>
                        <div className="text-[10px] text-gray-400 group-hover:text-oc-navy/80">{r.desc}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Terms & Conditions Modal (Auth Screen) */}
        <TermsAndConditionsModal
          isOpen={showTermsModal}
          onClose={() => setShowTermsModal(false)}
          alreadyAccepted={acceptedPrivacy}
          onAccept={
            authMode === 'signup'
              ? () => {
                  setAcceptedPrivacy(true);
                  setAuthError('');
                  setShowTermsModal(false);
                }
              : undefined
          }
        />

        {/* Privacy Policy Modal (Auth Screen) */}
        <PrivacyPolicyModal
          isOpen={showPrivacyModal}
          onClose={() => setShowPrivacyModal(false)}
          alreadyAccepted={acceptedPrivacy}
          onAccept={
            authMode === 'signup'
              ? () => {
                  setAcceptedPrivacy(true);
                  setAuthError('');
                  setShowPrivacyModal(false);
                }
              : undefined
          }
        />

        {/* Profile Setup Modal Overlay */}
        <AnimatePresence>
          {showSetupModal && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
              <motion.div 
                initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
                className="relative w-full max-w-md bg-white dark:bg-oc-navy rounded-3xl p-8 shadow-2xl border border-oc-gold/20 max-h-[90vh] overflow-y-auto"
              >
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-2xl font-serif font-bold text-oc-navy dark:text-oc-gold-light">Setup Your Profile</h2>
                  <button 
                    type="button" 
                    onClick={() => { setShowSetupModal(false); setSetupError(''); }}
                    className="p-1.5 rounded-full text-gray-400 hover:text-gray-600 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                  >
                    <X size={18} />
                  </button>
                </div>
                <p className="text-xs text-gray-400 mb-4">Complete your account details to sync directly into Supabase Auth</p>

                {setupError && (
                  <div className="p-3 mb-4 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-xs font-medium flex items-start gap-2">
                    <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
                    <span>{setupError}</span>
                  </div>
                )}

                <form onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  const data = Object.fromEntries(fd.entries());
                  finalizeSetup(data);
                }} className="space-y-4">
                  {/* Profile Photo / Logo Upload */}
                  <div className="flex items-center gap-4 p-3 rounded-2xl bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/15">
                    <div className="w-16 h-16 rounded-2xl overflow-hidden bg-white dark:bg-oc-navy border border-oc-gold/20 flex items-center justify-center shrink-0">
                      {setupPhoto ? (
                        <img src={setupPhoto} alt="Preview" className="w-full h-full object-cover" />
                      ) : roleSelection === 'BusinessOwner' ? (
                        <Building size={24} className="text-oc-gold/60" />
                      ) : (
                        <Camera size={24} className="text-oc-gold/60" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="text-xs font-bold text-oc-navy dark:text-white">
                        {roleSelection === 'BusinessOwner' ? 'Business Logo / Photo' : 'Profile Photo'}
                        <span className="text-[10px] font-normal text-gray-400 ml-1">(optional)</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="px-3 py-1.5 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy text-[11px] font-bold cursor-pointer hover:opacity-90 transition-opacity inline-flex items-center gap-1.5">
                          <Camera size={12} />
                          <span>{setupPhoto ? 'Change Photo' : 'Upload Photo'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (file) {
                                compressImageFile(file, 450, (dataUrl) => setSetupPhoto(dataUrl));
                              }
                            }}
                          />
                        </label>
                        {setupPhoto && (
                          <button
                            type="button"
                            onClick={() => setSetupPhoto('')}
                            className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-red-500 hover:bg-red-500/10 cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <input required name={roleSelection === 'BusinessOwner' ? 'bizName' : 'name'} placeholder={roleSelection === 'BusinessOwner' ? 'Business Name' : 'Full Name'} className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl p-3.5 text-sm outline-none focus:border-oc-gold" />
                  <input name="location" placeholder="Location (e.g. Kampala, Uganda)" className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl p-3.5 text-sm outline-none focus:border-oc-gold" />
                  <input name={roleSelection === 'BusinessOwner' ? 'speciality' : 'occupation'} placeholder={roleSelection === 'BusinessOwner' ? 'Business Industry / Category' : 'Current Occupation / Title'} className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl p-3.5 text-sm outline-none focus:border-oc-gold" />
                  {roleSelection === 'Employee' && (
                    <div className="p-3.5 rounded-2xl bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/15 space-y-2.5">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-oc-gold block">
                        Your Skills <span className="text-gray-400 normal-case font-normal">(optional)</span>
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={setupSkillInput}
                          onChange={e => setSetupSkillInput(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter' || e.key === ',') {
                              e.preventDefault();
                              addSetupSkill(setupSkillInput);
                            }
                          }}
                          placeholder="e.g. Accounting, Driving, Graphic Design"
                          className="flex-1 bg-white dark:bg-oc-navy border border-oc-gold/15 rounded-xl px-3 py-2 text-xs outline-none focus:border-oc-gold text-oc-navy dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => addSetupSkill(setupSkillInput)}
                          disabled={!setupSkillInput.trim()}
                          className="px-3.5 py-2 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy text-xs font-bold disabled:opacity-40 cursor-pointer shrink-0"
                        >
                          Add
                        </button>
                      </div>
                      {setupSkills.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {setupSkills.map(skill => (
                            <span
                              key={skill}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-oc-gold/15 text-oc-navy dark:text-oc-gold-light text-[11px] font-bold border border-oc-gold/25"
                            >
                              <span>{skill}</span>
                              <button
                                type="button"
                                onClick={() => setSetupSkills(prev => prev.filter(s => s !== skill))}
                                className="hover:text-red-500 cursor-pointer"
                                aria-label={`Remove ${skill}`}
                              >
                                <X size={11} />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                      <p className="text-[10px] text-gray-400">Press Enter or comma to add multiple skills.</p>
                    </div>
                  )}
                  {roleSelection === 'Employer' && (
                    <input name="business" placeholder="Company / Organization Name" className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl p-3.5 text-sm outline-none focus:border-oc-gold" />
                  )}
                  {roleSelection === 'BusinessOwner' && (
                    <>
                      <input name="industry" placeholder="Industry (e.g. Finance, Tech, Retail)" className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl p-3.5 text-sm outline-none focus:border-oc-gold" />
                      <div>
                        <input
                          name="website"
                          type="text"
                          inputMode="url"
                          autoComplete="url"
                          autoCapitalize="none"
                          spellCheck={false}
                          placeholder="Website or link (e.g. mybusiness.com)"
                          className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl p-3.5 text-sm outline-none focus:border-oc-gold"
                        />
                        <p className="text-[10px] text-gray-400 mt-1 px-1">Optional — paste any website or social link, with or without https://</p>
                      </div>
                      <div className="p-3.5 rounded-2xl bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/15 space-y-2.5">
                        <label className="text-[10px] font-bold uppercase tracking-wider text-oc-gold block">
                          Services Your Business Offers <span className="text-gray-400 normal-case font-normal">(optional)</span>
                        </label>
                        <input
                          type="text"
                          value={setupServiceTitle}
                          onChange={e => setSetupServiceTitle(e.target.value)}
                          placeholder="Service name (e.g. Web Design, Catering, Delivery)"
                          className="w-full bg-white dark:bg-oc-navy border border-oc-gold/15 rounded-xl px-3 py-2 text-xs outline-none focus:border-oc-gold text-oc-navy dark:text-white"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={setupServiceCategory}
                            onChange={e => setSetupServiceCategory(e.target.value)}
                            className="bg-white dark:bg-oc-navy border border-oc-gold/15 rounded-xl px-2.5 py-2 text-xs outline-none focus:border-oc-gold text-oc-navy dark:text-white"
                          >
                            {['Consulting', 'Technology', 'Design & Creative', 'Marketing', 'Finance & Accounting', 'Legal', 'Logistics', 'Construction', 'Catering & Events', 'Other'].map(cat => (
                              <option key={cat} value={cat}>{cat}</option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={setupServicePrice}
                            onChange={e => setSetupServicePrice(e.target.value)}
                            placeholder="Price / rate (optional)"
                            className="bg-white dark:bg-oc-navy border border-oc-gold/15 rounded-xl px-2.5 py-2 text-xs outline-none focus:border-oc-gold text-oc-navy dark:text-white"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={addSetupService}
                          disabled={!setupServiceTitle.trim()}
                          className="w-full py-2 rounded-xl bg-oc-navy/10 dark:bg-white/10 hover:bg-oc-gold hover:text-oc-navy text-oc-navy dark:text-oc-gold text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all disabled:opacity-40 cursor-pointer"
                        >
                          <Plus size={13} />
                          <span>Add Service</span>
                        </button>
                        {setupServices.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            {setupServices.map(svc => (
                              <div key={svc.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-oc-navy border border-oc-gold/15 text-xs">
                                <div className="min-w-0">
                                  <div className="font-bold text-oc-navy dark:text-white truncate">{svc.title}</div>
                                  <div className="text-[10px] text-gray-500 truncate">
                                    {svc.category}{svc.price ? ` · ${svc.price}` : ''}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setSetupServices(prev => prev.filter(s => s.id !== svc.id))}
                                  className="text-gray-400 hover:text-red-500 cursor-pointer shrink-0"
                                  aria-label={`Remove ${svc.title}`}
                                >
                                  <X size={13} />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                  <textarea name="description" placeholder="Short bio or business description" className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl p-3.5 text-sm outline-none h-24 focus:border-oc-gold" />
                  <div className="flex gap-2 pt-2">
                    <button 
                      type="button" 
                      onClick={() => { setShowSetupModal(false); setSetupError(''); }}
                      className="w-1/3 py-3 rounded-xl border border-gray-200 dark:border-white/10 text-xs font-bold text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/5 cursor-pointer"
                    >
                      Back
                    </button>
                    <button 
                      type="submit" 
                      disabled={isAuthLoading}
                      className="flex-1 bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy font-bold py-3 rounded-xl shadow-lg hover:opacity-90 transition-all flex items-center justify-center gap-2 disabled:opacity-70 text-xs cursor-pointer"
                    >
                      {isAuthLoading ? (
                        <>
                          <Loader2 size={16} className="animate-spin" />
                          <span>Creating Profile...</span>
                        </>
                      ) : (
                        <span>Complete Profile & Join</span>
                      )}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className={`flex min-h-screen ${isDarkMode ? 'dark bg-oc-navy-mid text-gray-100' : 'bg-oc-cream text-oc-navy-mid'}`}>
      {/* Sidebar Overlay */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 z-40 lg:hidden"
            onClick={() => setIsSidebarOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <aside className={`
        fixed lg:sticky top-0 left-0 h-screen w-64 bg-oc-navy text-white z-50 transform transition-transform duration-300
        ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        flex flex-col border-r border-oc-gold/10
      `}>
        <div className="p-8 border-b border-oc-gold/10">
          <div className="text-xl font-serif font-bold text-oc-gold-light tracking-tight">Online Corporate</div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-gray-500 mt-1">Professional Network</div>
        </div>
        
        <nav className="flex-1 overflow-y-auto pt-6 px-4 space-y-1">
          {(currentUser
            ? [
                { id: 'home', label: 'Home', icon: HomeIcon },
                { id: 'jobs', label: 'Jobs', icon: Briefcase },
                { id: 'applications', label: 'Applications', icon: CheckCircle, badge: (currentUser?.role === 'Employer' || currentUser?.role === 'BusinessOwner') ? applications.filter(a => a.employerEmail === currentUser.email && a.status === 'Applied').length : 0 },
                { id: 'community', label: 'Community', icon: Globe },
                { id: 'events', label: 'Events', icon: CalendarDays },
                { id: 'messages', label: 'Messages', icon: MessageSquare, badge: Object.values(messages).flat().filter((m: any) => m.from !== currentUser?.email && !m.read).length },
                { id: 'notifications', label: 'Notifications', icon: Bell, badge: notifications.filter(n => !n.read).length },
                { id: 'card', label: 'My Card', icon: UserCircle },
                { 
                  id: 'suggestions', 
                  label: 'Suggestion Box', 
                  icon: Lightbulb, 
                  badge: isMainAdmin ? suggestions.filter(s => s.status === 'Pending').length : 0 
                },
                ...(isMainAdmin ? [{ id: 'admin', label: 'Admin Controls', icon: Shield, badge: pendingVerificationsCount }] : []),
              ]
            : [
                { id: 'home', label: 'Home', icon: HomeIcon },
                { id: 'jobs', label: 'Jobs', icon: Briefcase },
                { id: 'community', label: 'Community', icon: Globe },
                { id: 'events', label: 'Events', icon: CalendarDays },
              ]
          ).map(item => (
            <button
              key={item.id}
              onClick={() => { setActivePage(item.id); setIsSidebarOpen(false); }}
              className={`w-full flex items-center gap-4 px-4 py-3.5 rounded-xl transition-all text-sm group ${
                activePage === item.id 
                  ? 'bg-oc-gold/10 text-oc-gold-light border-l-2 border-oc-gold' 
                  : 'text-gray-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <item.icon size={18} className={`${activePage === item.id ? 'text-oc-gold' : 'text-gray-500 group-hover:text-gray-300'}`} />
              <span className="font-medium">{item.label}</span>
              {item.badge ? (
                <span className="ml-auto bg-red-600 text-[10px] font-bold px-1.5 py-0.5 rounded-full text-white min-w-[1.2rem] text-center">
                  {item.badge}
                </span>
              ) : (
                <div className={`ml-auto w-1.5 h-1.5 rounded-full ${activePage === item.id ? 'bg-oc-gold' : 'bg-transparent'}`} />
              )}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-oc-gold/10 space-y-2">
          {/* Mobile & Desktop Theme Toggle in Sidebar */}
          <button 
            type="button"
            onClick={toggleDarkMode}
            className="flex items-center justify-between w-full px-4 py-2.5 text-sm rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white transition-all border border-oc-gold/10 cursor-pointer"
            aria-label="Toggle dark and light theme"
          >
            <div className="flex items-center gap-3">
              {isDarkMode ? <Sun size={17} className="text-oc-gold" /> : <Moon size={17} className="text-oc-gold" />}
              <span className="font-medium text-xs">{isDarkMode ? 'Light Mode' : 'Dark Mode'}</span>
            </div>
            <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-oc-gold/20 text-oc-gold">
              {isDarkMode ? 'Dark' : 'Light'}
            </span>
          </button>

          <button 
            onClick={() => { setActivePage('about'); setIsSidebarOpen(false); }}
            className={`flex items-center gap-4 w-full px-4 py-3 text-sm transition-colors rounded-xl ${
              activePage === 'about' 
                ? 'bg-oc-gold/10 text-oc-gold border-l-2 border-oc-gold' 
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <LayoutGrid size={18} />
            <span>Mission & Vision</span>
          </button>
          {currentUser ? (
            <button 
              onClick={logout}
              className="flex items-center gap-4 w-full px-4 py-3 text-sm text-gray-400 hover:text-red-400 transition-colors"
            >
              <LogOut size={18} />
              <span>Sign Out</span>
            </button>
          ) : (
            <button 
              type="button"
              onClick={() => exitGuestToAuth('login')}
              className="flex items-center gap-4 w-full px-4 py-3 text-sm text-oc-gold hover:text-white transition-colors cursor-pointer"
            >
              <LogIn size={18} />
              <span>Sign In / Join</span>
            </button>
          )}
          <div className="mt-4 px-4 text-[10px] text-gray-500 dark:text-gray-300 uppercase tracking-widest text-center font-medium">
            &copy; 2026 Online Corporate • Aturinda Adriel, Atwakiire Borice &amp; Abenaitwe Linus
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 flex items-center px-6 bg-white dark:bg-oc-navy border-b border-oc-gold/5 sticky top-0 z-30">
          <button className="lg:hidden p-2 -ml-2 text-oc-navy dark:text-oc-gold/80" onClick={() => setIsSidebarOpen(true)}>
            <Menu size={24} />
          </button>
          
          <h2 className="text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light hidden sm:block ml-4 lg:ml-0">
            {activePage === 'suggestions'
              ? 'Suggestion Box & Feedback'
              : activePage === 'terms'
              ? 'Terms and Conditions'
              : activePage === 'privacy'
              ? 'Privacy Policy'
              : activePage.charAt(0).toUpperCase() + activePage.slice(1)}
          </h2>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            {currentUser && (
              <>
                <button 
                  onClick={() => setActivePage('suggestions')}
                  className={`relative px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 font-bold text-xs border cursor-pointer ${
                    activePage === 'suggestions' 
                      ? 'bg-oc-gold text-oc-navy border-oc-gold shadow-md font-extrabold' 
                      : 'bg-oc-gold/10 hover:bg-oc-gold/20 text-oc-navy dark:text-oc-gold border-oc-gold/20'
                  }`}
                  title="Direct Suggestions & Feedback to Admin"
                >
                  <Lightbulb size={15} className="text-oc-gold shrink-0" />
                  <span className="hidden sm:inline">Suggestion Box</span>
                  {isMainAdmin && suggestions.filter(s => s.status === 'Pending').length > 0 && (
                    <span className="bg-amber-500 text-white font-black text-[9px] px-1.5 py-0.2 rounded-full animate-pulse">
                      {suggestions.filter(s => s.status === 'Pending').length}
                    </span>
                  )}
                </button>

                {isMainAdmin && (
                  <button 
                    onClick={() => setActivePage('admin')}
                    className={`relative px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 font-bold text-xs border cursor-pointer ${
                      activePage === 'admin' 
                        ? 'bg-oc-gold text-oc-navy border-oc-gold shadow-md font-extrabold' 
                        : 'bg-oc-gold/10 hover:bg-oc-gold/20 text-oc-navy dark:text-oc-gold border-oc-gold/20'
                    }`}
                    title="Admin Controls"
                  >
                    <Shield size={15} className="text-oc-gold shrink-0" />
                    <span className="hidden sm:inline">Admin Controls</span>
                    {pendingVerificationsCount > 0 && (
                      <span className="bg-red-500 text-white font-black text-[9px] px-1.5 py-0.2 rounded-full animate-pulse">
                        {pendingVerificationsCount}
                      </span>
                    )}
                  </button>
                )}

                <button 
                  onClick={() => setShowMyBookingsModal(true)}
                  className="relative px-3 py-1.5 rounded-xl bg-oc-gold/10 hover:bg-oc-gold/20 text-oc-navy dark:text-oc-gold transition-all flex items-center gap-1.5 font-bold text-xs border border-oc-gold/20"
                  title="My Booked Discovery Calls & Meetings"
                >
                  <CalendarDays size={16} className="text-oc-gold" />
                  <span className="hidden sm:inline">Bookings</span>
                  {appointments.filter(a => (a.hostEmail === currentUser.email || a.bookerEmail === currentUser.email) && a.status === 'Scheduled').length > 0 && (
                    <span className="bg-oc-gold text-oc-navy font-black text-[9px] px-1.5 py-0.2 rounded-full">
                      {appointments.filter(a => (a.hostEmail === currentUser.email || a.bookerEmail === currentUser.email) && a.status === 'Scheduled').length}
                    </span>
                  )}
                </button>
              </>
            )}
            <button 
              type="button"
              onClick={toggleDarkMode}
              className="p-2 sm:p-2.5 rounded-xl bg-oc-gold/10 hover:bg-oc-gold/20 text-oc-navy dark:text-oc-gold border border-oc-gold/20 transition-all flex items-center justify-center shrink-0 cursor-pointer min-w-[38px] min-h-[38px]"
              title={isDarkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
              aria-label="Toggle dark and light mode"
            >
              {isDarkMode ? <Sun size={18} className="text-oc-gold" /> : <Moon size={18} className="text-oc-navy dark:text-oc-gold" />}
            </button>
            <div className="h-8 w-px bg-oc-gold/10 mx-2" />
            {currentUser ? (
              <div className="text-right hidden xs:block">
                <div className="text-sm font-semibold text-oc-navy dark:text-white flex items-center justify-end gap-1.5">
                  <span>{currentUser.bizName || currentUser.name || currentUser.email}</span>
                  {currentUser.isVerified ? (
                    <VerifiedBadge variant="icon" size="xs" />
                  ) : (
                    <button 
                      onClick={() => setShowProfileVerificationForm(true)}
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-oc-gold/10 hover:bg-oc-gold/20 text-[10px] font-bold text-oc-gold transition-colors cursor-pointer"
                      title="Get Verified Member Badge with AI"
                    >
                      <ShieldCheck size={11} />
                      <span>Verify</span>
                    </button>
                  )}
                </div>
                <div className="text-[10px] text-oc-gold font-medium uppercase tracking-wider">
                  {currentUser.role}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 shrink-0">
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                  <Eye size={13} className="text-oc-gold" />
                  <span>Guest</span>
                </span>
                <button
                  type="button"
                  onClick={() => exitGuestToAuth('login')}
                  className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy text-xs font-bold hover:opacity-90 transition-opacity shadow-sm cursor-pointer whitespace-nowrap"
                >
                  <LogIn size={14} />
                  <span>Sign In</span>
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-6 max-w-6xl mx-auto w-full">
          <AnimatePresence mode="wait">
            <motion.div
              key={activePage}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {activePage === 'terms' && (
                <TermsAndConditionsContent
                  onBack={() => setActivePage('about')}
                />
              )}

              {activePage === 'privacy' && (
                <PrivacyPolicyContent
                  onBack={() => setActivePage('about')}
                />
              )}

              {activePage === 'about' && (
                <div className="max-w-4xl mx-auto space-y-12 py-10">
                  <div className="text-center space-y-4">
                    <motion.div 
                      initial={{ scale: 0.8, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      className="w-20 h-20 bg-oc-gold/20 rounded-3xl mx-auto flex items-center justify-center text-oc-gold mb-6"
                    >
                      <Globe size={40} />
                    </motion.div>
                    <h2 className="text-4xl md:text-5xl font-serif font-bold text-oc-navy dark:text-oc-gold-light tracking-tight">
                      Empowering the Professional Landscape
                    </h2>
                    <p className="text-xl text-gray-600 dark:text-gray-200 max-w-2xl mx-auto font-medium">
                      Online Corporate is the definitive digital ecosystem designed to unify the workspace of tomorrow.
                    </p>
                  </div>

                  <div className="grid md:grid-cols-2 gap-8">
                    <div className="bg-white dark:bg-oc-navy p-10 rounded-[2.5rem] border border-oc-gold/10 shadow-sm space-y-6">
                      <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900/30 rounded-2xl flex items-center justify-center text-blue-600 dark:text-blue-400">
                        <Award size={24} />
                      </div>
                      <h3 className="text-2xl font-serif font-bold text-oc-navy dark:text-white">Our Mission</h3>
                      <p className="text-gray-600 dark:text-gray-200 leading-relaxed font-normal">
                        To bridge the gap between talent and corporate excellence through a seamless, AI-verified professional ecosystem. We provide the tools for businesses to discover growth and for individuals to build undeniable legacies.
                      </p>
                    </div>

                    <div className="bg-white dark:bg-oc-navy p-10 rounded-[2.5rem] border border-oc-gold/10 shadow-sm space-y-6">
                      <div className="w-12 h-12 bg-purple-100 dark:bg-purple-900/30 rounded-2xl flex items-center justify-center text-purple-600 dark:text-purple-400">
                        <ShieldCheck size={24} />
                      </div>
                      <h3 className="text-2xl font-serif font-bold text-oc-navy dark:text-white">Our Vision</h3>
                      <p className="text-gray-600 dark:text-gray-200 leading-relaxed font-normal">
                        To be the global standard for professional identification and corporate networking. We envision a world where trust is algorithmic, opportunities are meritocratic, and every professional interaction creates measurable value.
                      </p>
                    </div>
                  </div>

                  {/* Creators Section */}
                  <div className="bg-white dark:bg-oc-navy p-8 md:p-10 rounded-[2.5rem] border border-oc-gold/20 shadow-sm space-y-6">
                    <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-oc-gold/10 pb-6">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-oc-gold font-bold text-xs uppercase tracking-widest">
                          <UserCheck size={16} />
                          <span>Leadership & Architecture</span>
                        </div>
                        <h3 className="text-2xl font-serif font-bold text-oc-navy dark:text-white">
                          Platform Creators &amp; Visionaries
                        </h3>
                      </div>
                      <span className="px-3 py-1 rounded-full text-xs font-extrabold bg-oc-gold/10 text-oc-gold border border-oc-gold/20 uppercase tracking-wider">
                        Founding Creators
                      </span>
                    </div>

                    <p className="text-gray-600 dark:text-gray-200 leading-relaxed font-medium">
                      Online Corporate was conceptualized, designed, and developed by three lead innovators—<strong className="text-oc-navy dark:text-oc-gold-light">Aturinda Adriel</strong>, <strong className="text-oc-navy dark:text-oc-gold-light">Atwakiire Borice</strong>, and <strong className="text-oc-navy dark:text-oc-gold-light">Abenaitwe Linus</strong>—to pioneer an all-in-one digital workspace for career growth, business networking, and verified professional identification.
                    </p>

                    <div className="grid sm:grid-cols-3 gap-6 pt-2">
                      <div className="p-6 rounded-2xl bg-oc-cream/60 dark:bg-oc-navy-mid border border-oc-gold/20 flex flex-col items-center text-center gap-3 hover:border-oc-gold/50 transition-all">
                        <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-oc-gold to-amber-300 text-oc-navy font-serif font-black text-2xl flex items-center justify-center shadow-md shrink-0">
                          AA
                        </div>
                        <div>
                          <h4 className="text-lg font-bold text-oc-navy dark:text-white">Aturinda Adriel</h4>
                          <p className="text-xs font-semibold text-oc-gold uppercase tracking-wider mt-1">Co-Creator &amp; Product Architect</p>
                          <p className="text-xs text-gray-600 dark:text-gray-300 mt-1">Platform Strategy &amp; Product Operations</p>
                        </div>
                      </div>

                      <div className="p-6 rounded-2xl bg-oc-cream/60 dark:bg-oc-navy-mid border border-oc-gold/20 flex flex-col items-center text-center gap-3 hover:border-oc-gold/50 transition-all">
                        <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-oc-gold to-amber-300 text-oc-navy font-serif font-black text-2xl flex items-center justify-center shadow-md shrink-0">
                          AB
                        </div>
                        <div>
                          <h4 className="text-lg font-bold text-oc-navy dark:text-white">Atwakiire Borice</h4>
                          <p className="text-xs font-semibold text-oc-gold uppercase tracking-wider mt-1">Co-Creator &amp; System Strategist</p>
                          <p className="text-xs text-gray-600 dark:text-gray-300 mt-1">System Design &amp; Business Architecture</p>
                        </div>
                      </div>

                      <div className="p-6 rounded-2xl bg-oc-cream/60 dark:bg-oc-navy-mid border border-oc-gold/20 flex flex-col items-center text-center gap-3 hover:border-oc-gold/50 transition-all">
                        <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-oc-gold to-amber-300 text-oc-navy font-serif font-black text-2xl flex items-center justify-center shadow-md shrink-0">
                          AL
                        </div>
                        <div>
                          <h4 className="text-lg font-bold text-oc-navy dark:text-white">Abenaitwe Linus</h4>
                          <p className="text-xs font-semibold text-oc-gold uppercase tracking-wider mt-1">Co-Creator &amp; Lead Engineer</p>
                          <p className="text-xs text-gray-600 dark:text-gray-300 mt-1">Core Software &amp; Ecosystem Development</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Copyright, Trademark & Legal Policies Notice */}
                  <div className="bg-gradient-to-br from-oc-navy-mid via-oc-navy to-black p-6 sm:p-8 md:p-10 rounded-[2.5rem] border border-oc-gold/30 shadow-2xl text-white space-y-6 relative overflow-hidden">
                    <div className="absolute -right-8 -bottom-8 opacity-5 text-oc-gold pointer-events-none">
                      <ShieldAlert size={220} />
                    </div>

                    {/* Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5 relative z-10">
                      <div className="flex items-center gap-3.5">
                        <div className="w-11 h-11 rounded-2xl bg-oc-gold/15 flex items-center justify-center text-oc-gold border border-oc-gold/30 shrink-0">
                          <Copyright size={22} />
                        </div>
                        <div>
                          <h3 className="text-xl sm:text-2xl font-serif font-bold text-oc-gold-light leading-tight">
                            Legal, Copyright &amp; Trademark Notice
                          </h3>
                          <p className="text-[11px] text-gray-300 uppercase tracking-widest mt-0.5">
                            Official Protection &amp; Platform Policies
                          </p>
                        </div>
                      </div>
                      <span className="self-start sm:self-center px-3.5 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-oc-gold/15 text-oc-gold border border-oc-gold/30 whitespace-nowrap">
                        All Rights Reserved
                      </span>
                    </div>

                    {/* Copyright & Ownership Summary */}
                    <div className="space-y-2.5 text-sm text-gray-200 leading-relaxed relative z-10">
                      <p className="text-base font-semibold text-white">
                        &copy; 2026 Online Corporate&trade;. All Rights Reserved.
                      </p>
                      <p className="text-gray-300">
                        All software architecture, source code, visual design, user interfaces, branding assets, graphic design, algorithms, and database systems of <strong className="text-oc-gold">Online Corporate&trade;</strong> are the exclusive intellectual property of <strong className="text-white">Aturinda Adriel</strong>, <strong className="text-white">Atwakiire Borice</strong>, and <strong className="text-white">Abenaitwe Linus</strong>.
                      </p>
                    </div>

                    {/* Trademark & Strict Prohibition Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 relative z-10">
                      <div className="bg-white/5 p-5 rounded-2xl border border-white/10 space-y-2">
                        <div className="flex items-center gap-2 text-oc-gold text-xs font-bold uppercase tracking-wider">
                          <ShieldCheck size={15} />
                          <span>Trademark Notice</span>
                        </div>
                        <p className="text-xs text-gray-200 leading-relaxed">
                          <strong className="text-white">Online Corporate&trade;</strong>, the OC emblem, platform name, typography, and brand identity are trademarks and service marks claimed exclusively by its founders. Unauthorized use in a manner likely to cause confusion or imply endorsement is strictly prohibited.
                        </p>
                      </div>

                      <div className="bg-black/40 p-5 rounded-2xl border border-white/10 space-y-2">
                        <div className="flex items-center gap-2 text-red-300 text-xs font-bold uppercase tracking-wider">
                          <ShieldAlert size={15} />
                          <span>Strict Prohibition</span>
                        </div>
                        <p className="text-xs text-gray-200 leading-relaxed">
                          Unauthorized copying, reproduction, distribution, reverse engineering, modification, hosting, or commercial exploitation of any part of this platform without written consent from the creators is strictly prohibited under applicable copyright, trademark, and intellectual property laws.
                        </p>
                      </div>
                    </div>

                    {/* Platform Policies (Permanent home for Terms & Privacy) */}
                    <div className="space-y-3 pt-2 relative z-10">
                      <div className="text-[11px] font-bold uppercase tracking-widest text-oc-gold/90">
                        Platform Policies &amp; Agreements
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        <button
                          type="button"
                          onClick={() => setActivePage('terms')}
                          className="group text-left p-4 rounded-2xl bg-white/5 hover:bg-oc-gold/15 border border-white/10 hover:border-oc-gold/40 transition-all flex items-start gap-3.5 cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-xl bg-oc-gold/15 text-oc-gold flex items-center justify-center shrink-0">
                            <FileText size={18} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-bold text-white group-hover:text-oc-gold-light transition-colors flex items-center justify-between gap-2">
                              <span>Terms &amp; Conditions</span>
                              <ChevronRight size={15} className="text-oc-gold/70 group-hover:translate-x-0.5 transition-transform shrink-0" />
                            </div>
                            <p className="text-xs text-gray-400 mt-0.5 leading-snug">
                              Rules for jobs, ads, messaging, moderation &amp; user safety.
                            </p>
                          </div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setActivePage('privacy')}
                          className="group text-left p-4 rounded-2xl bg-white/5 hover:bg-oc-gold/15 border border-white/10 hover:border-oc-gold/40 transition-all flex items-start gap-3.5 cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-xl bg-oc-gold/15 text-oc-gold flex items-center justify-center shrink-0">
                            <ShieldCheck size={18} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-bold text-white group-hover:text-oc-gold-light transition-colors flex items-center justify-between gap-2">
                              <span>Privacy Policy</span>
                              <ChevronRight size={15} className="text-oc-gold/70 group-hover:translate-x-0.5 transition-transform shrink-0" />
                            </div>
                            <p className="text-xs text-gray-400 mt-0.5 leading-snug">
                              What we collect, what is public or private, and your rights.
                            </p>
                          </div>
                        </button>
                      </div>
                    </div>

                    {/* Footer Metadata Bar */}
                    <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-oc-gold/85 relative z-10">
                      <span className="font-mono">Ref ID: OC-IP-2026-AAL</span>
                      <span className="text-gray-400">Online Corporate&trade; &bull; Kampala, Uganda</span>
                      <span className="text-gray-300">Aturinda Adriel, Atwakiire Borice &amp; Abenaitwe Linus</span>
                    </div>
                  </div>

                  <div className="bg-oc-navy dark:bg-oc-gold text-white dark:text-oc-navy p-12 rounded-[3rem] text-center space-y-8 relative overflow-hidden shadow-2xl">
                    <div className="absolute top-0 right-0 p-8 opacity-10">
                      <LayoutGrid size={120} />
                    </div>
                    <h3 className="text-3xl font-serif font-bold relative z-10">Ready to join the network?</h3>
                    <p className="text-lg opacity-80 max-w-xl mx-auto font-medium relative z-10">
                      Whether you are an aspiring employee, an established employer, or a visionary business owner, OC Kampala is your stage.
                    </p>
                    <div className="flex flex-wrap justify-center gap-4 relative z-10">
                      <button 
                        type="button"
                        onClick={() => {
                          if (currentUser) {
                            setActivePage('home');
                          } else {
                            exitGuestToAuth('login');
                          }
                        }}
                        className="bg-oc-gold dark:bg-oc-navy text-oc-navy dark:text-oc-gold px-10 py-4 rounded-2xl font-bold text-lg hover:scale-105 transition-all shadow-xl cursor-pointer"
                      >
                        {currentUser ? 'Return to Home' : 'Get Started Now'}
                      </button>
                      {!currentUser && (
                        <button
                          type="button"
                          onClick={enterGuestMode}
                          className="bg-white/10 dark:bg-oc-navy/10 hover:bg-white/20 dark:hover:bg-oc-navy/20 text-white dark:text-oc-navy border border-white/25 dark:border-oc-navy/25 px-8 py-4 rounded-2xl font-bold text-lg transition-all flex items-center gap-2 cursor-pointer"
                        >
                          <Eye size={20} />
                          <span>Browse as Guest</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {activePage === 'home' && (
                <div className="space-y-8">
                  {/* Search bar */}
                  <div className="relative max-w-3xl mx-auto space-y-3">
                    <div className="flex flex-col sm:flex-row items-center bg-white dark:bg-oc-navy-mid border border-oc-gold/20 rounded-3xl sm:rounded-full shadow-lg focus-within:ring-2 focus-within:ring-oc-gold transition-all p-1.5 relative">
                      
                      {/* Custom Filter Selector */}
                      <div className="relative shrink-0 w-full sm:w-auto" ref={searchTypeRef}>
                        <button
                          type="button"
                          onClick={() => setIsSearchTypeOpen(!isSearchTypeOpen)}
                          className="w-full sm:w-auto flex items-center justify-between gap-2.5 bg-oc-cream/80 dark:bg-oc-navy hover:bg-oc-gold/10 dark:hover:bg-oc-gold/10 px-4 py-3 rounded-2xl sm:rounded-l-full sm:rounded-r-none text-xs font-bold text-oc-navy dark:text-oc-gold transition-all border-b sm:border-b-0 sm:border-r border-oc-gold/15"
                        >
                          <div className="flex items-center gap-2">
                            {searchType === 'all' && <Globe size={16} className="text-oc-gold shrink-0" />}
                            {searchType === 'people' && <Users size={16} className="text-oc-gold shrink-0" />}
                            {searchType === 'businesses' && <Building size={16} className="text-oc-gold shrink-0" />}
                            {searchType === 'services' && <Wrench size={16} className="text-oc-gold shrink-0" />}
                            {searchType === 'jobs' && <Briefcase size={16} className="text-oc-gold shrink-0" />}
                            <span className="uppercase tracking-wider font-extrabold">
                              {searchType === 'all' ? 'Everywhere' : searchType === 'people' ? 'People' : searchType === 'businesses' ? 'Businesses' : searchType === 'services' ? 'Services' : 'Jobs'}
                            </span>
                          </div>
                          <ChevronDown 
                            size={14} 
                            className={`text-oc-gold transition-transform duration-200 shrink-0 ${isSearchTypeOpen ? 'rotate-180' : ''}`} 
                          />
                        </button>

                        {/* Custom Dropdown Menu */}
                        {isSearchTypeOpen && (
                          <div className="absolute left-0 top-full mt-2 w-72 sm:w-80 bg-white dark:bg-oc-navy border border-oc-gold/20 rounded-2xl shadow-2xl p-2 z-50 divide-y divide-oc-gold/5">
                            <div className="px-3 py-2 text-[10px] font-black uppercase tracking-widest text-gray-400">
                              Filter Search Category
                            </div>
                            <div className="pt-1.5 space-y-1">
                              {[
                                { id: 'all', label: 'Everywhere', desc: 'Search across people, companies, services & jobs', icon: Globe, count: usersList.length + jobs.length + totalActiveServicesCount },
                                { id: 'people', label: 'People', desc: 'Find professionals, employees & members', icon: Users, count: usersList.filter(u => u.role === 'Employee' || u.role === 'Employer').length },
                                { id: 'businesses', label: 'Businesses', desc: 'Discover registered companies & brands', icon: Building, count: usersList.filter(u => u.role === 'BusinessOwner').length },
                                { id: 'services', label: 'Services & Ads', desc: 'Browse business services & promoted service ads', icon: Wrench, count: totalActiveServicesCount },
                                { id: 'jobs', label: 'Jobs', desc: 'Browse career & contract opportunities', icon: Briefcase, count: jobs.length },
                              ].map(opt => {
                                const Icon = opt.icon;
                                const isSelected = searchType === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => {
                                      const next = opt.id as 'all' | 'people' | 'businesses' | 'services' | 'jobs';
                                      setSearchType(next);
                                      if (next === 'all' || next === 'jobs') setHomeCategory('all');
                                      else if (next === 'businesses') setHomeCategory('businesses');
                                      else if (next === 'services') setHomeCategory('services');
                                      else if (next === 'people') setHomeCategory('professionals');
                                      setIsSearchTypeOpen(false);
                                    }}
                                    className={`w-full flex items-center justify-between p-2.5 rounded-xl text-left transition-all group ${
                                      isSelected 
                                        ? 'bg-oc-gold/15 text-oc-navy dark:text-oc-gold font-bold' 
                                        : 'hover:bg-oc-cream dark:hover:bg-white/5 text-gray-700 dark:text-gray-200'
                                    }`}
                                  >
                                    <div className="flex items-center gap-3 min-w-0">
                                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                                        isSelected 
                                          ? 'bg-oc-gold text-oc-navy' 
                                          : 'bg-oc-gold/10 text-oc-gold group-hover:bg-oc-gold group-hover:text-oc-navy'
                                      }`}>
                                        <Icon size={16} />
                                      </div>
                                      <div className="min-w-0">
                                        <div className="text-xs font-bold flex items-center gap-1.5">
                                          {opt.label}
                                          <span className="text-[10px] font-normal text-gray-400">({opt.count})</span>
                                        </div>
                                        <div className="text-[10px] text-gray-400 truncate font-normal">{opt.desc}</div>
                                      </div>
                                    </div>
                                    {isSelected && <Check size={16} className="text-oc-gold shrink-0 ml-2" />}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Search Field */}
                      <div className="relative flex-1 w-full">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-oc-gold/80" size={18} />
                        <input 
                          type="text" 
                          placeholder={
                            searchType === 'people' ? "Search by name, occupation, location..." :
                            searchType === 'businesses' ? "Search by business name, industry..." :
                            searchType === 'services' ? "Search services, categories, or service ads..." :
                            searchType === 'jobs' ? "Search by job title, description..." :
                            "Search network for people, businesses, services, jobs..."
                          }
                          className="w-full bg-transparent border-none py-3.5 pl-12 pr-10 text-sm focus:ring-0 outline-none text-oc-navy dark:text-white placeholder-gray-400"
                          value={searchQuery}
                          onChange={e => setSearchQuery(e.target.value)}
                        />
                        {searchQuery && (
                          <button 
                            onClick={() => setSearchQuery('')}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-oc-gold transition-colors p-1"
                          >
                            <X size={16} />
                          </button>
                        )}
                      </div>
                    </div>

                    {searchQuery && (
                      <div className="absolute top-full left-0 right-0 mt-3 bg-white dark:bg-oc-navy border border-oc-gold/20 rounded-3xl shadow-2xl overflow-hidden z-50">
                        <div className="p-3 border-b border-oc-gold/5 bg-oc-cream/20 flex justify-between items-center">
                          <span className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em]">
                            Search Results in <span className="text-oc-gold">{searchType}</span>
                          </span>
                          <button onClick={() => setSearchQuery('')} className="text-gray-400 hover:text-red-400 p-1">
                            <X size={14} />
                          </button>
                        </div>
                        <div className="max-h-[60vh] overflow-y-auto">
                          {searchResults.length > 0 ? searchResults.map((res: any, idx: number) => (
                            <button 
                              key={res.id || res.email || idx}
                              onClick={() => {
                                if (res.type === 'job') {
                                  if (currentUser) setApplyingForJob(res);
                                  setActivePage('jobs');
                                } else if (res.type === 'user_service') {
                                  openProfileView(res.owner);
                                } else if (res.type === 'service_ad') {
                                  setSelectedServiceAd(res);
                                } else {
                                  openProfileView(res);
                                }
                                setSearchQuery('');
                              }}
                              className="w-full flex items-center gap-4 p-4 hover:bg-oc-gold/5 text-left border-b last:border-0 border-oc-gold/5 transition-colors group"
                            >
                              <div className="shrink-0">
                                {res.type === 'job' ? (
                                  <div className="w-10 h-10 bg-oc-gold/10 rounded-xl flex items-center justify-center text-oc-gold group-hover:bg-oc-gold group-hover:text-oc-navy transition-colors">
                                    <Briefcase size={20} />
                                  </div>
                                ) : res.type === 'service_ad' ? (
                                  <div className="w-10 h-10 bg-oc-gold/15 rounded-xl flex items-center justify-center text-oc-gold group-hover:bg-oc-gold group-hover:text-oc-navy transition-colors">
                                    <Megaphone size={20} />
                                  </div>
                                ) : res.type === 'user_service' ? (
                                  res.service?.image ? (
                                    <img src={res.service.image} className="w-10 h-10 rounded-xl object-cover border border-oc-gold/10" alt="" />
                                  ) : (
                                    <div className="w-10 h-10 bg-oc-gold/10 rounded-xl flex items-center justify-center text-oc-gold group-hover:bg-oc-gold group-hover:text-oc-navy transition-colors">
                                      <Wrench size={18} />
                                    </div>
                                  )
                                ) : (
                                  <img src={res.photo || res.logo || 'https://via.placeholder.com/40'} className="w-10 h-10 rounded-xl object-cover border border-oc-gold/10" alt="" />
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="font-bold text-sm flex items-center gap-2 truncate">
                                  {res.type === 'job'
                                    ? res.title
                                    : res.type === 'service_ad'
                                    ? res.title
                                    : res.type === 'user_service'
                                    ? res.service.title
                                    : (res.bizName || res.name)}
                                  {res.type !== 'job' && res.type !== 'service_ad' && res.type !== 'user_service' && (
                                    <span className="flex items-center gap-0.5 text-oc-gold text-[10px]">
                                      <Star size={8} fill="currentColor" />
                                      {calcRating(res.ratings)}
                                    </span>
                                  )}
                                  {res.type === 'user_service' && res.service?.price && (
                                    <span className="text-[10px] font-extrabold text-oc-gold">{res.service.price}</span>
                                  )}
                                </div>
                                <div className="text-[11px] text-gray-500 flex items-center gap-2">
                                  <Badge className="bg-oc-gold/5 text-[9px] px-1.5 py-0">
                                    {res.type === 'job'
                                      ? res.type
                                      : res.type === 'service_ad'
                                      ? 'Service Ad'
                                      : res.type === 'user_service'
                                      ? res.service.category
                                      : res.role}
                                  </Badge>
                                  <span className="truncate">
                                    {res.type === 'job'
                                      ? (res.posterName + ' • ' + res.location)
                                      : res.type === 'service_ad'
                                      ? `${res.posterName}${res.occupation ? ' • ' + res.occupation : ''}`
                                      : res.type === 'user_service'
                                      ? `${res.owner.bizName || res.owner.name}${res.service.deliveryMode ? ' • ' + res.service.deliveryMode : ''}`
                                      : (res.speciality || res.occupation || res.location)}
                                  </span>
                                </div>
                              </div>
                              <div className="text-gray-300 group-hover:text-oc-gold transition-colors">
                                <Search size={14} />
                              </div>
                            </button>
                          )) : (
                            <div className="p-8 text-center">
                              <div className="text-gray-300 mb-2 flex justify-center"><Search size={32} /></div>
                              <p className="text-sm text-gray-500">No results found for "{searchQuery}"</p>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <HomeDirectory
                    usersList={usersList}
                    usersByEmail={users}
                    serviceAds={serviceAds}
                    jobs={jobs}
                    currentUser={currentUser}
                    isMainAdmin={isMainAdmin}
                    activeCategory={homeCategory}
                    onChangeCategory={(cat) => {
                      setHomeCategory(cat);
                      if (cat === 'all') setSearchType('all');
                      else if (cat === 'businesses') setSearchType('businesses');
                      else if (cat === 'services' || cat === 'ads') setSearchType('services');
                      else if (cat === 'employers' || cat === 'professionals') setSearchType('people');
                    }}
                    onOpenProfile={openProfileView}
                    onBookCall={(u) => {
                      if (!requireAuth('book discovery calls')) return;
                      setBookingTarget(u);
                      setBookingTopic('15-min Discovery Call');
                      const tomorrow = new Date();
                      tomorrow.setDate(tomorrow.getDate() + 1);
                      setBookingDate(tomorrow.toISOString().split('T')[0]);
                      setBookingTimeSlot('10:00 AM - 10:30 AM');
                      setBookingNotes('');
                    }}
                    onInquireAd={(ad) => {
                      if (!requireAuth('message service providers')) return;
                      setActivePage('messages');
                      setActiveConversation(ad.posterEmail);
                      markThreadAsRead(ad.posterEmail);
                      setMessageInput(`Hi, I saw your service ad "${ad.title}" and would like to inquire.`);
                    }}
                    onOpenPostAd={() => {
                      if (!requireAuth('post a service ad')) return;
                      setAnnType('service');
                      setAnnTitle('');
                      setAnnCategoryOrPrice('');
                      setAnnContact(currentUser?.contact || currentUser?.email || '');
                      setAnnDesc('');
                      setAnnMedia([]);
                      setAnnVideoLinkDraft('');
                      setShowAnnVideoLink(false);
                      setAnnPrice('');
                      setAnnLocation(currentUser?.location || '');
                      setAnnDeliveryMode('');
                      setAnnTurnaround('');
                      setAnnAvailability('');
                      setAnnHighlights('');
                      setAnnWebsite(currentUser?.website || '');
                      setAnnError('');
                      setShowAnnModal(true);
                    }}
                    onDeleteAd={deleteAnnouncement}
                    onOpenAdLightbox={(ad, index) => setAnnLightbox({ ad, index })}
                    onViewAdDetails={(ad) => setSelectedServiceAd(ad)}
                    onViewJobsPage={() => setActivePage('jobs')}
                    onApplyJob={(job) => {
                      if (!requireAuth('apply for jobs')) return;
                      setApplyingForJob(job);
                      setActivePage('jobs');
                    }}
                  />
                </div>
              )}

              {activePage === 'jobs' && (
                <JobsBoard
                  jobs={jobs}
                  users={users}
                  currentUser={currentUser}
                  isMainAdmin={isMainAdmin}
                  jobTypeFilter={jobTypeFilter}
                  setJobTypeFilter={setJobTypeFilter}
                  jobLocationFilter={jobLocationFilter}
                  setJobLocationFilter={setJobLocationFilter}
                  searchHistory={searchHistory}
                  onSaveSearch={saveJobSearch}
                  onClearSearchHistory={clearSearchHistory}
                  onOpenPostJob={() => setShowJobModal(true)}
                  onApplyJob={(job) => {
                    if (!requireAuth('apply for jobs')) return;
                    setApplyingForJob(job);
                  }}
                  onDeleteJob={deleteJob}
                  onOpenProfile={(email) => openProfileView(email)}
                  onMessageEmployer={(job) => {
                    if (!requireAuth('message employers')) return;
                    if (!currentUser) return;
                    setActiveConversation(job.posterEmail);
                    markThreadAsRead(job.posterEmail);
                    setMessageInput(`Re: "${job.title}" — `);
                    setActivePage('messages');
                  }}
                  onBookCall={(targetUser) => {
                    if (!requireAuth('book a call')) return;
                    setBookingTarget(targetUser);
                    setBookingSuccess(null);
                  }}
                  onJoinClick={() => exitGuestToAuth('signup')}
                  onOpenTerms={() => setActivePage('terms')}
                />
              )}

              {activePage === 'messages' && (!currentUser ? renderGuestGate('Direct Messages', 'Sign in or create a free account to message professionals, employers, and businesses directly.') : (
                <div className="bg-white dark:bg-oc-navy border border-oc-gold/5 rounded-2xl h-[calc(100vh-12rem)] flex overflow-hidden shadow-xl">
                  {/* Threads */}
                  <div className={`w-full sm:w-80 border-r border-oc-gold/5 flex flex-col ${activeConversation ? 'hidden sm:flex' : 'flex'}`}>
                    <div className="p-4 border-b border-oc-gold/5 bg-oc-cream/20">
                      <h3 className="font-serif font-bold text-lg">Conversations</h3>
                    </div>
                    <div className="flex-1 overflow-y-auto">
                      {Object.keys(messages).filter(k => k.includes(currentUser?.email || '')).length > 0 ? (
                        Object.keys(messages)
                          .filter(k => k.includes(currentUser?.email || ''))
                          .sort((a, b) => {
                            const lastA = messages[a][messages[a].length - 1]?.time || 0;
                            const lastB = messages[b][messages[b].length - 1]?.time || 0;
                            return lastB - lastA;
                          })
                          .map(key => {
                            const otherEmail = key.split('::').find(e => e !== currentUser?.email);
                            const otherUser = otherEmail ? (users[otherEmail] || users[otherEmail.trim().toLowerCase()]) : null;
                            const lastMsg = messages[key][messages[key].length - 1];
                            const unreadCount = messages[key].filter(m => m.from !== currentUser?.email && !m.read).length;
                            const otherPresence = getPresenceStatus(otherEmail, onlineUsers, lastSeenByEmail);

                            return (
                              <button
                                key={key}
                                onClick={() => {
                                  setActiveConversation(otherEmail || null);
                                  if (otherEmail) markThreadAsRead(otherEmail);
                                }}
                                className={`w-full text-left p-4 border-b border-oc-gold/5 hover:bg-oc-gold/5 transition-all flex gap-3 items-center ${activeConversation === otherEmail ? 'bg-oc-gold/10' : ''}`}
                              >
                                <div className="relative shrink-0">
                                  <img src={otherUser?.photo || otherUser?.logo || 'https://via.placeholder.com/40'} className="w-10 h-10 rounded-full object-cover" alt="" />
                                  <span
                                    title={otherPresence.label}
                                    className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-oc-navy ${
                                      otherPresence.isOnline ? 'bg-emerald-500' : 'bg-gray-400'
                                    }`}
                                  />
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex justify-between items-baseline mb-1">
                                    <div className="font-bold text-sm truncate flex items-center gap-1.5">
                                      <span>{otherUser?.name || otherUser?.bizName || otherEmail}</span>
                                      {otherUser?.isVerified && <VerifiedBadge variant="icon" size="xs" />}
                                    </div>
                                    <div className="text-[9px] text-gray-400 whitespace-nowrap ml-2">
                                      {lastMsg ? new Date(lastMsg.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                                    </div>
                                  </div>
                                  <div className="text-xs text-gray-500 truncate flex justify-between items-center">
                                    <span className={unreadCount > 0 ? 'font-bold text-oc-navy dark:text-white' : ''}>
                                      {lastMsg?.text || 'No messages'}
                                    </span>
                                    {unreadCount > 0 && (
                                      <span className="bg-oc-gold text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full ml-2">
                                        {unreadCount}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </button>
                            );
                          })
                      ) : (
                        <div className="p-8 text-center text-gray-500">
                          <MessageSquare className="mx-auto mb-3 opacity-20" size={32} />
                          <p className="text-xs">Select a member from the directory to start a conversation</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Current Thread */}
                  <div className={`flex-1 flex flex-col bg-oc-cream/10 dark:bg-oc-navy-mid/10 ${!activeConversation ? 'hidden sm:flex' : 'flex'}`}>
                    {activeConversation ? (
                      <>
                        {/* Chat Header */}
                        {(() => {
                          const activeUser = users[activeConversation] || users[activeConversation.trim().toLowerCase()];
                          const activePresence = getPresenceStatus(activeConversation, onlineUsers, lastSeenByEmail);
                          return (
                            <div className="p-4 bg-white dark:bg-oc-navy border-b border-oc-gold/5 flex items-center gap-3">
                              <button 
                                className="sm:hidden p-2 -ml-2 text-gray-500" 
                                onClick={() => setActiveConversation(null)}
                              >
                                <X size={20} />
                              </button>
                              <div className="relative shrink-0">
                                <img 
                                  src={activeUser?.photo || activeUser?.logo || 'https://via.placeholder.com/32'} 
                                  className="w-8 h-8 rounded-full object-cover" 
                                  alt="" 
                                />
                                <span
                                  className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-oc-navy ${
                                    activePresence.isOnline ? 'bg-emerald-500' : 'bg-gray-400'
                                  }`}
                                />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="font-bold text-sm flex items-center gap-1.5 truncate">
                                  <span className="truncate">{activeUser?.name || activeUser?.bizName || activeConversation}</span>
                                  {activeUser?.isVerified && <VerifiedBadge variant="icon" size="xs" />}
                                </div>
                                <div className={`text-[10px] font-medium flex items-center gap-1.5 ${
                                  activePresence.isOnline
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-gray-400 dark:text-gray-500'
                                }`}>
                                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    activePresence.isOnline ? 'bg-emerald-500' : 'bg-gray-400'
                                  }`} />
                                  <span className="truncate">{activePresence.label}</span>
                                </div>
                              </div>
                            </div>
                          );
                        })()}

                        {/* Chat Body */}
                        <div className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar">
                          {(!messages[[currentUser?.email, activeConversation].sort().join('::')] || messages[[currentUser?.email, activeConversation].sort().join('::')].length === 0) && (
                            <div className="text-center py-12 text-gray-400 space-y-3">
                              <div className="w-14 h-14 rounded-2xl bg-oc-gold/10 text-oc-gold flex items-center justify-center mx-auto">
                                <MessageSquare size={24} />
                              </div>
                              <h4 className="font-bold text-sm text-oc-navy dark:text-oc-gold-light">
                                Start chatting with {users[activeConversation]?.name || users[activeConversation]?.bizName || activeConversation}
                              </h4>
                              <p className="text-xs text-gray-400 max-w-xs mx-auto">
                                Messages sent here are synced in real-time across both of your accounts and devices.
                              </p>
                            </div>
                          )}

                          {messages[[currentUser?.email, activeConversation].sort().join('::')]?.map((m: any, idx: number) => {
                            const isMine = m.from === currentUser?.email;
                            return (
                              <div key={idx} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                                <div className={`max-w-[80%] p-3.5 rounded-2xl text-sm ${
                                  isMine 
                                    ? 'bg-oc-navy text-oc-gold dark:bg-oc-gold dark:text-oc-navy rounded-tr-none shadow-sm' 
                                    : 'bg-white dark:bg-oc-navy border border-oc-gold/10 rounded-tl-none shadow-sm text-oc-navy dark:text-white'
                                }`}>
                                  <div className="leading-relaxed break-words whitespace-pre-wrap">{m.text}</div>
                                  <div className={`text-[9px] mt-1.5 flex items-center justify-end gap-1 opacity-70 ${isMine ? 'text-oc-gold dark:text-oc-navy' : 'text-gray-400'}`}>
                                    <span>{new Date(m.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                    {isMine && (
                                      <span title={m.read ? "Read" : "Delivered"}>
                                        {m.read ? "✓✓" : "✓"}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                          <div ref={messagesEndRef} />
                        </div>

                        {/* Chat Footer */}
                        <div className="p-4 bg-white dark:bg-oc-navy border-t border-oc-gold/5">
                          <form 
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (messageInput.trim()) {
                                sendMessage(activeConversation, messageInput.trim());
                                setMessageInput('');
                              }
                            }}
                            className="flex gap-2"
                          >
                            <input 
                              type="text" 
                              placeholder="Type your message... (Enter to send)" 
                              className="flex-1 bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl px-4 py-3 text-sm focus:ring-1 focus:ring-oc-gold outline-none text-oc-navy dark:text-white"
                              value={messageInput}
                              onChange={e => setMessageInput(e.target.value)}
                            />
                            <button 
                              type="submit"
                              disabled={!messageInput.trim()}
                              className="bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy p-3 rounded-xl hover:scale-105 active:scale-95 transition-all shadow-md disabled:opacity-40 disabled:hover:scale-100 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <Send size={20} />
                            </button>
                          </form>
                        </div>
                      </>
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center p-8 opacity-40 text-center">
                        <MessageSquare size={80} className="mb-4 text-oc-gold" />
                        <div className="text-xl font-serif font-bold">Your Messages</div>
                        <p className="text-sm mt-1">Select a conversation from the sidebar to chat</p>
                        <button 
                          onClick={() => setActivePage('home')}
                          className="mt-6 text-oc-gold font-bold text-sm hover:underline"
                        >
                          Find people to chat with
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {activePage === 'community' && (
                <div className="space-y-4">
                  {/* Compact Community Guidelines & Anti-Scam Warning */}
                  {!hideCommunityWarning ? (
                    <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-start gap-3">
                      <ShieldAlert size={20} className="text-amber-500 shrink-0 mt-0.5" />
                      <div className="flex-1 space-y-1.5 text-xs text-oc-navy-mid dark:text-gray-200 leading-relaxed">
                        <p className="font-bold text-amber-800 dark:text-amber-300">
                          Community Guidelines &amp; Anti-Scam Safety
                        </p>
                        <ul className="list-disc pl-4 space-y-0.5 text-gray-700 dark:text-gray-300">
                          <li><strong>Never pay money to get a job</strong> (fees for training, uniforms, or processing before hiring may be scams).</li>
                          <li>Keep passwords, mobile money PINs, bank details, and National IDs private.</li>
                          <li>No fake jobs, spam, repeated ads, harassment, or illegal/counterfeit products. Always verify before paying.</li>
                        </ul>
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <button
                            type="button"
                            onClick={() => setActivePage('terms')}
                            className="font-bold text-amber-800 dark:text-amber-300 hover:underline cursor-pointer"
                          >
                            Read Terms &amp; Conditions
                          </button>
                          {currentUser && (
                            <button
                              type="button"
                              onClick={() => setActivePage('suggestions')}
                              className="font-bold text-oc-navy dark:text-oc-gold hover:underline cursor-pointer"
                            >
                              Report a Scam to Admin
                            </button>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setHideCommunityWarning(true);
                          try {
                            localStorage.setItem('oc_hide_community_warning', 'true');
                          } catch {}
                        }}
                        className="self-start p-1 rounded-lg text-amber-700/70 dark:text-amber-300/70 hover:bg-amber-500/20 transition-colors cursor-pointer"
                        aria-label="Dismiss safety notice"
                        title="Dismiss"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-end gap-3 text-[11px] text-gray-500 dark:text-gray-400">
                      <button
                        type="button"
                        onClick={() => {
                          setHideCommunityWarning(false);
                          try {
                            localStorage.removeItem('oc_hide_community_warning');
                          } catch {}
                        }}
                        className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                      >
                        <ShieldAlert size={13} />
                        <span>Safety Guidelines</span>
                      </button>
                    </div>
                  )}

                  <CommunityFeed
                    currentUser={currentUser}
                    users={users}
                    usersList={usersList}
                    isMainAdmin={isMainAdmin}
                    communityPosts={communityPosts}
                    onAddPost={addCommunityPost}
                    onLikePost={(postId) => {
                      if (!requireAuth('like posts')) return;
                      likePost(postId);
                    }}
                    onDeletePost={deleteCommunityPost}
                    onOpenProfile={(email) => openProfileView(email)}
                    onReplyToPost={(post) => {
                      if (!requireAuth('message members')) return;
                      if (!currentUser || post.authorEmail.trim().toLowerCase() === currentUser.email.trim().toLowerCase()) return;
                      setActiveConversation(post.authorEmail);
                      markThreadAsRead(post.authorEmail);
                      setMessageInput(`Re: your community post "${(post.content || 'media update').slice(0, 50)}${post.content.length > 50 ? '...' : ''}" — `);
                      setActivePage('messages');
                    }}
                    compressImageFile={compressImageFile}
                  />
                </div>
              )}

              {activePage === 'events' && (
                <div className="space-y-8">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-2xl font-serif font-bold text-oc-navy dark:text-oc-gold">Professional Events</h2>
                      <p className="text-sm text-gray-500">Workshops, webinars, and networking meetups.</p>
                    </div>
                    {currentUser?.role === 'BusinessOwner' && (
                      <button 
                        onClick={() => setShowAddEventModal(true)}
                        className="bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy px-6 py-2 rounded-xl text-xs font-bold shadow-lg flex items-center gap-2"
                      >
                        <Plus size={16} />
                        Host Event
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {events.length > 0 ? events.map(event => (
                      <motion.div 
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        key={event.id} 
                        className="bg-white dark:bg-oc-navy border border-oc-gold/10 rounded-3xl overflow-hidden shadow-sm hover:shadow-xl transition-all group"
                      >
                        <div className="aspect-video bg-oc-navy-mid relative overflow-hidden">
                          {event.image ? (
                            <img src={event.image} className="w-full h-full object-cover group-hover:scale-105 transition-transform" alt="" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-oc-gold/20">
                              <CalendarDays size={48} />
                            </div>
                          )}
                          <div className="absolute top-4 left-4 bg-oc-gold text-oc-navy text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-tighter">
                            {event.type}
                          </div>
                        </div>
                        <div className="p-6">
                          <div className="text-[10px] text-oc-gold font-bold uppercase mb-2">{event.date} • {event.location}</div>
                          <h3 className="font-bold text-lg mb-2">{event.title}</h3>
                          <p className="text-xs text-gray-500 line-clamp-2 mb-4">{event.description}</p>
                          
                          <div className="flex items-center justify-between pt-4 border-t border-oc-gold/5">
                            <div className="flex -space-x-2">
                              {event.attendees.slice(0, 3).map(a => (
                                <div key={a} className="w-6 h-6 rounded-full border border-oc-navy bg-oc-gold/20 flex items-center justify-center text-[8px] font-bold text-oc-gold">
                                  {a.charAt(0).toUpperCase()}
                                </div>
                              ))}
                              {event.attendees.length > 3 && (
                                <div className="w-6 h-6 rounded-full border border-oc-navy bg-oc-gold/10 flex items-center justify-center text-[8px] font-bold text-gray-400">
                                  +{event.attendees.length - 3}
                                </div>
                              )}
                            </div>
                            <button 
                              type="button"
                              onClick={() => {
                                if (!requireAuth('register for events')) return;
                                joinEvent(event.id);
                              }}
                              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${event.attendees.includes(currentUser?.email || '') ? 'bg-green-500/10 text-green-500' : 'bg-oc-gold/10 text-oc-gold hover:bg-oc-gold hover:text-oc-navy'}`}
                            >
                              {event.attendees.includes(currentUser?.email || '') ? '✓ Registered' : 'Register Now'}
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )) : (
                      <div className="col-span-full text-center py-24 bg-white/5 rounded-3xl border border-dashed border-oc-gold/20">
                        <CalendarDays className="mx-auto text-oc-gold/20 mb-4" size={64} />
                        <h3 className="text-lg font-serif font-bold text-oc-gold/60">No upcoming events</h3>
                        <p className="text-gray-500 text-sm">Stay tuned for workshops and webinars from the community.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activePage === 'applications' && (!currentUser ? renderGuestGate('Job Applications', 'Sign in or create a free account to apply for positions and track your applications.') : (
                <div className="space-y-8">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-2xl font-serif font-bold text-oc-navy dark:text-oc-gold">Job Applications</h2>
                      <p className="text-sm text-gray-500">
                        {currentUser?.role === 'Employee' 
                          ? 'Track your professional journey and application statuses.' 
                          : 'Manage incoming talent and update recruitment progress.'}
                      </p>
                    </div>
                  </div>

                  <div className="grid gap-6">
                    {/* Filter for Employers could be added here if needed */}
                    
                    {(() => {
                      const displayedApps = currentUser?.role === 'Employee' 
                        ? applications.filter(a => a.candidateEmail === currentUser.email)
                        : applications.filter(a => a.employerEmail === currentUser.email);

                      if (displayedApps.length === 0) {
                        return (
                          <div className="text-center py-24 bg-white/5 rounded-3xl border border-dashed border-oc-gold/20">
                            <CheckCircle className="mx-auto text-oc-gold/20 mb-4" size={64} />
                            <h3 className="text-lg font-serif font-bold text-oc-gold/60">No applications found</h3>
                            <p className="text-gray-500 text-sm">
                              {currentUser?.role === 'Employee' 
                                ? "You haven't applied for any jobs yet." 
                                : "No candidates have applied for your postings yet."}
                            </p>
                            {currentUser?.role === 'Employee' && (
                              <button 
                                onClick={() => setActivePage('jobs')}
                                className="mt-6 bg-oc-gold text-oc-navy px-6 py-2 rounded-xl text-xs font-bold hover:scale-105 transition-all"
                              >
                                Browse Jobs
                              </button>
                            )}
                          </div>
                        );
                      }

                      return displayedApps.map(app => (
                        <motion.div 
                          initial={{ opacity: 0, x: -20 }}
                          animate={{ opacity: 1, x: 0 }}
                          key={app.id} 
                          className="bg-white dark:bg-oc-navy border border-oc-gold/10 rounded-2xl p-6 shadow-sm flex flex-col md:flex-row md:items-center gap-6"
                        >
                          <div className="flex items-center gap-4 flex-1">
                            {currentUser?.role === 'Employee' ? (
                              <div className="w-12 h-12 bg-oc-gold/10 rounded-xl flex items-center justify-center text-oc-gold">
                                <Briefcase size={24} />
                              </div>
                            ) : (
                              <img src={app.candidatePhoto || 'https://via.placeholder.com/48'} className="w-12 h-12 rounded-xl object-cover border border-oc-gold/20" alt="" />
                            )}
                            <div>
                              <h4 className="font-bold text-oc-navy dark:text-white truncate">{app.jobTitle}</h4>
                              <p className="text-xs text-gray-500">
                                {currentUser?.role === 'Employee' ? 'Sent to Business' : `Candidate: ${app.candidateName}`}
                              </p>
                              <div className="text-[10px] text-gray-400 mt-1 uppercase font-bold tracking-tighter">
                                Applied: {new Date(app.appliedAt).toLocaleDateString()}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-col md:items-end gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Status:</span>
                              <Badge className={
                                app.status === 'Applied' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' :
                                app.status === 'Under Review' ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400' :
                                app.status === 'Interviewing' ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400' :
                                app.status === 'Offered' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' :
                                'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                              }>
                                {app.status}
                              </Badge>
                            </div>
                            
                            {(currentUser?.role === 'Employer' || currentUser?.role === 'BusinessOwner') && app.employerEmail === currentUser.email && (
                              <div className="flex flex-wrap gap-1 mt-2">
                                {(['Applied', 'Under Review', 'Interviewing', 'Offered', 'Rejected'] as any[]).map(s => (
                                  <button
                                    key={s}
                                    onClick={() => updateApplicationStatus(app.id, s)}
                                    className={`px-2 py-1 rounded-md text-[8px] font-black uppercase transition-all ${app.status === s ? 'bg-oc-navy text-oc-gold' : 'bg-gray-100 dark:bg-white/5 text-gray-400 hover:text-oc-navy'}`}
                                  >
                                    {s}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-3 border-t md:border-t-0 md:border-l border-oc-gold/5 pt-4 md:pt-0 md:pl-6">
                            <button 
                              onClick={() => {
                                const targetEmail = currentUser?.role === 'Employee' ? app.employerEmail : app.candidateEmail;
                                setActivePage('messages');
                                setActiveConversation(targetEmail);
                              }}
                              className="p-2 text-oc-gold hover:bg-oc-gold/10 rounded-lg transition-colors"
                              title="Message Candidate/Employer"
                            >
                              <MessageSquare size={18} />
                            </button>
                            {currentUser?.role !== 'Employee' && (
                              <button 
                                onClick={() => openProfileView(users[app.candidateEmail.trim().toLowerCase()] || app.candidateEmail)}
                                className="p-2 text-oc-gold hover:bg-oc-gold/10 rounded-lg transition-colors"
                                title="View Candidate Profile"
                              >
                                <UserCircle size={18} />
                              </button>
                            )}
                          </div>
                        </motion.div>
                      ));
                    })()}
                  </div>
                </div>
              ))}

              {activePage === 'notifications' && (!currentUser ? renderGuestGate('Notifications', 'Sign in to view your messages, application updates, and account alerts.') : (
                <div className="bg-white dark:bg-oc-navy border border-oc-gold/10 rounded-2xl shadow-xl overflow-hidden">
                  <div className="p-5 sm:p-6 border-b border-oc-gold/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-serif font-bold text-oc-navy dark:text-white">All Notifications</h2>
                      {notifications.length > 0 && (
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 tabular-nums">
                          {notifications.length} total
                          {notifications.filter(n => !n.read).length > 0
                            ? ` · ${notifications.filter(n => !n.read).length} unread`
                            : ''}
                        </p>
                      )}
                    </div>
                    {notifications.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        {notifications.some(n => !n.read) && (
                          <button
                            type="button"
                            onClick={() => markNotifsRead()}
                            className="px-3 py-1.5 rounded-xl border border-oc-gold/25 text-xs font-semibold text-oc-navy dark:text-oc-gold hover:bg-oc-gold/10 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            Mark all read
                          </button>
                        )}
                        {confirmClearAllNotifs ? (
                          <div className="inline-flex items-center gap-1.5">
                            <span className="text-xs text-gray-500 dark:text-gray-400">Remove all?</span>
                            <button
                              type="button"
                              onClick={() => {
                                clearAllNotifications();
                                setConfirmClearAllNotifs(false);
                              }}
                              className="px-3 py-1.5 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 transition-colors cursor-pointer"
                            >
                              Yes, clear
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmClearAllNotifs(false)}
                              className="px-3 py-1.5 rounded-xl border border-gray-200 dark:border-white/15 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmClearAllNotifs(true)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Trash2 size={13} />
                            <span>Clear all</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <div>
                    {notifications.length > 0 ? (
                      notifications.map(notif => (
                        <div
                          key={notif.id}
                          className={`p-5 sm:p-6 border-b last:border-0 border-oc-gold/10 flex gap-3 sm:gap-4 items-start transition-colors hover:bg-oc-cream/30 dark:hover:bg-white/5 ${
                            !notif.read ? 'bg-oc-gold/5' : ''
                          }`}
                        >
                          <div className={`p-2.5 sm:p-3 rounded-xl shrink-0 ${
                            notif.type === 'msg' ? 'bg-blue-100 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400' :
                            notif.type === 'job' ? 'bg-green-100 text-green-600 dark:bg-emerald-500/15 dark:text-emerald-400' :
                            'bg-oc-gold/10 text-oc-gold'
                          }`}>
                            {notif.type === 'msg' ? <MessageSquare size={20} /> : <Bell size={20} />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <div className="text-sm font-semibold text-oc-navy dark:text-white">{notif.text}</div>
                              {!notif.read && <span className="w-2 h-2 rounded-full bg-oc-gold shrink-0" />}
                            </div>
                            {notif.sub && <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{notif.sub}</div>}
                            <div className="text-[10px] text-gray-400 mt-2">{new Date(notif.time).toLocaleString()}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => deleteNotification(notif.id)}
                            aria-label="Delete notification"
                            title="Delete notification"
                            className="p-2 rounded-xl text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer shrink-0"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      ))
                    ) : (
                      <div className="p-12 text-center text-gray-500 dark:text-gray-400">No notifications yet</div>
                    )}
                  </div>
                </div>
              ))}

              {/* ADMIN CONTROLS VIEW */}
              {activePage === 'admin' && (
                !isMainAdmin ? (
                  <div className="max-w-md mx-auto my-12 bg-white dark:bg-oc-navy p-8 rounded-3xl border border-red-500/30 text-center space-y-4 shadow-xl">
                    <div className="w-16 h-16 bg-red-500/10 text-red-500 rounded-2xl flex items-center justify-center mx-auto">
                      <ShieldAlert size={32} />
                    </div>
                    <h2 className="text-xl font-serif font-bold text-oc-navy dark:text-white">Access Restricted</h2>
                    <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                      The Admin Control Center is strictly reserved for accounts with authorized administrator privileges.
                    </p>
                    <button
                      onClick={() => setActivePage('home')}
                      className="px-6 py-2.5 bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy font-bold rounded-xl text-xs hover:bg-oc-navy-mid transition-all shadow"
                    >
                      Return to Home
                    </button>
                  </div>
                ) : (
                <div className="space-y-8 max-w-6xl mx-auto">
                  {/* Admin Header & System Status Banner */}
                  <div className="bg-gradient-to-r from-oc-navy via-slate-900 to-oc-navy text-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-oc-gold/20 relative overflow-hidden">
                    <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-oc-gold/5 rounded-l-full blur-2xl pointer-events-none" />
                    <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <span className="px-3 py-1 bg-oc-gold text-oc-navy font-black text-[10px] uppercase tracking-widest rounded-full flex items-center gap-1.5 shadow-sm">
                            <Shield size={12} /> Admin Control Center
                          </span>
                          <span className="px-2.5 py-0.5 bg-green-500/20 text-green-400 border border-green-500/30 text-[10px] font-bold rounded-full flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-ping" /> System Operational
                          </span>
                        </div>
                        <h1 className="text-2xl sm:text-3xl font-serif font-bold text-oc-gold-light">
                          Platform Management & Moderation
                        </h1>
                        <p className="text-xs text-gray-300 max-w-xl">
                          Review identity verifications, manage member accounts, moderate job & community listings, and dispatch platform announcements.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          onClick={() => setAdminTab('broadcast')}
                          className="px-4 py-2.5 bg-oc-gold text-oc-navy font-bold rounded-2xl text-xs shadow-lg hover:scale-105 active:scale-95 transition-all flex items-center gap-2"
                        >
                          <Send size={15} />
                          Broadcast System Message
                        </button>
                        
                        <span className="px-3.5 py-2 bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 rounded-2xl text-xs font-bold flex items-center gap-2">
                          <Shield size={15} /> Platform Administrator
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Metric Overview Cards */}
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                    <div className="bg-white dark:bg-oc-navy p-5 rounded-2xl border border-oc-gold/10 shadow-sm flex flex-col justify-between">
                      <div className="flex items-center justify-between text-gray-500">
                        <span className="text-[10px] font-bold uppercase tracking-wider">Total Members</span>
                        <Users size={18} className="text-oc-gold" />
                      </div>
                      <div className="mt-3">
                        <div className="text-2xl font-black text-oc-navy dark:text-white">{Object.keys(users).length}</div>
                        <div className="text-[10px] text-gray-400 mt-0.5">Registered user accounts</div>
                      </div>
                    </div>

                    <div className="bg-white dark:bg-oc-navy p-5 rounded-2xl border border-amber-500/20 shadow-sm flex flex-col justify-between relative overflow-hidden">
                      {pendingVerificationsCount > 0 && <div className="absolute top-0 right-0 w-3 h-3 bg-red-500 rounded-bl-full animate-pulse" />}
                      <div className="flex items-center justify-between text-amber-600 dark:text-amber-400">
                        <span className="text-[10px] font-bold uppercase tracking-wider">Pending ID Reviews</span>
                        <ShieldAlert size={18} />
                      </div>
                      <div className="mt-3">
                        <div className="text-2xl font-black text-amber-600 dark:text-amber-400">{pendingVerificationsCount}</div>
                        <div className="text-[10px] text-gray-400 mt-0.5">Documents waiting</div>
                      </div>
                    </div>

                    <div className="bg-white dark:bg-oc-navy p-5 rounded-2xl border border-blue-500/20 shadow-sm flex flex-col justify-between">
                      <div className="flex items-center justify-between text-blue-500">
                        <span className="text-[10px] font-bold uppercase tracking-wider">Verified Badges</span>
                        <ShieldCheck size={18} />
                      </div>
                      <div className="mt-3">
                        <div className="text-2xl font-black text-blue-600 dark:text-blue-400">
                          {(Object.values(users) as User[]).filter(u => u.isVerified).length}
                        </div>
                        <div className="text-[10px] text-gray-400 mt-0.5">Verified members</div>
                      </div>
                    </div>

                    <div className="bg-white dark:bg-oc-navy p-5 rounded-2xl border border-oc-gold/10 shadow-sm flex flex-col justify-between">
                      <div className="flex items-center justify-between text-gray-500">
                        <span className="text-[10px] font-bold uppercase tracking-wider">Active Jobs</span>
                        <Briefcase size={18} className="text-oc-gold" />
                      </div>
                      <div className="mt-3">
                        <div className="text-2xl font-black text-oc-navy dark:text-white">{jobs.length}</div>
                        <div className="text-[10px] text-gray-400 mt-0.5">{announcements.length} announcements</div>
                      </div>
                    </div>

                    <div className="bg-white dark:bg-oc-navy p-5 rounded-2xl border border-oc-gold/10 shadow-sm flex flex-col justify-between col-span-2 md:col-span-1">
                      <div className="flex items-center justify-between text-gray-500">
                        <span className="text-[10px] font-bold uppercase tracking-wider">Community Posts</span>
                        <Globe size={18} className="text-oc-gold" />
                      </div>
                      <div className="mt-3">
                        <div className="text-2xl font-black text-oc-navy dark:text-white">{communityPosts.length}</div>
                        <div className="text-[10px] text-gray-400 mt-0.5">{events.length} hosted events</div>
                      </div>
                    </div>
                  </div>

                  {/* Admin Navigation Tabs */}
                  <div className="flex items-center gap-2 border-b border-oc-gold/15 pb-2 overflow-x-auto scrollbar-none">
                    <button
                      onClick={() => setAdminTab('analytics')}
                      className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
                        adminTab === 'analytics'
                          ? 'bg-oc-navy text-oc-gold dark:bg-oc-gold dark:text-oc-navy shadow-lg font-black'
                          : 'bg-white dark:bg-oc-navy text-gray-500 hover:text-oc-navy dark:hover:text-white border border-oc-gold/10'
                      }`}
                    >
                      <BarChart2 size={16} />
                      Analytics &amp; MAU
                    </button>

                    <button
                      onClick={() => setAdminTab('storage')}
                      className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
                        adminTab === 'storage'
                          ? 'bg-oc-navy text-oc-gold dark:bg-oc-gold dark:text-oc-navy shadow-lg font-black'
                          : 'bg-white dark:bg-oc-navy text-gray-500 hover:text-oc-navy dark:hover:text-white border border-oc-gold/10'
                      }`}
                    >
                      <Database size={16} />
                      Storage Reports
                    </button>

                    <button
                      onClick={() => setAdminTab('verifications')}
                      className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
                        adminTab === 'verifications'
                          ? 'bg-oc-navy text-oc-gold dark:bg-oc-gold dark:text-oc-navy shadow-lg font-black'
                          : 'bg-white dark:bg-oc-navy text-gray-500 hover:text-oc-navy dark:hover:text-white border border-oc-gold/10'
                      }`}
                    >
                      <ShieldCheck size={16} />
                      Identity Verifications
                      {pendingVerificationsCount > 0 && (
                        <span className="bg-red-500 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                          {pendingVerificationsCount}
                        </span>
                      )}
                    </button>

                    <button
                      onClick={() => setAdminTab('users')}
                      className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 ${
                        adminTab === 'users'
                          ? 'bg-oc-navy text-oc-gold dark:bg-oc-gold dark:text-oc-navy shadow-lg font-black'
                          : 'bg-white dark:bg-oc-navy text-gray-500 hover:text-oc-navy dark:hover:text-white border border-oc-gold/10'
                      }`}
                    >
                      <Users size={16} />
                      User Accounts ({Object.keys(users).length})
                    </button>

                    <button
                      onClick={() => setAdminTab('jobs')}
                      className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 ${
                        adminTab === 'jobs'
                          ? 'bg-oc-navy text-oc-gold dark:bg-oc-gold dark:text-oc-navy shadow-lg font-black'
                          : 'bg-white dark:bg-oc-navy text-gray-500 hover:text-oc-navy dark:hover:text-white border border-oc-gold/10'
                      }`}
                    >
                      <Briefcase size={16} />
                      Jobs & Announcements ({jobs.length + announcements.length})
                    </button>

                    <button
                      onClick={() => setAdminTab('community')}
                      className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 ${
                        adminTab === 'community'
                          ? 'bg-oc-navy text-oc-gold dark:bg-oc-gold dark:text-oc-navy shadow-lg font-black'
                          : 'bg-white dark:bg-oc-navy text-gray-500 hover:text-oc-navy dark:hover:text-white border border-oc-gold/10'
                      }`}
                    >
                      <Globe size={16} />
                      Community & Events ({communityPosts.length + events.length})
                    </button>

                    <button
                      onClick={() => setAdminTab('broadcast')}
                      className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 ${
                        adminTab === 'broadcast'
                          ? 'bg-oc-navy text-oc-gold dark:bg-oc-gold dark:text-oc-navy shadow-lg font-black'
                          : 'bg-white dark:bg-oc-navy text-gray-500 hover:text-oc-navy dark:hover:text-white border border-oc-gold/10'
                      }`}
                    >
                      <Bell size={16} />
                      System Broadcast
                    </button>

                    <button
                      onClick={() => setAdminTab('suggestions')}
                      className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition-all flex items-center gap-2 shrink-0 ${
                        adminTab === 'suggestions'
                          ? 'bg-oc-navy text-oc-gold dark:bg-oc-gold dark:text-oc-navy shadow-lg font-black'
                          : 'bg-white dark:bg-oc-navy text-gray-500 hover:text-oc-navy dark:hover:text-white border border-oc-gold/10'
                      }`}
                    >
                      <Lightbulb size={16} />
                      Member Suggestions ({suggestions.length})
                      {suggestions.filter(s => s.status === 'Pending').length > 0 && (
                        <span className="bg-amber-500 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                          {suggestions.filter(s => s.status === 'Pending').length}
                        </span>
                      )}
                    </button>
                  </div>

                  {/* TAB 0: ADMIN ANALYTICS & MAU */}
                  {adminTab === 'analytics' && isMainAdmin && (
                    <AdminAnalytics
                      users={users}
                      communityPosts={communityPosts}
                      jobs={jobs}
                      applications={applications}
                      events={events}
                      announcements={announcements}
                      appointments={appointments}
                      suggestions={suggestions}
                      messages={messages}
                      onlineUsers={onlineUsers}
                      isDarkMode={isDarkMode}
                    />
                  )}

                  {/* TAB 0.5: ADMIN DATABASE & STORAGE REPORTS */}
                  {adminTab === 'storage' && isMainAdmin && (
                    <AdminStorageReport
                      users={users}
                      communityPosts={communityPosts}
                      jobs={jobs}
                      applications={applications}
                      events={events}
                      announcements={announcements}
                      appointments={appointments}
                      suggestions={suggestions}
                      notifications={notifications}
                      messages={messages}
                      isDarkMode={isDarkMode}
                    />
                  )}

                  {/* TAB 1: IDENTITY VERIFICATION QUEUE */}
                  {adminTab === 'verifications' && (
                    <div className="space-y-6">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-oc-navy p-4 rounded-2xl border border-oc-gold/10">
                        <div>
                          <h3 className="text-base font-serif font-bold text-oc-navy dark:text-oc-gold-light">
                            National Document Submissions Review
                          </h3>
                          <p className="text-xs text-gray-500">
                            Inspect uploaded National IDs, Passports, or Business Licenses to approve or decline verification badges.
                          </p>
                        </div>
                      </div>

                      {(Object.values(users) as User[]).filter(u => u.verificationPending || u.verificationDoc || u.isVerified).length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {(Object.values(users) as User[])
                            .filter(u => u.verificationPending || u.verificationDoc || u.isVerified)
                            .map(u => (
                              <div key={u.email} className="bg-white dark:bg-oc-navy rounded-2xl border border-oc-gold/10 p-5 shadow-sm space-y-4 flex flex-col justify-between">
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex items-center gap-3">
                                    <div className="w-12 h-12 rounded-full bg-oc-gold/10 overflow-hidden flex items-center justify-center shrink-0 border border-oc-gold/20">
                                      {u.photo || u.logo ? (
                                        <img src={u.photo || u.logo} alt={u.name} className="w-full h-full object-cover" />
                                      ) : (
                                        <span className="font-serif font-bold text-oc-gold text-lg">
                                          {(u.name || u.bizName || u.email).charAt(0).toUpperCase()}
                                        </span>
                                      )}
                                    </div>
                                    <div>
                                      <div className="flex items-center gap-1.5">
                                        <h4 className="font-serif font-bold text-sm text-oc-navy dark:text-white">
                                          {u.name || u.bizName || u.email}
                                        </h4>
                                        {u.isVerified && <CheckCircle size={14} className="text-blue-500 shrink-0" />}
                                      </div>
                                      <p className="text-xs text-gray-500">{u.email}</p>
                                      <div className="flex items-center gap-2 mt-1">
                                        <Badge className="bg-oc-gold/10 text-oc-gold">{u.role || 'Member'}</Badge>
                                        {u.country && <span className="text-[10px] text-gray-400">{u.country}</span>}
                                      </div>
                                    </div>
                                  </div>

                                  <div>
                                    {u.isVerified ? (
                                      <span className="px-2.5 py-1 bg-green-500/10 text-green-600 dark:text-green-400 border border-green-500/20 text-[10px] font-bold rounded-full flex items-center gap-1">
                                        <CheckCircle size={12} /> Verified Member
                                      </span>
                                    ) : u.verificationPending ? (
                                      <span className="px-2.5 py-1 bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 text-[10px] font-bold rounded-full flex items-center gap-1 animate-pulse">
                                        <Clock size={12} /> Pending Review
                                      </span>
                                    ) : (
                                      <span className="px-2.5 py-1 bg-gray-500/10 text-gray-500 text-[10px] font-bold rounded-full">
                                        Unverified
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="p-3 bg-oc-cream/50 dark:bg-white/5 rounded-xl border border-oc-gold/10 space-y-1.5">
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="text-gray-500 font-medium">Document Type:</span>
                                    <strong className="text-oc-navy dark:text-oc-gold">{u.verificationType || 'National ID / Passport'}</strong>
                                  </div>
                                  {u.verificationReason && (
                                    <div className="text-[11px] text-gray-500 italic border-t border-oc-gold/5 pt-1.5">
                                      "{u.verificationReason}"
                                    </div>
                                  )}
                                </div>

                                <div className="pt-2 border-t border-oc-gold/10 flex items-center justify-between gap-3">
                                  {u.verificationDoc ? (
                                    <button
                                      onClick={() => setAdminDocPreview({ user: u })}
                                      className="px-3 py-1.5 bg-oc-gold/10 hover:bg-oc-gold/20 text-oc-gold rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all"
                                    >
                                      <Eye size={14} /> Inspect Image
                                    </button>
                                  ) : (
                                    <span className="text-[11px] text-gray-400 italic">No image file attached</span>
                                  )}

                                  <div className="flex items-center gap-2">
                                    {!u.isVerified ? (
                                      <>
                                        <button
                                          onClick={() => {
                                            toggleUserVerified(u.email, true, 'Approved by Platform Administrator');
                                          }}
                                          className="px-3 py-1.5 bg-green-600 text-white rounded-xl text-xs font-bold shadow hover:bg-green-700 transition-all flex items-center gap-1"
                                        >
                                          <Check size={14} /> Approve
                                        </button>
                                        <button
                                          onClick={() => {
                                            setDeclineReasonModal({ email: u.email, name: u.name || u.email });
                                            setDeclineReasonInput('');
                                          }}
                                          className="px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 rounded-xl text-xs font-bold transition-all flex items-center gap-1"
                                        >
                                          <X size={14} /> Decline
                                        </button>
                                      </>
                                    ) : (
                                      <button
                                        onClick={() => {
                                          if (confirm(`Revoke verified badge for ${u.name || u.email}?`)) {
                                            toggleUserVerified(u.email, false, 'Verified badge revoked by Administrator');
                                          }
                                        }}
                                        className="px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 rounded-xl text-xs font-bold transition-all"
                                      >
                                        Revoke Badge
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            ))}
                        </div>
                      ) : (
                        <div className="p-12 text-center bg-white dark:bg-oc-navy rounded-2xl border border-oc-gold/10 space-y-3">
                          <ShieldCheck size={48} className="mx-auto text-oc-gold/40" />
                          <h3 className="text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
                            No Verification Submissions
                          </h3>
                          <p className="text-xs text-gray-500 max-w-md mx-auto">
                            Uploaded national identity documents from members will appear here for review.
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 2: USER DIRECTORY & ROLES */}
                  {adminTab === 'users' && (
                    <div className="space-y-6">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-oc-navy p-4 rounded-2xl border border-oc-gold/10">
                        <div className="relative flex-1 max-w-md">
                          <Search size={16} className="absolute left-3.5 top-3.5 text-gray-400" />
                          <input
                            type="text"
                            placeholder="Search users by name, email, or country..."
                            value={adminSearchQuery}
                            onChange={e => setAdminSearchQuery(e.target.value)}
                            className="w-full pl-10 pr-4 py-2.5 bg-oc-cream/60 dark:bg-white/5 rounded-xl text-xs outline-none border border-oc-gold/15 text-oc-navy dark:text-white"
                          />
                        </div>

                        <div className="flex items-center gap-2">
                          <Filter size={14} className="text-oc-gold" />
                          <span className="text-xs font-bold text-gray-500">Role:</span>
                          <select
                            value={adminRoleFilter}
                            onChange={e => setAdminRoleFilter(e.target.value as any)}
                            className="bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/15 rounded-xl px-3 py-2 text-xs outline-none text-oc-navy dark:text-white font-bold"
                          >
                            <option value="all">All Roles</option>
                            <option value="Employee">Employee / Candidate</option>
                            <option value="Employer">Employer</option>
                            <option value="BusinessOwner">Business Owner</option>
                          </select>
                        </div>
                      </div>

                      <div className="bg-white dark:bg-oc-navy rounded-2xl border border-oc-gold/10 overflow-hidden shadow-sm">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-oc-cream/80 dark:bg-white/5 uppercase text-[10px] font-bold text-gray-500 border-b border-oc-gold/10">
                              <tr>
                                <th className="p-4">User Details</th>
                                <th className="p-4">Role & Location</th>
                                <th className="p-4">Badges & Permissions</th>
                                <th className="p-4 text-right">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-oc-gold/5">
                              {(Object.values(users) as User[])
                                .filter(u => {
                                  const matchesSearch = !adminSearchQuery || 
                                    (u.name || '').toLowerCase().includes(adminSearchQuery.toLowerCase()) ||
                                    (u.bizName || '').toLowerCase().includes(adminSearchQuery.toLowerCase()) ||
                                    u.email.toLowerCase().includes(adminSearchQuery.toLowerCase()) ||
                                    (u.country || '').toLowerCase().includes(adminSearchQuery.toLowerCase());
                                  const matchesRole = adminRoleFilter === 'all' || u.role === adminRoleFilter;
                                  return matchesSearch && matchesRole;
                                })
                                .map(u => (
                                  <tr key={u.email} className="hover:bg-oc-gold/5 transition-colors">
                                    <td className="p-4">
                                      <div className="flex items-center gap-3">
                                        <div className="w-9 h-9 rounded-full bg-oc-gold/10 overflow-hidden flex items-center justify-center shrink-0 border border-oc-gold/20">
                                          {u.photo || u.logo ? (
                                            <img src={u.photo || u.logo} alt={u.name} className="w-full h-full object-cover" />
                                          ) : (
                                            <span className="font-bold text-oc-gold text-xs">
                                              {(u.name || u.bizName || u.email).charAt(0).toUpperCase()}
                                            </span>
                                          )}
                                        </div>
                                        <div>
                                          <div className="font-bold text-oc-navy dark:text-white flex items-center gap-1">
                                            {u.name || u.bizName || u.email}
                                            {u.isVerified && <CheckCircle size={13} className="text-blue-500 shrink-0" />}
                                          </div>
                                          <div className="text-[11px] text-gray-400">{u.email}</div>
                                        </div>
                                      </div>
                                    </td>

                                    <td className="p-4">
                                      <Badge className="bg-oc-gold/10 text-oc-gold mb-1 inline-block">{u.role || 'Member'}</Badge>
                                      <div className="text-[11px] text-gray-500">{u.country || 'Location not set'}</div>
                                    </td>

                                    <td className="p-4 space-y-1">
                                      <div className="flex flex-wrap gap-1">
                                        {u.isVerified && (
                                          <span className="px-2 py-0.5 bg-blue-500/10 text-blue-600 dark:text-blue-400 text-[9px] font-bold rounded-md">
                                            Verified
                                          </span>
                                        )}
                                        {u.isAdmin && (
                                          <span className="px-2 py-0.5 bg-purple-500/10 text-purple-600 dark:text-purple-400 text-[9px] font-bold rounded-md">
                                            Admin
                                          </span>
                                        )}
                                        {u.openToWork && (
                                          <span className="px-2 py-0.5 bg-green-500/10 text-green-600 dark:text-green-400 text-[9px] font-bold rounded-md">
                                            Open To Work
                                          </span>
                                        )}
                                      </div>
                                    </td>

                                    <td className="p-4 text-right">
                                      <div className="flex items-center justify-end gap-2">
                                        <button
                                          onClick={() => toggleUserVerified(u.email, !u.isVerified)}
                                          className={`p-2 rounded-xl transition-all ${
                                            u.isVerified 
                                              ? 'bg-blue-500/10 text-blue-500 hover:bg-blue-500/20' 
                                              : 'bg-gray-100 dark:bg-white/5 text-gray-400 hover:text-blue-500'
                                          }`}
                                          title={u.isVerified ? "Revoke Verified Badge" : "Grant Verified Badge"}
                                        >
                                          <ShieldCheck size={16} />
                                        </button>

                                        <button
                                          onClick={() => openProfileView(u)}
                                          className="p-2 bg-oc-gold/10 text-oc-gold hover:bg-oc-gold/20 rounded-xl transition-all"
                                          title="View Full Profile"
                                        >
                                          <Eye size={16} />
                                        </button>

                                        <button
                                          onClick={() => {
                                            if (confirm(`Are you sure you want to delete the account for ${u.email}?`)) {
                                              deleteUser(u.email);
                                            }
                                          }}
                                          className="p-2 bg-red-500/10 text-red-500 hover:bg-red-500/20 rounded-xl transition-all"
                                          title="Delete Account"
                                        >
                                          <Trash2 size={16} />
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 3: JOBS & ANNOUNCEMENTS MODERATION */}
                  {adminTab === 'jobs' && (
                    <div className="space-y-6">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-4">
                          <div className="flex items-center justify-between bg-white dark:bg-oc-navy p-4 rounded-2xl border border-oc-gold/10">
                            <div>
                              <h3 className="font-serif font-bold text-base text-oc-navy dark:text-oc-gold-light">
                                Posted Jobs ({jobs.length})
                              </h3>
                              <p className="text-xs text-gray-500">Manage active job listings</p>
                            </div>
                          </div>

                          <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                            {jobs.length > 0 ? (
                              jobs.map(job => (
                                <div key={job.id} className="bg-white dark:bg-oc-navy p-4 rounded-2xl border border-oc-gold/10 shadow-sm flex items-start justify-between gap-3">
                                  <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                      <Badge className="bg-oc-gold/10 text-oc-gold">{job.type}</Badge>
                                      <span className="text-[10px] text-gray-400">{job.time}</span>
                                    </div>
                                    <h4 className="font-bold text-sm text-oc-navy dark:text-white">{job.title}</h4>
                                    <p className="text-xs text-gray-500">{job.posterName} • {job.location}</p>
                                    {job.salary && <p className="text-[11px] font-bold text-oc-gold">{job.salary}</p>}
                                  </div>

                                  <button
                                    onClick={() => {
                                      if (confirm(`Remove job listing "${job.title}"?`)) {
                                        deleteJob(job.id);
                                      }
                                    }}
                                    className="p-2.5 bg-red-500/10 text-red-500 hover:bg-red-500/20 rounded-xl transition-all shrink-0"
                                    title="Delete Job"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                </div>
                              ))
                            ) : (
                              <div className="p-8 text-center text-gray-500 bg-white dark:bg-oc-navy rounded-2xl border border-oc-gold/10 text-xs">
                                No job listings posted yet.
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="space-y-4">
                          <div className="flex items-center justify-between bg-white dark:bg-oc-navy p-4 rounded-2xl border border-oc-gold/10">
                            <div>
                              <h3 className="font-serif font-bold text-base text-oc-navy dark:text-oc-gold-light">
                                Announcements ({announcements.length})
                              </h3>
                              <p className="text-xs text-gray-500">Public hiring & candidate notices</p>
                            </div>
                          </div>

                          <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                            {announcements.length > 0 ? (
                              announcements.map(ann => (
                                <div key={ann.id} className="bg-white dark:bg-oc-navy p-4 rounded-2xl border border-oc-gold/10 shadow-sm flex items-start justify-between gap-3">
                                  <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                      <Badge className="bg-oc-gold/10 text-oc-gold">{ann.type}</Badge>
                                      <span className="text-[10px] text-gray-400">{ann.time}</span>
                                    </div>
                                    <h4 className="font-bold text-sm text-oc-navy dark:text-white">{ann.title}</h4>
                                    <p className="text-xs text-gray-500">{ann.posterName} ({ann.posterEmail})</p>
                                    <p className="text-xs text-gray-600 dark:text-gray-300 line-clamp-2">{ann.desc}</p>
                                    {Array.isArray(ann.media) && ann.media.length > 0 && (
                                      <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                                        {ann.media.slice(0, 4).map((m, idx) => (
                                          <button
                                            key={m.id || idx}
                                            type="button"
                                            onClick={() => setAnnLightbox({ ad: ann, index: idx })}
                                            className="w-12 h-10 rounded-lg overflow-hidden border border-oc-gold/20 bg-oc-navy/10 relative cursor-pointer"
                                            title="Preview media"
                                          >
                                            {m.type === 'image' ? (
                                              <img src={m.url} alt="" className="w-full h-full object-cover" />
                                            ) : (
                                              <div className="w-full h-full bg-oc-navy flex items-center justify-center text-oc-gold">
                                                <Film size={14} />
                                              </div>
                                            )}
                                          </button>
                                        ))}
                                        {ann.media.length > 4 && (
                                          <span className="text-[10px] text-gray-400 font-semibold">+{ann.media.length - 4}</span>
                                        )}
                                      </div>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => setSelectedServiceAd(ann)}
                                      className="px-2.5 py-2 bg-oc-cream dark:bg-white/10 text-oc-navy dark:text-oc-gold-light hover:bg-oc-gold/15 rounded-xl text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap"
                                      title="View full details"
                                    >
                                      Details
                                    </button>
                                    <button
                                      onClick={() => {
                                        if (confirm(`Delete announcement "${ann.title}"?`)) {
                                          deleteAnnouncement(ann.id);
                                        }
                                      }}
                                      className="p-2.5 bg-red-500/10 text-red-500 hover:bg-red-500/20 rounded-xl transition-all shrink-0 cursor-pointer"
                                      title="Delete Announcement"
                                    >
                                      <Trash2 size={16} />
                                    </button>
                                  </div>
                                </div>
                              ))
                            ) : (
                              <div className="p-8 text-center text-gray-500 bg-white dark:bg-oc-navy rounded-2xl border border-oc-gold/10 text-xs">
                                No announcements posted yet.
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 4: COMMUNITY & EVENTS MODERATION */}
                  {adminTab === 'community' && (
                    <div className="space-y-6">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-4">
                          <div className="bg-white dark:bg-oc-navy p-4 rounded-2xl border border-oc-gold/10">
                            <h3 className="font-serif font-bold text-base text-oc-navy dark:text-oc-gold-light">
                              Community Feed Posts ({communityPosts.length})
                            </h3>
                            <p className="text-xs text-gray-500">Moderate member feed activity</p>
                          </div>

                          <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                            {communityPosts.length > 0 ? (
                              communityPosts.map(post => {
                                const postMedia = getPostMedia(post);
                                const imagesCount = postMedia.filter(m => m.type === 'image').length;
                                const videosCount = postMedia.filter(m => m.type === 'video').length;
                                return (
                                  <div key={post.id} className="bg-white dark:bg-oc-navy p-4 rounded-2xl border border-oc-gold/10 shadow-sm space-y-2">
                                    <div className="flex items-center justify-between gap-2">
                                      <button
                                        type="button"
                                        onClick={() => openProfileView(post.authorEmail)}
                                        className="font-bold text-xs text-oc-navy dark:text-white hover:text-oc-gold transition-colors text-left truncate"
                                      >
                                        {post.authorName}
                                      </button>
                                      <button
                                        onClick={() => {
                                          if (confirm("Delete this community post?")) {
                                            deleteCommunityPost(post.id);
                                          }
                                        }}
                                        className="p-1.5 text-red-500 hover:bg-red-500/10 rounded-lg transition-all shrink-0"
                                        title="Delete Post"
                                      >
                                        <Trash2 size={14} />
                                      </button>
                                    </div>
                                    {post.content && (
                                      <p className="text-xs text-gray-600 dark:text-gray-300 line-clamp-3 whitespace-pre-wrap">{post.content}</p>
                                    )}
                                    {postMedia.length > 0 && (
                                      <div className="space-y-1.5 mt-2">
                                        <div className="grid grid-cols-3 gap-1.5">
                                          {postMedia.slice(0, 3).map((item, idx) => (
                                            <div key={item.id || idx} className="relative h-20 rounded-lg overflow-hidden bg-oc-cream dark:bg-white/5 border border-oc-gold/10">
                                              {item.type === 'image' ? (
                                                <img src={item.url} alt={item.name || 'Attachment'} className="w-full h-full object-cover" />
                                              ) : isDirectVideoUrl(item.url) ? (
                                                <video src={item.url} className="w-full h-full object-cover" muted playsInline preload="metadata" />
                                              ) : (
                                                <div className="w-full h-full flex flex-col items-center justify-center text-oc-gold px-1 text-center">
                                                  <Film size={16} />
                                                  <span className="text-[9px] font-bold mt-1 truncate max-w-full">Video Link</span>
                                                </div>
                                              )}
                                              {item.type === 'video' && isDirectVideoUrl(item.url) && (
                                                <div className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-white text-[9px] font-bold flex items-center gap-1">
                                                  <Film size={10} /> Video
                                                </div>
                                              )}
                                              {idx === 2 && postMedia.length > 3 && (
                                                <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-white font-bold text-xs">
                                                  +{postMedia.length - 3}
                                                </div>
                                              )}
                                            </div>
                                          ))}
                                        </div>
                                        <div className="text-[10px] text-gray-500">
                                          {[
                                            imagesCount > 0 ? `${imagesCount} photo${imagesCount > 1 ? 's' : ''}` : '',
                                            videosCount > 0 ? `${videosCount} video${videosCount > 1 ? 's' : ''}` : ''
                                          ].filter(Boolean).join(' · ')}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })
                            ) : (
                              <div className="p-8 text-center text-gray-500 bg-white dark:bg-oc-navy rounded-2xl border border-oc-gold/10 text-xs">
                                No community posts found.
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="space-y-4">
                          <div className="bg-white dark:bg-oc-navy p-4 rounded-2xl border border-oc-gold/10">
                            <h3 className="font-serif font-bold text-base text-oc-navy dark:text-oc-gold-light">
                              Professional Events & Webinars ({events.length})
                            </h3>
                            <p className="text-xs text-gray-500">Manage hosted workshops & meetups</p>
                          </div>

                          <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                            {events.length > 0 ? (
                              events.map(e => (
                                <div key={e.id} className="bg-white dark:bg-oc-navy p-4 rounded-2xl border border-oc-gold/10 shadow-sm flex items-start justify-between gap-3">
                                  <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                      <Badge className="bg-oc-gold/10 text-oc-gold">{e.type}</Badge>
                                      <span className="text-[10px] text-gray-400">{e.date}</span>
                                    </div>
                                    <h4 className="font-bold text-sm text-oc-navy dark:text-white">{e.title}</h4>
                                    <p className="text-xs text-gray-500">Host: {e.hostName} • {e.attendees.length} Attendees</p>
                                  </div>

                                  <button
                                    onClick={() => {
                                      if (confirm(`Delete event "${e.title}"?`)) {
                                        deleteEvent(e.id);
                                      }
                                    }}
                                    className="p-2.5 bg-red-500/10 text-red-500 hover:bg-red-500/20 rounded-xl transition-all shrink-0"
                                    title="Delete Event"
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                </div>
                              ))
                            ) : (
                              <div className="p-8 text-center text-gray-500 bg-white dark:bg-oc-navy rounded-2xl border border-oc-gold/10 text-xs">
                                No events created yet.
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 5: BROADCAST SYSTEM */}
                  {adminTab === 'broadcast' && (
                    <div className="bg-white dark:bg-oc-navy rounded-3xl p-8 border border-oc-gold/10 shadow-lg space-y-6 max-w-2xl mx-auto">
                      <div className="space-y-2">
                        <div className="w-12 h-12 rounded-2xl bg-oc-gold/10 flex items-center justify-center text-oc-gold">
                          <Bell size={24} />
                        </div>
                        <h3 className="text-xl font-serif font-bold text-oc-navy dark:text-oc-gold-light">
                          Dispatch Platform Broadcast
                        </h3>
                        <p className="text-xs text-gray-500">
                          Send an instant notification message to all {Object.keys(users).length} registered member accounts.
                        </p>
                      </div>

                      {broadcastFeedback && (
                        <div className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 border ${
                          broadcastFeedback.type === 'success'
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                            : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
                        }`}>
                          {broadcastFeedback.type === 'success' ? <CheckCircle size={15} className="shrink-0" /> : <AlertCircle size={15} className="shrink-0" />}
                          <span>{broadcastFeedback.text}</span>
                        </div>
                      )}

                      <form
                        onSubmit={e => {
                          e.preventDefault();
                          if (!broadcastTitle.trim() || !broadcastMessage.trim()) {
                            setBroadcastFeedback({ type: 'error', text: 'Please enter both a title and message.' });
                            return;
                          }
                          broadcastNotification(broadcastTitle.trim(), broadcastMessage.trim());
                          setBroadcastFeedback({ type: 'success', text: `Broadcast dispatched to ${Object.keys(users).length} users!` });
                          setBroadcastTitle('');
                          setBroadcastMessage('');
                        }}
                        className="space-y-4"
                      >
                        <div className="space-y-1.5">
                          <label className="text-[10px] uppercase font-bold tracking-widest text-oc-gold">Notification Title</label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. Platform Update: Verified Member Badge Standards"
                            value={broadcastTitle}
                            onChange={e => setBroadcastTitle(e.target.value)}
                            className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/15 rounded-xl p-3.5 text-xs outline-none text-oc-navy dark:text-white"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-[10px] uppercase font-bold tracking-widest text-oc-gold">Message Content</label>
                          <textarea
                            required
                            placeholder="Write the announcement or update to dispatch..."
                            value={broadcastMessage}
                            onChange={e => setBroadcastMessage(e.target.value)}
                            className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/15 rounded-xl p-3.5 text-xs outline-none h-28 text-oc-navy dark:text-white"
                          />
                        </div>

                        <button
                          type="submit"
                          className="w-full bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy font-bold py-4 rounded-xl shadow-xl hover:scale-[1.01] transition-all text-xs flex items-center justify-center gap-2"
                        >
                          <Send size={16} /> Send Broadcast to All Members
                        </button>
                      </form>
                    </div>
                  )}

                  {/* TAB 6: MEMBER SUGGESTIONS & FEEDBACK */}
                  {adminTab === 'suggestions' && (
                    <div className="space-y-6">
                      <SuggestionArea 
                        currentUser={currentUser}
                        users={users}
                        suggestions={suggestions}
                        onSubmitSuggestion={submitSuggestion}
                        onUpdateSuggestionStatus={updateSuggestionStatus}
                        onDeleteSuggestion={deleteSuggestion}
                        onOpenChat={(adminEmail) => {
                          setActivePage('messages');
                          setActiveConversation(adminEmail);
                          markThreadAsRead(adminEmail);
                        }}
                        isAdmin={isMainAdmin}
                      />
                    </div>
                  )}
                </div>
                )
              )}

              {/* Suggestions Page (Accessible by all members and admins) */}
              {activePage === 'suggestions' && (!currentUser ? renderGuestGate('Suggestion Box', 'Sign in to submit feedback and suggestions directly to the Online Corporate team.') : (
                <div className="max-w-6xl mx-auto space-y-6">
                  <SuggestionArea 
                    currentUser={currentUser}
                    users={users}
                    suggestions={suggestions}
                    onSubmitSuggestion={submitSuggestion}
                    onUpdateSuggestionStatus={updateSuggestionStatus}
                    onDeleteSuggestion={deleteSuggestion}
                    onOpenChat={(adminEmail) => {
                      setActivePage('messages');
                      setActiveConversation(adminEmail);
                      markThreadAsRead(adminEmail);
                    }}
                    isAdmin={isMainAdmin}
                  />
                </div>
              ))}

              {activePage === 'card' && !currentUser && renderGuestGate('Your Identity Card', 'Sign in or create a free account to build and share your verified professional card.')}
              {activePage === 'card' && currentUser && (
                <div className="max-w-2xl mx-auto space-y-6">
                  <div className="flex items-center justify-between mb-4">
                    <h2 className="text-xl font-serif font-bold text-oc-navy dark:text-oc-gold-light italic">Identity Card</h2>
                    <div className="flex items-center gap-2">
                      {!isEditingProfile ? (
                        <button 
                          type="button"
                          onClick={startEditing}
                          className="flex items-center gap-2 px-4 py-2 bg-oc-gold/10 text-oc-gold rounded-xl text-xs font-bold hover:bg-oc-gold/20 transition-all border border-oc-gold/20 cursor-pointer"
                        >
                          <Settings size={14} />
                          Edit Profile
                        </button>
                      ) : (
                        <div className="flex gap-2">
                          <button 
                            type="button"
                            disabled={isSavingProfile}
                            onClick={() => { setIsEditingProfile(false); setProfileSaveFeedback(null); }}
                            className="px-4 py-2 text-gray-500 text-xs font-bold hover:text-oc-navy dark:hover:text-white transition-all cursor-pointer disabled:opacity-50"
                          >
                            Cancel
                          </button>
                          <button 
                            type="button"
                            disabled={isSavingProfile}
                            onClick={handleSaveProfile}
                            className="px-6 py-2 bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy rounded-xl text-xs font-bold shadow-lg hover:scale-105 active:scale-95 transition-all cursor-pointer flex items-center gap-2 disabled:opacity-60"
                          >
                            {isSavingProfile && <Loader2 size={14} className="animate-spin" />}
                            <span>{isSavingProfile ? 'Saving...' : 'Save Changes'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {profileSaveFeedback && (
                    <div className={`p-3.5 rounded-xl border text-xs flex items-center gap-2.5 ${
                      profileSaveFeedback.type === 'success'
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                        : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
                    }`}>
                      {profileSaveFeedback.type === 'success' ? <CheckCircle size={16} className="shrink-0" /> : <AlertCircle size={16} className="shrink-0" />}
                      <span className="font-medium">{profileSaveFeedback.message}</span>
                    </div>
                  )}

                  <div className="bg-white dark:bg-oc-navy border border-oc-gold/10 rounded-2xl overflow-hidden shadow-xl">
                    <div className="h-36 sm:h-40 relative">
                      <ProfileBanner
                        banner={isEditingProfile ? editForm.banner : currentUser.banner}
                        role={currentUser.role}
                      >
                        <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
                          {isEditingProfile ? (
                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/55 hover:bg-black/75 text-white text-[11px] font-bold backdrop-blur-sm border border-white/20 cursor-pointer transition-all">
                              <Camera size={13} />
                              <span>Upload Cover</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  if (file) handleBannerUpload(file);
                                }}
                              />
                            </label>
                          ) : (
                            <button
                              type="button"
                              onClick={startEditing}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/45 hover:bg-black/65 text-white/95 text-[11px] font-bold backdrop-blur-sm border border-white/15 cursor-pointer transition-all"
                            >
                              <Camera size={13} />
                              <span>Edit Banner</span>
                            </button>
                          )}
                        </div>
                      </ProfileBanner>
                      <div className="absolute -bottom-12 left-8 z-10 p-1 bg-white dark:bg-oc-navy rounded-2xl border border-oc-gold/25 group overflow-hidden shadow-lg">
                        <img 
                          src={isEditingProfile ? (editForm.photo || editForm.logo || 'https://via.placeholder.com/100') : (currentUser.photo || currentUser.logo || 'https://via.placeholder.com/100')} 
                          className="w-24 h-24 rounded-xl object-cover shadow-lg transition-all group-hover:opacity-75" 
                          alt="Profile" 
                        />
                        {isEditingProfile && (
                          <label className="absolute inset-0 flex flex-col items-center justify-center bg-black/50 text-white opacity-85 hover:opacity-100 cursor-pointer transition-all rounded-2xl">
                            <Camera size={20} className="mb-1" />
                            <span className="text-[10px] font-bold">Change</span>
                            <input 
                              type="file" 
                              accept="image/*" 
                              className="hidden" 
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleProfilePhotoUpload(file);
                              }}
                            />
                          </label>
                        )}
                      </div>
                    </div>
                    <div className="pt-16 p-8">
                      {isEditingProfile && (
                        <div className="mb-5 p-3.5 rounded-2xl bg-oc-cream/50 dark:bg-white/5 border border-oc-gold/15 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-oc-gold">
                              Identity Card Banner
                            </span>
                            <div className="flex items-center gap-2">
                              <label className="text-[11px] font-bold text-oc-navy dark:text-oc-gold hover:underline cursor-pointer">
                                Upload Image
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    if (file) handleBannerUpload(file);
                                  }}
                                />
                              </label>
                              {editForm.banner && editForm.banner !== BANNER_PRESETS[0].id && (
                                <button
                                  type="button"
                                  onClick={() => setEditForm(prev => ({ ...prev, banner: BANNER_PRESETS[0].id }))}
                                  className="text-[11px] font-bold text-red-500 hover:underline cursor-pointer"
                                >
                                  Reset
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                            {BANNER_PRESETS.map(preset => {
                              const isSelected = (editForm.banner || BANNER_PRESETS[0].id) === preset.id;
                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  onClick={() => setEditForm(prev => ({ ...prev, banner: preset.id }))}
                                  title={preset.label}
                                  className={`h-9 rounded-xl ${preset.className} relative overflow-hidden border-2 transition-all cursor-pointer ${
                                    isSelected ? 'border-oc-gold scale-105 shadow-md' : 'border-transparent opacity-80 hover:opacity-100'
                                  }`}
                                >
                                  {isSelected && (
                                    <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-white">
                                      <Check size={14} />
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div className="flex-1">
                          {isEditingProfile ? (
                            <div className="space-y-4">
                              <div className="flex flex-wrap items-center gap-3">
                                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-oc-gold/10 hover:bg-oc-gold/20 text-oc-navy dark:text-oc-gold border border-oc-gold/20 rounded-xl text-xs font-bold cursor-pointer transition-all">
                                  <Camera size={14} />
                                  <span>Upload New Photo</span>
                                  <input 
                                    type="file" 
                                    accept="image/*" 
                                    className="hidden" 
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) handleProfilePhotoUpload(file);
                                    }}
                                  />
                                </label>
                                {currentUser.role === 'Employee' && (
                                  <label className="inline-flex items-center gap-2 px-3 py-1.5 bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl text-xs font-semibold cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={editForm.openToWork ?? true}
                                      onChange={e => setEditForm(prev => ({ ...prev, openToWork: e.target.checked }))}
                                      className="accent-oc-gold rounded"
                                    />
                                    <span>Open to Work</span>
                                  </label>
                                )}
                              </div>
                              <div>
                                <label className="text-[10px] text-oc-gold uppercase font-bold tracking-wider mb-1 block">
                                  {currentUser.role === 'BusinessOwner' ? 'Business Name' : 'Full Name'}
                                </label>
                                <input 
                                  type="text"
                                  className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl px-4 py-2 text-oc-navy dark:text-white font-bold outline-none focus:ring-1 focus:ring-oc-gold"
                                  value={currentUser.role === 'BusinessOwner' ? (editForm.bizName ?? '') : (editForm.name ?? '')}
                                  onChange={e => {
                                    const val = e.target.value;
                                    if (currentUser.role === 'BusinessOwner') {
                                      setEditForm(prev => ({ ...prev, bizName: val, name: val }));
                                    } else {
                                      setEditForm(prev => ({ ...prev, name: val, bizName: '' }));
                                    }
                                  }}
                                />
                              </div>
                            </div>
                          ) : (
                            <>
                              <h3 className="text-2xl font-serif font-bold text-oc-navy dark:text-white">
                                {currentUser.bizName || currentUser.name}
                              </h3>
                              <div className="flex flex-wrap gap-2 mt-2">
                                <Badge className="bg-oc-gold/10 text-oc-gold">{currentUser.role}</Badge>
                                {currentUser.openToWork && <Badge className="bg-green-100 text-green-600">Open to Work</Badge>}
                                <div className="flex items-center gap-1 text-oc-gold font-bold text-xs ml-2">
                                  <Star size={12} fill="currentColor" />
                                  <span>{calcRating(currentUser.ratings)}</span>
                                  <span className="text-[10px] text-gray-400 font-normal">({currentUser.ratings?.length || 0})</span>
                                </div>
                                {currentUser.isVerified ? (
                                  <VerifiedBadge variant="pill" size="sm" />
                                ) : currentUser.verificationPending ? (
                                  <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                                    <Clock size={11} /> Verification Pending
                                  </div>
                                ) : (
                                  <button 
                                    onClick={() => setShowProfileVerificationForm(true)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-oc-gold/10 hover:bg-oc-gold/20 text-oc-gold border border-oc-gold/20 transition-all shadow-sm cursor-pointer"
                                  >
                                    <ShieldCheck size={11} />
                                    <span>Verify ID with AI</span>
                                  </button>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                        {!isEditingProfile && (
                          <div className="bg-oc-cream dark:bg-white/5 py-2 px-4 rounded-xl text-center border border-oc-gold/10">
                            <div className="text-xl font-bold">{currentUser.views || 0}</div>
                            <div className="text-[10px] text-gray-500 uppercase font-medium">Profile Views</div>
                          </div>
                        )}
                      </div>

                      {/* AI Verification Status Card */}
                      {!isEditingProfile && (
                        currentUser.isVerified ? (
                          <div className="mt-6">
                            <VerifiedBadge 
                              variant="card" 
                              documentType={currentUser.verificationType} 
                              verifiedAt={currentUser.verifiedAt}
                              confidenceScore={currentUser.verificationConfidence}
                            />
                          </div>
                        ) : (
                          <div className="mt-6 p-4 rounded-2xl bg-gradient-to-r from-oc-navy/5 to-oc-gold/10 dark:from-white/5 dark:to-oc-gold/5 border border-oc-gold/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                            <div className="flex items-start gap-3">
                              <div className="w-10 h-10 rounded-xl bg-oc-gold/15 text-oc-gold flex items-center justify-center shrink-0 mt-0.5">
                                <Sparkles size={20} />
                              </div>
                              <div>
                                <div className="font-serif font-bold text-sm text-oc-navy dark:text-white flex items-center gap-2">
                                  <span>Get Your Verified Member Badge</span>
                                  <span className="text-[10px] font-sans font-bold px-2 py-0.5 rounded-full bg-oc-gold text-oc-navy uppercase tracking-wider">AI Powered</span>
                                </div>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 max-w-xl">
                                  Upload your National ID, Passport, or Business Registration. Gemini AI processes your document and issues your official verified badge.
                                </p>
                              </div>
                            </div>
                            <button
                              onClick={() => setShowProfileVerificationForm(true)}
                              className="shrink-0 px-4 py-2.5 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy font-bold text-xs shadow-md hover:opacity-90 transition-all flex items-center gap-1.5 cursor-pointer"
                            >
                              <ShieldCheck size={14} />
                              <span>Verify with AI</span>
                            </button>
                          </div>
                        )
                      )}

                      <div className="mt-8 space-y-6">
                        <div className="grid sm:grid-cols-2 gap-4 text-sm">
                          <div>
                            <label className="text-[10px] text-oc-gold uppercase font-bold tracking-wider">Occupation</label>
                            {isEditingProfile ? (
                              <input 
                                type="text"
                                className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl px-4 py-2 text-sm outline-none focus:ring-1 focus:ring-oc-gold mt-1"
                                value={editForm.occupation ?? ''}
                                onChange={e => setEditForm(prev => ({...prev, occupation: e.target.value}))}
                                placeholder="e.g. Software Engineer, Director"
                              />
                            ) : (
                              <p className="font-medium">{currentUser.occupation || 'Not specified'}</p>
                            )}
                          </div>
                          <div>
                            <label className="text-[10px] text-oc-gold uppercase font-bold tracking-wider">Location</label>
                            {isEditingProfile ? (
                              <input 
                                type="text"
                                className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl px-4 py-2 text-sm outline-none focus:ring-1 focus:ring-oc-gold mt-1"
                                value={editForm.location ?? ''}
                                onChange={e => setEditForm(prev => ({...prev, location: e.target.value}))}
                                placeholder="e.g. Kampala, Uganda"
                              />
                            ) : (
                              <p className="font-medium">{currentUser.location || 'Not specified'}</p>
                            )}
                          </div>
                          <div>
                            <label className="text-[10px] text-oc-gold uppercase font-bold tracking-wider">Speciality</label>
                            {isEditingProfile ? (
                              <input 
                                type="text"
                                className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl px-4 py-2 text-sm outline-none focus:ring-1 focus:ring-oc-gold mt-1"
                                value={editForm.speciality ?? ''}
                                onChange={e => setEditForm(prev => ({...prev, speciality: e.target.value}))}
                                placeholder="e.g. Corporate Strategy, FinTech"
                              />
                            ) : (
                              <p className="font-medium">{currentUser.speciality || 'Not specified'}</p>
                            )}
                          </div>
                          <div>
                            <label className="text-[10px] text-oc-gold uppercase font-bold tracking-wider">Contact / Phone</label>
                            {isEditingProfile ? (
                              <input 
                                type="text"
                                className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl px-4 py-2 text-sm outline-none focus:ring-1 focus:ring-oc-gold mt-1"
                                value={editForm.contact ?? ''}
                                onChange={e => setEditForm(prev => ({...prev, contact: e.target.value}))}
                                placeholder="+256 700 000000"
                              />
                            ) : (
                              <p className="font-medium">{currentUser.contact || 'Not specified'}</p>
                            )}
                          </div>
                          <div className="sm:col-span-2">
                            <label className="text-[10px] text-oc-gold uppercase font-bold tracking-wider">Skills (comma-separated)</label>
                            {isEditingProfile ? (
                              <input 
                                type="text"
                                className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl px-4 py-2 text-sm outline-none focus:ring-1 focus:ring-oc-gold mt-1"
                                value={editForm.skills ?? ''}
                                onChange={e => setEditForm(prev => ({...prev, skills: e.target.value}))}
                                placeholder="e.g. Leadership, Accounting, Marketing, Software"
                              />
                            ) : (
                              <p className="font-medium">{currentUser.skills || 'Not specified'}</p>
                            )}
                          </div>
                          {currentUser.role === 'Employer' && (
                            <div className="sm:col-span-2">
                              <label className="text-[10px] text-oc-gold uppercase font-bold tracking-wider">Company / Organization</label>
                              {isEditingProfile ? (
                                <input 
                                  type="text"
                                  className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl px-4 py-2 text-sm outline-none focus:ring-1 focus:ring-oc-gold mt-1"
                                  value={editForm.business ?? ''}
                                  onChange={e => setEditForm(prev => ({...prev, business: e.target.value}))}
                                  placeholder="Your company or organization name"
                                />
                              ) : (
                                <p className="font-medium">{currentUser.business || 'Not specified'}</p>
                              )}
                            </div>
                          )}
                          {(currentUser.role === 'BusinessOwner' || currentUser.role === 'Employer') && (
                            <>
                              <div>
                                <label className="text-[10px] text-oc-gold uppercase font-bold tracking-wider">Industry</label>
                                {isEditingProfile ? (
                                  <input 
                                    type="text"
                                    className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl px-4 py-2 text-sm outline-none focus:ring-1 focus:ring-oc-gold mt-1"
                                    value={editForm.industry ?? ''}
                                    onChange={e => setEditForm(prev => ({...prev, industry: e.target.value}))}
                                    placeholder="e.g. Technology, Retail"
                                  />
                                ) : (
                                  <p className="font-medium">{currentUser.industry || 'Not specified'}</p>
                                )}
                              </div>
                              <div>
                                <label className="text-[10px] text-oc-gold uppercase font-bold tracking-wider">Website</label>
                                {isEditingProfile ? (
                                  <div>
                                    <input 
                                      type="text"
                                      inputMode="url"
                                      autoComplete="url"
                                      autoCapitalize="none"
                                      spellCheck={false}
                                      className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl px-4 py-2 text-sm outline-none focus:ring-1 focus:ring-oc-gold mt-1"
                                      value={editForm.website ?? ''}
                                      onChange={e => setEditForm(prev => ({...prev, website: e.target.value}))}
                                      placeholder="mybusiness.com or https://example.com"
                                    />
                                  </div>
                                ) : (() => {
                                  const safeUrl = getSafeExternalUrl(currentUser.website);
                                  return safeUrl ? (
                                    <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-oc-gold hover:underline break-all inline-flex items-center gap-1">
                                      <span>{currentUser.website}</span>
                                      <ExternalLink size={12} className="shrink-0" />
                                    </a>
                                  ) : (
                                    <p className="font-medium">{currentUser.website || 'Not specified'}</p>
                                  );
                                })()}
                              </div>
                            </>
                          )}
                        </div>
                        
                        <div className="pt-6 border-t border-oc-gold/5">
                          <label className="text-[10px] text-oc-gold uppercase font-bold tracking-wider">About</label>
                          {isEditingProfile ? (
                            <textarea 
                              className="w-full h-32 bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl px-4 py-3 text-sm outline-none focus:ring-1 focus:ring-oc-gold mt-1 resize-none"
                              value={editForm.description ?? ''}
                              onChange={e => setEditForm(prev => ({...prev, description: e.target.value}))}
                              placeholder="Tell us about yourself or your business..."
                            />
                          ) : (
                            <p className="mt-1 text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                              {currentUser.description || 'No description provided yet.'}
                            </p>
                          )}
                        </div>

                        <div className="pt-6 border-t border-oc-gold/5">
                          <div className="flex items-center justify-between mb-2">
                            <label className="text-[10px] text-oc-gold uppercase font-bold tracking-wider">Professional Resume / CV</label>
                            {!isEditingProfile && currentUser.resumeContent && (
                              <Badge className="bg-oc-navy/5 text-oc-navy dark:bg-white/5 dark:text-white-400 text-[8px]">Formal Document</Badge>
                            )}
                          </div>
                          {isEditingProfile ? (
                            <textarea 
                              className="w-full h-48 bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl px-4 py-3 text-sm outline-none focus:ring-1 focus:ring-oc-gold mt-1 font-mono"
                              value={editForm.resumeContent ?? ''}
                              onChange={e => setEditForm(prev => ({...prev, resumeContent: e.target.value}))}
                              placeholder="List your work experience, education, and skills in detail..."
                            />
                          ) : (
                            <div className="mt-1 p-4 bg-oc-cream/30 dark:bg-white/5 rounded-xl border border-oc-gold/5">
                              {currentUser.resumeContent ? (
                                <p className="text-xs text-gray-600 dark:text-gray-300 whitespace-pre-wrap leading-relaxed italic">
                                  {currentUser.resumeContent}
                                </p>
                              ) : (
                                <p className="text-xs text-gray-400 italic">No resume content added yet. Add it by clicking Edit Profile.</p>
                              )}
                            </div>
                          )}
                        </div>

                        {isEditingProfile && (
                          <div className="flex justify-end gap-3 pt-4 border-t border-oc-gold/10">
                            <button 
                              type="button"
                              disabled={isSavingProfile}
                              onClick={() => { setIsEditingProfile(false); setProfileSaveFeedback(null); }}
                              className="px-4 py-2.5 text-gray-500 text-xs font-bold hover:text-oc-navy dark:hover:text-white transition-all cursor-pointer disabled:opacity-50"
                            >
                              Cancel
                            </button>
                            <button 
                              type="button"
                              disabled={isSavingProfile}
                              onClick={handleSaveProfile}
                              className="px-6 py-2.5 bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy rounded-xl text-xs font-bold shadow-lg hover:scale-105 active:scale-95 transition-all cursor-pointer flex items-center gap-2 disabled:opacity-60"
                            >
                              {isSavingProfile && <Loader2 size={14} className="animate-spin" />}
                              <span>{isSavingProfile ? 'Saving...' : 'Save Changes'}</span>
                            </button>
                          </div>
                        )}
                        
                        <PortfolioManager
                          currentUser={currentUser}
                          onUpdatePortfolio={(portfolio) => updateCurrentUser({ portfolio })}
                          compressImageFile={compressImageFile}
                        />

                        {/* Services Offered & Service Ads Section */}
                        <div className="pt-6 border-t border-oc-gold/5">
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                            <div>
                              <label className="text-[10px] text-oc-gold uppercase font-bold tracking-wider flex items-center gap-1.5">
                                <Wrench size={12} />
                                {currentUser.role === 'BusinessOwner' ? 'Business Services Offered' : 'Services Offered'}
                              </label>
                              <p className="text-[11px] text-gray-500 mt-0.5">
                                List services on your card or promote one as a public Service Ad.
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setAnnType('service');
                                  setAnnTitle('');
                                  setAnnCategoryOrPrice('');
                                  setAnnContact(currentUser.contact || currentUser.email || '');
                                  setAnnDesc('');
                                  setAnnMedia([]);
                                  setAnnVideoLinkDraft('');
                                  setShowAnnVideoLink(false);
                                  setAnnPrice('');
                                  setAnnLocation(currentUser.location || '');
                                  setAnnDeliveryMode('');
                                  setAnnTurnaround('');
                                  setAnnAvailability('');
                                  setAnnHighlights('');
                                  setAnnWebsite(currentUser.website || '');
                                  setAnnError('');
                                  setShowAnnModal(true);
                                }}
                                className="bg-oc-navy dark:bg-white/10 text-oc-gold px-3 py-1.5 rounded-lg text-[10px] font-black uppercase flex items-center gap-1 hover:bg-oc-gold hover:text-oc-navy transition-all cursor-pointer"
                              >
                                <Megaphone size={11} />
                                Post Service Ad
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingServiceId(null);
                                  setNewServiceItem({
                                    title: '',
                                    category: 'Consulting',
                                    price: '',
                                    deliveryMode: 'Hybrid',
                                    description: '',
                                    image: '',
                                    active: true
                                  });
                                  setServiceFeedback(null);
                                  setIsAddingService(true);
                                }}
                                className="bg-oc-gold text-oc-navy px-3 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all hover:scale-105 cursor-pointer"
                              >
                                + Add Service
                              </button>
                            </div>
                          </div>

                          {serviceFeedback && (
                            <div className={`mb-4 p-3 rounded-xl border text-xs flex items-center gap-2 ${
                              serviceFeedback.type === 'success'
                                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                                : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
                            }`}>
                              {serviceFeedback.type === 'success' ? <CheckCircle size={14} className="shrink-0" /> : <AlertCircle size={14} className="shrink-0" />}
                              <span>{serviceFeedback.message}</span>
                            </div>
                          )}

                          {isAddingService && (
                            <div className="bg-oc-gold/5 p-4 rounded-xl border border-oc-gold/20 mb-4 space-y-3">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold text-oc-navy dark:text-oc-gold uppercase tracking-wider">
                                  {editingServiceId ? 'Edit Service' : 'New Service Offering'}
                                </span>
                              </div>
                              <input
                                className="w-full bg-white dark:bg-white/5 border border-oc-gold/10 rounded-lg px-3 py-2 text-xs outline-none focus:ring-1 focus:ring-oc-gold"
                                placeholder="Service Title (e.g. Corporate Tax Advisory, Web Development)"
                                value={newServiceItem.title || ''}
                                onChange={e => setNewServiceItem({ ...newServiceItem, title: e.target.value })}
                              />
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <select
                                  className="bg-white dark:bg-oc-navy border border-oc-gold/10 rounded-lg px-3 py-2 text-xs outline-none focus:ring-1 focus:ring-oc-gold"
                                  value={newServiceItem.category || 'Consulting'}
                                  onChange={e => setNewServiceItem({ ...newServiceItem, category: e.target.value })}
                                >
                                  {[
                                    'Consulting',
                                    'Tech & Software',
                                    'Design & Branding',
                                    'Finance & Legal',
                                    'Marketing & Sales',
                                    'Operations & Logistics',
                                    'Training & HR',
                                    'Other'
                                  ].map(cat => (
                                    <option key={cat} value={cat}>{cat}</option>
                                  ))}
                                </select>
                                <input
                                  className="bg-white dark:bg-white/5 border border-oc-gold/10 rounded-lg px-3 py-2 text-xs outline-none focus:ring-1 focus:ring-oc-gold"
                                  placeholder="Rate / Price (e.g. $50/hr)"
                                  value={newServiceItem.price || ''}
                                  onChange={e => setNewServiceItem({ ...newServiceItem, price: e.target.value })}
                                />
                                <select
                                  className="bg-white dark:bg-oc-navy border border-oc-gold/10 rounded-lg px-3 py-2 text-xs outline-none focus:ring-1 focus:ring-oc-gold"
                                  value={newServiceItem.deliveryMode || 'Hybrid'}
                                  onChange={e => setNewServiceItem({ ...newServiceItem, deliveryMode: e.target.value as ServiceItem['deliveryMode'] })}
                                >
                                  <option value="Hybrid">Hybrid</option>
                                  <option value="Remote">Remote</option>
                                  <option value="On-site">On-site</option>
                                </select>
                              </div>
                              <textarea
                                className="w-full bg-white dark:bg-white/5 border border-oc-gold/10 rounded-lg px-3 py-2 text-xs outline-none focus:ring-1 focus:ring-oc-gold h-20 resize-none"
                                placeholder="Describe what is included, deliverables, or turnaround time..."
                                value={newServiceItem.description || ''}
                                onChange={e => setNewServiceItem({ ...newServiceItem, description: e.target.value })}
                              />
                              <div className="flex flex-wrap items-center gap-2">
                                <label className="flex-1 min-w-[160px] bg-white dark:bg-white/10 px-3 py-2 rounded-lg border border-dashed border-oc-gold/20 text-[10px] font-bold text-center cursor-pointer hover:bg-oc-gold/5 transition-all">
                                  {newServiceItem.image ? '✓ Service Image Ready' : '📁 Upload Service Image (Optional)'}
                                  <input
                                    type="file"
                                    className="hidden"
                                    accept="image/*"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0];
                                      if (file) {
                                        compressImageFile(file, 700, (compressed) =>
                                          setNewServiceItem(prev => ({ ...prev, image: compressed }))
                                        );
                                      }
                                    }}
                                  />
                                </label>
                                <button
                                  type="button"
                                  disabled={isSavingService || !newServiceItem.title?.trim()}
                                  onClick={async () => {
                                    if (!newServiceItem.title?.trim() || isSavingService) return;
                                    setIsSavingService(true);
                                    setServiceFeedback(null);
                                    const existingServices = currentUser.services || [];
                                    let updatedServices: ServiceItem[];
                                    if (editingServiceId) {
                                      updatedServices = existingServices.map(s =>
                                        s.id === editingServiceId
                                          ? {
                                              ...s,
                                              title: newServiceItem.title!.trim(),
                                              category: newServiceItem.category || 'Consulting',
                                              price: (newServiceItem.price || '').trim(),
                                              deliveryMode: newServiceItem.deliveryMode || 'Hybrid',
                                              description: (newServiceItem.description || '').trim(),
                                              image: newServiceItem.image || s.image || '',
                                              active: newServiceItem.active ?? true
                                            }
                                          : s
                                      );
                                    } else {
                                      const item: ServiceItem = {
                                        id: `svc_${Date.now()}`,
                                        title: newServiceItem.title!.trim(),
                                        category: newServiceItem.category || 'Consulting',
                                        price: (newServiceItem.price || '').trim(),
                                        deliveryMode: newServiceItem.deliveryMode || 'Hybrid',
                                        description: (newServiceItem.description || '').trim(),
                                        image: newServiceItem.image || '',
                                        active: true,
                                        createdAt: Date.now()
                                      };
                                      updatedServices = [item, ...existingServices];
                                    }
                                    const res = await updateCurrentUser({ services: updatedServices });
                                    setIsSavingService(false);
                                    if (!res.success) {
                                      setServiceFeedback({ type: 'error', message: res.error || 'Failed to save service to database.' });
                                      return;
                                    }
                                    setServiceFeedback({
                                      type: 'success',
                                      message: editingServiceId ? 'Service updated in database.' : 'Service added to your profile!'
                                    });
                                    setNewServiceItem({
                                      title: '',
                                      category: 'Consulting',
                                      price: '',
                                      deliveryMode: 'Hybrid',
                                      description: '',
                                      image: '',
                                      active: true
                                    });
                                    setEditingServiceId(null);
                                    setIsAddingService(false);
                                    setTimeout(() => setServiceFeedback(null), 4000);
                                  }}
                                  className="bg-oc-navy text-oc-gold dark:bg-oc-gold dark:text-oc-navy px-4 py-2 rounded-lg text-[10px] font-black uppercase flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                                >
                                  {isSavingService && <Loader2 size={12} className="animate-spin" />}
                                  <span>{isSavingService ? 'Saving...' : (editingServiceId ? 'Update Service' : 'Save Service')}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isSavingService}
                                  onClick={() => {
                                    setIsAddingService(false);
                                    setEditingServiceId(null);
                                  }}
                                  className="text-gray-400 text-[10px] uppercase font-bold hover:text-red-400 px-2 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}

                          {(currentUser.services || []).length > 0 ? (
                            <div className="space-y-3">
                              {(currentUser.services || []).map(svc => {
                                const isActive = svc.active !== false;
                                return (
                                  <div
                                    key={svc.id}
                                    className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row gap-3 justify-between ${
                                      isActive
                                        ? 'bg-oc-cream/30 dark:bg-white/5 border-oc-gold/15'
                                        : 'bg-gray-100/60 dark:bg-white/[0.02] border-gray-200/50 dark:border-white/5 opacity-70'
                                    }`}
                                  >
                                    <div className="flex gap-3 min-w-0 flex-1">
                                      {svc.image && (
                                        <img src={svc.image} alt={svc.title} className="w-16 h-16 rounded-xl object-cover shrink-0 border border-oc-gold/15" />
                                      )}
                                      <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                          <Badge className="bg-oc-gold/15 text-oc-gold">{svc.category}</Badge>
                                          {svc.deliveryMode && (
                                            <Badge className="bg-oc-navy/10 dark:bg-white/10 text-oc-navy dark:text-gray-300">{svc.deliveryMode}</Badge>
                                          )}
                                          <Badge className={isActive ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-gray-500/15 text-gray-500'}>
                                            {isActive ? 'Active' : 'Paused'}
                                          </Badge>
                                          {svc.price && (
                                            <span className="text-[11px] font-extrabold text-oc-navy dark:text-oc-gold ml-auto sm:ml-1">
                                              {svc.price}
                                            </span>
                                          )}
                                        </div>
                                        <h4 className="font-bold text-sm text-oc-navy dark:text-white truncate">{svc.title}</h4>
                                        {svc.description && (
                                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">{svc.description}</p>
                                        )}
                                      </div>
                                    </div>
                                    <div className="flex sm:flex-col items-center sm:items-end justify-end gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setAnnType('service');
                                          setAnnTitle(svc.title);
                                          setAnnCategoryOrPrice(svc.category || '');
                                          setAnnContact(currentUser.contact || currentUser.email || '');
                                          setAnnDesc(svc.description || `Offering ${svc.title} (${svc.category}). Reach out to book or request a quote.`);
                                          setAnnPrice(svc.price || '');
                                          setAnnLocation(currentUser.location || '');
                                          setAnnDeliveryMode(svc.deliveryMode || '');
                                          setAnnTurnaround('');
                                          setAnnAvailability('');
                                          setAnnHighlights('');
                                          setAnnWebsite(currentUser.website || '');
                                          setAnnMedia(
                                            svc.image
                                              ? [{
                                                  id: `svc_img_${Date.now()}`,
                                                  type: 'image',
                                                  url: svc.image,
                                                  name: svc.title
                                                }]
                                              : []
                                          );
                                          setAnnVideoLinkDraft('');
                                          setShowAnnVideoLink(false);
                                          setAnnError('');
                                          setShowAnnModal(true);
                                        }}
                                        className="px-2.5 py-1.5 bg-oc-gold/15 hover:bg-oc-gold hover:text-oc-navy text-oc-gold rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                                        title="Promote this service as a public Service Ad"
                                      >
                                        <Megaphone size={11} />
                                        <span>Promote Ad</span>
                                      </button>
                                      <div className="flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            const updated = (currentUser.services || []).map(item =>
                                              item.id === svc.id ? { ...item, active: !isActive } : item
                                            );
                                            const res = await updateCurrentUser({ services: updated });
                                            if (!res.success) {
                                              setServiceFeedback({ type: 'error', message: res.error || 'Failed to update service status.' });
                                            }
                                          }}
                                          className="px-2 py-1 bg-white dark:bg-white/10 border border-oc-gold/15 rounded-lg text-[10px] font-bold text-gray-600 dark:text-gray-300 hover:border-oc-gold cursor-pointer"
                                        >
                                          {isActive ? 'Pause' : 'Activate'}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setEditingServiceId(svc.id);
                                            setNewServiceItem({ ...svc });
                                            setIsAddingService(true);
                                            setServiceFeedback(null);
                                          }}
                                          className="p-1.5 text-oc-gold hover:bg-oc-gold/10 rounded-lg transition-colors cursor-pointer"
                                          title="Edit Service"
                                        >
                                          <Pencil size={13} />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            const updated = (currentUser.services || []).filter(item => item.id !== svc.id);
                                            const res = await updateCurrentUser({ services: updated });
                                            if (!res.success) {
                                              setServiceFeedback({ type: 'error', message: res.error || 'Failed to delete service.' });
                                            }
                                          }}
                                          className="p-1.5 text-red-400 hover:bg-red-400/10 rounded-lg transition-colors cursor-pointer"
                                          title="Delete Service"
                                        >
                                          <Trash2 size={13} />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="text-center py-6 border-2 border-dashed border-oc-gold/10 rounded-2xl">
                              <Wrench className="mx-auto text-oc-gold/25 mb-2" size={24} />
                              <p className="text-xs text-gray-500">No services listed yet. Add a service so clients can discover and inquire.</p>
                            </div>
                          )}
                        </div>

                        {currentUser.role === 'BusinessOwner' && (
                          <div className="pt-6 border-t border-oc-gold/5">
                            <div className="flex items-center justify-between mb-4">
                              <label className="text-[10px] text-oc-gold uppercase font-bold tracking-wider">Company Management</label>
                              <div className="flex bg-oc-cream dark:bg-white/5 p-1 rounded-lg border border-oc-gold/10">
                                <button 
                                  onClick={() => setHierarchyView('table')}
                                  className={`px-3 py-1 text-[10px] font-bold rounded-md transition-all ${hierarchyView === 'table' ? 'bg-oc-navy text-oc-gold' : 'text-gray-500'}`}
                                >
                                  LIST
                                </button>
                                <button 
                                  onClick={() => setHierarchyView('chart')}
                                  className={`px-3 py-1 text-[10px] font-bold rounded-md transition-all ${hierarchyView === 'chart' ? 'bg-oc-navy text-oc-gold' : 'text-gray-500'}`}
                                >
                                  CHART
                                </button>
                              </div>
                            </div>

                            <div className="space-y-2 mb-6">
                              <div className="flex gap-2">
                                <input 
                                  type="email" 
                                  placeholder="Employee email address" 
                                  value={staffEmailInput}
                                  onChange={e => {
                                    setStaffEmailInput(e.target.value);
                                    if (staffFeedback) setStaffFeedback(null);
                                  }}
                                  onKeyDown={e => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      addStaffMember();
                                    }
                                  }}
                                  className="flex-1 bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl px-4 py-3 text-sm outline-none focus:ring-1 focus:ring-oc-gold"
                                />
                                <button 
                                  type="button"
                                  onClick={addStaffMember}
                                  className="bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy px-4 py-2 rounded-xl text-sm font-bold shadow-md hover:scale-105 active:scale-95 transition-all cursor-pointer"
                                >
                                  Add
                                </button>
                              </div>
                              {staffFeedback && (
                                <p className={`text-xs font-semibold flex items-center gap-1.5 px-1 ${
                                  staffFeedback.type === 'success'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-red-500 dark:text-red-400'
                                }`}>
                                  {staffFeedback.type === 'success' ? <CheckCircle size={13} className="shrink-0" /> : <AlertCircle size={13} className="shrink-0" />}
                                  <span>{staffFeedback.text}</span>
                                </p>
                              )}
                            </div>

                            <div className="space-y-3">
                              {hierarchyView === 'table' ? (
                                (currentUser.staff && currentUser.staff.length > 0) ? currentUser.staff.map(m => (
                                  <div key={m.email} className="flex items-center justify-between bg-white dark:bg-white/5 p-4 rounded-2xl border border-oc-gold/5 shadow-sm">
                                    <div className="min-w-0">
                                      <div className="text-sm font-bold truncate">{m.name}</div>
                                      <div className="text-[10px] text-gray-500 truncate">{m.email}</div>
                                      <div className="mt-1 flex gap-1 items-center">
                                        <Badge className="bg-oc-gold/10 text-oc-gold lowercase text-[9px]">{m.post || 'unassigned'}</Badge>
                                      </div>
                                    </div>
                                    <div className="flex gap-2">
                                      <button 
                                        onClick={() => setAssigningStaff({ email: m.email, name: m.name })}
                                        className="p-2 text-oc-gold hover:bg-oc-gold/10 rounded-lg transition-colors"
                                        title="Assign Post"
                                      >
                                        <Briefcase size={16} />
                                      </button>
                                      <button 
                                        onClick={() => removeStaffMember(m.email)}
                                        className="p-2 text-red-400 hover:bg-red-400/10 rounded-lg transition-colors"
                                        title="Remove Staff"
                                      >
                                        <Trash2 size={16} />
                                      </button>
                                    </div>
                                  </div>
                                )) : (
                                  <div className="text-center py-8 border-2 border-dashed border-oc-gold/10 rounded-2xl">
                                    <Users className="mx-auto text-oc-gold/20 mb-2" size={32} />
                                    <p className="text-xs text-gray-500">No staff members added yet</p>
                                  </div>
                                )
                              ) : (
                                <div className="p-8 bg-oc-navy-mid/30 rounded-3xl text-center border border-oc-gold/10 overflow-x-auto no-scrollbar shadow-inner">
                                  <div className="inline-flex flex-col items-center">
                                    <div className="relative">
                                      <div className="bg-oc-gold text-oc-navy px-6 py-3 rounded-2xl font-black text-sm shadow-xl border-2 border-oc-gold/50 flex flex-col items-center gap-1">
                                        <Building size={16} />
                                        {currentUser.bizName}
                                        <div className="text-[7px] opacity-70 tracking-widest font-black uppercase">Founder & CEO</div>
                                      </div>
                                      <div className="absolute top-1/2 -right-16 translate-y-[-50%] bg-oc-gold/10 px-2 py-1 rounded-lg border border-oc-gold/20 text-[8px] font-bold text-oc-gold whitespace-nowrap">
                                        {currentUser.staff?.length || 0} Members
                                      </div>
                                    </div>
                                    <div className="h-10 w-0.5 bg-gradient-to-b from-oc-gold/80 to-oc-gold/20" />
                                    <div className="relative">
                                      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[calc(100%-40px)] h-0.5 bg-oc-gold/20" />
                                      <div className="flex gap-4 pt-4 px-4">
                                        {(currentUser.staff || []).map(m => (
                                          <div key={m.email} className="flex flex-col items-center min-w-[100px] relative">
                                            <div className="absolute -top-4 left-1/2 -translate-x-1/2 h-4 w-0.5 bg-oc-gold/20" />
                                            <div className="bg-white/5 border border-oc-gold/30 p-3 rounded-xl text-white shadow-lg backdrop-blur-sm group hover:border-oc-gold transition-all">
                                              <div className="text-[10px] font-bold truncate max-w-[120px]">{m.name}</div>
                                              <div className="text-[8px] text-oc-gold uppercase font-black tracking-tighter mt-1">{m.post || 'OFFICER'}</div>
                                              <div className="mt-2 flex justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                                <button 
                                                  onClick={() => setAssigningStaff({ email: m.email, name: m.name })}
                                                  className="p-1 px-2 bg-oc-gold/10 text-oc-gold rounded text-[7px] font-bold hover:bg-oc-gold hover:text-oc-navy"
                                                >
                                                  ROLE
                                                </button>
                                              </div>
                                            </div>
                                          </div>
                                        ))}
                                        {(currentUser.staff || []).length === 0 && (
                                          <div className="text-[10px] text-gray-500 italic py-4">No structural connections found. Add staff above to build your chart.</div>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      <button 
                        className="mt-8 w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/30 text-oc-navy dark:text-oc-gold-light font-bold py-3 rounded-xl hover:bg-oc-gold hover:text-white dark:hover:bg-oc-gold dark:hover:text-oc-navy transition-all flex items-center justify-center gap-2"
                        onClick={() => setShowSetupModal(true)}
                      >
                        Edit Information
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* --- Modals --- */}
      
      {/* Profile Viewer */}
      <AnimatePresence>
        {viewingProfile && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setViewingProfile(null)} />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-oc-navy rounded-3xl shadow-2xl border border-oc-gold/10"
            >
              <div className="h-36 sm:h-40 shrink-0 relative">
                <ProfileBanner banner={viewingProfile.banner} role={viewingProfile.role} />
              </div>
              <div className="px-8 pb-8 relative">
                <div className="absolute -top-12 left-8 z-10 p-1 bg-white dark:bg-oc-navy rounded-2xl border border-oc-gold/20 shadow-lg">
                  <img src={viewingProfile.photo || viewingProfile.logo || 'https://via.placeholder.com/100'} className="w-24 h-24 rounded-xl object-cover shadow-lg" alt="" />
                </div>
                <div className="pt-16">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-2xl font-serif font-bold dark:text-white flex items-center gap-2">
                        <span>{viewingProfile.bizName || viewingProfile.name}</span>
                        {viewingProfile.isVerified && <VerifiedBadge variant="icon" size="md" />}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <Badge className="bg-oc-gold/10 text-oc-gold">{viewingProfile.role}</Badge>
                        {viewingProfile.isVerified && <VerifiedBadge variant="pill" size="xs" />}
                        {viewingProfile.openToWork && <Badge className="bg-green-100 text-green-600">Open to Work</Badge>}
                        <div className="flex items-center gap-1 text-oc-gold font-bold text-xs ml-2">
                          <Star size={12} fill="currentColor" />
                          <span>{calcRating(viewingProfile.ratings)}</span>
                          <span className="text-[10px] text-gray-400 font-normal">({viewingProfile.ratings?.length || 0})</span>
                        </div>
                        <div className="flex items-center gap-1 text-gray-400 font-medium text-xs ml-1">
                          <Eye size={12} />
                          <span>{viewingProfile.views || 0} views</span>
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  {viewingProfile.isVerified && (
                    <div className="mt-4">
                      <VerifiedBadge 
                        variant="banner" 
                        documentType={viewingProfile.verificationType} 
                        verifiedAt={viewingProfile.verifiedAt} 
                      />
                    </div>
                  )}
                  
                  {/* Rating Section for others */}
                  {currentUser && currentUser.email.trim().toLowerCase() !== viewingProfile.email.trim().toLowerCase() && (() => {
                    const cleanVoter = currentUser.email.trim().toLowerCase();
                    const userRating = viewingProfile.ratingVoters?.[cleanVoter] ?? viewingProfile.ratingVoters?.[currentUser.email] ?? 0;
                    return (
                      <div className="mt-6 p-4 bg-oc-cream/50 dark:bg-white/5 rounded-2xl border border-oc-gold/10">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[10px] uppercase font-bold text-oc-gold tracking-widest">Rate Interaction</span>
                          {userRating > 0 ? (
                            <span className="text-[10px] text-gray-500 italic">You rated this {userRating} stars</span>
                          ) : submittingRating ? (
                            <span className="text-[10px] text-oc-gold italic">Saving rating...</span>
                          ) : null}
                        </div>
                        <div className="flex gap-2">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              disabled={userRating > 0 || submittingRating}
                              onClick={() => handleRateUser(viewingProfile.email, star)}
                              className={`p-2 rounded-lg transition-all ${
                                userRating >= star
                                  ? 'text-oc-gold bg-oc-gold/10'
                                  : 'text-gray-300 hover:text-oc-gold hover:bg-oc-gold/5'
                              } ${(userRating > 0 || submittingRating) ? 'cursor-default opacity-80' : 'active:scale-90 cursor-pointer'}`}
                            >
                              <Star size={20} fill={userRating >= star ? "currentColor" : "none"} />
                            </button>
                          ))}
                        </div>
                        {interactionError && (
                          <div className="mt-2 text-xs text-red-500 font-medium flex items-center gap-1.5">
                            <AlertCircle size={13} />
                            <span>{interactionError}</span>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  <div className="mt-6 space-y-4 text-sm text-gray-600 dark:text-gray-400">
                    <div className="p-4 rounded-2xl bg-oc-cream/40 dark:bg-white/5 border border-oc-gold/10">
                      <span className="text-[10px] uppercase font-bold text-oc-gold tracking-wider block mb-1.5">
                        About / Description
                      </span>
                      {viewingProfile.description ? (
                        <p className="text-sm text-oc-navy dark:text-gray-200 leading-relaxed whitespace-pre-wrap">
                          {viewingProfile.description}
                        </p>
                      ) : (
                        <p className="text-xs text-gray-400 italic">No description added yet.</p>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      {viewingProfile.occupation && <div><span className="text-[10px] uppercase font-bold text-oc-gold block">Occupation</span>{viewingProfile.occupation}</div>}
                      {viewingProfile.location && <div><span className="text-[10px] uppercase font-bold text-oc-gold block">Location</span>{viewingProfile.location}</div>}
                      {viewingProfile.speciality && <div><span className="text-[10px] uppercase font-bold text-oc-gold block">Speciality</span>{viewingProfile.speciality}</div>}
                      {viewingProfile.industry && <div><span className="text-[10px] uppercase font-bold text-oc-gold block">Industry</span>{viewingProfile.industry}</div>}
                      {viewingProfile.business && <div><span className="text-[10px] uppercase font-bold text-oc-gold block">Organization</span>{viewingProfile.business}</div>}
                      {viewingProfile.assignedPost && (
                        <div>
                          <span className="text-[10px] uppercase font-bold text-oc-gold block">Assigned Post</span>
                          {viewingProfile.assignedPost}{viewingProfile.assignedBiz ? ` @ ${viewingProfile.assignedBiz}` : ''}
                        </div>
                      )}
                      {viewingProfile.contact && <div><span className="text-[10px] uppercase font-bold text-oc-gold block">Contact</span>{viewingProfile.contact}</div>}
                      {viewingProfile.website && (() => {
                        const safeUrl = getSafeExternalUrl(viewingProfile.website);
                        return (
                          <div className="min-w-0">
                            <span className="text-[10px] uppercase font-bold text-oc-gold block">Website</span>
                            {safeUrl ? (
                              <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="text-oc-gold hover:underline truncate inline-flex items-center gap-1 max-w-full">
                                <span className="truncate">{viewingProfile.website}</span>
                                <ExternalLink size={12} className="shrink-0" />
                              </a>
                            ) : (
                              <span className="truncate block">{viewingProfile.website}</span>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                    {viewingProfile.resumeContent && (
                      <div className="pt-3 border-t border-oc-gold/10">
                        <span className="text-[10px] uppercase font-bold text-oc-gold flex items-center gap-1.5 mb-1.5">
                          <FileText size={12} />
                          Professional Resume / CV
                        </span>
                        <div className="p-3 bg-oc-cream/40 dark:bg-white/5 rounded-xl border border-oc-gold/10 text-xs font-mono whitespace-pre-wrap max-h-40 overflow-y-auto">
                          {viewingProfile.resumeContent}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-8 flex flex-col sm:flex-row items-center gap-3">
                    {currentUser && currentUser.email !== viewingProfile.email && (
                      <button 
                        onClick={() => {
                          const target = viewingProfile;
                          setViewingProfile(null);
                          setBookingTarget(target);
                          setBookingTopic('15-min Discovery Call');
                          const tomorrow = new Date();
                          tomorrow.setDate(tomorrow.getDate() + 1);
                          setBookingDate(tomorrow.toISOString().split('T')[0]);
                          setBookingTimeSlot('10:00 AM - 10:30 AM');
                          setBookingNotes('');
                        }}
                        className="w-full sm:flex-1 bg-gradient-to-r from-oc-gold to-amber-500 text-oc-navy font-black py-3 px-4 rounded-xl transition-all shadow-lg hover:shadow-xl hover:scale-[1.02] flex items-center justify-center gap-2 text-sm"
                      >
                        <CalendarDays size={18} />
                        Book Discovery Call
                      </button>
                    )}
                    <button 
                      type="button"
                      onClick={() => {
                        if (!requireAuth('send messages')) return;
                        setActivePage('messages');
                        setActiveConversation(viewingProfile.email);
                        markThreadAsRead(viewingProfile.email);
                        setViewingProfile(null);
                      }}
                      className="w-full sm:flex-1 bg-oc-navy text-white dark:bg-white/10 dark:text-white font-bold py-3 px-4 rounded-xl transition-all shadow-md flex items-center justify-center gap-2 text-sm cursor-pointer"
                    >
                      <MessageSquare size={18} />
                      Send Message
                    </button>
                  </div>

                  {/* Services Offered */}
                  {((viewingProfile.services || []).filter(s => s.active !== false).length > 0) && (
                    <div className="mt-8 pt-8 border-t border-oc-gold/5">
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                          <Wrench size={16} className="text-oc-gold" />
                          <h4 className="text-xs uppercase font-bold tracking-widest text-oc-gold">Services Offered</h4>
                        </div>
                        <Badge className="bg-oc-gold/10 text-oc-gold">
                          {(viewingProfile.services || []).filter(s => s.active !== false).length}
                        </Badge>
                      </div>
                      <div className="space-y-3">
                        {(viewingProfile.services || []).filter(s => s.active !== false).map(svc => (
                          <div key={svc.id} className="p-4 bg-oc-cream/30 dark:bg-white/5 rounded-2xl border border-oc-gold/10 space-y-2.5">
                            <div className="flex gap-3">
                              {svc.image && (
                                <img src={svc.image} alt={svc.title} className="w-16 h-16 rounded-xl object-cover shrink-0 border border-oc-gold/15" />
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <h5 className="font-bold text-sm text-oc-navy dark:text-white">{svc.title}</h5>
                                  {svc.price && (
                                    <span className="text-xs font-extrabold text-oc-gold">{svc.price}</span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                  <Badge className="bg-oc-gold/15 text-oc-gold">{svc.category}</Badge>
                                  {svc.deliveryMode && (
                                    <Badge className="bg-oc-navy/10 dark:bg-white/10 text-oc-navy dark:text-gray-300">{svc.deliveryMode}</Badge>
                                  )}
                                </div>
                                {svc.description && (
                                  <p className="text-xs text-gray-600 dark:text-gray-300 mt-2 leading-relaxed">{svc.description}</p>
                                )}
                              </div>
                            </div>
                            {currentUser && currentUser.email.trim().toLowerCase() !== viewingProfile.email.trim().toLowerCase() && (
                              <div className="flex gap-2 pt-2 border-t border-oc-gold/10">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActivePage('messages');
                                    setActiveConversation(viewingProfile.email);
                                    markThreadAsRead(viewingProfile.email);
                                    setMessageInput(`Hi, I'm interested in your service "${svc.title}".`);
                                    setViewingProfile(null);
                                  }}
                                  className="flex-1 bg-oc-navy dark:bg-white/10 text-oc-gold dark:text-white hover:bg-oc-gold hover:text-oc-navy font-bold py-2 px-3 rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                                >
                                  <MessageSquare size={13} />
                                  <span>Inquire</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const target = viewingProfile;
                                    setViewingProfile(null);
                                    setBookingTarget(target);
                                    setBookingTopic(`Service Inquiry: ${svc.title}`);
                                    const tomorrow = new Date();
                                    tomorrow.setDate(tomorrow.getDate() + 1);
                                    setBookingDate(tomorrow.toISOString().split('T')[0]);
                                    setBookingTimeSlot('10:00 AM - 10:30 AM');
                                    setBookingNotes(`Interested in ${svc.title}${svc.price ? ` (${svc.price})` : ''}`);
                                  }}
                                  className="flex-1 bg-oc-gold/15 hover:bg-oc-gold text-oc-gold hover:text-oc-navy font-bold py-2 px-3 rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                                >
                                  <CalendarDays size={13} />
                                  <span>Book Call</span>
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Skills & Endorsements */}
                  {(() => {
                    const cleanMe = currentUser?.email?.trim().toLowerCase() || '';
                    const isOtherMember = Boolean(currentUser && cleanMe !== viewingProfile.email.trim().toLowerCase());
                    const profileSkills = getProfileSkillsList(viewingProfile);
                    const totalEndorsements = profileSkills.reduce((sum, entry) => sum + entry.endorsers.length, 0);
                    const isCustomMode = endorseSelectedSkill === '__custom__' || profileSkills.length === 0;
                    const chosenSkill = isCustomMode ? customEndorseSkill.trim() : endorseSelectedSkill.trim();
                    const chosenEntry = profileSkills.find(e => e.skill.toLowerCase() === chosenSkill.toLowerCase());
                    const alreadyEndorsedChosen = Boolean(cleanMe && chosenEntry?.endorsers.includes(cleanMe));

                    return (
                      <div className="mt-8 pt-8 border-t border-oc-gold/10 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Award size={16} className="text-oc-gold" />
                            <h4 className="text-xs uppercase font-bold tracking-widest text-oc-gold">Skills & Endorsements</h4>
                          </div>
                          <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400">
                            {totalEndorsements} total
                          </span>
                        </div>

                        {/* Choose a Skill to Endorse Picker */}
                        {isOtherMember && (
                          <div className="p-4 rounded-2xl bg-oc-cream/50 dark:bg-white/5 border border-oc-gold/15 space-y-3">
                            <div>
                              <label className="text-[10px] uppercase font-bold text-oc-gold tracking-wider block mb-1.5">
                                Choose a Skill to Endorse
                              </label>
                              <div className="flex flex-col sm:flex-row gap-2">
                                <select
                                  value={isCustomMode ? '__custom__' : endorseSelectedSkill}
                                  onChange={e => {
                                    setEndorseSelectedSkill(e.target.value);
                                    setEndorseFeedback(null);
                                    setInteractionError(null);
                                  }}
                                  className="flex-1 bg-white dark:bg-oc-navy border border-oc-gold/20 rounded-xl px-3 py-2.5 text-xs font-medium text-oc-navy dark:text-white outline-none focus:border-oc-gold cursor-pointer"
                                >
                                  {profileSkills.map(entry => (
                                    <option key={entry.skill} value={entry.skill}>
                                      {entry.skill} ({entry.endorsers.length})
                                    </option>
                                  ))}
                                  <option value="__custom__">+ Other / Type a skill to endorse...</option>
                                </select>
                                <button
                                  type="button"
                                  disabled={!chosenSkill || Boolean(submittingEndorseSkill)}
                                  onClick={() => handleEndorse(viewingProfile.email, chosenSkill)}
                                  className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-50 shrink-0 ${
                                    alreadyEndorsedChosen
                                      ? 'bg-oc-gold text-oc-navy shadow-inner'
                                      : 'bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy hover:opacity-90'
                                  }`}
                                >
                                  {submittingEndorseSkill
                                    ? 'Saving...'
                                    : alreadyEndorsedChosen
                                    ? 'Remove Endorsement'
                                    : 'Endorse Skill'}
                                </button>
                              </div>
                            </div>

                            {isCustomMode && (
                              <div className="space-y-2">
                                <input
                                  type="text"
                                  value={customEndorseSkill}
                                  onChange={e => {
                                    setCustomEndorseSkill(e.target.value);
                                    setInteractionError(null);
                                    setEndorseFeedback(null);
                                  }}
                                  onKeyDown={e => {
                                    if (e.key === 'Enter' && customEndorseSkill.trim()) {
                                      e.preventDefault();
                                      handleEndorse(viewingProfile.email, customEndorseSkill.trim());
                                    }
                                  }}
                                  placeholder="Type a skill (e.g. Leadership, Graphic Design, Accounting)"
                                  className="w-full bg-white dark:bg-oc-navy border border-oc-gold/20 rounded-xl px-3.5 py-2 text-xs text-oc-navy dark:text-white outline-none focus:border-oc-gold"
                                />
                                <div className="flex flex-wrap gap-1.5">
                                  {QUICK_ENDORSE_SKILLS.map(s => (
                                    <button
                                      key={s}
                                      type="button"
                                      onClick={() => {
                                        setCustomEndorseSkill(s);
                                        setInteractionError(null);
                                      }}
                                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                                        customEndorseSkill.trim().toLowerCase() === s.toLowerCase()
                                          ? 'bg-oc-gold text-oc-navy border-oc-gold'
                                          : 'bg-white dark:bg-white/5 text-gray-600 dark:text-gray-300 border-oc-gold/15 hover:border-oc-gold'
                                      }`}
                                    >
                                      + {s}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}

                            {endorseFeedback && (
                              <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1.5">
                                <CheckCircle size={13} />
                                <span>{endorseFeedback}</span>
                              </div>
                            )}

                            {interactionError && (
                              <div className="text-xs text-red-500 font-medium flex items-center gap-1.5">
                                <AlertCircle size={13} />
                                <span>{interactionError}</span>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Skills List */}
                        <div className="space-y-2.5">
                          {profileSkills.length > 0 ? profileSkills.map(({ skill, endorsers }) => {
                            const isEndorsed = Boolean(cleanMe && endorsers.includes(cleanMe));
                            const isBusy = submittingEndorseSkill === skill;
                            return (
                              <div key={skill} className="flex items-center justify-between gap-3 p-3 bg-oc-cream/30 dark:bg-white/5 rounded-xl border border-oc-gold/10">
                                <div className="min-w-0">
                                  <div className="text-sm font-bold text-oc-navy dark:text-white truncate">{skill}</div>
                                  <div className="text-[10px] text-gray-500">
                                    {endorsers.length} {endorsers.length === 1 ? 'Endorsement' : 'Endorsements'}
                                  </div>
                                </div>
                                {isOtherMember && (
                                  <button 
                                    type="button"
                                    disabled={Boolean(submittingEndorseSkill)}
                                    onClick={() => handleEndorse(viewingProfile.email, skill)}
                                    className={`px-3.5 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer disabled:opacity-60 shrink-0 ${
                                      isEndorsed
                                        ? 'bg-oc-gold text-oc-navy shadow-inner'
                                        : 'bg-white dark:bg-white/10 text-oc-gold border border-oc-gold/25 hover:bg-oc-gold/10'
                                    }`}
                                  >
                                    {isBusy ? 'Saving...' : (isEndorsed ? '✓ Endorsed' : '+ Endorse')}
                                  </button>
                                )}
                              </div>
                            );
                          }) : (
                            <div className="py-5 px-4 rounded-xl border border-dashed border-oc-gold/15 text-center text-xs text-gray-500 italic">
                              {isOtherMember
                                ? 'No skills listed yet — type or pick a skill above to endorse.'
                                : 'No skills added to your profile yet. Add skills in My Card.'}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Portfolio Section */}
                  <PortfolioGallery
                    profile={viewingProfile}
                    currentUser={currentUser}
                    onSendInquiry={(_item: PortfolioItem, message: string) => {
                      sendMessage(viewingProfile.email, message);
                    }}
                    onOpenChat={() => {
                      const targetEmail = viewingProfile.email;
                      setViewingProfile(null);
                      setActiveConversation(targetEmail);
                      markThreadAsRead(targetEmail);
                      setActivePage('messages');
                    }}
                  />
                </div>
              </div>
              <button
                className="absolute top-4 right-4 z-20 p-1.5 rounded-full bg-black/25 text-white/80 hover:text-white hover:bg-black/45 transition-colors"
                onClick={() => setViewingProfile(null)}
                aria-label="Close profile view"
              >
                <X size={20} />
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Role Selector Modal */}
      <AnimatePresence>
        {showRoleModal && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="bg-white dark:bg-oc-navy p-8 rounded-3xl w-full max-w-sm shadow-2xl border border-oc-gold/20 text-center">
              <h2 className="text-2xl font-serif font-bold text-oc-navy dark:text-oc-gold-light mb-2">Choose Your Role</h2>
              <p className="text-xs text-gray-400 mb-6">Select how you want to interact with Online Corporate</p>
              <div className="space-y-3">
                {[
                  { id: 'Employee', label: 'Employee / Job Seeker', emoji: '👷', desc: 'Find work, apply to jobs & post services' },
                  { id: 'Employer', label: 'Employer / HR Manager', emoji: '💼', desc: 'Post job vacancies & recruit talent' },
                  { id: 'BusinessOwner', label: 'Business Owner', emoji: '🏢', desc: 'Register company profile & manage staff' },
                ].map(r => (
                  <button 
                    key={r.id}
                    type="button"
                    onClick={() => selectRole(r.id as UserRole)}
                    className="w-full flex items-center gap-3 bg-oc-cream dark:bg-white/5 p-4 rounded-2xl hover:bg-oc-gold hover:text-oc-navy transition-all text-left border border-oc-gold/10 group cursor-pointer"
                  >
                    <span className="text-2xl">{r.emoji}</span>
                    <div>
                      <div className="font-bold text-sm">{r.label}</div>
                      <div className="text-[10px] text-gray-400 group-hover:text-oc-navy/80">{r.desc}</div>
                    </div>
                  </button>
                ))}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Profile Setup Modal */}
       <AnimatePresence>
        {showSetupModal && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md">
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-md bg-white dark:bg-oc-navy rounded-3xl p-8 shadow-2xl border border-oc-gold/20 max-h-[90vh] overflow-y-auto"
            >
              <h2 className="text-2xl font-serif font-bold text-oc-navy dark:text-oc-gold-light mb-1">Setup Your Profile</h2>
              <p className="text-xs text-gray-400 mb-5">Complete your {roleSelection === 'BusinessOwner' ? 'Business Owner' : (roleSelection || 'account')} details to save to your profile</p>

              {setupError && (
                <div className="p-3 mb-4 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-xs font-medium flex items-start gap-2">
                  <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
                  <span>{setupError}</span>
                </div>
              )}

              <form onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const data = Object.fromEntries(fd.entries());
                finalizeSetup(data);
              }} className="space-y-4">
                {/* Profile Photo / Logo Upload */}
                <div className="flex items-center gap-4 p-3 rounded-2xl bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/15">
                  <div className="w-16 h-16 rounded-2xl overflow-hidden bg-white dark:bg-oc-navy border border-oc-gold/20 flex items-center justify-center shrink-0">
                    {setupPhoto ? (
                      <img src={setupPhoto} alt="Preview" className="w-full h-full object-cover" />
                    ) : roleSelection === 'BusinessOwner' ? (
                      <Building size={24} className="text-oc-gold/60" />
                    ) : (
                      <Camera size={24} className="text-oc-gold/60" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="text-xs font-bold text-oc-navy dark:text-white">
                      {roleSelection === 'BusinessOwner' ? 'Business Logo / Photo' : 'Profile Photo'}
                      <span className="text-[10px] font-normal text-gray-400 ml-1">(optional)</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="px-3 py-1.5 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy text-[11px] font-bold cursor-pointer hover:opacity-90 transition-opacity inline-flex items-center gap-1.5">
                        <Camera size={12} />
                        <span>{setupPhoto ? 'Change Photo' : 'Upload Photo'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (file) {
                              compressImageFile(file, 450, (dataUrl) => setSetupPhoto(dataUrl));
                            }
                          }}
                        />
                      </label>
                      {setupPhoto && (
                        <button
                          type="button"
                          onClick={() => setSetupPhoto('')}
                          className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-red-500 hover:bg-red-500/10 cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <input
                  required
                  name={roleSelection === 'BusinessOwner' ? 'bizName' : 'name'}
                  defaultValue={roleSelection === 'BusinessOwner' ? (currentUser?.bizName || '') : (currentUser?.name || '')}
                  placeholder={roleSelection === 'BusinessOwner' ? 'Business Name' : 'Full Name'}
                  className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl p-3.5 text-sm outline-none focus:border-oc-gold"
                />
                <input
                  name="location"
                  defaultValue={currentUser?.location || ''}
                  placeholder="Location (e.g. Kampala, Uganda)"
                  className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl p-3.5 text-sm outline-none focus:border-oc-gold"
                />
                <input
                  name={roleSelection === 'BusinessOwner' ? 'speciality' : 'occupation'}
                  defaultValue={roleSelection === 'BusinessOwner' ? (currentUser?.speciality || '') : (currentUser?.occupation || '')}
                  placeholder={roleSelection === 'BusinessOwner' ? 'Business Type / Category' : 'Current Occupation / Title'}
                  className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl p-3.5 text-sm outline-none focus:border-oc-gold"
                />
                {roleSelection === 'Employee' && (
                  <div className="p-3.5 rounded-2xl bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/15 space-y-2.5">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-oc-gold block">
                      Your Skills <span className="text-gray-400 normal-case font-normal">(optional)</span>
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={setupSkillInput}
                        onChange={e => setSetupSkillInput(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter' || e.key === ',') {
                            e.preventDefault();
                            addSetupSkill(setupSkillInput);
                          }
                        }}
                        placeholder="e.g. Accounting, Driving, Graphic Design"
                        className="flex-1 bg-white dark:bg-oc-navy border border-oc-gold/15 rounded-xl px-3 py-2 text-xs outline-none focus:border-oc-gold text-oc-navy dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => addSetupSkill(setupSkillInput)}
                        disabled={!setupSkillInput.trim()}
                        className="px-3.5 py-2 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy text-xs font-bold disabled:opacity-40 cursor-pointer shrink-0"
                      >
                        Add
                      </button>
                    </div>
                    {setupSkills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {setupSkills.map(skill => (
                          <span
                            key={skill}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-oc-gold/15 text-oc-navy dark:text-oc-gold-light text-[11px] font-bold border border-oc-gold/25"
                          >
                            <span>{skill}</span>
                            <button
                              type="button"
                              onClick={() => setSetupSkills(prev => prev.filter(s => s !== skill))}
                              className="hover:text-red-500 cursor-pointer"
                              aria-label={`Remove ${skill}`}
                            >
                              <X size={11} />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="text-[10px] text-gray-400">Press Enter or comma to add multiple skills.</p>
                  </div>
                )}
                {roleSelection === 'Employer' && (
                  <input
                    name="business"
                    defaultValue={currentUser?.business || ''}
                    placeholder="Company / Organization Name"
                    className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl p-3.5 text-sm outline-none focus:border-oc-gold"
                  />
                )}
                {roleSelection === 'BusinessOwner' && (
                  <>
                    <input name="industry" defaultValue={currentUser?.industry || ''} placeholder="Industry (e.g. Finance, Tech)" className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl p-3.5 text-sm outline-none focus:border-oc-gold" />
                    <div>
                      <input
                        name="website"
                        type="text"
                        inputMode="url"
                        autoComplete="url"
                        autoCapitalize="none"
                        spellCheck={false}
                        defaultValue={currentUser?.website || ''}
                        placeholder="Website or link (e.g. mybusiness.com)"
                        className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl p-3.5 text-sm outline-none focus:border-oc-gold"
                      />
                      <p className="text-[10px] text-gray-400 mt-1 px-1">Optional — paste any website or social link, with or without https://</p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/15 space-y-2.5">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-oc-gold block">
                        Services Your Business Offers <span className="text-gray-400 normal-case font-normal">(optional)</span>
                      </label>
                      <input
                        type="text"
                        value={setupServiceTitle}
                        onChange={e => setSetupServiceTitle(e.target.value)}
                        placeholder="Service name (e.g. Web Design, Catering, Delivery)"
                        className="w-full bg-white dark:bg-oc-navy border border-oc-gold/15 rounded-xl px-3 py-2 text-xs outline-none focus:border-oc-gold text-oc-navy dark:text-white"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={setupServiceCategory}
                          onChange={e => setSetupServiceCategory(e.target.value)}
                          className="bg-white dark:bg-oc-navy border border-oc-gold/15 rounded-xl px-2.5 py-2 text-xs outline-none focus:border-oc-gold text-oc-navy dark:text-white"
                        >
                          {['Consulting', 'Technology', 'Design & Creative', 'Marketing', 'Finance & Accounting', 'Legal', 'Logistics', 'Construction', 'Catering & Events', 'Other'].map(cat => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={setupServicePrice}
                          onChange={e => setSetupServicePrice(e.target.value)}
                          placeholder="Price / rate (optional)"
                          className="bg-white dark:bg-oc-navy border border-oc-gold/15 rounded-xl px-2.5 py-2 text-xs outline-none focus:border-oc-gold text-oc-navy dark:text-white"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={addSetupService}
                        disabled={!setupServiceTitle.trim()}
                        className="w-full py-2 rounded-xl bg-oc-navy/10 dark:bg-white/10 hover:bg-oc-gold hover:text-oc-navy text-oc-navy dark:text-oc-gold text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all disabled:opacity-40 cursor-pointer"
                      >
                        <Plus size={13} />
                        <span>Add Service</span>
                      </button>
                      {setupServices.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          {setupServices.map(svc => (
                            <div key={svc.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-oc-navy border border-oc-gold/15 text-xs">
                              <div className="min-w-0">
                                <div className="font-bold text-oc-navy dark:text-white truncate">{svc.title}</div>
                                <div className="text-[10px] text-gray-500 truncate">
                                  {svc.category}{svc.price ? ` · ${svc.price}` : ''}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setSetupServices(prev => prev.filter(s => s.id !== svc.id))}
                                className="text-gray-400 hover:text-red-500 cursor-pointer shrink-0"
                                aria-label={`Remove ${svc.title}`}
                              >
                                <X size={13} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}
                <textarea
                  name="description"
                  defaultValue={currentUser?.description || ''}
                  placeholder="Short bio or business description"
                  className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl p-3.5 text-sm outline-none h-24 focus:border-oc-gold"
                />
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => { setShowSetupModal(false); setShowRoleModal(true); setSetupError(''); }}
                    className="w-1/3 py-3.5 rounded-xl border border-gray-200 dark:border-white/10 text-xs font-bold text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-white/5 cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={isAuthLoading}
                    className="flex-1 bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy font-bold py-3.5 rounded-xl shadow-lg hover:opacity-90 transition-all flex items-center justify-center gap-2 disabled:opacity-70 text-xs cursor-pointer"
                  >
                    {isAuthLoading ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>Saving Profile...</span>
                      </>
                    ) : (
                      <span>Complete Setup</span>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Job Posting 2-Step Wizard Modal */}
      {currentUser && (
        <PostJobModal
          isOpen={showJobModal}
          onClose={() => setShowJobModal(false)}
          currentUser={currentUser}
          users={users}
          jobs={jobs}
          onSubmitJob={addJob}
          onOpenTerms={() => {
            setShowJobModal(false);
            setActivePage('terms');
          }}
        />
      )}

      {/* Post Service Ad / Announcement Modal */}
      <AnimatePresence>
        {showAnnModal && currentUser && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => !isPostingAnn && setShowAnnModal(false)}
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-oc-navy rounded-3xl p-6 sm:p-8 shadow-2xl border border-oc-gold/10"
            >
              <div className="flex items-center justify-between mb-5">
                <div>
                  <h2 className="text-2xl font-serif font-bold text-oc-navy dark:text-oc-gold-light flex items-center gap-2">
                    <Megaphone size={20} className="text-oc-gold" />
                    <span>{annType === 'service' ? 'Post a Service Ad' : 'Post Announcement'}</span>
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Publish with photos or video directly to Online Corporate.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => !isPostingAnn && setShowAnnModal(false)}
                  className="p-2 rounded-full text-gray-400 hover:text-oc-navy dark:hover:text-white cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-5">
                {[
                  { id: 'service', label: 'Service Ad' },
                  { id: 'hiring', label: 'Hiring' },
                  { id: 'looking', label: 'Available' },
                  { id: 'general', label: 'General' },
                ].map(t => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setAnnType(t.id as any)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      annType === t.id
                        ? 'bg-oc-gold text-oc-navy shadow'
                        : 'bg-oc-cream dark:bg-white/5 text-gray-500 hover:text-oc-navy dark:hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {annError && (
                <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs flex items-center gap-2">
                  <AlertCircle size={14} className="shrink-0" />
                  <span>{annError}</span>
                </div>
              )}

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (isPostingAnn || annMediaProcessing || !annTitle.trim() || !annContact.trim() || !annDesc.trim()) return;
                  setIsPostingAnn(true);
                  setAnnError('');
                  const parsedHighlights = annHighlights
                    .split('\n')
                    .map(line => line.trim().replace(/^[-•*]\s*/, ''))
                    .filter(Boolean);
                  const newAnn: Announcement = {
                    id: Date.now(),
                    title: annTitle.trim(),
                    type: annType,
                    occupation: annCategoryOrPrice.trim(),
                    contact: annContact.trim(),
                    desc: annDesc.trim(),
                    posterEmail: currentUser.email.trim().toLowerCase(),
                    posterName: currentUser.bizName || currentUser.name || currentUser.email,
                    posterRole: currentUser.role || 'Member',
                    time: new Date().toLocaleDateString(),
                    media: annMedia,
                    price: annType === 'service' ? annPrice.trim() || undefined : undefined,
                    location: annType === 'service' ? annLocation.trim() || undefined : undefined,
                    deliveryMode: annType === 'service' ? annDeliveryMode.trim() || undefined : undefined,
                    turnaround: annType === 'service' ? annTurnaround.trim() || undefined : undefined,
                    availability: annType === 'service' ? annAvailability.trim() || undefined : undefined,
                    highlights: annType === 'service' && parsedHighlights.length > 0 ? parsedHighlights : undefined,
                    website: annType === 'service' ? annWebsite.trim() || undefined : undefined,
                  };
                  const res = await addAnnouncement(newAnn);
                  setIsPostingAnn(false);
                  if (!res.success) {
                    setAnnError(res.error || 'Failed to publish to database.');
                    return;
                  }
                  setShowAnnModal(false);
                  setAnnTitle('');
                  setAnnCategoryOrPrice('');
                  setAnnDesc('');
                  setAnnMedia([]);
                  setAnnVideoLinkDraft('');
                  setShowAnnVideoLink(false);
                  setAnnPrice('');
                  setAnnLocation('');
                  setAnnDeliveryMode('');
                  setAnnTurnaround('');
                  setAnnAvailability('');
                  setAnnHighlights('');
                  setAnnWebsite('');
                }}
                className="space-y-4"
              >
                <input
                  required
                  value={annTitle}
                  onChange={e => setAnnTitle(e.target.value)}
                  placeholder={annType === 'service' ? 'Service Ad Headline (e.g. Custom ERP & Payroll Setup)' : 'Announcement Title'}
                  className="w-full bg-oc-cream dark:bg-white/5 rounded-xl p-3.5 text-sm outline-none focus:ring-1 focus:ring-oc-gold"
                />
                <input
                  value={annCategoryOrPrice}
                  onChange={e => setAnnCategoryOrPrice(e.target.value)}
                  placeholder={annType === 'service' ? 'Category (e.g. Tech & Software, Design, Accounting)' : 'Role / Category (optional)'}
                  className="w-full bg-oc-cream dark:bg-white/5 rounded-xl p-3.5 text-sm outline-none focus:ring-1 focus:ring-oc-gold"
                />
                <input
                  required
                  value={annContact}
                  onChange={e => setAnnContact(e.target.value)}
                  placeholder="Contact Email or Phone"
                  className="w-full bg-oc-cream dark:bg-white/5 rounded-xl p-3.5 text-sm outline-none focus:ring-1 focus:ring-oc-gold"
                />
                <textarea
                  required
                  value={annDesc}
                  onChange={e => setAnnDesc(e.target.value)}
                  placeholder={annType === 'service' ? 'Describe your service in full, experience, and how clients can reach you...' : 'Details...'}
                  className="w-full bg-oc-cream dark:bg-white/5 rounded-xl p-3.5 text-sm outline-none h-24 resize-none focus:ring-1 focus:ring-oc-gold"
                />

                {annType === 'service' && (
                  <div className="space-y-3 p-3.5 rounded-2xl bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/20">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      Service Details (Optional)
                    </div>

                    <div className="grid sm:grid-cols-2 gap-2.5">
                      <input
                        value={annPrice}
                        onChange={e => setAnnPrice(e.target.value)}
                        placeholder="Price / Rate (e.g. $40/hr or UGX 300k)"
                        className="w-full bg-white dark:bg-oc-navy rounded-xl px-3 py-2.5 text-xs outline-none border border-oc-gold/15 focus:ring-1 focus:ring-oc-gold"
                      />
                      <select
                        value={annDeliveryMode}
                        onChange={e => setAnnDeliveryMode(e.target.value)}
                        className="w-full bg-white dark:bg-oc-navy rounded-xl px-3 py-2.5 text-xs outline-none border border-oc-gold/15 focus:ring-1 focus:ring-oc-gold text-oc-navy dark:text-white"
                      >
                        <option value="">Delivery mode (optional)</option>
                        <option value="In-person">In-person</option>
                        <option value="Remote">Remote</option>
                        <option value="Hybrid">Hybrid</option>
                        <option value="On-site">On-site</option>
                      </select>
                      <input
                        value={annLocation}
                        onChange={e => setAnnLocation(e.target.value)}
                        placeholder="Location (e.g. Kampala, Uganda)"
                        className="w-full bg-white dark:bg-oc-navy rounded-xl px-3 py-2.5 text-xs outline-none border border-oc-gold/15 focus:ring-1 focus:ring-oc-gold"
                      />
                      <input
                        value={annTurnaround}
                        onChange={e => setAnnTurnaround(e.target.value)}
                        placeholder="Turnaround (e.g. 2–3 business days)"
                        className="w-full bg-white dark:bg-oc-navy rounded-xl px-3 py-2.5 text-xs outline-none border border-oc-gold/15 focus:ring-1 focus:ring-oc-gold"
                      />
                      <input
                        value={annAvailability}
                        onChange={e => setAnnAvailability(e.target.value)}
                        placeholder="Availability (e.g. Mon–Sat, 9AM–6PM)"
                        className="w-full bg-white dark:bg-oc-navy rounded-xl px-3 py-2.5 text-xs outline-none border border-oc-gold/15 focus:ring-1 focus:ring-oc-gold"
                      />
                      <input
                        value={annWebsite}
                        onChange={e => setAnnWebsite(e.target.value)}
                        placeholder="Website / booking link (optional)"
                        className="w-full bg-white dark:bg-oc-navy rounded-xl px-3 py-2.5 text-xs outline-none border border-oc-gold/15 focus:ring-1 focus:ring-oc-gold"
                      />
                    </div>

                    <textarea
                      value={annHighlights}
                      onChange={e => setAnnHighlights(e.target.value)}
                      placeholder={"What's included (one item per line)\ne.g. Initial consultation\nCustom setup & handover\n30-day support"}
                      className="w-full bg-white dark:bg-oc-navy rounded-xl px-3 py-2.5 text-xs outline-none h-20 resize-none border border-oc-gold/15 focus:ring-1 focus:ring-oc-gold"
                    />
                  </div>
                )}

                {/* Ad Media Uploader (Photos, Video File, Video Link) */}
                <div className="space-y-2.5 p-3.5 rounded-2xl bg-oc-cream/60 dark:bg-white/5 border border-dashed border-oc-gold/30">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      Photos &amp; Video (Optional)
                    </span>
                    <span className="text-[10px] text-gray-400 tabular-nums">
                      {annMedia.filter(m => m.type === 'image').length}/{MAX_AD_IMAGES} photos
                      {annMedia.filter(m => m.type === 'video').length > 0
                        ? ` · ${annMedia.filter(m => m.type === 'video').length} video`
                        : ''}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="px-3 py-2 rounded-xl bg-white dark:bg-oc-navy border border-oc-gold/25 hover:border-oc-gold text-xs font-semibold text-oc-navy dark:text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors">
                      <Images size={14} className="text-oc-gold" />
                      <span>Add Photos</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        disabled={annMediaProcessing}
                        onChange={async (e) => {
                          const files = Array.from(e.target.files || []) as File[];
                          e.target.value = '';
                          const imageFiles = files.filter(f => f.type.startsWith('image/'));
                          if (imageFiles.length === 0) return;

                          const remaining = MAX_AD_IMAGES - annMedia.filter(m => m.type === 'image').length;
                          if (remaining <= 0) {
                            setAnnError(`You can attach up to ${MAX_AD_IMAGES} photos per ad.`);
                            return;
                          }
                          const batch = imageFiles.slice(0, remaining);
                          setAnnError('');
                          setAnnMediaProcessing(true);
                          try {
                            const added: CommunityMediaItem[] = [];
                            for (let i = 0; i < batch.length; i += 1) {
                              const file = batch[i];
                              setAnnMediaStatus(`Uploading photo ${i + 1} of ${batch.length}...`);
                              const dataUrl = await new Promise<string>(resolve => {
                                compressImageFile(file, 1000, resolve);
                              });
                              const storedUrl = await uploadImageDataUrlToSupabase(dataUrl, 'ad-media', currentUser.email);
                              added.push({
                                id: `adimg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                                type: 'image',
                                url: storedUrl,
                                name: file.name,
                                mimeType: 'image/jpeg'
                              });
                            }
                            setAnnMedia(prev => [...prev, ...added]);
                            if (imageFiles.length > remaining) {
                              setAnnError(`Added first ${remaining} photo${remaining === 1 ? '' : 's'} (limit is ${MAX_AD_IMAGES}).`);
                            }
                          } finally {
                            setAnnMediaProcessing(false);
                            setAnnMediaStatus('');
                          }
                        }}
                      />
                    </label>

                    <label className="px-3 py-2 rounded-xl bg-white dark:bg-oc-navy border border-oc-gold/25 hover:border-oc-gold text-xs font-semibold text-oc-navy dark:text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors">
                      <Video size={14} className="text-oc-gold" />
                      <span>Upload Video</span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,video/*"
                        className="hidden"
                        disabled={annMediaProcessing}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file || !file.type.startsWith('video/')) return;
                          if (file.size > MAX_STORAGE_VIDEO_BYTES) {
                            setAnnError(`Video is ${formatFileSize(file.size)}. Maximum allowed size is ${formatFileSize(MAX_STORAGE_VIDEO_BYTES)}.`);
                            return;
                          }
                          setAnnError('');
                          setAnnMediaProcessing(true);
                          setAnnMediaStatus(`Uploading ${file.name}...`);
                          try {
                            const uploadRes = await uploadCommunityVideoToSupabase(file, currentUser.email);
                            if (uploadRes.url) {
                              setAnnMedia(prev => [
                                ...prev,
                                {
                                  id: `advid_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                                  type: 'video',
                                  url: uploadRes.url,
                                  name: file.name,
                                  mimeType: file.type || 'video/mp4'
                                }
                              ]);
                              return;
                            }
                            if (file.size <= MAX_INLINE_VIDEO_BYTES) {
                              const dataUrl = await new Promise<string>((resolve, reject) => {
                                const reader = new FileReader();
                                reader.onload = () => resolve(String(reader.result || ''));
                                reader.onerror = () => reject(new Error('Failed to read video file'));
                                reader.readAsDataURL(file);
                              });
                              setAnnMedia(prev => [
                                ...prev,
                                {
                                  id: `advid_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                                  type: 'video',
                                  url: dataUrl,
                                  name: file.name,
                                  mimeType: file.type || 'video/mp4'
                                }
                              ]);
                            } else {
                              setAnnError(
                                `"${file.name}" (${formatFileSize(file.size)}) exceeds the 4 MB direct upload limit. Create the public "community-media" Storage bucket for videos up to 50 MB, or paste a YouTube/Vimeo link.`
                              );
                            }
                          } finally {
                            setAnnMediaProcessing(false);
                            setAnnMediaStatus('');
                          }
                        }}
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => setShowAnnVideoLink(prev => !prev)}
                      className="px-3 py-2 rounded-xl bg-white dark:bg-oc-navy border border-oc-gold/25 hover:border-oc-gold text-xs font-semibold text-oc-navy dark:text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Link2 size={14} className="text-oc-gold" />
                      <span>Video Link</span>
                    </button>
                  </div>

                  {showAnnVideoLink && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        inputMode="url"
                        value={annVideoLinkDraft}
                        onChange={e => setAnnVideoLinkDraft(e.target.value)}
                        placeholder="Paste YouTube, Vimeo, or direct .mp4 link..."
                        className="flex-1 bg-white dark:bg-oc-navy border border-oc-gold/20 rounded-xl px-3 py-2 text-xs outline-none focus:border-oc-gold"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const raw = annVideoLinkDraft.trim();
                          if (!raw) return;
                          const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
                          if (!getEmbedVideoUrl(normalized) && !isDirectVideoUrl(normalized)) {
                            setAnnError('Please enter a valid YouTube, Vimeo, or direct .mp4/.webm video link.');
                            return;
                          }
                          setAnnError('');
                          setAnnMedia(prev => [
                            ...prev,
                            {
                              id: `advidurl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                              type: 'video',
                              url: normalized,
                              name: 'Video link'
                            }
                          ]);
                          setAnnVideoLinkDraft('');
                          setShowAnnVideoLink(false);
                        }}
                        className="px-3.5 py-2 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy text-xs font-bold cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  )}

                  {annMediaProcessing && (
                    <div className="flex items-center gap-2 text-xs text-oc-gold font-medium">
                      <Loader2 size={13} className="animate-spin" />
                      <span>{annMediaStatus || 'Processing media...'}</span>
                    </div>
                  )}

                  {annMedia.length > 0 && (
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      {annMedia.map(item => (
                        <div
                          key={item.id}
                          className="relative aspect-[4/3] rounded-xl overflow-hidden bg-oc-navy/10 border border-oc-gold/20"
                        >
                          {item.type === 'image' ? (
                            <img src={item.url} alt={item.name || ''} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full bg-oc-navy flex flex-col items-center justify-center p-2 text-center text-white">
                              <Film size={20} className="text-oc-gold mb-1" />
                              <span className="text-[10px] truncate max-w-full">{item.name || 'Video'}</span>
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => setAnnMedia(prev => prev.filter(m => m.id !== item.id))}
                            className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 hover:bg-red-600 text-white flex items-center justify-center cursor-pointer transition-colors"
                            aria-label="Remove media"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isPostingAnn || annMediaProcessing}
                  className="w-full bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy font-bold py-3.5 rounded-xl shadow-lg flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  {isPostingAnn && <Loader2 size={16} className="animate-spin" />}
                  <span>{isPostingAnn ? 'Publishing...' : (annType === 'service' ? 'Publish Service Ad' : 'Post Announcement')}</span>
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Service Ad Details Modal */}
      <ServiceAdDetailModal
        ad={selectedServiceAd}
        posterUser={selectedServiceAd ? users[(selectedServiceAd.posterEmail || '').trim().toLowerCase()] : undefined}
        otherAdsFromPoster={
          selectedServiceAd
            ? announcements.filter(
                a =>
                  a.type === 'service' &&
                  a.id !== selectedServiceAd.id &&
                  (a.posterEmail || '').trim().toLowerCase() === (selectedServiceAd.posterEmail || '').trim().toLowerCase()
              )
            : []
        }
        currentUser={currentUser}
        isMainAdmin={isMainAdmin}
        onClose={() => setSelectedServiceAd(null)}
        onSelectAd={(nextAd) => setSelectedServiceAd(nextAd)}
        onInquire={(ad) => {
          setActivePage('messages');
          setActiveConversation(ad.posterEmail);
          markThreadAsRead(ad.posterEmail);
          setMessageInput(`Hi, I saw your service ad "${ad.title}" and would like to inquire.`);
        }}
        onBookCall={(u) => {
          setBookingTarget(u);
          setBookingTopic('15-min Discovery Call');
          const tomorrow = new Date();
          tomorrow.setDate(tomorrow.getDate() + 1);
          setBookingDate(tomorrow.toISOString().split('T')[0]);
          setBookingTimeSlot('10:00 AM - 10:30 AM');
          setBookingNotes('');
        }}
        onOpenProfile={openProfileView}
        onOpenLightbox={(ad, index) => setAnnLightbox({ ad, index })}
        onDelete={deleteAnnouncement}
      />

      {/* Service Ad Media Lightbox */}
      <AnimatePresence>
        {annLightbox && Array.isArray(annLightbox.ad.media) && annLightbox.ad.media.length > 0 && (() => {
          const items = annLightbox.ad.media;
          const idx = Math.min(annLightbox.index, items.length - 1);
          const current = items[idx];
          const embedUrl = current?.type === 'video' ? getEmbedVideoUrl(current.url) : null;
          return (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[90] bg-black/92 backdrop-blur-sm flex flex-col p-4 sm:p-6"
              onClick={() => setAnnLightbox(null)}
            >
              <div className="flex items-center justify-between text-white mb-4" onClick={e => e.stopPropagation()}>
                <div className="min-w-0">
                  <div className="font-bold text-sm truncate">{annLightbox.ad.title}</div>
                  <div className="text-[11px] text-gray-300 tabular-nums">
                    {idx + 1} / {items.length} · {annLightbox.ad.posterName}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAnnLightbox(null)}
                  className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  aria-label="Close media viewer"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="flex-1 flex items-center justify-center relative min-h-0" onClick={e => e.stopPropagation()}>
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setAnnLightbox({ ad: annLightbox.ad, index: (idx - 1 + items.length) % items.length })}
                    className="absolute left-1 sm:left-4 z-10 p-2.5 rounded-full bg-black/60 hover:bg-black/80 text-white cursor-pointer"
                    aria-label="Previous media"
                  >
                    <ChevronLeft size={22} />
                  </button>
                )}

                {current.type === 'image' ? (
                  <img
                    src={current.url}
                    alt={current.name || annLightbox.ad.title}
                    className="max-h-full max-w-full object-contain rounded-xl shadow-2xl"
                  />
                ) : embedUrl ? (
                  <iframe
                    src={embedUrl}
                    title={current.name || annLightbox.ad.title}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="w-full max-w-4xl aspect-video rounded-xl bg-black"
                  />
                ) : (
                  <video
                    src={current.url}
                    controls
                    autoPlay
                    playsInline
                    className="max-h-full max-w-full rounded-xl bg-black shadow-2xl"
                  />
                )}

                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setAnnLightbox({ ad: annLightbox.ad, index: (idx + 1) % items.length })}
                    className="absolute right-1 sm:right-4 z-10 p-2.5 rounded-full bg-black/60 hover:bg-black/80 text-white cursor-pointer"
                    aria-label="Next media"
                  >
                    <ChevronRight size={22} />
                  </button>
                )}
              </div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Host Event Modal */}
      <AnimatePresence>
        {showAddEventModal && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowAddEventModal(false)} />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-lg bg-white dark:bg-oc-navy rounded-3xl p-8 shadow-2xl border border-oc-gold/10"
            >
              <h2 className="text-2xl font-serif font-bold mb-6">Host Professional Event</h2>
              <form onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                addEvent({
                  title: fd.get('title') as string,
                  type: fd.get('type') as any,
                  date: fd.get('date') as string,
                  location: fd.get('location') as string,
                  description: fd.get('description') as string,
                });
                setShowAddEventModal(false);
              }} className="space-y-4">
                <input required name="title" placeholder="Event Title (e.g. UX Design Workshop)" className="w-full bg-oc-cream dark:bg-white/5 rounded-xl p-4 text-sm outline-none" />
                <div className="grid grid-cols-2 gap-4">
                  <select name="type" className="bg-oc-cream dark:bg-white/5 rounded-xl p-4 text-sm outline-none appearance-none">
                    <option value="Webinar">Webinar</option>
                    <option value="Meetup">Meetup</option>
                    <option value="Workshop">Workshop</option>
                  </select>
                  <input required name="date" placeholder="Date & Time" className="bg-oc-cream dark:bg-white/5 rounded-xl p-4 text-sm outline-none" />
                </div>
                <input required name="location" placeholder="Location (e.g. Zoom, Sheraton Hotel)" className="w-full bg-oc-cream dark:bg-white/5 rounded-xl p-4 text-sm outline-none" />
                <textarea required name="description" placeholder="What is this event about?" className="w-full bg-oc-cream dark:bg-white/5 rounded-xl p-4 text-sm outline-none h-32" />
                <button className="w-full bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy font-bold py-4 rounded-xl shadow-lg">Schedule Event</button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Post Assignment Modal */}
      <AnimatePresence>
        {assigningStaff && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setAssigningStaff(null)} />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-sm bg-white dark:bg-oc-navy rounded-3xl p-8 shadow-2xl border border-oc-gold/10"
            >
              <h2 className="text-xl font-serif font-bold mb-1">Assign Post</h2>
              <p className="text-xs text-gray-500 mb-6 font-medium">Setting role for {assigningStaff.name}</p>
              
              <div className="flex flex-wrap gap-2 mb-6">
                {['Manager', 'Supervisor', 'Lead', 'Developer', 'Designer', 'Accounts', 'Sales', 'Intern'].map(p => (
                  <button 
                    key={p} 
                    onClick={() => updateStaffPost(assigningStaff.email, p)}
                    className="px-3 py-1.5 bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-full text-[10px] font-bold text-oc-navy dark:text-oc-gold-light hover:bg-oc-gold hover:text-white transition-all capitalize"
                  >
                    {p}
                  </button>
                ))}
              </div>

              <div className="space-y-4">
                <input 
                  type="text" 
                  placeholder="Or type a custom post..." 
                  className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/10 rounded-xl p-4 text-sm outline-none"
                  onKeyDown={e => {
                    if (e.key === 'Enter') updateStaffPost(assigningStaff.email, (e.target as HTMLInputElement).value);
                  }}
                />
                <button 
                  onClick={() => setAssigningStaff(null)}
                  className="w-full py-3 text-sm font-bold text-gray-500 hover:text-oc-navy transition-colors"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Job Application Modal */}
      <AnimatePresence>
        {applyingForJob && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => !isApplying && setApplyingForJob(null)} />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-md bg-white dark:bg-oc-navy rounded-3xl p-8 shadow-2xl border border-oc-gold/10"
            >
              {!isApplying ? (
                <>
                  <h2 className="text-2xl font-serif font-bold mb-1 italic text-oc-navy dark:text-oc-gold-light tracking-tight">Confirm Application</h2>
                  <p className="text-xs text-gray-500 mb-6 font-medium">You are applying for <span className="text-oc-navy dark:text-white font-bold">{applyingForJob.title}</span> at <span className="text-oc-navy dark:text-white font-bold">{applyingForJob.posterName}</span></p>
                  
                  <div className="space-y-6">
                    <div className="bg-oc-cream dark:bg-white/5 p-4 rounded-2xl border border-oc-gold/10">
                      <div className="flex items-center gap-3">
                        {currentUser?.photo || currentUser?.logo ? (
                          <img src={currentUser.photo || currentUser.logo} className="w-10 h-10 rounded-xl object-cover border border-oc-gold/20" alt="" />
                        ) : (
                          <UserCircle className="text-oc-gold" size={40} />
                        )}
                        <div>
                          <div className="text-sm font-bold">{currentUser?.name || currentUser?.bizName}</div>
                          <div className="text-[10px] text-gray-500 uppercase font-black tracking-widest">{currentUser?.occupation || currentUser?.role}</div>
                        </div>
                      </div>
                    </div>

                    <div className="bg-white dark:bg-white/10 p-4 rounded-2xl border border-oc-gold/5">
                      <div className="flex items-center gap-3">
                        <input 
                          type="checkbox" 
                          id="resume" 
                          checked={attachResume} 
                          onChange={e => setAttachResume(e.target.checked)}
                          className="w-5 h-5 accent-oc-gold"
                        />
                        <label htmlFor="resume" className="text-sm font-medium cursor-pointer">
                          Attach my professional profile (Resume)
                        </label>
                      </div>
                      {attachResume && (
                        <div className="mt-2 text-[10px] text-gray-500">
                          Your profile details and CV will be shared. 
                          <button 
                            onClick={() => { setApplyingForJob(null); setActivePage('card'); }}
                            className="text-oc-gold ml-1 hover:underline inline-flex items-center gap-0.5"
                          >
                            Edit Resume <Settings size={10} />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex gap-4">
                      <button 
                        onClick={() => setApplyingForJob(null)}
                        className="flex-1 py-4 text-sm font-bold text-gray-500 hover:text-oc-navy transition-colors"
                      >
                        Cancel
                      </button>
                      <button 
                        onClick={() => {
                          setIsApplying(true);
                          setTimeout(() => {
                            addNotificationTo(applyingForJob.posterEmail, {
                              type: 'job',
                              text: `New application: ${applyingForJob.title}`,
                              sub: `Candidate: ${currentUser?.name || currentUser?.email}`
                            });
                            // Also send a formal message to the poster
                            let applicationText = `Hello, I've just applied for the "${applyingForJob.title}" position. `;
                            if (attachResume && currentUser?.resumeContent) {
                              applicationText += `\n\n--- Shared Profile Summary ---\n${currentUser.resumeContent.slice(0, 300)}${currentUser.resumeContent.length > 300 ? '...' : ''}`;
                            } else if (attachResume) {
                              applicationText += `Please find my profile attached.`;
                            }
                            
                            sendMessage(applyingForJob.posterEmail, applicationText, { notify: false });
                            createJobApplication(applyingForJob);
                            
                            setIsApplying(false);
                            setApplyingForJob(null);
                            addNotificationTo(currentUser!.email, {
                              type: 'account',
                              text: `Application Sent!`,
                              sub: `Successfully applied to ${applyingForJob.posterName}`
                            });
                          }, 1500);
                        }}
                        className="flex-1 bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy font-bold py-4 rounded-2xl shadow-lg hover:scale-105 active:scale-95 transition-all"
                      >
                        Submit 
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="py-12 text-center space-y-6">
                  <motion.div 
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
                    className="w-16 h-16 border-4 border-oc-gold border-t-transparent rounded-full mx-auto"
                  />
                  <div>
                    <h3 className="text-xl font-serif font-bold">Submitting Application...</h3>
                    <p className="text-sm text-gray-500">Preparing your credentials for {applyingForJob.posterName}</p>
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* AI Document Verification Modal */}
      <AIDocumentVerificationModal
        isOpen={showProfileVerificationForm}
        onClose={() => setShowProfileVerificationForm(false)}
        currentUser={currentUser}
        onVerificationComplete={handleVerificationCompleted}
      />

      {/* Appointment / Discovery Call Booking Modal */}
      <AnimatePresence>
        {bookingTarget && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }} 
              className="absolute inset-0 bg-black/70 backdrop-blur-md" 
              onClick={() => { setBookingTarget(null); setBookingSuccess(null); }} 
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }} 
              animate={{ scale: 1, opacity: 1, y: 0 }} 
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative w-full max-w-lg bg-white dark:bg-oc-navy rounded-3xl p-6 sm:p-8 shadow-2xl border border-oc-gold/20 max-h-[90vh] overflow-y-auto"
            >
              {!bookingSuccess ? (
                <>
                  <div className="flex items-center justify-between pb-4 mb-6 border-b border-oc-gold/10">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 bg-oc-gold/10 rounded-2xl flex items-center justify-center text-oc-gold border border-oc-gold/20">
                        <CalendarDays size={24} />
                      </div>
                      <div>
                        <h2 className="text-xl font-serif font-bold text-oc-navy dark:text-oc-gold-light">
                          Book Discovery Call
                        </h2>
                        <p className="text-xs text-gray-500">
                          Schedule a meeting with <span className="text-oc-gold font-bold">{bookingTarget.bizName || bookingTarget.name || bookingTarget.email}</span>
                        </p>
                      </div>
                    </div>
                    <button 
                      onClick={() => setBookingTarget(null)} 
                      className="text-gray-400 hover:text-oc-navy dark:hover:text-white p-2"
                    >
                      <X size={20} />
                    </button>
                  </div>

                  {/* Target Summary Card */}
                  <div className="bg-oc-cream/50 dark:bg-white/5 p-4 rounded-2xl border border-oc-gold/10 flex items-center gap-4 mb-6">
                    <img 
                      src={bookingTarget.photo || bookingTarget.logo || 'https://via.placeholder.com/48'} 
                      className="w-12 h-12 rounded-xl object-cover border border-oc-gold/20" 
                      alt="" 
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-sm text-oc-navy dark:text-white truncate">
                        {bookingTarget.bizName || bookingTarget.name}
                      </div>
                      <div className="text-xs text-gray-500 truncate">
                        {bookingTarget.speciality || bookingTarget.occupation || bookingTarget.role}
                      </div>
                    </div>
                    <Badge className="bg-oc-gold/10 text-oc-gold shrink-0">
                      {bookingTarget.role}
                    </Badge>
                  </div>

                  <form 
                    onSubmit={(e) => {
                      e.preventDefault();
                      const appt = bookAppointment({
                        hostEmail: bookingTarget.email,
                        hostName: bookingTarget.bizName || bookingTarget.name || bookingTarget.email,
                        topic: bookingTopic,
                        date: bookingDate || new Date(Date.now() + 86400000).toISOString().split('T')[0],
                        timeSlot: bookingTimeSlot,
                        notes: bookingNotes
                      });
                      setBookingSuccess(appt);
                    }} 
                    className="space-y-5"
                  >
                    {/* Meeting Topic / Purpose */}
                    <div>
                      <label className="block text-xs font-extrabold uppercase tracking-widest text-oc-gold mb-2">
                        Select Call Purpose
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          '15-min Discovery Call',
                          '30-min Consultation',
                          'Business Partnership',
                          'Career & Hiring Inquiry'
                        ].map(topic => (
                          <button
                            key={topic}
                            type="button"
                            onClick={() => setBookingTopic(topic)}
                            className={`p-3 rounded-xl text-left text-xs font-bold transition-all border ${
                              bookingTopic === topic 
                                ? 'bg-oc-navy text-oc-gold border-oc-gold dark:bg-oc-gold dark:text-oc-navy shadow-md' 
                                : 'bg-oc-cream/40 dark:bg-white/5 border-oc-gold/10 hover:border-oc-gold/30 text-gray-700 dark:text-gray-300'
                            }`}
                          >
                            {topic}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Date Selection */}
                    <div>
                      <label className="block text-xs font-extrabold uppercase tracking-widest text-oc-gold mb-2">
                        Select Date
                      </label>
                      <div className="space-y-2">
                        <input 
                          type="date"
                          required
                          min={new Date().toISOString().split('T')[0]}
                          value={bookingDate}
                          onChange={(e) => setBookingDate(e.target.value)}
                          className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/15 rounded-xl p-3.5 text-sm outline-none focus:ring-2 focus:ring-oc-gold text-oc-navy dark:text-white"
                        />
                        {/* Quick Day Chips */}
                        <div className="flex gap-2">
                          {[
                            { label: 'Tomorrow', daysToAdd: 1 },
                            { label: 'In 2 Days', daysToAdd: 2 },
                            { label: 'In 3 Days', daysToAdd: 3 },
                          ].map(btn => {
                            const d = new Date();
                            d.setDate(d.getDate() + btn.daysToAdd);
                            const dateStr = d.toISOString().split('T')[0];
                            const isSel = bookingDate === dateStr;
                            return (
                              <button
                                key={btn.label}
                                type="button"
                                onClick={() => setBookingDate(dateStr)}
                                className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all ${
                                  isSel ? 'bg-oc-gold text-oc-navy' : 'bg-oc-gold/10 text-oc-gold hover:bg-oc-gold/20'
                                }`}
                              >
                                {btn.label} ({d.toLocaleDateString([], { month: 'short', day: 'numeric' })})
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Time Slot Selection */}
                    <div>
                      <label className="block text-xs font-extrabold uppercase tracking-widest text-oc-gold mb-2">
                        Select Time Slot
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {[
                          '09:00 AM - 09:30 AM',
                          '10:00 AM - 10:30 AM',
                          '11:30 AM - 12:00 PM',
                          '02:00 PM - 02:30 PM',
                          '03:30 PM - 04:00 PM',
                          '05:00 PM - 05:30 PM'
                        ].map(slot => (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => setBookingTimeSlot(slot)}
                            className={`p-2.5 rounded-xl text-center text-xs font-bold transition-all border ${
                              bookingTimeSlot === slot 
                                ? 'bg-oc-gold text-oc-navy border-oc-gold shadow-md font-extrabold' 
                                : 'bg-oc-cream/30 dark:bg-white/5 border-oc-gold/10 hover:border-oc-gold/30 text-gray-700 dark:text-gray-300'
                            }`}
                          >
                            <Clock size={12} className="inline mr-1 opacity-70" />
                            {slot.split(' - ')[0]}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Notes */}
                    <div>
                      <label className="block text-xs font-extrabold uppercase tracking-widest text-oc-gold mb-2">
                        Meeting Notes / Agenda (Optional)
                      </label>
                      <textarea
                        placeholder="Share any topics or context you want to cover..."
                        value={bookingNotes}
                        onChange={(e) => setBookingNotes(e.target.value)}
                        className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/15 rounded-xl p-3 text-xs outline-none focus:ring-2 focus:ring-oc-gold h-20 text-oc-navy dark:text-white placeholder-gray-400"
                      />
                    </div>

                    <div className="pt-2 flex gap-3">
                      <button
                        type="button"
                        onClick={() => setBookingTarget(null)}
                        className="flex-1 py-3 text-xs font-bold text-gray-400 hover:text-gray-600 dark:hover:text-white"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="flex-[2] bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy font-black py-3.5 rounded-2xl shadow-xl hover:scale-[1.02] active:scale-95 transition-all text-xs flex items-center justify-center gap-2"
                      >
                        <CalendarDays size={16} />
                        Confirm & Book Call
                      </button>
                    </div>
                  </form>
                </>
              ) : (
                <div className="py-6 text-center space-y-6">
                  <motion.div 
                    initial={{ scale: 0 }} 
                    animate={{ scale: 1 }} 
                    className="w-20 h-20 bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 rounded-full mx-auto flex items-center justify-center shadow-lg"
                  >
                    <CheckCircle size={48} />
                  </motion.div>
                  <div className="space-y-2">
                    <h3 className="text-2xl font-serif font-bold text-oc-navy dark:text-oc-gold-light">
                      Discovery Call Scheduled!
                    </h3>
                    <p className="text-xs text-gray-500 max-w-sm mx-auto">
                      A meeting request has been dispatched to <span className="font-bold text-oc-navy dark:text-white">{bookingSuccess.hostName}</span>. Details have also been saved to your chat messages.
                    </p>
                  </div>

                  <div className="bg-oc-cream/80 dark:bg-white/5 p-4 rounded-2xl border border-oc-gold/20 text-left space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-gray-400 uppercase font-bold">Topic:</span>
                      <span className="font-bold">{bookingSuccess.topic}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400 uppercase font-bold">Date:</span>
                      <span className="font-bold">{bookingSuccess.date}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400 uppercase font-bold">Time Slot:</span>
                      <span className="font-bold">{bookingSuccess.timeSlot}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400 uppercase font-bold">Status:</span>
                      <Badge className="bg-green-100 text-green-700">Scheduled</Badge>
                    </div>
                  </div>

                  <div className="flex gap-3 pt-2">
                    <button
                      onClick={() => {
                        const targetEmail = bookingSuccess.hostEmail;
                        setBookingTarget(null);
                        setBookingSuccess(null);
                        setActivePage('messages');
                        setActiveConversation(targetEmail);
                      }}
                      className="flex-1 bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy font-bold py-3.5 rounded-2xl text-xs shadow-md flex items-center justify-center gap-2"
                    >
                      <MessageSquare size={16} />
                      Open Chat Thread
                    </button>
                    <button
                      onClick={() => {
                        setBookingTarget(null);
                        setBookingSuccess(null);
                      }}
                      className="flex-1 bg-oc-cream dark:bg-white/10 text-gray-700 dark:text-white font-bold py-3.5 rounded-2xl text-xs hover:bg-oc-gold/20"
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* My Scheduled Meetings / Discovery Calls Modal */}
      <AnimatePresence>
        {showMyBookingsModal && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }} 
              className="absolute inset-0 bg-black/70 backdrop-blur-md" 
              onClick={() => setShowMyBookingsModal(false)} 
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }} 
              animate={{ scale: 1, opacity: 1 }} 
              exit={{ scale: 0.9, opacity: 0 }}
              className="relative w-full max-w-2xl bg-white dark:bg-oc-navy rounded-3xl p-6 sm:p-8 shadow-2xl border border-oc-gold/20 max-h-[85vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between pb-4 mb-6 border-b border-oc-gold/10">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-oc-gold/10 rounded-xl flex items-center justify-center text-oc-gold">
                    <CalendarDays size={22} />
                  </div>
                  <div>
                    <h2 className="text-xl font-serif font-bold text-oc-navy dark:text-oc-gold-light">
                      Discovery Calls & Bookings
                    </h2>
                    <p className="text-xs text-gray-500">
                      Manage your scheduled 1-on-1 calls and meetings
                    </p>
                  </div>
                </div>
                <button onClick={() => setShowMyBookingsModal(false)} className="text-gray-400 hover:text-white p-2">
                  <X size={20} />
                </button>
              </div>

              {/* Bookings List */}
              {appointments.filter(a => a.hostEmail === currentUser?.email || a.bookerEmail === currentUser?.email).length > 0 ? (
                <div className="space-y-4">
                  {appointments
                    .filter(a => a.hostEmail === currentUser?.email || a.bookerEmail === currentUser?.email)
                    .map(appt => {
                      const isHost = appt.hostEmail === currentUser?.email;
                      const otherPartyEmail = isHost ? appt.bookerEmail : appt.hostEmail;
                      const otherPartyName = isHost ? appt.bookerName : appt.hostName;

                      return (
                        <div key={appt.id} className="p-4 bg-oc-cream/40 dark:bg-white/5 rounded-2xl border border-oc-gold/10 hover:border-oc-gold/30 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-2">
                              <Badge className={isHost ? "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300" : "bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300"}>
                                {isHost ? 'Host' : 'Booker'}
                              </Badge>
                              <Badge className={appt.status === 'Scheduled' ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}>
                                {appt.status}
                              </Badge>
                              <span className="text-xs font-extrabold text-oc-navy dark:text-white">{appt.topic}</span>
                            </div>
                            <div className="text-xs text-gray-600 dark:text-gray-300 flex items-center gap-2">
                              <Users size={14} className="text-oc-gold" />
                              <span>With: <strong className="text-oc-navy dark:text-white">{otherPartyName}</strong> ({otherPartyEmail})</span>
                            </div>
                            <div className="text-xs text-gray-500 flex items-center gap-3">
                              <span className="flex items-center gap-1"><Calendar size={12} className="text-oc-gold" /> {appt.date}</span>
                              <span className="flex items-center gap-1"><Clock size={12} className="text-oc-gold" /> {appt.timeSlot}</span>
                            </div>
                            {appt.notes && (
                              <div className="text-[11px] text-gray-400 italic bg-black/5 dark:bg-white/5 p-2 rounded-lg mt-1">
                                "{appt.notes}"
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() => {
                                setShowMyBookingsModal(false);
                                setActivePage('messages');
                                setActiveConversation(otherPartyEmail);
                              }}
                              className="px-3.5 py-2 bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy rounded-xl text-xs font-bold hover:scale-105 transition-all flex items-center gap-1.5"
                            >
                              <MessageSquare size={14} />
                              Chat
                            </button>
                            {appt.status === 'Scheduled' && (
                              <button
                                onClick={() => cancelAppointment(appt.id)}
                                className="px-3 py-2 bg-red-100 text-red-600 hover:bg-red-200 dark:bg-red-900/30 dark:text-red-400 rounded-xl text-xs font-bold transition-all"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              ) : (
                <div className="text-center py-12 bg-oc-cream/20 dark:bg-white/5 rounded-2xl border border-dashed border-oc-gold/15">
                  <CalendarDays size={48} className="mx-auto text-oc-gold/30 mb-3" />
                  <h3 className="text-base font-bold text-gray-500">No Calls or Meetings Booked Yet</h3>
                  <p className="text-xs text-gray-400 mt-1 max-w-xs mx-auto">
                    You can book discovery calls directly from any business or employee card in the network!
                  </p>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Admin Document Preview Modal */}
      <AnimatePresence>
        {adminDocPreview && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/75 backdrop-blur-md" onClick={() => setAdminDocPreview(null)} />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 0 }}
              className="relative w-full max-w-3xl bg-white dark:bg-oc-navy rounded-3xl p-6 sm:p-8 shadow-2xl border border-oc-gold/20 overflow-hidden z-10 max-h-[90vh] flex flex-col justify-between"
            >
              <div className="flex items-center justify-between border-b border-oc-gold/10 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-oc-gold/10 flex items-center justify-center text-oc-gold font-serif font-bold text-base">
                    {(adminDocPreview.user.name || adminDocPreview.user.email).charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="text-base font-serif font-bold text-oc-navy dark:text-oc-gold-light">
                      Identity Document Inspection
                    </h3>
                    <p className="text-xs text-gray-500">
                      {adminDocPreview.user.name || adminDocPreview.user.email} • {adminDocPreview.user.verificationType || 'National Document'}
                    </p>
                  </div>
                </div>

                <button 
                  onClick={() => setAdminDocPreview(null)}
                  className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-white/10 text-gray-400"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Image viewer */}
              <div className="my-4 flex-1 bg-black/90 rounded-2xl p-4 flex items-center justify-center overflow-hidden border border-oc-gold/20 max-h-[50vh]">
                {adminDocPreview.user.verificationDoc ? (
                  <img
                    src={adminDocPreview.user.verificationDoc}
                    alt="Document"
                    className="max-w-full max-h-full object-contain rounded-lg shadow-lg"
                  />
                ) : (
                  <div className="text-gray-400 text-xs italic">No document image available</div>
                )}
              </div>

              {/* Modal footer controls */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2 border-t border-oc-gold/10">
                <div className="text-xs text-gray-500">
                  User email: <span className="font-bold text-oc-navy dark:text-white">{adminDocPreview.user.email}</span>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  {!adminDocPreview.user.isVerified ? (
                    <>
                      <button
                        onClick={() => {
                          toggleUserVerified(adminDocPreview.user.email, true, 'Approved after document inspection');
                          setAdminDocPreview(null);
                        }}
                        className="flex-1 sm:flex-none px-5 py-2.5 bg-green-600 text-white rounded-xl text-xs font-bold shadow hover:bg-green-700 transition-all flex items-center justify-center gap-1.5"
                      >
                        <Check size={16} /> Approve & Grant Verified Badge
                      </button>
                      <button
                        onClick={() => {
                          const target = adminDocPreview.user;
                          setAdminDocPreview(null);
                          setDeclineReasonModal({ email: target.email, name: target.name || target.email });
                          setDeclineReasonInput('');
                        }}
                        className="flex-1 sm:flex-none px-5 py-2.5 bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                      >
                        <X size={16} /> Decline
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => {
                        toggleUserVerified(adminDocPreview.user.email, false, 'Revoked by admin');
                        setAdminDocPreview(null);
                      }}
                      className="w-full sm:w-auto px-5 py-2.5 bg-red-500/10 text-red-600 dark:text-red-400 rounded-xl text-xs font-bold transition-all"
                    >
                      Revoke Badge
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Decline Reason Modal */}
      <AnimatePresence>
        {declineReasonModal && (
          <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setDeclineReasonModal(null)} />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative w-full max-w-md bg-white dark:bg-oc-navy rounded-3xl p-6 shadow-2xl border border-oc-gold/20 space-y-5 z-10"
            >
              <div className="flex items-center justify-between border-b border-oc-gold/10 pb-3">
                <h3 className="text-base font-serif font-bold text-oc-navy dark:text-oc-gold-light">
                  Decline Verification Request
                </h3>
                <button onClick={() => setDeclineReasonModal(null)} className="text-gray-400 hover:text-white">
                  <X size={18} />
                </button>
              </div>

              <p className="text-xs text-gray-500">
                Please enter feedback for <strong className="text-oc-navy dark:text-white">{declineReasonModal.name}</strong> explaining why the identity document was declined.
              </p>

              <textarea
                value={declineReasonInput}
                onChange={e => setDeclineReasonInput(e.target.value)}
                placeholder="e.g. Document image was blurred, or ID name does not match profile name."
                className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/15 rounded-xl p-3 text-xs outline-none text-oc-navy dark:text-white h-24"
              />

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeclineReasonModal(null)}
                  className="flex-1 py-2.5 text-xs font-bold text-gray-500 hover:text-oc-navy dark:hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const reason = declineReasonInput.trim() || 'Document verification declined by administrator.';
                    toggleUserVerified(declineReasonModal.email, false, reason);
                    setDeclineReasonModal(null);
                  }}
                  className="flex-1 bg-red-600 text-white font-bold py-2.5 rounded-xl text-xs shadow hover:bg-red-700 transition-all"
                >
                  Decline Request
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Guest Sign-In Prompt Modal */}
      <AnimatePresence>
        {guestPromptAction && !currentUser && (
          <div className="fixed inset-0 z-[90] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/65 backdrop-blur-sm"
              onClick={() => setGuestPromptAction(null)}
            />
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              role="dialog"
              aria-modal="true"
              className="relative w-full max-w-sm bg-white dark:bg-oc-navy rounded-3xl p-7 shadow-2xl border border-oc-gold/25 text-center space-y-5"
            >
              <button
                type="button"
                onClick={() => setGuestPromptAction(null)}
                aria-label="Close sign in prompt"
                className="absolute top-4 right-4 p-1.5 rounded-full text-gray-400 hover:text-oc-navy dark:hover:text-white hover:bg-oc-gold/10 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>

              <div className="w-14 h-14 bg-oc-gold/15 text-oc-gold rounded-2xl flex items-center justify-center mx-auto">
                <Lock size={26} />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-xl font-serif font-bold text-oc-navy dark:text-oc-gold-light">
                  Sign in required
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                  You&apos;re browsing in Guest Mode. Sign in or create a free account to {guestPromptAction}.
                </p>
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => exitGuestToAuth('login')}
                  className="w-full py-3 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy font-bold text-xs shadow-md hover:opacity-90 transition-opacity cursor-pointer"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => exitGuestToAuth('signup')}
                  className="w-full py-3 rounded-xl bg-oc-gold/10 hover:bg-oc-gold/20 text-oc-navy dark:text-oc-gold border border-oc-gold/25 font-bold text-xs transition-colors cursor-pointer"
                >
                  Create Free Account
                </button>
                <button
                  type="button"
                  onClick={() => setGuestPromptAction(null)}
                  className="w-full py-2 text-xs font-semibold text-gray-400 hover:text-oc-navy dark:hover:text-white transition-colors cursor-pointer"
                >
                  Keep Browsing as Guest
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Terms & Conditions Modal (Main App) */}
      <TermsAndConditionsModal
        isOpen={showTermsModal}
        onClose={() => setShowTermsModal(false)}
        alreadyAccepted={acceptedPrivacy}
      />

      {/* Privacy Policy Modal (Main App) */}
      <PrivacyPolicyModal
        isOpen={showPrivacyModal}
        onClose={() => setShowPrivacyModal(false)}
        alreadyAccepted={acceptedPrivacy}
      />
    </div>
  );
}
