import { useState, useEffect, useRef } from 'react';
import { 
  User, 
  Announcement, 
  Job, 
  Notification, 
  Message, 
  JobSearchHistory, 
  CommunityPost, 
  PortfolioItem, 
  ProfessionalEvent, 
  JobApplication, 
  ApplicationStatus, 
  Appointment,
  Suggestion,
  SuggestionCategory,
  SuggestionStatus,
  SuggestionUrgency
} from './types';
import { 
  supabase, 
  signOutFromSupabase, 
  updateUserMetadataInSupabase, 
  fetchProfilesFromSupabase, 
  upsertProfileToSupabase,
  fetchMessagesFromSupabase,
  sendMessageToSupabase,
  markMessagesAsReadInSupabase,
  subscribeToMessages,
  fetchJobsFromSupabase,
  createJobInSupabase,
  deleteJobFromSupabase,
  fetchApplicationsFromSupabase,
  createApplicationInSupabase,
  updateApplicationStatusInSupabase,
  fetchEventsFromSupabase,
  createEventInSupabase,
  updateEventAttendeesInSupabase,
  deleteEventFromSupabase,
  fetchCommunityPostsFromSupabase,
  createCommunityPostInSupabase,
  updateCommunityPostLikesInSupabase,
  deleteCommunityPostFromSupabase,
  fetchSuggestionsFromSupabase,
  createSuggestionInSupabase,
  updateSuggestionStatusInSupabase,
  deleteSuggestionFromSupabase
} from './lib/supabase';

function safeSetItem(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    try {
      // Evict heavy non-essential caches first so critical keys (user profile, auth, messages) succeed
      if (key !== 'oc_posts') localStorage.removeItem('oc_posts');
      if (key !== 'oc_events') localStorage.removeItem('oc_events');
      if (key !== 'oc_jobs' && key !== 'oc_logged' && !key.startsWith('oc_u_') && !key.startsWith('oc_msgs_')) {
        localStorage.removeItem('oc_jobs');
      }
      localStorage.setItem(key, value);
      return true;
    } catch {
      console.warn(`localStorage quota exceeded for key "${key}"; keeping state in memory.`);
      return false;
    }
  }
}

