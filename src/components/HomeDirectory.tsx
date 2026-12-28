import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Briefcase,
  Building,
  CalendarDays,
  ChevronRight,
  MapPin,
  Megaphone,
  MessageSquare,
  Play,
  Plus,
  Star,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { Announcement, Job, User } from '../types';
import { VerifiedBadge } from './VerifiedBadge';
import { getEmbedVideoUrl } from '../lib/communityMedia';

export type HomeCategoryFilter = 'all' | 'businesses' | 'employers' | 'professionals' | 'ads' | 'services';

interface HomeDirectoryProps {
  usersList: User[];
  usersByEmail: Record<string, User>;
  serviceAds: Announcement[];
  jobs: Job[];
  currentUser: User | null;
  isMainAdmin: boolean;
  activeCategory: HomeCategoryFilter;
  onChangeCategory: (category: HomeCategoryFilter) => void;
  onOpenProfile: (target: User | string) => void;
  onBookCall: (user: User) => void;
  onInquireAd: (ad: Announcement) => void;
  onOpenPostAd: () => void;
  onDeleteAd: (id: string) => void;
  onOpenAdLightbox: (ad: Announcement, index: number) => void;
  onViewAdDetails: (ad: Announcement) => void;
  onViewJobsPage: () => void;
  onApplyJob: (job: Job) => void;
}

const calcAvgRating = (ratings: number[] = []): number => {
  if (!ratings || ratings.length === 0) return 0;
  return ratings.reduce((a, b) => a + b, 0) / ratings.length;
};

const formatRating = (ratings: number[] = []): string => {
  const avg = calcAvgRating(ratings);
  return avg > 0 ? avg.toFixed(1) : 'New';
};

