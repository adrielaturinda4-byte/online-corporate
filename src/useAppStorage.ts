import { useState, useEffect, useRef } from 'react';
import { 
  User, 
  Announcement, 
  Job, 
  Notification, 
  Message, 
  JobSearchHistory, 
  CommunityPost, 
  CommunityMediaItem,
  ProfessionalEvent, 
  JobApplication, 
  ApplicationStatus, 
  Appointment,
  Suggestion,
  SuggestionCategory,
  SuggestionStatus,
  SuggestionUrgency
} from './types';
import { serializeCommunityMedia } from './lib/communityMedia';
import { 
  supabase, 
  signOutFromSupabase, 
  updateUserMetadataInSupabase, 
  fetchProfilesFromSupabase, 
  fetchProfileByEmailFromSupabase,
  upsertProfileToSupabase,
  deleteProfileFromSupabase,
  fetchMessagesFromSupabase,
  sendMessageToSupabase,
  markMessagesAsReadInSupabase,
  subscribeToMessages,
  subscribeToPresence,
  fetchJobsFromSupabase,
  createJobInSupabase,
  deleteJobFromSupabase,
  fetchApplicationsFromSupabase,
  createApplicationInSupabase,
  updateApplicationStatusInSupabase,
  fetchEventsFromSupabase,
  createEventInSupabase,
  toggleEventRsvpInSupabase,
  deleteEventFromSupabase,
  fetchCommunityPostsFromSupabase,
  createCommunityPostInSupabase,
  togglePostLikeInSupabase,
  deleteCommunityPostFromSupabase,
  fetchSuggestionsFromSupabase,
  createSuggestionInSupabase,
  updateSuggestionStatusInSupabase,
  deleteSuggestionFromSupabase,
  fetchAppointmentsFromSupabase,
  createAppointmentInSupabase,
  updateAppointmentStatusInSupabase,
  fetchAnnouncementsFromSupabase,
  createAnnouncementInSupabase,
  deleteAnnouncementFromSupabase,
  fetchNotificationsFromSupabase,
  createNotificationInSupabase,
  broadcastNotificationsInSupabase,
  markNotificationsReadInSupabase,
  deleteNotificationFromSupabase,
  clearAllNotificationsInSupabase,
  fetchSearchHistoryFromSupabase,
  saveSearchHistoryInSupabase,
  clearSearchHistoryInSupabase,
  rateUserInSupabase,
  endorseSkillInSupabase,
  updateStaffAssignmentInSupabase,
  adminUpdateUserInSupabase,
  incrementProfileViewInSupabase
} from './lib/supabase';

function clearLegacyLocalAppData() {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (
        k.startsWith('oc_') &&
        k !== 'oc_dark' // keep only UI theme preference
      ) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach(k => localStorage.removeItem(k));
  } catch {
    // Ignore storage access errors
  }
}

function mergeProfileWithMetadata(dbProfile: User | null | undefined, meta: Record<string, any>, email: string): User {
  const cleanEmail = email.trim().toLowerCase();
  const metaUpdatedAt = typeof meta?.updatedAt === 'number' ? meta.updatedAt : 0;
  const dbUpdatedAt = typeof dbProfile?.updatedAt === 'number' ? dbProfile.updatedAt : 0;
  const preferMetaExtra = metaUpdatedAt > dbUpdatedAt;

  const metaPortfolio = Array.isArray(meta?.portfolio) ? meta.portfolio : undefined;
  const dbPortfolio = Array.isArray(dbProfile?.portfolio) ? dbProfile.portfolio : undefined;
  const metaServices = Array.isArray(meta?.services) ? meta.services : undefined;
  const dbServices = Array.isArray(dbProfile?.services) ? dbProfile.services : undefined;

  if (!dbProfile) {
    return {
      email: cleanEmail,
      name: meta?.name || meta?.full_name || '',
      bizName: meta?.bizName || '',
      role: (meta?.role as any) || 'Employee',
      occupation: meta?.occupation || '',
      speciality: meta?.speciality || '',
      location: meta?.location || '',
      description: meta?.description || '',
      industry: meta?.industry || '',
      website: meta?.website || '',
      skills: meta?.skills || '',
      contact: meta?.contact || '',
      business: meta?.business || '',
      resumeContent: meta?.resumeContent || '',
      openToWork: meta?.openToWork ?? true,
      portfolio: metaPortfolio || [],
      services: metaServices || [],
      photo: meta?.avatar_url || meta?.picture || '',
      logo: meta?.avatar_url || meta?.picture || '',
      assignedPost: meta?.assignedPost || '',
      assignedBiz: meta?.assignedBiz || '',
      verificationType: meta?.verificationType || '',
      verificationReason: meta?.verificationReason || '',
      verifiedAt: meta?.verifiedAt || '',
      // Never trust privileged flags from user-editable auth metadata
      isVerified: false,
      isAdmin: false,
      onboardingCompleted: Boolean(meta?.onboardingCompleted),
      updatedAt: metaUpdatedAt || Date.now(),
    };
  }

  return {
    ...dbProfile,
    email: cleanEmail,
    name: dbProfile.name || meta?.name || meta?.full_name || '',
    bizName: dbProfile.bizName ?? meta?.bizName ?? '',
    role: dbProfile.role || (meta?.role as any) || 'Employee',
    occupation: dbProfile.occupation ?? meta?.occupation ?? '',
    speciality: dbProfile.speciality ?? meta?.speciality ?? '',
    location: dbProfile.location ?? meta?.location ?? '',
    description: dbProfile.description ?? meta?.description ?? '',
    photo: dbProfile.photo || meta?.avatar_url || meta?.picture || '',
    logo: dbProfile.logo || dbProfile.photo || meta?.avatar_url || meta?.picture || '',
    // Always trust database row only for verification and admin privileges
    isVerified: Boolean(dbProfile.isVerified),
    isAdmin: Boolean(dbProfile.isAdmin),
    contact: (preferMetaExtra ? meta?.contact : undefined) || dbProfile.contact || meta?.contact || '',
    skills: (preferMetaExtra ? meta?.skills : undefined) || dbProfile.skills || meta?.skills || '',
    business: (preferMetaExtra ? meta?.business : undefined) || dbProfile.business || meta?.business || '',
    industry: (preferMetaExtra ? meta?.industry : undefined) || dbProfile.industry || meta?.industry || '',
    website: (preferMetaExtra ? meta?.website : undefined) || dbProfile.website || meta?.website || '',
    banner: (preferMetaExtra ? meta?.banner : undefined) || dbProfile.banner || meta?.banner || '',
    resumeContent: (preferMetaExtra ? meta?.resumeContent : undefined) || dbProfile.resumeContent || meta?.resumeContent || '',
    openToWork: preferMetaExtra
      ? (meta?.openToWork ?? dbProfile.openToWork ?? true)
      : (dbProfile.openToWork ?? meta?.openToWork ?? true),
    portfolio: (preferMetaExtra && metaPortfolio?.length)
      ? metaPortfolio
      : (dbPortfolio?.length ? dbPortfolio : (metaPortfolio || [])),
    services: (preferMetaExtra && metaServices?.length)
      ? metaServices
      : (dbServices?.length ? dbServices : (metaServices || [])),
    assignedPost: dbProfile.assignedPost || meta?.assignedPost || '',
    assignedBiz: dbProfile.assignedBiz || meta?.assignedBiz || '',
    verificationType: dbProfile.verificationType || meta?.verificationType || '',
    verificationReason: dbProfile.verificationReason || meta?.verificationReason || '',
    verifiedAt: dbProfile.verifiedAt || meta?.verifiedAt || '',
    onboardingCompleted: Boolean(dbProfile.onboardingCompleted || meta?.onboardingCompleted),
    updatedAt: Math.max(dbUpdatedAt, metaUpdatedAt) || undefined,
  };
}