function cacheCommunityPosts(posts: CommunityPost[]) {
  // Strip large base64 data URLs (>25KB) when caching in localStorage; full images remain in memory & Supabase
  const compact = posts.slice(0, 40).map(p => ({
    ...p,
    image: p.image && p.image.startsWith('data:') && p.image.length > 25000 ? undefined : p.image,
    authorPhoto: p.authorPhoto && p.authorPhoto.startsWith('data:') && p.authorPhoto.length > 25000 ? undefined : p.authorPhoto,
  }));
  if (!safeSetItem('oc_posts', JSON.stringify(compact))) {
    // Fallback to caching only text summaries for the latest 15 posts
    const minimal = compact.slice(0, 15).map(p => ({ ...p, image: undefined, authorPhoto: undefined }));
    safeSetItem('oc_posts', JSON.stringify(minimal));
  }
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
  const [searchHistory, setSearchHistory] = useState<JobSearchHistory[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false);

  const usersRef = useRef<Record<string, User>>({});
  const currentUserRef = useRef<User | null>(null);
  usersRef.current = users;
  currentUserRef.current = currentUser;

  useEffect(() => {
    // Remove any legacy fake seed accounts from localStorage if present
    const fakeSeedEmails = ['employee@corporate.com', 'employer@corporate.com', 'owner@corporate.com'];
    fakeSeedEmails.forEach(email => {
      localStorage.removeItem(`oc_u_${email}`);
    });

    // Load users
    const loadedUsers: Record<string, User> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith('oc_u_')) {
        try {
          const u = JSON.parse(localStorage.getItem(key) || '');
          if (u && u.email && !fakeSeedEmails.includes(u.email.trim().toLowerCase())) {
            const e = u.email.trim().toLowerCase();
            loadedUsers[e] = u;
          }
        } catch (e) {}
      }
    }

    usersRef.current = loadedUsers;
    setUsers(loadedUsers);

    // Load current user
    const loggedEmail = localStorage.getItem('oc_logged')?.trim().toLowerCase();
    if (loggedEmail && loadedUsers[loggedEmail]) {
      currentUserRef.current = loadedUsers[loggedEmail];
      setCurrentUser(loadedUsers[loggedEmail]);
    }

    // Check active Supabase session & listen for Google OAuth logins / auth updates
    const syncSupabaseAuthUser = (user: any, isAuthUpdate = false) => {
      if (!user?.email) return;
      const supEmail = user.email.trim().toLowerCase();
      const meta = user.user_metadata || {};

      // Read the freshest stored user (never rely on stale mount closure)
      let freshLocal: User | undefined = usersRef.current[supEmail];
      if (!freshLocal) {
        try {
          const raw = localStorage.getItem(`oc_u_${supEmail}`);
          if (raw) freshLocal = JSON.parse(raw);
        } catch (e) {}
      }

      const metaProfile: Partial<User> = {
        email: supEmail,
        name: meta.name || meta.full_name || '',
        bizName: meta.bizName || '',
        role: (meta.role as any) || 'Employee',
        occupation: meta.occupation || '',
        speciality: meta.speciality || '',
        location: meta.location || '',
        description: meta.description || '',
        industry: meta.industry || '',
        website: meta.website || '',
        skills: meta.skills || '',
        contact: meta.contact || '',
        business: meta.business || '',
        resumeContent: meta.resumeContent || '',
        openToWork: meta.openToWork ?? true,
        photo: meta.avatar_url || meta.picture || '',
        isVerified: meta.isVerified ?? true,
        isAdmin: Boolean(meta.isAdmin || meta.is_admin || false),
      };

      // On USER_UPDATED (triggered right after updateUserMetadataInSupabase), freshLocal is already newest.
      // On initial sign-in / session restore, prefer freshLocal fields when present, falling back to auth metadata.
      const syncedUser: User = freshLocal
        ? {
            ...metaProfile,
            ...freshLocal,
            email: supEmail,
            name: freshLocal.name || metaProfile.name || '',
            bizName: freshLocal.bizName ?? metaProfile.bizName ?? '',
            photo: freshLocal.photo || metaProfile.photo || '',
            logo: freshLocal.logo || freshLocal.photo || metaProfile.photo || '',
            isAdmin: Boolean(freshLocal.isAdmin || metaProfile.isAdmin),
          }
        : {
            ...(metaProfile as User),
            logo: metaProfile.photo || '',
          };

      usersRef.current = { ...usersRef.current, [supEmail]: syncedUser };
      setUsers(prev => ({ ...prev, [supEmail]: syncedUser }));
      safeSetItem(`oc_u_${supEmail}`, JSON.stringify(syncedUser));
      safeSetItem('oc_logged', supEmail);
      currentUserRef.current = syncedUser;
      setCurrentUser(syncedUser);

      // Only push initial profile row when no local record existed yet (prevents overwriting newer remote edits on mount)
      if (!freshLocal && !isAuthUpdate) {
        upsertProfileToSupabase(syncedUser).catch(() => {});
      }
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user?.email) {
        syncSupabaseAuthUser(session.user, false);
      }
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
        localStorage.removeItem('oc_logged');
        currentUserRef.current = null;
        setCurrentUser(null);
      }
    });

    // Fetch all registered user profiles from Supabase database
    fetchProfilesFromSupabase().then(remoteProfiles => {
      if (remoteProfiles && remoteProfiles.length > 0) {
        const activeLoggedEmail = currentUserRef.current?.email?.trim().toLowerCase()
          || localStorage.getItem('oc_logged')?.trim().toLowerCase();

        setUsers(prev => {
          const merged = { ...prev };
          remoteProfiles.forEach(p => {
            const e = p.email.trim().toLowerCase();
            const local = merged[e];

            if (!local) {
              merged[e] = p;
            } else {
              const remoteIsNewer = Boolean(p.updatedAt && local.updatedAt && p.updatedAt > local.updatedAt);
              if (remoteIsNewer) {
                merged[e] = {
                  ...local,
                  ...p,
                  photo: p.photo || local.photo || '',
                  logo: p.logo || local.logo || p.photo || local.photo || '',
                };
              } else {
                // Keep newer/local edits while filling in any missing remote fields
                merged[e] = {
                  ...p,
                  ...local,
                  name: local.name || p.name || '',
                  photo: local.photo || p.photo || '',
                  logo: local.logo || p.logo || '',
                };
              }
            }

            safeSetItem(`oc_u_${e}`, JSON.stringify(merged[e]));
          });

          usersRef.current = merged;

          if (activeLoggedEmail && merged[activeLoggedEmail]) {
            currentUserRef.current = merged[activeLoggedEmail];
            setCurrentUser(merged[activeLoggedEmail]);
          }

          return merged;
        });
      }
    }).catch(() => {});

    // Load other data
    try {
      setAnnouncements(JSON.parse(localStorage.getItem('oc_ann') || '[]'));
      setJobs(JSON.parse(localStorage.getItem('oc_jobs') || '[]'));
      setEvents(JSON.parse(localStorage.getItem('oc_events') || '[]'));
      setCommunityPosts(JSON.parse(localStorage.getItem('oc_posts') || '[]'));
      setApplications(JSON.parse(localStorage.getItem('oc_applications') || '[]'));
      setAppointments(JSON.parse(localStorage.getItem('oc_appointments') || '[]'));
      
      if (loggedEmail) {
        setNotifications(JSON.parse(localStorage.getItem(`oc_notif_${loggedEmail}`) || '[]'));
        setSearchHistory(JSON.parse(localStorage.getItem(`oc_search_${loggedEmail}`) || '[]'));
        setMessages(JSON.parse(localStorage.getItem(`oc_msgs_${loggedEmail}`) || '{}'));
      } else {
        setMessages({});
      }
    } catch (e) {}

    // Synchronize Jobs from Supabase
    fetchJobsFromSupabase().then(remoteJobs => {
      if (remoteJobs && remoteJobs.length > 0) {
        setJobs(prev => {
          const map = new Map<number, Job>();
          remoteJobs.forEach(j => map.set(j.id, j));
          prev.forEach(j => {
            if (!map.has(j.id)) map.set(j.id, j);
          });
          const merged = Array.from(map.values()).sort((a, b) => b.id - a.id);
          safeSetItem('oc_jobs', JSON.stringify(merged));
          return merged;
        });
      }
    }).catch(() => {});

    // Synchronize Events from Supabase
    fetchEventsFromSupabase().then(remoteEvents => {
      if (remoteEvents && remoteEvents.length > 0) {
        setEvents(prev => {
          const map = new Map<string, ProfessionalEvent>();
          remoteEvents.forEach(e => map.set(e.id, e));
          prev.forEach(e => {
            if (!map.has(e.id)) map.set(e.id, e);
          });
          const merged = Array.from(map.values());
          safeSetItem('oc_events', JSON.stringify(merged));
          return merged;
        });
      }
    }).catch(() => {});

    // Synchronize Community Posts from Supabase
    fetchCommunityPostsFromSupabase().then(remotePosts => {
      if (remotePosts && remotePosts.length > 0) {
        setCommunityPosts(prev => {
          const map = new Map<string, CommunityPost>();
          remotePosts.forEach(p => map.set(p.id, p));
          prev.forEach(p => {
            if (!map.has(p.id)) map.set(p.id, p);
          });
          const merged = Array.from(map.values()).sort((a, b) => b.timestamp - a.timestamp);
          cacheCommunityPosts(merged);
          return merged;
        });
      }
    }).catch(() => {});

    // Load cached suggestions
    try {
      const savedSugg = localStorage.getItem('oc_suggestions');
      if (savedSugg) setSuggestions(JSON.parse(savedSugg));
    } catch (e) {}

    // Synchronize suggestions from Supabase
    fetchSuggestionsFromSupabase().then(remoteSugg => {
      if (remoteSugg && remoteSugg.length > 0) {
        setSuggestions(prev => {
          const map = new Map<string, Suggestion>();
          remoteSugg.forEach(s => map.set(s.id, s));
          prev.forEach(s => {
            if (!map.has(s.id)) map.set(s.id, s);
          });
          const merged = Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
          safeSetItem('oc_suggestions', JSON.stringify(merged));
          return merged;
        });
      }
    }).catch(() => {});

    setIsLoading(false);
  }, []);

  // Synchronize and subscribe to messages in real-time via Supabase
  useEffect(() => {
    if (!currentUser?.email) return;
    const myEmail = currentUser.email.trim().toLowerCase();

    // Fetch existing messages from Supabase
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
            safeSetItem(`oc_msgs_${myEmail}`, JSON.stringify(merged));
            return merged;
          });
        }
      } catch (_) {}
    };

    syncRemoteMessages();

    // Realtime channel for instant message receipt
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
        const updated = {
          ...prev,
          [key]: [...currentList, newMsg]
        };
        safeSetItem(`oc_msgs_${myEmail}`, JSON.stringify(updated));
        return updated;
      });

      // Notification for incoming message
      if (receiver === myEmail && sender !== myEmail) {
        const senderUser = users[sender];
        const senderName = senderUser?.bizName || senderUser?.name || sender;
        addNotificationTo(myEmail, {
          type: 'msg',
          text: `New message from ${senderName}`,
          sub: (record.text || '').slice(0, 50)
        });
      }
    });

    // Fallback sync every 6 seconds to ensure messages never lag
    const intervalId = setInterval(syncRemoteMessages, 6000);

    return () => {
      unsubscribe();
      clearInterval(intervalId);
    };
  }, [currentUser?.email]);

  // Synchronize applications from Supabase for the current user (candidate or employer)
  useEffect(() => {
    if (!currentUser?.email) return;
    const myEmail = currentUser.email.trim().toLowerCase();
    fetchApplicationsFromSupabase(myEmail).then(remoteApps => {
      if (remoteApps && remoteApps.length > 0) {
        setApplications(prev => {
          const map = new Map<string, JobApplication>();
          remoteApps.forEach(a => map.set(a.id, a));
          prev.forEach(a => {
            if (!map.has(a.id)) map.set(a.id, a);
          });
          const merged = Array.from(map.values()).sort((a, b) => b.appliedAt - a.appliedAt);
          safeSetItem('oc_applications', JSON.stringify(merged));
          return merged;
        });
      }
    }).catch(() => {});
  }, [currentUser?.email]);

  // Synchronize suggestions from Supabase for current user or admin
  useEffect(() => {
    if (!currentUser?.email) return;
    const isAdm = Boolean(currentUser.isAdmin || currentUser.role === 'Admin');
    fetchSuggestionsFromSupabase(currentUser.email, isAdm).then(remoteSugg => {
      if (remoteSugg && remoteSugg.length > 0) {
        setSuggestions(prev => {
          const map = new Map<string, Suggestion>();
          remoteSugg.forEach(s => map.set(s.id, s));
          prev.forEach(s => {
            if (!map.has(s.id)) map.set(s.id, s);
          });
          const merged = Array.from(map.values()).sort((a, b) => b.createdAt - a.createdAt);
          safeSetItem('oc_suggestions', JSON.stringify(merged));
          return merged;
        });
      }
    }).catch(() => {});
  }, [currentUser?.email, currentUser?.isAdmin, currentUser?.role]);

  const saveUser = (user: User): Promise<{ success: boolean; error?: string }> => {
    const cleanEmail = user.email.trim().toLowerCase();
    const updatedUser: User = { ...user, email: cleanEmail, updatedAt: user.updatedAt || Date.now() };
    safeSetItem(`oc_u_${cleanEmail}`, JSON.stringify(updatedUser));
    usersRef.current = { ...usersRef.current, [cleanEmail]: updatedUser };
    setUsers(prev => ({ ...prev, [cleanEmail]: updatedUser }));
    if ((currentUserRef.current || currentUser)?.email.trim().toLowerCase() === cleanEmail) {
      currentUserRef.current = updatedUser;
      setCurrentUser(updatedUser);
    }
    // Sync profile across devices in Supabase public.profiles
    return upsertProfileToSupabase(updatedUser).catch((err: any) => ({
      success: false,
      error: err?.message || 'Failed to sync profile to Supabase'
    }));
  };

  const login = (email: string, user?: User) => {
    const cleanEmail = email.trim().toLowerCase();
    safeSetItem('oc_logged', cleanEmail);
    const userToSet = user || usersRef.current[cleanEmail] || users[cleanEmail] || null;
    currentUserRef.current = userToSet;
    setCurrentUser(userToSet);
    if (userToSet) {
      setNotifications(JSON.parse(localStorage.getItem(`oc_notif_${cleanEmail}`) || '[]'));
      setSearchHistory(JSON.parse(localStorage.getItem(`oc_search_${cleanEmail}`) || '[]'));
      setMessages(JSON.parse(localStorage.getItem(`oc_msgs_${cleanEmail}`) || '{}'));
    }
  };

  const logout = () => {
    localStorage.removeItem('oc_logged');
    currentUserRef.current = null;
    setCurrentUser(null);
    setMessages({});
    setNotifications([]);
    setSearchHistory([]);
    signOutFromSupabase().catch(() => {});
  };

  const updateCurrentUser = async (updates: Partial<User>): Promise<{ success: boolean; error?: string }> => {
    const baseUser = currentUserRef.current || currentUser;
    if (!baseUser) return { success: false, error: 'No active user session' };
    const updated: User = { ...baseUser, ...updates, updatedAt: Date.now() };
    currentUserRef.current = updated;
    setCurrentUser(updated);
    const profileRes = await saveUser(updated);
    await updateUserMetadataInSupabase(updated).catch(() => {});
    return profileRes;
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
    safeSetItem('oc_applications', JSON.stringify(newList));
    // Persist to Supabase so the employer can see it in real-time
    createApplicationInSupabase(newApp).catch(() => {});
  };

  const updateApplicationStatus = (appId: string, status: ApplicationStatus) => {
    const newList = applications.map(app => 
      app.id === appId ? { ...app, status, updatedAt: Date.now() } : app
    );
    setApplications(newList);
    safeSetItem('oc_applications', JSON.stringify(newList));
    // Update in Supabase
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

  const addCommunityPost = (content: string, image?: string) => {
    if (!currentUser) return;
    const cleanEmail = currentUser.email.trim().toLowerCase();
    const newPost: CommunityPost = {
      id: Date.now().toString(),
      authorEmail: cleanEmail,
      authorName: currentUser.bizName || currentUser.name || cleanEmail,
      authorPhoto: currentUser.photo || currentUser.logo,
      content,
      image,
      timestamp: Date.now(),
      likes: []
    };
    const newList = [newPost, ...communityPosts];
    setCommunityPosts(newList);
    cacheCommunityPosts(newList);
    // Persist to Supabase so every user sees this community post
    createCommunityPostInSupabase(newPost).catch(() => {});
  };

  const likePost = (postId: string) => {
    if (!currentUser) return;
    const cleanEmail = currentUser.email.trim().toLowerCase();
    let updatedLikes: string[] = [];
    const newList = communityPosts.map(p => {
      if (p.id === postId) {
        const liked = p.likes.includes(cleanEmail);
        updatedLikes = liked 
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
    cacheCommunityPosts(newList);
    // Update likes in Supabase
    updateCommunityPostLikesInSupabase(postId, updatedLikes).catch(() => {});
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
    safeSetItem('oc_events', JSON.stringify(newList));
    // Persist to Supabase so everyone can see and discover the event
    createEventInSupabase(newEvent).catch(() => {});
  };

  const joinEvent = (eventId: string) => {
    if (!currentUser) return;
    const cleanEmail = currentUser.email.trim().toLowerCase();
    let updatedAttendees: string[] = [];
    const newList = events.map(e => {
      if (e.id === eventId) {
        const attending = e.attendees.includes(cleanEmail);
        updatedAttendees = attending 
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
    safeSetItem('oc_events', JSON.stringify(newList));
    // Update attendees in Supabase
    updateEventAttendeesInSupabase(eventId, updatedAttendees).catch(() => {});
  };

  const addNotificationTo = (email: string, notif: Omit<Notification, 'id' | 'time' | 'read'>) => {
    const key = `oc_notif_${email}`;
    const newNotif: Notification = {
      ...notif,
      id: Date.now(),
      time: Date.now(),
      read: false
    };
    
    let list: Notification[] = [];
    try {
      list = JSON.parse(localStorage.getItem(key) || '[]');
    } catch (e) {}
    
    const newList = [newNotif, ...list].slice(0, 50);
    safeSetItem(key, JSON.stringify(newList));
    
    if (currentUser?.email === email) {
      setNotifications(newList);
    }
  };

  const sendMessage = (toEmail: string, text: string) => {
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

    const newMsgs = { ...messages };
    newMsgs[key] = [...(newMsgs[key] || []), newMsg];
    setMessages(newMsgs);
    safeSetItem(`oc_msgs_${cleanFrom}`, JSON.stringify(newMsgs));

    // Persist to Supabase database
    sendMessageToSupabase(cleanFrom, cleanTo, text.trim()).catch(() => {});

    const recipientName = currentUser.bizName || currentUser.name || currentUser.email;
    addNotificationTo(cleanTo, {
      type: 'msg',
      text: `New message from ${recipientName}`,
      sub: text.trim().slice(0, 50)
    });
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
    
    const newMsgs = { ...messages, [key]: updatedThread };
    setMessages(newMsgs);
    safeSetItem(`oc_msgs_${cleanMy}`, JSON.stringify(newMsgs));

    // Sync read state with Supabase
    markMessagesAsReadInSupabase(cleanMy, cleanOther).catch(() => {});
  };

  const markNotifsRead = () => {
    if (!currentUser) return;
    const updated = notifications.map(n => ({ ...n, read: true }));
    setNotifications(updated);
    safeSetItem(`oc_notif_${currentUser.email}`, JSON.stringify(updated));
  };

  const saveJobSearch = (type: string, location: string) => {
    if (!currentUser) return;
    if (type === 'all' && !location) return;

    const key = `oc_search_${currentUser.email}`;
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
    safeSetItem(key, JSON.stringify(newList));
  };

  const clearSearchHistory = () => {
    if (!currentUser) return;
    const key = `oc_search_${currentUser.email}`;
    setSearchHistory([]);
    localStorage.removeItem(key);
  };

  const deleteUser = (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    localStorage.removeItem(`oc_u_${cleanEmail}`);
    setUsers(prev => {
      const copy = { ...prev };
      delete copy[cleanEmail];
      return copy;
    });
    if (currentUser?.email.trim().toLowerCase() === cleanEmail) {
      logout();
    }
  };

  const toggleUserVerified = (email: string, isVerified: boolean, reason?: string) => {
    const cleanEmail = email.trim().toLowerCase();
    const targetUser = users[cleanEmail];
    if (!targetUser) return;

    const updated: User = {
      ...targetUser,
      isVerified,
      verificationPending: false,
      verificationReason: reason || (isVerified ? 'Approved by Platform Administrator' : 'Verification declined by Administrator')
    };

    saveUser(updated);

    addNotificationTo(cleanEmail, {
      type: 'account',
      text: isVerified ? 'Identity Verified! Badge Granted' : 'Verification Status Updated',
      sub: reason || (isVerified ? 'An administrator has verified your national identity document.' : 'Your verification request was reviewed.')
    });
  };

  const toggleUserAdmin = (email: string, isAdmin: boolean) => {
    const cleanEmail = email.trim().toLowerCase();
    const targetUser = users[cleanEmail];
    if (!targetUser) return;

    const updated: User = {
      ...targetUser,
      isAdmin: Boolean(isAdmin)
    };

    saveUser(updated);
  };

  const addJob = (jobData: Omit<Job, 'id'> | Job) => {
    const newJob: Job = {
      ...jobData,
      id: 'id' in jobData && jobData.id ? jobData.id : Date.now()
    };
    const updated = [newJob, ...jobs.filter(j => j.id !== newJob.id)];
    setJobs(updated);
    safeSetItem('oc_jobs', JSON.stringify(updated));
    // Persist to Supabase so all users can see this job posting
    createJobInSupabase(newJob).then(res => {
      if (res.data?.id && res.data.id !== newJob.id) {
        setJobs(curr => curr.map(j => j.id === newJob.id ? { ...j, id: res.data!.id } : j));
      }
    }).catch(() => {});
  };

  const deleteJob = (jobId: number) => {
    const updated = jobs.filter(j => j.id !== jobId);
    setJobs(updated);
    safeSetItem('oc_jobs', JSON.stringify(updated));
    deleteJobFromSupabase(jobId).catch(() => {});
  };

  const deleteAnnouncement = (annId: number) => {
    const updated = announcements.filter(a => a.id !== annId);
    setAnnouncements(updated);
    safeSetItem('oc_ann', JSON.stringify(updated));
  };

  const deleteCommunityPost = (postId: string) => {
    const updated = communityPosts.filter(p => p.id !== postId);
    setCommunityPosts(updated);
    cacheCommunityPosts(updated);
    deleteCommunityPostFromSupabase(postId).catch(() => {});
  };

  const deleteEvent = (eventId: string) => {
    const updated = events.filter(e => e.id !== eventId);
    setEvents(updated);
    safeSetItem('oc_events', JSON.stringify(updated));
    deleteEventFromSupabase(eventId).catch(() => {});
  };

  const broadcastNotification = (title: string, message: string) => {
    const userEmails = Object.keys(users);
    userEmails.forEach(email => {
      addNotificationTo(email, {
        type: 'account',
        text: title,
        sub: message
      });
    });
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
      hostEmail: data.hostEmail,
      hostName: data.hostName,
      bookerEmail: currentUser.email,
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
    safeSetItem('oc_appointments', JSON.stringify(newList));

    // Send notification to host
    addNotificationTo(data.hostEmail, {
      type: 'msg',
      text: `New Call Booking from ${newAppt.bookerName}`,
      sub: `${data.topic} on ${data.date} @ ${data.timeSlot}`
    });

    // Also auto-send a message in chat thread
    sendMessage(
      data.hostEmail, 
      `📅 [Discovery Call Booked]\nTopic: ${data.topic}\nDate: ${data.date}\nTime: ${data.timeSlot}${data.notes ? `\nNotes: ${data.notes}` : ''}`
    );

    return newAppt;
  };

  const cancelAppointment = (appointmentId: string) => {
    const newList = appointments.map(a => 
      a.id === appointmentId ? { ...a, status: 'Cancelled' as const } : a
    );
    setAppointments(newList);
    safeSetItem('oc_appointments', JSON.stringify(newList));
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
    
    // Determine the designated admin recipient:
    // 1. If explicit targetAdminEmail provided, use it
    // 2. Otherwise find an admin among registered users (isAdmin or role === 'Admin')
    // 3. Fallback to default admin email 'adrielaturinda4@gmail.com'
    const availableAdmins = (Object.values(users) as User[]).filter(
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

    // 1. Update state & localStorage
    const updated = [newSuggestion, ...suggestions.filter(s => s.id !== newSuggestion.id)];
    setSuggestions(updated);
    safeSetItem('oc_suggestions', JSON.stringify(updated));

    // 2. Persist to Supabase
    createSuggestionInSupabase(newSuggestion).catch(() => {});

    // 3. DIRECTLY SEND REAL CHAT MESSAGE TO THE ADMIN
    const formattedChatText = `💡 [OFFICIAL SUGGESTION: ${newSuggestion.category.toUpperCase()}]
Urgency: ${newSuggestion.urgency}
Subject: ${newSuggestion.subject}

${newSuggestion.content}

— Submitted directly by ${senderDisplayName} (${senderClean})`;

    sendMessage(targetAdmin, formattedChatText);

    // 4. Send high-priority notification to the Admin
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
    safeSetItem('oc_suggestions', JSON.stringify(updated));
    updateSuggestionStatusInSupabase(suggestionId, status, adminResponse).catch(() => {});

    const targetSugg = suggestions.find(s => s.id === suggestionId);
    if (targetSugg && adminResponse && currentUser) {
      const adminName = currentUser.name || currentUser.bizName || 'Online Corporate Administration';
      const replyMsg = `RE: Suggestion [${targetSugg.subject}] Status: ${status}\n\n${adminResponse}\n\n— ${adminName}`;
      sendMessage(targetSugg.senderEmail, replyMsg);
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
    safeSetItem('oc_suggestions', JSON.stringify(updated));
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
    saveUser,
    login,
    logout,
    updateCurrentUser,
    addNotificationTo,
    setAnnouncements,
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
    markThreadAsRead,
    markNotifsRead,
    setNotifications,
    saveJobSearch,
    clearSearchHistory,
    deleteUser,
    toggleUserVerified,
    toggleUserAdmin,
    deleteJob,
    deleteAnnouncement,
    deleteCommunityPost,
    deleteEvent,
    broadcastNotification
  };
}