const getInitials = (label: string): string => {
  const words = (label || 'OC').trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`.toUpperCase();
  return (words[0] || 'OC').slice(0, 2).toUpperCase();
};

const computeTrendingScore = (u: User, openJobsCount: number): number => {
  const verifiedBoost = u.isVerified ? 35 : 0;
  const ratingScore = calcAvgRating(u.ratings) * 10;
  const viewsScore = Math.min(u.views || 0, 500) * 0.12;
  const servicesScore = (u.services || []).filter(s => s.active !== false).length * 8;
  const endorsementsScore = (u.endorsements || []).length * 4;
  const jobsScore = openJobsCount * 6;
  return verifiedBoost + ratingScore + viewsScore + servicesScore + endorsementsScore + jobsScore;
};

const MemberAvatar: React.FC<{
  src?: string;
  name: string;
  sizeClass?: string;
  roundedClass?: string;
  fit?: 'cover' | 'contain';
  darkSurface?: boolean;
}> = ({
  src,
  name,
  sizeClass = 'w-14 h-14',
  roundedClass = 'rounded-xl',
  fit = 'cover',
  darkSurface = false,
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${sizeClass} ${roundedClass} shrink-0 flex items-center justify-center font-serif font-bold text-sm select-none ${
          darkSurface
            ? 'bg-oc-gold/15 text-oc-gold-light border border-oc-gold/25'
            : 'bg-oc-navy text-oc-gold border border-oc-gold/20'
        }`}
        aria-hidden="true"
      >
        {getInitials(name)}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} ${roundedClass} shrink-0 ${
        fit === 'contain' ? 'object-contain bg-white/10 p-1' : 'object-cover'
      } border border-oc-gold/15`}
    />
  );
};

interface SectionHeaderProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  count: number;
  actionLabel?: string;
  onAction?: () => void;
  extraAction?: React.ReactNode;
}

const SectionHeader: React.FC<SectionHeaderProps> = ({
  icon,
  title,
  subtitle,
  count,
  actionLabel,
  onAction,
  extraAction,
}) => (
  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-5">
    <div className="min-w-0">
      <div className="flex items-center gap-2.5">
        <span className="text-oc-gold shrink-0">{icon}</span>
        <h3 className="text-xl font-serif font-bold text-oc-navy dark:text-white tracking-tight">
          {title}
        </h3>
        <span className="text-xs font-semibold text-gray-400 dark:text-gray-400 tabular-nums">
          {count}
        </span>
      </div>
      <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
        {subtitle}
      </p>
    </div>

    <div className="flex items-center gap-3 shrink-0">
      {extraAction}
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex items-center gap-1 text-xs font-bold text-oc-gold hover:text-oc-navy dark:hover:text-oc-gold-light transition-colors whitespace-nowrap shrink-0 cursor-pointer py-1"
        >
          <span>{actionLabel}</span>
          <ArrowRight size={13} />
        </button>
      )}
    </div>
  </div>
);

export const HomeDirectory: React.FC<HomeDirectoryProps> = ({
  usersList,
  usersByEmail,
  serviceAds,
  jobs,
  currentUser,
  isMainAdmin,
  activeCategory,
  onChangeCategory,
  onOpenProfile,
  onBookCall,
  onInquireAd,
  onOpenPostAd,
  onDeleteAd,
  onOpenAdLightbox,
  onViewAdDetails,
  onViewJobsPage,
  onApplyJob,
}) => {
  const [openToWorkOnly, setOpenToWorkOnly] = useState(false);

  const openJobsByEmployer = useMemo(() => {
    const map: Record<string, number> = {};
    jobs.forEach(j => {
      const key = (j.posterEmail || '').trim().toLowerCase();
      if (key) map[key] = (map[key] || 0) + 1;
    });
    return map;
  }, [jobs]);

  const businesses = useMemo(() => {
    return usersList
      .filter(u => u.role === 'BusinessOwner')
      .sort((a, b) => {
        const scoreA = computeTrendingScore(a, openJobsByEmployer[(a.email || '').trim().toLowerCase()] || 0);
        const scoreB = computeTrendingScore(b, openJobsByEmployer[(b.email || '').trim().toLowerCase()] || 0);
        return scoreB - scoreA;
      });
  }, [usersList, openJobsByEmployer]);

  const trendingBusinesses = useMemo(() => {
    return businesses.slice(0, 8);
  }, [businesses]);

  const employers = useMemo(() => {
    return usersList
      .filter(u => u.role === 'Employer')
      .sort((a, b) => {
        const jobsA = openJobsByEmployer[(a.email || '').trim().toLowerCase()] || 0;
        const jobsB = openJobsByEmployer[(b.email || '').trim().toLowerCase()] || 0;
        if (jobsB !== jobsA) return jobsB - jobsA;
        return (b.isVerified ? 1 : 0) - (a.isVerified ? 1 : 0) || calcAvgRating(b.ratings) - calcAvgRating(a.ratings);
      });
  }, [usersList, openJobsByEmployer]);

  const professionals = useMemo(() => {
    const list = usersList
      .filter(u => u.role === 'Employee' || (!u.role))
      .sort((a, b) => {
        const openDiff = (b.openToWork ? 1 : 0) - (a.openToWork ? 1 : 0);
        if (openDiff !== 0) return openDiff;
        const verifiedDiff = (b.isVerified ? 1 : 0) - (a.isVerified ? 1 : 0);
        if (verifiedDiff !== 0) return verifiedDiff;
        return calcAvgRating(b.ratings) - calcAvgRating(a.ratings);
      });
    return openToWorkOnly ? list.filter(u => u.openToWork) : list;
  }, [usersList, openToWorkOnly]);

  const serviceProviders = useMemo(() => {
    return usersList
      .filter(u => (u.services || []).some(s => s.active !== false))
      .sort((a, b) => {
        const countA = (a.services || []).filter(s => s.active !== false).length;
        const countB = (b.services || []).filter(s => s.active !== false).length;
        return countB - countA || calcAvgRating(b.ratings) - calcAvgRating(a.ratings);
      });
  }, [usersList]);

  const allProfessionalsCount = useMemo(
    () => usersList.filter(u => u.role === 'Employee' || !u.role).length,
    [usersList]
  );

  const openToWorkCount = useMemo(
    () => usersList.filter(u => (u.role === 'Employee' || !u.role) && u.openToWork).length,
    [usersList]
  );

  const categoryTabs: { id: HomeCategoryFilter; label: string; count: number; icon: React.ComponentType<{ size?: number }> }[] = [
    { id: 'all', label: 'Overview', count: usersList.length, icon: TrendingUp },
    { id: 'businesses', label: 'Businesses', count: businesses.length, icon: Building },
    { id: 'employers', label: 'Employers', count: employers.length, icon: Briefcase },
    { id: 'professionals', label: 'Professionals', count: allProfessionalsCount, icon: UserCheck },
    { id: 'services', label: 'Services', count: serviceProviders.length, icon: Wrench },
    { id: 'ads', label: 'Service Ads', count: serviceAds.length, icon: Megaphone },
  ];

  const renderMemberCard = (u: User, variant: 'business' | 'employer' | 'professional' | 'service') => {
    const emailKey = (u.email || '').trim().toLowerCase();
    const displayName =
      variant === 'business'
        ? (u.bizName || u.name || u.email)
        : variant === 'employer'
        ? (u.business || u.bizName || u.name || u.email)
        : (u.name || u.bizName || u.email);
    const subtitle =
      variant === 'business'
        ? (u.industry || u.speciality || 'Registered Business')
        : variant === 'employer'
        ? (u.occupation || u.industry || (u.business && u.name ? `Hiring lead · ${u.name}` : 'Employer'))
        : (u.occupation || u.speciality || 'Professional');
    const activeServices = (u.services || []).filter(s => s.active !== false);
    const openJobsCount = openJobsByEmployer[emailKey] || 0;
    const avatarSrc = variant === 'business' ? (u.logo || u.photo) : (u.photo || u.logo);
    const canBook = Boolean(currentUser && currentUser.email.trim().toLowerCase() !== emailKey);

    return (
      <div
        key={u.email}
        onClick={() => onOpenProfile(u)}
        role="button"
        tabIndex={0}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenProfile(u);
          }
        }}
        className="group bg-white dark:bg-oc-navy p-5 rounded-2xl border border-oc-gold/15 hover:border-oc-gold/45 shadow-sm hover:shadow-md transition-all duration-200 text-left flex flex-col justify-between gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-oc-gold"
      >
        <div className="space-y-3">
          <div className="flex items-start gap-3.5">
            <MemberAvatar
              src={avatarSrc}
              name={displayName}
              sizeClass="w-13 h-13"
              roundedClass="rounded-xl"
              fit={variant === 'business' && u.logo ? 'contain' : 'cover'}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <h4 className="font-bold text-sm text-oc-navy dark:text-white truncate group-hover:text-oc-gold transition-colors">
                  {displayName}
                </h4>
                {u.isVerified && <VerifiedBadge variant="icon" size="sm" />}
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                {subtitle}
              </p>
              <div className="flex items-center gap-1.5 text-[11px] text-gray-500 dark:text-gray-400 mt-1.5 flex-wrap tabular-nums">
                <span className="inline-flex items-center gap-0.5 text-oc-gold font-semibold">
                  <Star size={11} fill="currentColor" />
                  {formatRating(u.ratings)}
                </span>
                {variant === 'employer' && openJobsCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                      {openJobsCount} open role{openJobsCount > 1 ? 's' : ''}
                    </span>
                  </>
                )}
                {variant === 'professional' && u.openToWork && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                      Open to work
                    </span>
                  </>
                )}
                {activeServices.length > 0 && variant !== 'employer' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-oc-navy dark:text-oc-gold-light font-medium">
                      {activeServices.length} service{activeServices.length > 1 ? 's' : ''}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {u.description && (
            <p className="text-xs text-gray-600 dark:text-gray-300 line-clamp-2 leading-relaxed">
              {u.description}
            </p>
          )}

          {activeServices.length > 0 && (variant === 'service' || variant === 'business') && (
            <div className="text-[11px] text-gray-500 dark:text-gray-400 truncate pt-1">
              <span className="text-oc-gold font-semibold">Featured:</span>{' '}
              <span className="text-oc-navy dark:text-gray-200 font-medium">{activeServices[0].title}</span>
              {activeServices[0].price ? ` · ${activeServices[0].price}` : ''}
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-oc-gold/10 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400 truncate min-w-0">
            <MapPin size={12} className="text-oc-gold/70 shrink-0" />
            <span className="truncate">{u.location || u.country || 'Kampala'}</span>
          </span>
          {canBook ? (
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                onBookCall(u);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-oc-gold/12 hover:bg-oc-gold text-oc-gold hover:text-oc-navy rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CalendarDays size={12} />
              <span>Book Call</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-oc-gold whitespace-nowrap shrink-0">
              <span>View</span>
              <ChevronRight size={13} />
            </span>
          )}
        </div>
      </div>
    );
  };

  const renderServiceAdCard = (ad: Announcement) => {
    const posterUser = usersByEmail[(ad.posterEmail || '').trim().toLowerCase()];
    const canDelete = Boolean(
      currentUser &&
        (currentUser.email.trim().toLowerCase() === (ad.posterEmail || '').trim().toLowerCase() || isMainAdmin)
    );
    const adMedia = Array.isArray(ad.media) ? ad.media.filter(m => m && m.url) : [];
    const cover = adMedia[0];
    const coverEmbed = cover && cover.type === 'video' ? getEmbedVideoUrl(cover.url) : null;
    const photoCount = adMedia.filter(m => m.type === 'image').length;
    const videoCount = adMedia.filter(m => m.type === 'video').length;
    const mediaSummary = [
      photoCount > 0 ? `${photoCount} photo${photoCount > 1 ? 's' : ''}` : '',
      videoCount > 0 ? `${videoCount} video${videoCount > 1 ? 's' : ''}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <div
        key={ad.id}
        className="bg-white dark:bg-oc-navy rounded-2xl border border-oc-gold/15 shadow-sm hover:border-oc-gold/50 hover:shadow-md transition-all duration-200 flex flex-col justify-between overflow-hidden group"
      >
        <div>
          {cover && (
            <button
              type="button"
              onClick={() => onViewAdDetails(ad)}
              className="relative w-full aspect-[16/9] bg-oc-navy overflow-hidden block cursor-pointer"
              title="View service ad details"
            >
              {cover.type === 'image' ? (
                <img
                  src={cover.url}
                  alt={ad.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              ) : coverEmbed ? (
                <div className="w-full h-full bg-gradient-to-br from-oc-navy via-slate-900 to-oc-navy-mid flex flex-col items-center justify-center text-white gap-2">
                  <div className="w-12 h-12 rounded-full bg-oc-gold/90 text-oc-navy flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                    <Play size={20} fill="currentColor" className="ml-0.5" />
                  </div>
                  <span className="text-[11px] font-semibold text-oc-gold-light">Watch Video</span>
                </div>
              ) : (
                <>
                  <video
                    src={cover.url}
                    preload="metadata"
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                    <div className="w-11 h-11 rounded-full bg-oc-gold/90 text-oc-navy flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                      <Play size={18} fill="currentColor" className="ml-0.5" />
                    </div>
                  </div>
                </>
              )}
              {mediaSummary && adMedia.length > 1 && (
                <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/75 text-white text-[10px] font-semibold tabular-nums">
                  {mediaSummary}
                </span>
              )}
            </button>
          )}

          <div
            role="button"
            tabIndex={0}
            onClick={() => onViewAdDetails(ad)}
            onKeyDown={e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onViewAdDetails(ad);
              }
            }}
            className="p-5 pb-3 space-y-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-oc-gold"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-oc-gold truncate">
                {ad.occupation || 'Service Ad'}
                <span className="text-gray-400 font-normal"> · {ad.time}</span>
              </span>
              {canDelete && (
                <button
                  type="button"
                  onClick={e => {
                    e.stopPropagation();
                    onDeleteAd(ad.id);
                  }}
                  className="text-red-400 hover:text-red-500 p-1 rounded-lg hover:bg-red-500/10 transition-colors cursor-pointer shrink-0"
                  title="Remove Service Ad"
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>

            <h4 className="font-bold text-sm text-oc-navy dark:text-white line-clamp-1 group-hover:text-oc-gold transition-colors">
              {ad.title}
            </h4>

            {(ad.price || ad.location || ad.deliveryMode) && (
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-gray-500 dark:text-gray-400 tabular-nums">
                {ad.price && (
                  <span className="font-bold text-oc-navy dark:text-oc-gold-light">{ad.price}</span>
                )}
                {ad.price && (ad.location || ad.deliveryMode) && <span aria-hidden="true">·</span>}
                {ad.location && (
                  <span className="inline-flex items-center gap-0.5">
                    <MapPin size={11} className="text-oc-gold/70 shrink-0" />
                    {ad.location}
                  </span>
                )}
                {ad.location && ad.deliveryMode && <span aria-hidden="true">·</span>}
                {ad.deliveryMode && <span>{ad.deliveryMode}</span>}
              </div>
            )}

            <p className="text-xs text-gray-600 dark:text-gray-300 line-clamp-2 leading-relaxed">
              {ad.desc}
            </p>
          </div>
        </div>

        <div className="px-5 pb-5 pt-3 space-y-3 border-t border-oc-gold/10">
          <button
            type="button"
            onClick={() => onOpenProfile(ad.posterEmail)}
            className="flex items-center gap-2.5 text-left w-full group/poster cursor-pointer"
          >
            <MemberAvatar
              src={posterUser?.photo || posterUser?.logo}
              name={posterUser?.bizName || posterUser?.name || ad.posterName}
              sizeClass="w-8 h-8"
              roundedClass="rounded-lg"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-oc-navy dark:text-white truncate group-hover/poster:text-oc-gold transition-colors flex items-center gap-1">
                <span>{posterUser?.bizName || posterUser?.name || ad.posterName}</span>
                {posterUser?.isVerified && <VerifiedBadge variant="icon" size="xs" />}
              </div>
              <div className="text-[11px] text-gray-400 truncate">{ad.contact}</div>
            </div>
          </button>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onViewAdDetails(ad)}
              className="flex-1 bg-oc-navy dark:bg-white/10 hover:bg-oc-navy-mid dark:hover:bg-white/15 text-white font-bold py-2 px-3 rounded-xl text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>View Details</span>
              <ChevronRight size={13} />
            </button>
            {currentUser && currentUser.email.trim().toLowerCase() !== (ad.posterEmail || '').trim().toLowerCase() ? (
              <button
                type="button"
                onClick={() => onInquireAd(ad)}
                className="px-3.5 py-2 bg-oc-gold/15 hover:bg-oc-gold hover:text-oc-navy text-oc-gold font-bold rounded-xl text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <MessageSquare size={12} />
                <span>Inquire</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenProfile(ad.posterEmail)}
                className="px-3.5 py-2 bg-oc-cream dark:bg-white/5 hover:bg-oc-gold/10 text-oc-navy dark:text-gray-200 font-bold rounded-xl text-[11px] transition-colors cursor-pointer whitespace-nowrap"
              >
                Profile
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const showAll = activeCategory === 'all';
  const showBusinesses = showAll || activeCategory === 'businesses';
  const showEmployers = showAll || activeCategory === 'employers';
  const showProfessionals = showAll || activeCategory === 'professionals';
  const showServices = activeCategory === 'services';
  const showAds = showAll || activeCategory === 'ads';

  return (
    <div className="space-y-10">
      {/* Browse by Category Strip */}
      <nav
        aria-label="Homepage categories"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar border-b border-oc-gold/15"
      >
        {categoryTabs.map(tab => {
          const TabIcon = tab.icon;
          const isActive = activeCategory === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeCategory(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer -mb-[1px] ${
                isActive
                  ? 'border-oc-gold text-oc-navy dark:text-oc-gold-light'
                  : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-oc-navy dark:hover:text-white'
              }`}
            >
              <TabIcon size={14} />
              <span>{tab.label}</span>
              <span className={`text-[11px] tabular-nums ${isActive ? 'text-oc-gold font-bold' : 'text-gray-400'}`}>
                {tab.count}
              </span>
            </button>
          );
        })}
      </nav>

      {/* 1. Trending Businesses (only in Overview) */}
      {showAll && trendingBusinesses.length > 0 && (
        <section>
          <SectionHeader
            icon={<TrendingUp size={19} />}
            title="Trending Businesses"
            subtitle="Top-rated and most active registered companies on Online Corporate"
            count={trendingBusinesses.length}
            actionLabel={businesses.length > 0 ? 'All businesses' : undefined}
            onAction={() => onChangeCategory('businesses')}
          />

          <div className="flex gap-4 overflow-x-auto pb-3 snap-x snap-mandatory no-scrollbar">
            {trendingBusinesses.map(u => {
              const displayName = u.bizName || u.name || u.email;
              const activeSvcCount = (u.services || []).filter(s => s.active !== false).length;
              return (
                <motion.button
                  key={u.email}
                  type="button"
                  whileHover={{ y: -3 }}
                  transition={{ duration: 0.18 }}
                  onClick={() => onOpenProfile(u)}
                  className="snap-start flex-shrink-0 w-56 bg-oc-navy p-5 rounded-2xl border border-oc-gold/20 hover:border-oc-gold/55 cursor-pointer relative overflow-hidden group shadow-md text-left flex flex-col justify-between gap-4"
                >
                  <div className="absolute -top-2 -right-2 p-2 opacity-[0.07] text-oc-gold-light group-hover:opacity-[0.14] transition-opacity pointer-events-none">
                    <Building size={72} />
                  </div>

                  <div className="space-y-3 relative z-10">
                    <div className="flex items-start justify-between gap-2">
                      <MemberAvatar
                        src={u.logo || u.photo}
                        name={displayName}
                        sizeClass="w-11 h-11"
                        roundedClass="rounded-xl"
                        fit={u.logo ? 'contain' : 'cover'}
                        darkSurface
                      />
                      <span className="inline-flex items-center gap-0.5 text-oc-gold font-bold text-[11px] tabular-nums">
                        <Star size={11} fill="currentColor" />
                        {formatRating(u.ratings)}
                      </span>
                    </div>

                    <div>
                      <div className="text-white font-bold text-sm truncate flex items-center gap-1.5">
                        <span className="truncate">{displayName}</span>
                        {u.isVerified && <VerifiedBadge variant="icon" size="xs" />}
                      </div>
                      <div className="text-oc-gold-light text-[11px] truncate mt-0.5">
                        {u.industry || u.speciality || 'Registered Business'}
                      </div>
                    </div>

                    {u.description && (
                      <p className="text-[11px] text-gray-300 line-clamp-2 leading-snug">
                        {u.description}
                      </p>
                    )}
                  </div>

                  <div className="pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px] text-gray-300 relative z-10">
                    <span className="truncate">{u.location || 'Kampala'}</span>
                    {activeSvcCount > 0 && (
                      <span className="text-oc-gold font-semibold whitespace-nowrap shrink-0 tabular-nums ml-2">
                        {activeSvcCount} service{activeSvcCount > 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                </motion.button>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. Businesses */}
      {showBusinesses && (
        <section className={showAll ? 'pt-8 border-t border-oc-gold/10' : ''}>
          <SectionHeader
            icon={<Building size={19} />}
            title="Businesses"
            subtitle="Explore registered companies, agencies, and local brands"
            count={businesses.length}
            actionLabel={showAll && businesses.length > 6 ? `View all ${businesses.length}` : undefined}
            onAction={() => onChangeCategory('businesses')}
          />

          {businesses.length > 0 ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {(showAll ? businesses.slice(0, 6) : businesses).map(u => renderMemberCard(u, 'business'))}
            </div>
          ) : (
            <div className="bg-white/60 dark:bg-oc-navy/60 border border-dashed border-oc-gold/20 rounded-2xl p-8 text-center">
              <p className="text-xs text-gray-500 dark:text-gray-400">No businesses registered yet.</p>
            </div>
          )}
        </section>
      )}

      {/* 3. Employers */}
      {showEmployers && (
        <section className={showAll ? 'pt-8 border-t border-oc-gold/10' : ''}>
          <SectionHeader
            icon={<Briefcase size={19} />}
            title="Employers"
            subtitle="Organizations and hiring leaders actively looking for talent"
            count={employers.length}
            actionLabel={showAll && employers.length > 6 ? `View all ${employers.length}` : undefined}
            onAction={() => onChangeCategory('employers')}
          />

          {employers.length > 0 ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {(showAll ? employers.slice(0, 6) : employers).map(u => renderMemberCard(u, 'employer'))}
            </div>
          ) : (
            <div className="bg-white/60 dark:bg-oc-navy/60 border border-dashed border-oc-gold/20 rounded-2xl p-8 text-center">
              <p className="text-xs text-gray-500 dark:text-gray-400">No employers registered yet.</p>
            </div>
          )}
        </section>
      )}

      {/* 4. Professionals */}
      {showProfessionals && (
        <section className={showAll ? 'pt-8 border-t border-oc-gold/10' : ''}>
          <SectionHeader
            icon={<Users size={19} />}
            title="Professionals"
            subtitle="Skilled employees, freelancers, and specialists ready to connect"
            count={professionals.length}
            actionLabel={showAll && allProfessionalsCount > 6 ? `View all ${allProfessionalsCount}` : undefined}
            onAction={() => onChangeCategory('professionals')}
            extraAction={
              openToWorkCount > 0 ? (
                <button
                  type="button"
                  onClick={() => setOpenToWorkOnly(prev => !prev)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                    openToWorkOnly
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-oc-navy text-gray-600 dark:text-gray-300 border-oc-gold/20 hover:border-emerald-500/50'
                  }`}
                >
                  Open to work ({openToWorkCount})
                </button>
              ) : null
            }
          />

          {professionals.length > 0 ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {(showAll ? professionals.slice(0, 6) : professionals).map(u => renderMemberCard(u, 'professional'))}
            </div>
          ) : (
            <div className="bg-white/60 dark:bg-oc-navy/60 border border-dashed border-oc-gold/20 rounded-2xl p-8 text-center">
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {openToWorkOnly ? 'No professionals currently marked as open to work.' : 'No professionals registered yet.'}
              </p>
              {openToWorkOnly && (
                <button
                  type="button"
                  onClick={() => setOpenToWorkOnly(false)}
                  className="mt-2 text-xs font-bold text-oc-gold hover:underline cursor-pointer"
                >
                  Show all professionals
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {/* Services View */}
      {showServices && (
        <section className="space-y-8">
          <div>
            <SectionHeader
              icon={<Wrench size={19} />}
              title="Service Providers"
              subtitle="Members and businesses offering active services you can book"
              count={serviceProviders.length}
            />
            {serviceProviders.length > 0 ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {serviceProviders.map(u => renderMemberCard(u, 'service'))}
              </div>
            ) : (
              <div className="bg-white/60 dark:bg-oc-navy/60 border border-dashed border-oc-gold/20 rounded-2xl p-8 text-center">
                <p className="text-xs text-gray-500 dark:text-gray-400">No active services listed yet.</p>
              </div>
            )}
          </div>

          <div className="pt-8 border-t border-oc-gold/10">
            <SectionHeader
              icon={<Megaphone size={19} />}
              title="Promoted Service Ads"
              subtitle="Featured offers with photos and videos from our network"
              count={serviceAds.length}
              extraAction={
                currentUser ? (
                  <button
                    type="button"
                    onClick={onOpenPostAd}
                    className="bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shadow-sm hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus size={14} />
                    <span>Post Service Ad</span>
                  </button>
                ) : null
              }
            />
            {serviceAds.length > 0 ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {serviceAds.map(renderServiceAdCard)}
              </div>
            ) : (
              <div className="bg-white/60 dark:bg-oc-navy/60 border border-dashed border-oc-gold/20 rounded-2xl p-8 text-center">
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  No service ads posted yet. Businesses and professionals can promote services directly here or from My Card.
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 5. Service Ads (Overview & Ads tab) */}
      {showAds && (
        <section className={showAll ? 'pt-8 border-t border-oc-gold/10' : ''}>
          <SectionHeader
            icon={<Megaphone size={19} />}
            title="Service Ads"
            subtitle="Featured services and offers posted by businesses and professionals"
            count={serviceAds.length}
            actionLabel={showAll && serviceAds.length > 6 ? `View all ${serviceAds.length}` : undefined}
            onAction={() => onChangeCategory('ads')}
            extraAction={
              currentUser ? (
                <button
                  type="button"
                  onClick={onOpenPostAd}
                  className="bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shadow-sm hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Post Service Ad</span>
                </button>
              ) : null
            }
          />

          {serviceAds.length > 0 ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {(showAll ? serviceAds.slice(0, 6) : serviceAds).map(renderServiceAdCard)}
            </div>
          ) : (
            <div className="bg-white/60 dark:bg-oc-navy/60 border border-dashed border-oc-gold/20 rounded-2xl p-8 text-center">
              <p className="text-xs text-gray-500 dark:text-gray-400">
                No service ads posted yet. Businesses and professionals can promote services directly here or from My Card.
              </p>
            </div>
          )}
        </section>
      )}

      {/* 6. Latest Jobs Preview (Overview only, when jobs exist) */}
      {showAll && jobs.length > 0 && (
        <section className="pt-8 border-t border-oc-gold/10">
          <SectionHeader
            icon={<Briefcase size={19} />}
            title="Latest Job Openings"
            subtitle="Recent career and contract opportunities from employers"
            count={jobs.length}
            actionLabel="Browse job board"
            onAction={onViewJobsPage}
          />

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {jobs.slice(0, 3).map(job => (
              <div
                key={job.id}
                className="bg-white dark:bg-oc-navy p-5 rounded-2xl border border-oc-gold/15 hover:border-oc-gold/45 shadow-sm transition-all flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-oc-gold capitalize">
                    {job.type}
                    <span className="text-gray-400 font-normal"> · {job.time}</span>
                  </div>
                  <h4 className="font-bold text-sm text-oc-navy dark:text-white line-clamp-1">
                    {job.title}
                  </h4>
                  <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                    {job.posterName}
                    {job.location ? ` · ${job.location}` : ''}
                  </p>
                  <p className="text-xs text-gray-600 dark:text-gray-300 line-clamp-2 leading-relaxed">
                    {job.desc}
                  </p>
                </div>

                <div className="pt-3 border-t border-oc-gold/10 flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-oc-navy dark:text-oc-gold-light truncate">
                    {job.salary || 'Negotiable'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onApplyJob(job)}
                    className="px-3 py-1.5 bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy rounded-lg text-[11px] font-bold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