export function useAppStorage() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [users, setUsers] = useState<Record<string, User>>({});
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [events, setEvents] = useState<ProfessionalEvent[]>([]);
  const [communityPosts, setCommunityPosts] = useState<CommunityPost[]>([]);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [messages, setMessages] = useState<Record<string, Message[]>>({});
  const [onlineUsers, setOnlineUsers] = useState<string[]>([]);
  const [lastSeenByEmail, setLastSeenByEmail] = useState<Record<string, number>>({});
  const [searchHistory, setSearchHistory] = useState<JobSearchHistory[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);
  const [needsRoleOnboarding, setNeedsRoleOnboarding] = useState(false);

  const usersRef = useRef<Record<string, User>>({});
  const currentUserRef = useRef<User | null>(null);
  usersRef.current = users;
  currentUserRef.current = currentUser;

  useEffect(() => {
    // Remove legacy localStorage data caches so Supabase DB is always the source of truth
    clearLegacyLocalAppData();

    const syncSupabaseAuthUser = async (authUser: any, isAuthUpdate = false) => {
      if (!authUser?.email) return;
      const supEmail = authUser.email.trim().toLowerCase();
      const meta = authUser.user_metadata || {};

      // On USER_UPDATED (triggered right after updateCurrentUser calls supabase.auth.updateUser),
      // keep the newly saved in-memory user rather than overwriting with auth metadata.
      if (isAuthUpdate && currentUserRef.current?.email?.trim().toLowerCase() === supEmail) {
        return;
      }

      let dbProfile: User | null | undefined = usersRef.current[supEmail];
      if (!dbProfile) {
        dbProfile = await fetchProfileByEmailFromSupabase(supEmail);
      }

      const syncedUser = mergeProfileWithMetadata(dbProfile, meta, supEmail);

      usersRef.current = { ...usersRef.current, [supEmail]: syncedUser };
      setUsers(prev => ({ ...prev, [supEmail]: syncedUser }));
      currentUserRef.current = syncedUser;
      setCurrentUser(syncedUser);

      const isGoogleProvider =
        authUser?.app_metadata?.provider === 'google' ||
        (Array.isArray(authUser?.app_metadata?.providers) && authUser.app_metadata.providers.includes('google')) ||
        (Array.isArray(authUser?.identities) && authUser.identities.some((i: any) => i.provider === 'google'));

      const hasCompletedOnboarding = Boolean(
        syncedUser.onboardingCompleted ||
        meta?.onboardingCompleted ||
        meta?.role ||
        (syncedUser.role && syncedUser.role !== 'Employee') ||
        syncedUser.bizName ||
        syncedUser.occupation ||
        syncedUser.speciality ||
        syncedUser.location ||
        syncedUser.description ||
        syncedUser.business ||
        syncedUser.industry
      );

      if (!isAuthUpdate) {
        setNeedsRoleOnboarding(Boolean(isGoogleProvider && !hasCompletedOnboarding));
      }

      // Only create initial profile row if no record existed in public.profiles yet
      if (!dbProfile && !isAuthUpdate) {
        upsertProfileToSupabase(syncedUser).catch(() => {});
      }
    };

    let cancelled = false;

    // Resolve session quickly (capped at 2.5s) so the app always opens instead of hanging on 30 MB of data
    Promise.race([
      supabase.auth.getSession().then(async ({ data: { session } }) => {
        if (!cancelled && session?.user?.email) {
          await syncSupabaseAuthUser(session.user, false);
        }
      }).catch(() => {}),
      new Promise<void>(resolve => {
        window.setTimeout(resolve, 2500);
      })
    ]).finally(() => {
      if (!cancelled) setIsLoading(false);
    });

    // Load all tables from Supabase in the background without blocking first paint
    fetchProfilesFromSupabase().then(remoteProfiles => {
      if (cancelled) return;
      if (remoteProfiles && remoteProfiles.length > 0) {
        setUsers(prev => {
          const merged = { ...prev };
          remoteProfiles.forEach(p => {
            const key = (p.email || (p.id ? `public:${p.id}` : '')).trim().toLowerCase();
            if (!key) return;
            const existing = merged[key];
            if (!existing) {
              merged[key] = p;
            } else {
              const existingIsNewer = Boolean(existing.updatedAt && p.updatedAt && existing.updatedAt > p.updatedAt);
              merged[key] = existingIsNewer
                ? { ...p, ...existing }
                : {
                    ...existing,
                    ...p,
                    contact: p.contact || existing.contact || '',
                    skills: p.skills || existing.skills || '',
                    business: p.business || existing.business || '',
                    industry: p.industry || existing.industry || '',
                    website: p.website || existing.website || '',
                    banner: p.banner || existing.banner || '',
                    resumeContent: p.resumeContent || existing.resumeContent || '',
                    portfolio: (p.portfolio && p.portfolio.length > 0) ? p.portfolio : (existing.portfolio || []),
                    services: (p.services && p.services.length > 0) ? p.services : (existing.services || []),
                    views: Math.max(Number(p.views || 0), Number(existing.views || 0)),
                    onboardingCompleted: Boolean(p.onboardingCompleted || existing.onboardingCompleted),
                  };
            }
          });
          usersRef.current = merged;

          const activeEmail = currentUserRef.current?.email?.trim().toLowerCase();
          if (activeEmail && merged[activeEmail]) {
            currentUserRef.current = merged[activeEmail];
            setCurrentUser(merged[activeEmail]);
            const u = merged[activeEmail];
            if (
              u.onboardingCompleted ||
              (u.role && u.role !== 'Employee') ||
              u.bizName ||
              u.occupation ||
              u.speciality ||
              u.location ||
              u.description ||
              u.business ||
              u.industry
            ) {
              setNeedsRoleOnboarding(false);
            }
          }
          return merged;
        });
      }
    }).catch(() => {});

    fetchJobsFromSupabase().then(remoteJobs => {
      if (!cancelled) setJobs(remoteJobs.sort((a, b) => b.id - a.id));
    }).catch(() => {});

    fetchEventsFromSupabase().then(remoteEvents => {
      if (!cancelled) setEvents(remoteEvents);
    }).catch(() => {});

    fetchAnnouncementsFromSupabase().then(remoteAnn => {
      if (!cancelled) setAnnouncements(remoteAnn);
    }).catch(() => {});

    fetchCommunityPostsFromSupabase().then(remotePosts => {
      if (!cancelled) setCommunityPosts(remotePosts.sort((a, b) => b.timestamp - a.timestamp));
    }).catch(() => {});

    fetchSuggestionsFromSupabase().then(remoteSugg => {
      if (!cancelled) setSuggestions(remoteSugg.sort((a, b) => b.createdAt - a.createdAt));
    }).catch(() => {});

    const { data: authSub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session?.user?.email) {
        syncSupabaseAuthUser(session.user, false);
        if (typeof window !== 'undefined' && window.location.hash.includes('access_token')) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      } else if (event === 'USER_UPDATED' && session?.user?.email) {
        syncSupabaseAuthUser(session.user, true);
      } else if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      } else if (event === 'SIGNED_OUT') {
        currentUserRef.current = null;
        setCurrentUser(null);
        setNeedsRoleOnboarding(false);
      }
    });

    return () => {
      cancelled = true;
      authSub?.subscription?.unsubscribe();
    };
  }, []);

  // Synchronize and subscribe to messages in real-time via Supabase
  useEffect(() => {
    if (!currentUser?.email) return;
    const myEmail = currentUser.email.trim().toLowerCase();

    const syncRemoteMessages = async () => {
      try {
        const remoteMsgs = await fetchMessagesFromSupabase(myEmail);
        if (remoteMsgs && Object.keys(remoteMsgs).length > 0) {
          setMessages(prev => {
            const merged = { ...prev };
            for (const [key, msgList] of Object.entries(remoteMsgs)) {
              const existing = merged[key] || [];
              const combined = [...existing];
              for (const rm of msgList) {
                const exists = combined.some(
                  m => Math.abs(m.time - rm.time) < 2000 && m.text === rm.text && m.from === rm.from
                );
                if (!exists) {
                  combined.push(rm);
                }
              }
              combined.sort((a, b) => a.time - b.time);
              merged[key] = combined;
            }
            return merged;
          });
        }
      } catch (_) {}
    };

    syncRemoteMessages();

    const unsubscribe = subscribeToMessages(myEmail, (record) => {
      const sender = (record.sender_email || '').trim().toLowerCase();
      const receiver = (record.receiver_email || '').trim().toLowerCase();
      const key = [sender, receiver].sort().join('::');
      const newMsg: Message = {
        from: sender,
        text: record.text || '',
        time: record.created_at ? new Date(record.created_at).getTime() : Date.now(),
        read: Boolean(record.read)
      };

      setMessages(prev => {
        const currentList = prev[key] || [];
        const exists = currentList.some(
          m => Math.abs(m.time - newMsg.time) < 2000 && m.text === newMsg.text && m.from === newMsg.from
        );
        if (exists) return prev;
        return {
          ...prev,
          [key]: [...currentList, newMsg]
        };
      });

      // Note: The sender's sendMessage() already creates the single notification in Supabase
      // so we must NOT call addNotificationTo() here (which caused duplicate notifications
      // on INSERT, UPDATE/mark-as-read, and across multiple open tabs).
    });

    const intervalId = setInterval(syncRemoteMessages, 6000);

    return () => {
      unsubscribe();
      clearInterval(intervalId);
    };
  }, [currentUser?.email]);

  // Track real-time Online / Offline presence across active sessions
  useEffect(() => {
    if (!currentUser?.email) {
      setOnlineUsers([]);
      setLastSeenByEmail({});
      return;
    }

    const myEmail = currentUser.email.trim().toLowerCase();
    const unsubscribePresence = subscribeToPresence(myEmail, (onlineEmails, lastSeenMap) => {
      setOnlineUsers(onlineEmails);
      setLastSeenByEmail(lastSeenMap);
    });

    return () => {
      unsubscribePresence();
    };
  }, [currentUser?.email]);

  // Synchronize user-specific records from Supabase (applications, suggestions, appointments, notifications, search history)
  useEffect(() => {
    if (!currentUser?.email) return;
    const myEmail = currentUser.email.trim().toLowerCase();
    const isAdm = Boolean(currentUser.isAdmin);

    fetchApplicationsFromSupabase(myEmail).then(remoteApps => {
      setApplications(remoteApps.sort((a, b) => b.appliedAt - a.appliedAt));
    }).catch(() => {});

    fetchSuggestionsFromSupabase(myEmail, isAdm).then(remoteSugg => {
      setSuggestions(remoteSugg.sort((a, b) => b.createdAt - a.createdAt));
    }).catch(() => {});

    fetchAppointmentsFromSupabase(myEmail).then(remoteAppts => {
      setAppointments(remoteAppts);
    }).catch(() => {});

    fetchNotificationsFromSupabase(myEmail).then(remoteNotifs => {
      const deduped: Notification[] = [];
      for (const n of remoteNotifs) {
        const isDup = deduped.some(
          existing =>
            existing.type === n.type &&
            existing.text === n.text &&
            (existing.sub || '') === (n.sub || '') &&
            Math.abs(existing.time - n.time) < 15000
        );
        if (!isDup) deduped.push(n);
      }
      setNotifications(deduped);
    }).catch(() => {});

    fetchSearchHistoryFromSupabase(myEmail).then(remoteHistory => {
      setSearchHistory(remoteHistory);
    }).catch(() => {});
  }, [currentUser?.email, currentUser?.isAdmin, currentUser?.role]);

  const saveUser = async (user: User): Promise<{ success: boolean; error?: string }> => {
    const cleanEmail = user.email.trim().toLowerCase();
    const updatedUser: User = { ...user, email: cleanEmail, updatedAt: user.updatedAt || Date.now() };

    const res = await upsertProfileToSupabase(updatedUser);
    if (!res.success) {
      return res;
    }

    const persistedUser: User = res.data ? { ...updatedUser, ...res.data, updatedAt: updatedUser.updatedAt } : updatedUser;
    usersRef.current = { ...usersRef.current, [cleanEmail]: persistedUser };
    setUsers(prev => ({ ...prev, [cleanEmail]: persistedUser }));
    if ((currentUserRef.current || currentUser)?.email.trim().toLowerCase() === cleanEmail) {
      currentUserRef.current = persistedUser;
      setCurrentUser(persistedUser);
    }
    return { success: true };
  };

  const login = (email: string, user?: User) => {
    const cleanEmail = email.trim().toLowerCase();
    const userToSet = user || usersRef.current[cleanEmail] || users[cleanEmail] || null;
    if (userToSet) {
      usersRef.current = { ...usersRef.current, [cleanEmail]: userToSet };
      setUsers(prev => ({ ...prev, [cleanEmail]: userToSet }));
    }
    currentUserRef.current = userToSet;
    setCurrentUser(userToSet);
  };

  const logout = () => {
    currentUserRef.current = null;
    setCurrentUser(null);
    setNeedsRoleOnboarding(false);
    setMessages({});
    setNotifications([]);
    setSearchHistory([]);
    setAppointments([]);
    setApplications([]);
    signOutFromSupabase().catch(() => {});
  };

  const updateCurrentUser = async (updates: Partial<User>): Promise<{ success: boolean; error?: string }> => {
    const baseUser = currentUserRef.current || currentUser;
    if (!baseUser) return { success: false, error: 'No active user session' };

    const updated: User = { ...baseUser, ...updates, updatedAt: Date.now() };
    const cleanEmail = updated.email.trim().toLowerCase();

    const [profileRes] = await Promise.all([
      upsertProfileToSupabase(updated),
      updateUserMetadataInSupabase(updated).catch(() => ({ success: false }))
    ]);

    if (!profileRes.success) {
      return { success: false, error: profileRes.error || 'Failed to save profile changes to database.' };
    }

    // Commit to React state only after Supabase confirmed persistence
    usersRef.current = { ...usersRef.current, [cleanEmail]: updated };
    setUsers(prev => ({ ...prev, [cleanEmail]: updated }));
    currentUserRef.current = updated;
    setCurrentUser(updated);
    return { success: true };
  };

  const createJobApplication = (job: Job) => {
    if (!currentUser) return;
    const cleanEmployer = job.posterEmail.trim().toLowerCase();
    const cleanCandidate = currentUser.email.trim().toLowerCase();
    const newApp: JobApplication = {
      id: `app_${Date.now()}`,
      jobId: job.id.toString(),
      jobTitle: job.title,
      employerEmail: cleanEmployer,
      candidateEmail: cleanCandidate,
      candidateName: currentUser.name || currentUser.bizName || cleanCandidate,
      candidatePhoto: currentUser.photo || currentUser.logo,
      status: 'Applied',
      appliedAt: Date.now(),
      updatedAt: Date.now()
    };
    const newList = [newApp, ...applications.filter(a => a.id !== newApp.id)];
    setApplications(newList);
    createApplicationInSupabase(newApp).catch(() => {});
  };

  const updateApplicationStatus = (appId: string, status: ApplicationStatus) => {
    const newList = applications.map(app => 
      app.id === appId ? { ...app, status, updatedAt: Date.now() } : app
    );
    setApplications(newList);
    updateApplicationStatusInSupabase(appId, status).catch(() => {});
    
    const app = applications.find(a => a.id === appId);
    if (app) {
      addNotificationTo(app.candidateEmail, {
        type: 'job',
        text: 'Application Update',
        sub: `Your application for ${app.jobTitle} is now: ${status}`
      });
    }
  };

  const addCommunityPost = async (
    content: string,
    options?: {
      image?: string;
      media?: CommunityMediaItem[];
      author?: {
        email: string;
        name: string;
        photo?: string;
      };
    } | string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!currentUser) return { success: false, error: 'Please sign in to publish a post.' };

    const opts = typeof options === 'string' ? { image: options } : (options || {});
    const authorEmail = (opts.author?.email || currentUser.email).trim().toLowerCase();
    const authorName = (opts.author?.name || currentUser.bizName || currentUser.name || authorEmail).trim();
    const authorPhoto = opts.author?.photo ?? (currentUser.photo || currentUser.logo || '');
    const mediaList: CommunityMediaItem[] = Array.isArray(opts.media) && opts.media.length > 0
      ? opts.media
      : (opts.image ? [{ id: `img_${Date.now()}`, type: 'image', url: opts.image }] : []);
    const serialized = serializeCommunityMedia(mediaList, opts.image);

    const newPost: CommunityPost = {
      id: `post_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      authorEmail,
      authorName,
      authorPhoto,
      content,
      image: serialized,
      media: mediaList,
      timestamp: Date.now(),
      likes: []
    };

    const res = await createCommunityPostInSupabase(newPost);
    if (!res.success) {
      return { success: false, error: res.error || 'Failed to save community post to database.' };
    }

    setCommunityPosts(prev => [newPost, ...prev.filter(p => p.id !== newPost.id)]);
    return { success: true };
  };

  const likePost = (postId: string) => {
    if (!currentUser) return;
    const cleanEmail = currentUser.email.trim().toLowerCase();
    const prevList = communityPosts;
    const newList = communityPosts.map(p => {
      if (p.id === postId) {
        const liked = p.likes.includes(cleanEmail);
        const updatedLikes = liked
          ? p.likes.filter(e => e !== cleanEmail)
          : [...p.likes, cleanEmail];
        return {
          ...p,
          likes: updatedLikes
        };
      }
      return p;
    });
    setCommunityPosts(newList);
    togglePostLikeInSupabase(postId).then(res => {
      if (!res.success) {
        setCommunityPosts(prevList);
      }
    }).catch(() => {
      setCommunityPosts(prevList);
    });
  };

  const addEvent = (event: Omit<ProfessionalEvent, 'id' | 'hostEmail' | 'hostName' | 'attendees'>) => {
    if (!currentUser) return;
    const cleanEmail = currentUser.email.trim().toLowerCase();
    const newEvent: ProfessionalEvent = {
      ...event,
      id: Date.now().toString(),
      hostEmail: cleanEmail,
      hostName: currentUser.bizName || currentUser.name || cleanEmail,
      attendees: [cleanEmail]
    };
    const newList = [newEvent, ...events];
    setEvents(newList);
    createEventInSupabase(newEvent).catch(() => {});
  };

  const joinEvent = (eventId: string) => {
    if (!currentUser) return;
    const cleanEmail = currentUser.email.trim().toLowerCase();
    const prevList = events;
    const newList = events.map(e => {
      if (e.id === eventId) {
        const attending = e.attendees.includes(cleanEmail);
        const updatedAttendees = attending
          ? e.attendees.filter(a => a !== cleanEmail)
          : [...e.attendees, cleanEmail];
        return {
          ...e,
          attendees: updatedAttendees
        };
      }
      return e;
    });
    setEvents(newList);
    toggleEventRsvpInSupabase(eventId).then(res => {
      if (!res.success) {
        setEvents(prevList);
      }
    }).catch(() => {
      setEvents(prevList);
    });
  };

  const addNotificationTo = (email: string, notif: Omit<Notification, 'id' | 'time' | 'read'>) => {
    const cleanTarget = email.trim().toLowerCase();
    const now = Date.now();
    const newNotif: Notification = {
      ...notif,
      id: now * 1000 + Math.floor(Math.random() * 1000),
      time: now,
      read: false
    };

    if (currentUserRef.current?.email?.trim().toLowerCase() === cleanTarget) {
      let wasDuplicate = false;
      setNotifications(prev => {
        const isDup = prev.some(
          existing =>
            existing.type === newNotif.type &&
            existing.text === newNotif.text &&
            (existing.sub || '') === (newNotif.sub || '') &&
            Math.abs(existing.time - newNotif.time) < 15000
        );
        if (isDup) {
          wasDuplicate = true;
          return prev;
        }
        return [newNotif, ...prev].slice(0, 50);
      });
      if (wasDuplicate) return;
    }

    createNotificationInSupabase(cleanTarget, newNotif).catch(() => {});
  };

  const sendMessage = (toEmail: string, text: string, options?: { notify?: boolean }) => {
    if (!currentUser || !text.trim()) return;
    const cleanFrom = currentUser.email.trim().toLowerCase();
    const cleanTo = toEmail.trim().toLowerCase();
    const key = [cleanFrom, cleanTo].sort().join('::');
    const newMsg: Message = {
      from: cleanFrom,
      text: text.trim(),
      time: Date.now(),
      read: false
    };

    setMessages(prev => ({
      ...prev,
      [key]: [...(prev[key] || []), newMsg]
    }));

    sendMessageToSupabase(cleanFrom, cleanTo, text.trim()).catch(() => {});

    if (options?.notify !== false && cleanTo !== cleanFrom) {
      const recipientName = currentUser.bizName || currentUser.name || currentUser.email;
      addNotificationTo(cleanTo, {
        type: 'msg',
        text: `New message from ${recipientName}`,
        sub: text.trim().slice(0, 50)
      });
    }
  };

  const markThreadAsRead = (otherEmail: string) => {
    if (!currentUser) return;
    const cleanMy = currentUser.email.trim().toLowerCase();
    const cleanOther = otherEmail.trim().toLowerCase();
    const key = [cleanMy, cleanOther].sort().join('::');
    if (!messages[key]) return;
    
    const updatedThread = messages[key].map(m => 
      m.from !== cleanMy ? { ...m, read: true } : m
    );
    
    setMessages(prev => ({ ...prev, [key]: updatedThread }));
    markMessagesAsReadInSupabase(cleanMy, cleanOther).catch(() => {});
  };

  const markNotifsRead = () => {
    if (!currentUser) return;
    const updated = notifications.map(n => ({ ...n, read: true }));
    setNotifications(updated);
    markNotificationsReadInSupabase(currentUser.email).catch(() => {});
  };

  const deleteNotification = (notifId: number) => {
    if (!currentUser) return;
    setNotifications(prev => prev.filter(n => n.id !== notifId));
    deleteNotificationFromSupabase(currentUser.email, notifId).catch(() => {});
  };

  const clearAllNotifications = () => {
    if (!currentUser) return;
    setNotifications([]);
    clearAllNotificationsInSupabase(currentUser.email).catch(() => {});
  };

  const saveJobSearch = (type: string, location: string) => {
    if (!currentUser) return;
    if (type === 'all' && !location) return;

    const newSearch: JobSearchHistory = {
      id: Date.now().toString(),
      type,
      location,
      timestamp: Date.now()
    };
    
    const isDuplicate = searchHistory.some(s => s.type === type && s.location === location);
    if (isDuplicate) return;

    const newList = [newSearch, ...searchHistory].slice(0, 10);
    setSearchHistory(newList);
    saveSearchHistoryInSupabase(currentUser.email, newSearch).catch(() => {});
  };

  const clearSearchHistory = () => {
    if (!currentUser) return;
    setSearchHistory([]);
    clearSearchHistoryInSupabase(currentUser.email).catch(() => {});
  };

  const deleteUser = (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    deleteProfileFromSupabase(cleanEmail).catch(() => {});
    setUsers(prev => {
      const copy = { ...prev };
      delete copy[cleanEmail];
      usersRef.current = copy;
      return copy;
    });
    if (currentUserRef.current?.email.trim().toLowerCase() === cleanEmail) {
      logout();
    }
  };

  const rateUser = async (targetEmail: string, rating: number): Promise<{ success: boolean; user?: User; error?: string }> => {
    const cleanTarget = targetEmail.trim().toLowerCase();
    const existingTarget = usersRef.current[cleanTarget]
      || (Object.values(usersRef.current) as User[]).find(u => u.id === targetEmail);
    const key = existingTarget?.email ? existingTarget.email.trim().toLowerCase() : (existingTarget?.id ? `public:${existingTarget.id}` : cleanTarget);
    const res = await rateUserInSupabase(existingTarget?.email || cleanTarget, rating, existingTarget?.id);
    if (!res.success) {
      return { success: false, error: res.error || 'Failed to save rating to database.' };
    }
    const updatedTarget: User | undefined = res.data || (existingTarget ? {
      ...existingTarget,
      ratings: res.ratings || [...(existingTarget.ratings || []), rating],
    } : undefined);
    if (updatedTarget) {
      usersRef.current = { ...usersRef.current, [key]: updatedTarget };
      setUsers(prev => ({ ...prev, [key]: updatedTarget }));
    }
    return { success: true, user: updatedTarget };
  };

  const endorseUserSkill = async (targetEmail: string, skill: string): Promise<{ success: boolean; endorsed?: boolean; user?: User; error?: string }> => {
    const cleanTarget = targetEmail.trim().toLowerCase();
    const existingTarget = usersRef.current[cleanTarget]
      || (Object.values(usersRef.current) as User[]).find(u => u.id === targetEmail);
    const key = existingTarget?.email ? existingTarget.email.trim().toLowerCase() : (existingTarget?.id ? `public:${existingTarget.id}` : cleanTarget);
    const res = await endorseSkillInSupabase(existingTarget?.email || cleanTarget, skill, existingTarget?.id);
    if (!res.success) {
      return { success: false, error: res.error || 'Failed to save endorsement to database.' };
    }
    const myEmail = currentUserRef.current?.email?.trim().toLowerCase() || '';
    const updatedTarget: User | undefined = res.data || (existingTarget ? {
      ...existingTarget,
      skillEndorsements: {
        ...(existingTarget.skillEndorsements || {}),
        [skill]: res.endorsed
          ? Array.from(new Set([...((existingTarget.skillEndorsements || {})[skill] || []), myEmail].filter(Boolean)))
          : ((existingTarget.skillEndorsements || {})[skill] || []).filter(e => e.toLowerCase() !== myEmail),
      },
    } : undefined);
    if (updatedTarget) {
      usersRef.current = { ...usersRef.current, [key]: updatedTarget };
      setUsers(prev => ({ ...prev, [key]: updatedTarget }));
    }
    return { success: true, endorsed: res.endorsed, user: updatedTarget };
  };

  const assignStaffPost = async (employeeEmail: string, assignedPost: string, assignedBiz: string): Promise<{ success: boolean; user?: User; error?: string }> => {
    const cleanEmp = employeeEmail.trim().toLowerCase();
    const res = await updateStaffAssignmentInSupabase(cleanEmp, assignedPost, assignedBiz);
    if (!res.success || !res.data) {
      return { success: false, error: res.error || 'Failed to update staff assignment in database.' };
    }
    const updatedEmp = res.data;
    usersRef.current = { ...usersRef.current, [cleanEmp]: updatedEmp };
    setUsers(prev => ({ ...prev, [cleanEmp]: updatedEmp }));
    return { success: true, user: updatedEmp };
  };

  const recordProfileView = async (targetEmail: string): Promise<{ success: boolean; user?: User }> => {
    const cleanTarget = targetEmail.trim().toLowerCase();
    const existingTarget = usersRef.current[cleanTarget]
      || (Object.values(usersRef.current) as User[]).find(u => u.id === targetEmail);
    const key = existingTarget?.email ? existingTarget.email.trim().toLowerCase() : (existingTarget?.id ? `public:${existingTarget.id}` : cleanTarget);
    const res = await incrementProfileViewInSupabase(existingTarget?.email || cleanTarget, existingTarget?.id);
    if (!res.success) {
      return { success: false };
    }
    const updatedTarget: User | undefined = res.data || (existingTarget && typeof res.views === 'number'
      ? { ...existingTarget, views: res.views }
      : existingTarget);
    if (updatedTarget) {
      usersRef.current = { ...usersRef.current, [key]: updatedTarget };
      setUsers(prev => ({ ...prev, [key]: updatedTarget }));
    }
    return { success: true, user: updatedTarget };
  };

  const toggleUserVerified = async (email: string, isVerified: boolean, reason?: string) => {
    const cleanEmail = email.trim().toLowerCase();
    const verificationReason = reason || (isVerified ? 'Approved by Platform Administrator' : 'Verification declined by Administrator');
    const res = await adminUpdateUserInSupabase(cleanEmail, {
      isVerified,
      verificationPending: false,
      verificationReason
    });

    if (res.success && res.data) {
      usersRef.current = { ...usersRef.current, [cleanEmail]: res.data };
      setUsers(prev => ({ ...prev, [cleanEmail]: res.data! }));
      if (currentUserRef.current?.email.trim().toLowerCase() === cleanEmail) {
        currentUserRef.current = res.data;
        setCurrentUser(res.data);
      }
      addNotificationTo(cleanEmail, {
        type: 'account',
        text: isVerified ? 'Identity Verified! Badge Granted' : 'Verification Status Updated',
        sub: reason || (isVerified ? 'An administrator has verified your national identity document.' : 'Your verification request was reviewed.')
      });
    }
  };

  const addJob = (jobData: Omit<Job, 'id'> | Job) => {
    const newJob: Job = {
      ...jobData,
      id: 'id' in jobData && jobData.id ? jobData.id : Date.now()
    };
    const updated = [newJob, ...jobs.filter(j => j.id !== newJob.id)];
    setJobs(updated);
    createJobInSupabase(newJob).then(res => {
      if (res.data?.id && res.data.id !== newJob.id) {
        setJobs(curr => curr.map(j => j.id === newJob.id ? { ...j, id: res.data!.id } : j));
      }
    }).catch(() => {});
  };

  const deleteJob = (jobId: number) => {
    const updated = jobs.filter(j => j.id !== jobId);
    setJobs(updated);
    deleteJobFromSupabase(jobId).catch(() => {});
  };

  const addAnnouncement = async (ann: Announcement): Promise<{ success: boolean; error?: string }> => {
    const res = await createAnnouncementInSupabase(ann);
    if (!res.success) {
      return { success: false, error: res.error || 'Failed to publish to database.' };
    }
    setAnnouncements(prev => [ann, ...prev.filter(a => a.id !== ann.id)]);
    return { success: true };
  };

  const deleteAnnouncement = (annId: number) => {
    const updated = announcements.filter(a => a.id !== annId);
    setAnnouncements(updated);
    deleteAnnouncementFromSupabase(annId).catch(() => {});
  };

  const deleteCommunityPost = (postId: string) => {
    if (!currentUser) return;
    const myEmail = currentUser.email.trim().toLowerCase();
    const isAdm = Boolean(currentUser.isAdmin);
    const targetPost = communityPosts.find(p => p.id === postId);
    if (!targetPost) return;

    const authorEmail = targetPost.authorEmail.trim().toLowerCase();
    if (!isAdm && (!myEmail || !authorEmail || authorEmail !== myEmail)) {
      return;
    }

    setCommunityPosts(prev => prev.filter(p => p.id !== postId));
    deleteCommunityPostFromSupabase(postId, {
      authorEmail: myEmail,
      isAdmin: isAdm
    }).then(ok => {
      if (!ok) {
        setCommunityPosts(prev => (prev.some(p => p.id === postId) ? prev : [targetPost, ...prev].sort((a, b) => b.timestamp - a.timestamp)));
      }
    }).catch(() => {});
  };

  const deleteEvent = (eventId: string) => {
    const updated = events.filter(e => e.id !== eventId);
    setEvents(updated);
    deleteEventFromSupabase(eventId).catch(() => {});
  };

  const broadcastNotification = (title: string, message: string) => {
    broadcastNotificationsInSupabase(title, message).catch(() => {});
  };

  const bookAppointment = (data: {
    hostEmail: string;
    hostName: string;
    topic: string;
    date: string;
    timeSlot: string;
    notes?: string;
  }) => {
    if (!currentUser) return null;
    const newAppt: Appointment = {
      id: `apt_${Date.now()}`,
      hostEmail: data.hostEmail.trim().toLowerCase(),
      hostName: data.hostName,
      bookerEmail: currentUser.email.trim().toLowerCase(),
      bookerName: currentUser.bizName || currentUser.name || currentUser.email,
      topic: data.topic,
      date: data.date,
      timeSlot: data.timeSlot,
      notes: data.notes,
      status: 'Scheduled',
      createdAt: Date.now()
    };
    const newList = [newAppt, ...appointments];
    setAppointments(newList);
    createAppointmentInSupabase(newAppt).catch(() => {});

    addNotificationTo(data.hostEmail, {
      type: 'msg',
      text: `New Call Booking from ${newAppt.bookerName}`,
      sub: `${data.topic} on ${data.date} @ ${data.timeSlot}`
    });

    sendMessage(
      data.hostEmail, 
      `📅 [Discovery Call Booked]\nTopic: ${data.topic}\nDate: ${data.date}\nTime: ${data.timeSlot}${data.notes ? `\nNotes: ${data.notes}` : ''}`,
      { notify: false }
    );

    return newAppt;
  };

  const cancelAppointment = (appointmentId: string) => {
    const newList = appointments.map(a => 
      a.id === appointmentId ? { ...a, status: 'Cancelled' as const } : a
    );
    setAppointments(newList);
    updateAppointmentStatusInSupabase(appointmentId, 'Cancelled').catch(() => {});
  };

  const submitSuggestion = (data: {
    category: SuggestionCategory;
    subject: string;
    content: string;
    urgency?: SuggestionUrgency;
    targetAdminEmail?: string;
  }): { success: boolean; targetAdmin: string; suggestion: Suggestion } | null => {
    if (!currentUser || !data.subject.trim() || !data.content.trim()) return null;

    const senderClean = currentUser.email.trim().toLowerCase();
    
    const availableAdmins = (Object.values(usersRef.current) as User[]).filter(
      u => (Boolean(u.isAdmin) || (u.role as string) === 'Admin') && u.email.trim().toLowerCase() !== senderClean
    );

    let targetAdmin = data.targetAdminEmail?.trim().toLowerCase();
    if (!targetAdmin) {
      if (availableAdmins.length > 0) {
        targetAdmin = availableAdmins[0].email.trim().toLowerCase();
      } else {
        targetAdmin = 'adrielaturinda4@gmail.com';
      }
    }

    const senderDisplayName = currentUser.name || currentUser.bizName || senderClean;
    const newSuggestion: Suggestion = {
      id: `sugg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      senderEmail: senderClean,
      senderName: senderDisplayName,
      senderRole: currentUser.role || 'Member',
      senderPhoto: currentUser.photo || currentUser.logo || '',
      targetAdminEmail: targetAdmin,
      category: data.category,
      subject: data.subject.trim(),
      content: data.content.trim(),
      urgency: data.urgency || 'Normal',
      status: 'Pending',
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    const updated = [newSuggestion, ...suggestions.filter(s => s.id !== newSuggestion.id)];
    setSuggestions(updated);
    createSuggestionInSupabase(newSuggestion).catch(() => {});

    const formattedChatText = `💡 [OFFICIAL SUGGESTION: ${newSuggestion.category.toUpperCase()}]
Urgency: ${newSuggestion.urgency}
Subject: ${newSuggestion.subject}

${newSuggestion.content}

— Submitted directly by ${senderDisplayName} (${senderClean})`;

    sendMessage(targetAdmin, formattedChatText, { notify: false });

    addNotificationTo(targetAdmin, {
      type: 'msg',
      text: `💡 New Suggestion: "${newSuggestion.subject}"`,
      sub: `From ${senderDisplayName} [${newSuggestion.category}] - ${newSuggestion.content.slice(0, 50)}...`
    });

    return { success: true, targetAdmin, suggestion: newSuggestion };
  };

  const updateSuggestionStatus = (
    suggestionId: string, 
    status: SuggestionStatus, 
    adminResponse?: string
  ) => {
    const updated = suggestions.map(s => {
      if (s.id === suggestionId) {
        return {
          ...s,
          status,
          adminResponse: adminResponse !== undefined ? adminResponse : s.adminResponse,
          updatedAt: Date.now()
        };
      }
      return s;
    });
    setSuggestions(updated);
    updateSuggestionStatusInSupabase(suggestionId, status, adminResponse).catch(() => {});

    const targetSugg = suggestions.find(s => s.id === suggestionId);
    if (targetSugg && adminResponse && currentUser) {
      const adminName = currentUser.name || currentUser.bizName || 'Online Corporate Administration';
      const replyMsg = `RE: Suggestion [${targetSugg.subject}] Status: ${status}\n\n${adminResponse}\n\n— ${adminName}`;
      sendMessage(targetSugg.senderEmail, replyMsg, { notify: false });
      addNotificationTo(targetSugg.senderEmail, {
        type: 'msg',
        text: `Update on your suggestion: "${targetSugg.subject}" (${status})`,
        sub: adminResponse.slice(0, 60)
      });
    }
  };

  const deleteSuggestion = (suggestionId: string) => {
    const updated = suggestions.filter(s => s.id !== suggestionId);
    setSuggestions(updated);
    deleteSuggestionFromSupabase(suggestionId).catch(() => {});
  };

  return {
    currentUser,
    users,
    announcements,
    jobs,
    notifications,
    messages,
    searchHistory,
    communityPosts,
    events,
    applications,
    appointments,
    suggestions,
    setSuggestions,
    submitSuggestion,
    updateSuggestionStatus,
    deleteSuggestion,
    isLoading,
    isPasswordRecovery,
    setIsPasswordRecovery,
    needsRoleOnboarding,
    setNeedsRoleOnboarding,
    saveUser,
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
    bookAppointment,
    cancelAppointment,
    sendMessage,
    onlineUsers,
    lastSeenByEmail,
    markThreadAsRead,
    markNotifsRead,
    deleteNotification,
    clearAllNotifications,
    setNotifications,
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
    broadcastNotification
  };
}
