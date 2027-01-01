import React, { useMemo, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Briefcase,
  Building,
  Calendar,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  DollarSign,
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  MessageSquare,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { Job, JobSearchHistory, User } from '../types';
import {
  JOB_CATEGORIES,
  JOB_SENIORITY_LEVELS,
  JOB_TYPE_LABELS,
  JOB_WORKPLACE_MODES,
  parseJobDetails,
  type ParsedJobDetails,
} from '../lib/jobMeta';
import { VerifiedBadge } from './VerifiedBadge';

interface JobsBoardProps {
  jobs: Job[];
  users: Record<string, User>;
  currentUser: User | null;
  isMainAdmin: boolean;
  jobTypeFilter: string;
  setJobTypeFilter: (val: string) => void;
  jobLocationFilter: string;
  setJobLocationFilter: (val: string) => void;
  searchHistory: JobSearchHistory[];
  onSaveSearch: (type: string, location: string) => void;
  onClearSearchHistory: () => void;
  onOpenPostJob: () => void;
  onApplyJob: (job: Job) => void;
  onDeleteJob: (jobId: number) => void;
  onOpenProfile: (email: string) => void;
  onMessageEmployer: (job: Job) => void;
  onBookCall: (user: User) => void;
  onJoinClick: () => void;
  onOpenTerms: () => void;
}

function getInitials(name?: string): string {
  const parts = (name || 'OC')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'OC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function formatDeadlineLabel(meta: ParsedJobDetails): string | null {
  if (!meta.deadline) return null;
  if (meta.isExpired) return 'Expired';
  if (meta.daysLeft === 0) return 'Closes today';
  if (meta.daysLeft === 1) return '1 day left to apply';
  return `${meta.daysLeft} days left to apply`;
}

function normalizeUrl(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export const JobsBoard: React.FC<JobsBoardProps> = ({
  jobs,
  users,
  currentUser,
  isMainAdmin,
  jobTypeFilter,
  setJobTypeFilter,
  jobLocationFilter,
  setJobLocationFilter,
  searchHistory,
  onSaveSearch,
  onClearSearchHistory,
  onOpenPostJob,
  onApplyJob,
  onDeleteJob,
  onOpenProfile,
  onMessageEmployer,
  onBookCall,
  onJoinClick,
  onOpenTerms,
}) => {
  const [keyword, setKeyword] = useState('');
  const [publishedFilter, setPublishedFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [seniorityFilter, setSeniorityFilter] = useState('all');
  const [workplaceFilter, setWorkplaceFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'title'>('newest');

  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<'about' | 'company'>('about');
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  const enrichedJobs = useMemo(() => {
    return jobs.map(job => ({
      job,
      meta: parseJobDetails(job),
      employer: users[job.posterEmail] || users[job.posterEmail.trim().toLowerCase()],
    }));
  }, [jobs, users]);

  const filteredItems = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const loc = jobLocationFilter.trim().toLowerCase();

    const list = enrichedJobs.filter(({ job, meta, employer }) => {
      const matchesType = jobTypeFilter === 'all' || job.type === jobTypeFilter;
      const matchesLocation = !loc || (job.location || '').toLowerCase().includes(loc);
      const matchesKeyword =
        !q ||
        job.title.toLowerCase().includes(q) ||
        job.posterName.toLowerCase().includes(q) ||
        (job.desc || '').toLowerCase().includes(q) ||
        (employer?.industry || '').toLowerCase().includes(q) ||
        meta.categories.some(c => c.toLowerCase().includes(q));

      const matchesPublished =
        publishedFilter === 'all' ||
        meta.ageDays === null ||
        (publishedFilter === 'today' && meta.ageDays <= 1) ||
        (publishedFilter === '7d' && meta.ageDays <= 7) ||
        (publishedFilter === '30d' && meta.ageDays <= 30);

      const matchesCategory =
        categoryFilter === 'all' ||
        meta.categories.some(c => c.toLowerCase() === categoryFilter.toLowerCase()) ||
        (employer?.industry || '').toLowerCase().includes(categoryFilter.toLowerCase());

      const matchesSeniority =
        seniorityFilter === 'all' ||
        meta.seniority.toLowerCase() === seniorityFilter.toLowerCase();

      const matchesWorkplace =
        workplaceFilter === 'all' ||
        meta.workplace.toLowerCase() === workplaceFilter.toLowerCase() ||
        (workplaceFilter.toLowerCase() === 'remote' && job.type === 'remote');

      return (
        matchesType &&
        matchesLocation &&
        matchesKeyword &&
        matchesPublished &&
        matchesCategory &&
        matchesSeniority &&
        matchesWorkplace
      );
    });

    if (sortBy === 'oldest') {
      return [...list].sort((a, b) => a.job.id - b.job.id);
    }
    if (sortBy === 'title') {
      return [...list].sort((a, b) => a.job.title.localeCompare(b.job.title));
    }
    return [...list].sort((a, b) => b.job.id - a.job.id);
  }, [
    enrichedJobs,
    keyword,
    jobLocationFilter,
    jobTypeFilter,
    publishedFilter,
    categoryFilter,
    seniorityFilter,
    workplaceFilter,
    sortBy,
  ]);

  // Keep selected job valid as filters change
  useEffect(() => {
    if (filteredItems.length === 0) {
      setSelectedJobId(null);
      setMobileDetailOpen(false);
      return;
    }
    const stillVisible = filteredItems.some(item => item.job.id === selectedJobId);
    if (!stillVisible) {
      setSelectedJobId(filteredItems[0].job.id);
    }
  }, [filteredItems, selectedJobId]);

  // Lock Escape key for mobile drawer
  useEffect(() => {
    if (!mobileDetailOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileDetailOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileDetailOpen]);

  const selectedIndex = filteredItems.findIndex(item => item.job.id === selectedJobId);
  const selectedItem = selectedIndex >= 0 ? filteredItems[selectedIndex] : null;

  const hasActiveFilters =
    Boolean(keyword.trim()) ||
    Boolean(jobLocationFilter.trim()) ||
    jobTypeFilter !== 'all' ||
    publishedFilter !== 'all' ||
    categoryFilter !== 'all' ||
    seniorityFilter !== 'all' ||
    workplaceFilter !== 'all';

  const clearAllFilters = () => {
    setKeyword('');
    setJobLocationFilter('');
    setJobTypeFilter('all');
    setPublishedFilter('all');
    setCategoryFilter('all');
    setSeniorityFilter('all');
    setWorkplaceFilter('all');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (jobTypeFilter !== 'all' || jobLocationFilter.trim()) {
      onSaveSearch(jobTypeFilter, jobLocationFilter.trim());
    }
  };

  const selectJob = (jobId: number) => {
    setSelectedJobId(jobId);
    setActiveTab('about');
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileDetailOpen(true);
    }
  };

  const slidePrev = () => {
    if (selectedIndex > 0) {
      setSelectedJobId(filteredItems[selectedIndex - 1].job.id);
      setActiveTab('about');
    }
  };

  const slideNext = () => {
    if (selectedIndex >= 0 && selectedIndex < filteredItems.length - 1) {
      setSelectedJobId(filteredItems[selectedIndex + 1].job.id);
      setActiveTab('about');
    }
  };

  const canPostJob = currentUser?.role === 'BusinessOwner' || currentUser?.role === 'Employer';

  const renderDetailPane = (inDrawer = false) => {
    if (!selectedItem) {
      return (
        <div className="h-full min-h-[360px] flex flex-col items-center justify-center p-8 text-center">
          <Briefcase className="text-oc-gold/30 mb-3" size={44} />
          <p className="font-serif font-bold text-lg text-oc-navy dark:text-oc-gold-light">
            Select a job to preview
          </p>
          <p className="text-xs text-gray-500 mt-1 max-w-xs">
            Click any listing on the left to view full responsibilities, company details, and apply.
          </p>
        </div>
      );
    }

    const { job, meta, employer } = selectedItem;
    const companyLogo = employer?.logo || employer?.photo || '';
    const companyName = employer?.bizName || job.posterName || 'Employer';
    const companyOpenJobs = jobs.filter(
      j => j.posterEmail.trim().toLowerCase() === job.posterEmail.trim().toLowerCase()
    ).length;
    const deadlineLabel = formatDeadlineLabel(meta);
    const isOwnerOrAdmin =
      Boolean(currentUser?.email && currentUser.email.trim().toLowerCase() === job.posterEmail.trim().toLowerCase()) ||
      isMainAdmin;
    const isOwnPost =
      Boolean(currentUser?.email && currentUser.email.trim().toLowerCase() === job.posterEmail.trim().toLowerCase());
    const websiteUrl = normalizeUrl(meta.website || employer?.website);

    return (
      <div className="flex flex-col h-full bg-white dark:bg-oc-navy">
        {/* Top Navigation / Slide Controls */}
        <div className="flex items-center justify-between gap-2 px-5 py-3 border-b border-oc-gold/10 shrink-0 bg-oc-cream/40 dark:bg-white/5">
          {inDrawer ? (
            <button
              type="button"
              onClick={() => setMobileDetailOpen(false)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-oc-navy dark:text-oc-gold hover:underline cursor-pointer"
            >
              <ChevronLeft size={15} />
              <span>Back to jobs</span>
            </button>
          ) : (
            <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
              {selectedIndex + 1} of {filteredItems.length}
            </span>
          )}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={slidePrev}
              disabled={selectedIndex <= 0}
              className="p-1.5 rounded-lg border border-oc-gold/20 bg-white dark:bg-oc-navy text-oc-navy dark:text-oc-gold hover:bg-oc-gold/10 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
              title="Previous job"
              aria-label="Previous job"
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              onClick={slideNext}
              disabled={selectedIndex < 0 || selectedIndex >= filteredItems.length - 1}
              className="p-1.5 rounded-lg border border-oc-gold/20 bg-white dark:bg-oc-navy text-oc-navy dark:text-oc-gold hover:bg-oc-gold/10 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
              title="Next job"
              aria-label="Next job"
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>

        {/* Scrollable Detail Content */}
        <div className="flex-1 overflow-y-auto">
          {/* Guest CTA Banner (inspired by Fuzu) */}
          {!currentUser && (
            <div className="mx-5 mt-5 p-4 rounded-2xl bg-oc-gold/10 border border-oc-gold/30 flex flex-col sm:flex-row items-center justify-between gap-3">
              <p className="text-xs font-semibold text-oc-navy dark:text-oc-gold-light text-center sm:text-left">
                Join Online Corporate to apply and track your application status
              </p>
              <button
                type="button"
                onClick={onJoinClick}
                className="px-4 py-2 rounded-xl bg-oc-gold text-oc-navy text-xs font-bold shadow-sm hover:opacity-90 transition-opacity shrink-0 cursor-pointer"
              >
                Join Online Corporate
              </button>
            </div>
          )}

          {/* Header Block */}
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-4">
              {companyLogo ? (
                <img
                  src={companyLogo}
                  alt={companyName}
                  className="w-14 h-14 rounded-2xl object-cover border border-oc-gold/20 shrink-0 bg-oc-cream dark:bg-white/5"
                />
              ) : (
                <div className="w-14 h-14 rounded-2xl bg-oc-navy/10 dark:bg-oc-gold/15 text-oc-navy dark:text-oc-gold font-serif font-bold text-lg flex items-center justify-center border border-oc-gold/20 shrink-0">
                  {getInitials(companyName)}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => onOpenProfile(job.posterEmail)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-oc-gold hover:underline cursor-pointer"
                >
                  <span className="truncate">{companyName}</span>
                  {employer?.isVerified && <VerifiedBadge variant="icon" size="xs" />}
                </button>
                <h3 className="text-xl sm:text-2xl font-serif font-bold text-oc-navy dark:text-white leading-snug mt-0.5">
                  {job.title}
                </h3>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-gray-500 dark:text-gray-400 mt-2">
                  {job.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={13} className="text-oc-gold" />
                      {job.location}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Briefcase size={13} className="text-oc-gold" />
                    {JOB_TYPE_LABELS[job.type] || job.type}
                  </span>
                  {job.salary && (
                    <span className="inline-flex items-center gap-1 font-semibold text-oc-navy dark:text-oc-gold-light">
                      <DollarSign size={13} className="text-oc-gold" />
                      {job.salary}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Calendar size={13} className="text-oc-gold" />
                    Posted: {job.time}
                  </span>
                  {deadlineLabel && (
                    <span
                      className={`inline-flex items-center gap-1 font-semibold ${
                        meta.isExpired ? 'text-red-500' : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      <Clock size={13} />
                      {deadlineLabel}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={meta.isExpired}
                onClick={() => onApplyJob(job)}
                className="px-6 py-2.5 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy text-xs font-bold shadow-md hover:opacity-90 transition-opacity disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                {meta.isExpired ? 'Applications Closed' : 'Apply Now →'}
              </button>

              {!isOwnPost && (
                <button
                  type="button"
                  onClick={() => onMessageEmployer(job)}
                  className="px-4 py-2.5 rounded-xl bg-oc-cream dark:bg-white/5 hover:bg-oc-gold/15 border border-oc-gold/20 text-oc-navy dark:text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <MessageSquare size={14} className="text-oc-gold" />
                  <span>Message Employer</span>
                </button>
              )}

              {isOwnerOrAdmin && (
                <button
                  type="button"
                  onClick={() => onDeleteJob(job.id)}
                  className="ml-auto px-3 py-2.5 rounded-xl border border-red-500/20 text-red-500 hover:bg-red-500/10 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Delete listing"
                >
                  <Trash2 size={14} />
                  <span className="hidden sm:inline">Delete</span>
                </button>
              )}
            </div>
          </div>

          {/* Underline Tabs: About the job | Company */}
          <div className="flex border-b border-oc-gold/15 px-5 sm:px-6 gap-6">
            <button
              type="button"
              onClick={() => setActiveTab('about')}
              className={`pb-3 text-sm font-bold border-b-2 transition-colors cursor-pointer ${
                activeTab === 'about'
                  ? 'border-oc-gold text-oc-navy dark:text-oc-gold'
                  : 'border-transparent text-gray-400 hover:text-oc-navy dark:hover:text-white'
              }`}
            >
              About the job
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('company')}
              className={`pb-3 text-sm font-bold border-b-2 transition-colors cursor-pointer ${
                activeTab === 'company'
                  ? 'border-oc-gold text-oc-navy dark:text-oc-gold'
                  : 'border-transparent text-gray-400 hover:text-oc-navy dark:hover:text-white'
              }`}
            >
              Company
            </button>
          </div>

          {/* Tab Body */}
          <AnimatePresence mode="wait">
            {activeTab === 'about' ? (
              <motion.div
                key={`about-${job.id}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
                className="p-5 sm:p-6 space-y-6"
              >
                {/* Compact metadata grid if structured */}
                {(meta.seniority || meta.workplace || meta.rolesCount || meta.timeline || meta.categories.length > 0) && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/15 text-xs">
                    {meta.categories.length > 0 && (
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400">
                          Category
                        </span>
                        <span className="font-semibold text-oc-navy dark:text-white">
                          {meta.categories.join(', ')}
                        </span>
                      </div>
                    )}
                    {meta.seniority && (
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400">
                          Seniority
                        </span>
                        <span className="font-semibold text-oc-navy dark:text-white">
                          {meta.seniority}
                        </span>
                      </div>
                    )}
                    {meta.workplace && (
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400">
                          Workplace
                        </span>
                        <span className="font-semibold text-oc-navy dark:text-white">
                          {meta.workplace}
                        </span>
                      </div>
                    )}
                    {meta.rolesCount && (
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400">
                          Openings
                        </span>
                        <span className="font-semibold text-oc-navy dark:text-white">
                          {meta.rolesCount}
                        </span>
                      </div>
                    )}
                    {meta.timeline && (
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400">
                          Hiring Timeline
                        </span>
                        <span className="font-semibold text-oc-navy dark:text-white">
                          {meta.timeline}
                        </span>
                      </div>
                    )}
                    {meta.deadline && (
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400">
                          Deadline
                        </span>
                        <span className="font-semibold text-oc-navy dark:text-white">
                          {meta.deadline}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-4">
                  <h4 className="text-base font-serif font-bold text-oc-navy dark:text-oc-gold-light">
                    Description
                  </h4>

                  <div className="space-y-1.5">
                    <h5 className="text-xs font-extrabold uppercase tracking-wider text-oc-navy dark:text-white">
                      Summary of position
                    </h5>
                    <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300 whitespace-pre-line">
                      {meta.summary || 'No description provided.'}
                    </p>
                  </div>

                  {meta.duties.length > 0 && (
                    <div className="space-y-2">
                      <h5 className="text-xs font-extrabold uppercase tracking-wider text-oc-navy dark:text-white">
                        Duties &amp; Responsibilities
                      </h5>
                      <ul className="list-disc pl-5 space-y-1.5 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
                        {meta.duties.map((duty, i) => (
                          <li key={i}>{duty}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {meta.requirements.length > 0 && (
                    <div className="space-y-2">
                      <h5 className="text-xs font-extrabold uppercase tracking-wider text-oc-navy dark:text-white">
                        Requirements &amp; Qualifications
                      </h5>
                      <ul className="list-disc pl-5 space-y-1.5 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
                        {meta.requirements.map((req, i) => (
                          <li key={i}>{req}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {meta.notes && (
                    <div className="space-y-1.5">
                      <h5 className="text-xs font-extrabold uppercase tracking-wider text-oc-navy dark:text-white">
                        Additional Details
                      </h5>
                      <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300 whitespace-pre-line">
                        {meta.notes}
                      </p>
                    </div>
                  )}
                </div>

                {/* Contact to apply */}
                <div className="p-4 rounded-2xl bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/15 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-oc-navy dark:text-gray-200 min-w-0">
                    <Mail size={14} className="text-oc-gold shrink-0" />
                    <span className="font-semibold">Contact to apply:</span>
                    <span className="truncate text-gray-600 dark:text-gray-300">{job.contact}</span>
                  </div>
                  {websiteUrl && (
                    <a
                      href={websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-oc-gold hover:underline shrink-0"
                    >
                      <span>Company site</span>
                      <ExternalLink size={12} />
                    </a>
                  )}
                </div>

                {/* Anti-Scam Safety Reminder */}
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
                  <ShieldAlert size={16} className="shrink-0 mt-0.5 text-amber-500" />
                  <p className="leading-relaxed">
                    <strong>Never pay money to get a job.</strong> If an employer asks for fees before hiring, treat it as a possible scam.{' '}
                    <button
                      type="button"
                      onClick={onOpenTerms}
                      className="font-bold underline cursor-pointer"
                    >
                      Read Terms
                    </button>
                  </p>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={`company-${job.id}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
                className="p-5 sm:p-6 space-y-5"
              >
                <div className="flex items-center gap-4">
                  {companyLogo ? (
                    <img
                      src={companyLogo}
                      alt={companyName}
                      className="w-16 h-16 rounded-2xl object-cover border border-oc-gold/20 shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-2xl bg-oc-navy/10 dark:bg-oc-gold/15 text-oc-navy dark:text-oc-gold font-serif font-bold text-xl flex items-center justify-center border border-oc-gold/20 shrink-0">
                      {getInitials(companyName)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h4 className="text-lg font-serif font-bold text-oc-navy dark:text-white flex items-center gap-1.5">
                      <span className="truncate">{companyName}</span>
                      {employer?.isVerified && <VerifiedBadge variant="icon" size="xs" />}
                    </h4>
                    <p className="text-xs text-oc-gold font-semibold">
                      {employer?.industry || job.posterRole || 'Employer'}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 flex items-center gap-1">
                      <MapPin size={12} />
                      <span>{employer?.location || job.location || 'Uganda'}</span>
                    </p>
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300 whitespace-pre-line">
                  {employer?.description ||
                    `${companyName} is hiring on Online Corporate. View their full Identity Card to learn more about their team, services, and open roles.`}
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3.5 rounded-2xl bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/15">
                    <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                      <Briefcase size={12} className="text-oc-gold" />
                      Open Jobs
                    </span>
                    <span className="text-base font-bold text-oc-navy dark:text-white">
                      {companyOpenJobs}
                    </span>
                  </div>
                  {employer?.staff && employer.staff.length > 0 && (
                    <div className="p-3.5 rounded-2xl bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/15">
                      <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                        <Users size={12} className="text-oc-gold" />
                        Listed Staff
                      </span>
                      <span className="text-base font-bold text-oc-navy dark:text-white">
                        {employer.staff.length}
                      </span>
                    </div>
                  )}
                  {websiteUrl && (
                    <div className="p-3.5 rounded-2xl bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/15 col-span-2 sm:col-span-1">
                      <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                        <Globe size={12} className="text-oc-gold" />
                        Website
                      </span>
                      <a
                        href={websiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-oc-gold hover:underline truncate block"
                      >
                        Visit site
                      </a>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenProfile(job.posterEmail)}
                    className="px-4 py-2.5 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    <Building size={14} />
                    <span>View Full Profile</span>
                  </button>
                  {!isOwnPost && employer && (
                    <button
                      type="button"
                      onClick={() => onBookCall(employer)}
                      className="px-4 py-2.5 rounded-xl bg-oc-cream dark:bg-white/5 hover:bg-oc-gold/15 border border-oc-gold/20 text-oc-navy dark:text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <CalendarDays size={14} className="text-oc-gold" />
                      <span>Book Call</span>
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Search Bar & Filters Header (Fuzu-inspired) */}
      <div className="bg-white dark:bg-oc-navy rounded-3xl p-4 sm:p-5 border border-oc-gold/15 shadow-sm space-y-3.5">
        <form onSubmit={handleSearchSubmit} className="flex flex-col md:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Type a job title, company or keyword"
              value={keyword}
              onChange={e => setKeyword(e.target.value)}
              className="w-full bg-oc-cream/70 dark:bg-white/5 border border-oc-gold/15 focus:border-oc-gold rounded-xl pl-10 pr-8 py-2.5 text-sm outline-none transition-colors"
            />
            {keyword && (
              <button
                type="button"
                onClick={() => setKeyword('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-oc-navy dark:hover:text-white cursor-pointer"
                aria-label="Clear keyword"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="relative md:w-60">
            <MapPin size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-oc-gold/70" />
            <input
              type="text"
              placeholder="City (e.g. Kampala)"
              value={jobLocationFilter}
              onChange={e => setJobLocationFilter(e.target.value)}
              className="w-full bg-oc-cream/70 dark:bg-white/5 border border-oc-gold/15 focus:border-oc-gold rounded-xl pl-10 pr-8 py-2.5 text-sm outline-none transition-colors"
            />
            {jobLocationFilter && (
              <button
                type="button"
                onClick={() => setJobLocationFilter('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-oc-navy dark:hover:text-white cursor-pointer"
                aria-label="Clear city"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 md:flex-none px-5 py-2.5 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy text-xs font-bold shadow-sm hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
            >
              Show jobs
            </button>
            {canPostJob && (
              <button
                type="button"
                onClick={onOpenPostJob}
                className="flex-1 md:flex-none px-4 py-2.5 rounded-xl bg-oc-gold/15 hover:bg-oc-gold/25 text-oc-navy dark:text-oc-gold border border-oc-gold/30 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus size={15} />
                <span>Post a Job</span>
              </button>
            )}
          </div>
        </form>

        {/* Filter Dropdowns Row */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <select
              value={publishedFilter}
              onChange={e => setPublishedFilter(e.target.value as any)}
              className="appearance-none bg-oc-cream/70 dark:bg-white/5 border border-oc-gold/15 rounded-xl pl-3 pr-8 py-2 text-xs font-semibold text-oc-navy dark:text-gray-200 outline-none focus:border-oc-gold cursor-pointer"
              aria-label="Published date"
            >
              <option value="all">Published: Any</option>
              <option value="today">Today</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
            </select>
            <ChevronDown size={13} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
          </div>

          <div className="relative">
            <select
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value)}
              className="appearance-none bg-oc-cream/70 dark:bg-white/5 border border-oc-gold/15 rounded-xl pl-3 pr-8 py-2 text-xs font-semibold text-oc-navy dark:text-gray-200 outline-none focus:border-oc-gold cursor-pointer"
              aria-label="Category"
            >
              <option value="all">Category: All</option>
              {JOB_CATEGORIES.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
            <ChevronDown size={13} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
          </div>

          <div className="relative">
            <select
              value={seniorityFilter}
              onChange={e => setSeniorityFilter(e.target.value)}
              className="appearance-none bg-oc-cream/70 dark:bg-white/5 border border-oc-gold/15 rounded-xl pl-3 pr-8 py-2 text-xs font-semibold text-oc-navy dark:text-gray-200 outline-none focus:border-oc-gold cursor-pointer"
              aria-label="Seniority"
            >
              <option value="all">Seniority: All</option>
              {JOB_SENIORITY_LEVELS.map(level => (
                <option key={level} value={level}>{level}</option>
              ))}
            </select>
            <ChevronDown size={13} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
          </div>

          <div className="relative">
            <select
              value={workplaceFilter}
              onChange={e => setWorkplaceFilter(e.target.value)}
              className="appearance-none bg-oc-cream/70 dark:bg-white/5 border border-oc-gold/15 rounded-xl pl-3 pr-8 py-2 text-xs font-semibold text-oc-navy dark:text-gray-200 outline-none focus:border-oc-gold cursor-pointer"
              aria-label="Workplace"
            >
              <option value="all">Workplace: All</option>
              {JOB_WORKPLACE_MODES.map(mode => (
                <option key={mode} value={mode}>{mode}</option>
              ))}
            </select>
            <ChevronDown size={13} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
          </div>

          <div className="relative">
            <select
              value={jobTypeFilter}
              onChange={e => setJobTypeFilter(e.target.value)}
              className="appearance-none bg-oc-cream/70 dark:bg-white/5 border border-oc-gold/15 rounded-xl pl-3 pr-8 py-2 text-xs font-semibold text-oc-navy dark:text-gray-200 outline-none focus:border-oc-gold cursor-pointer"
              aria-label="Job Type"
            >
              <option value="all">Job Type: All</option>
              <option value="fulltime">Full-time</option>
              <option value="parttime">Part-time</option>
              <option value="contract">Contract</option>
              <option value="remote">Remote</option>
            </select>
            <ChevronDown size={13} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-xs font-bold text-oc-gold hover:underline px-2 py-1 cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>

        {/* Recent Searches */}
        {searchHistory.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1 border-t border-oc-gold/10">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider shrink-0">
              Recent:
            </span>
            {searchHistory.map(h => (
              <button
                key={h.id}
                type="button"
                onClick={() => {
                  setJobTypeFilter(h.type);
                  setJobLocationFilter(h.location);
                }}
                className="shrink-0 px-2.5 py-1 bg-oc-cream/70 dark:bg-white/5 border border-oc-gold/15 rounded-lg text-[11px] font-semibold text-oc-navy dark:text-oc-gold/80 hover:bg-oc-gold/15 transition-colors cursor-pointer"
              >
                {h.type === 'all' ? 'Any' : h.type} {h.location && `in ${h.location}`}
              </button>
            ))}
            <button
              type="button"
              onClick={onClearSearchHistory}
              className="text-[10px] font-bold text-red-400 hover:text-red-500 px-1.5 uppercase cursor-pointer"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* Results Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 px-1">
        <div>
          <h2 className="text-xl sm:text-2xl font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            Search for jobs and vacancies in Uganda
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            {filteredItems.length} {filteredItems.length === 1 ? 'job' : 'jobs'} found
          </p>
        </div>

        <div className="relative self-start sm:self-auto">
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as any)}
            className="appearance-none bg-white dark:bg-oc-navy border border-oc-gold/20 rounded-xl pl-3 pr-8 py-2 text-xs font-semibold text-oc-navy dark:text-gray-200 outline-none focus:border-oc-gold cursor-pointer"
            aria-label="Sort jobs"
          >
            <option value="newest">Sorted by: Newest</option>
            <option value="oldest">Sorted by: Oldest</option>
            <option value="title">Sorted by: Title A–Z</option>
          </select>
          <ChevronDown size={13} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
        </div>
      </div>

      {/* Split-Pane Browser */}
      {filteredItems.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-4 items-start">
          {/* Left Column: Scrollable Job Cards */}
          <div className="space-y-3 lg:max-h-[calc(100vh-14rem)] lg:overflow-y-auto lg:pr-1">
            {filteredItems.map(({ job, meta, employer }) => {
              const isSelected = selectedJobId === job.id;
              const companyLogo = employer?.logo || employer?.photo || '';
              const companyName = employer?.bizName || job.posterName || 'Employer';
              const deadlineLabel = formatDeadlineLabel(meta);

              return (
                <button
                  key={job.id}
                  type="button"
                  onClick={() => selectJob(job.id)}
                  className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer bg-white dark:bg-oc-navy shadow-sm hover:shadow-md ${
                    isSelected
                      ? 'border-oc-gold ring-2 ring-oc-gold/25'
                      : 'border-oc-gold/10 hover:border-oc-gold/40'
                  }`}
                >
                  <div className="flex items-center gap-2.5 mb-2.5">
                    {companyLogo ? (
                      <img
                        src={companyLogo}
                        alt={companyName}
                        className="w-8 h-8 rounded-lg object-cover border border-oc-gold/15 shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-lg bg-oc-navy/10 dark:bg-oc-gold/15 text-oc-navy dark:text-oc-gold font-bold text-[11px] flex items-center justify-center shrink-0">
                        {getInitials(companyName)}
                      </div>
                    )}
                    <div className="flex items-center gap-1 min-w-0 text-xs font-semibold text-gray-600 dark:text-gray-300">
                      <span className="truncate">{companyName}</span>
                      {employer?.isVerified && <VerifiedBadge variant="icon" size="xs" />}
                    </div>
                  </div>

                  <h3 className="text-sm sm:text-base font-bold text-oc-navy dark:text-white leading-snug mb-1.5">
                    {job.title}
                  </h3>

                  {job.location && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1 mb-2.5">
                      <MapPin size={12} className="text-oc-gold shrink-0" />
                      <span className="truncate">{job.location}</span>
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5 mb-3">
                    {meta.isExpired && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20">
                        Closed for applications
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-oc-cream dark:bg-white/10 text-oc-navy dark:text-gray-200 border border-oc-gold/15">
                      {JOB_TYPE_LABELS[job.type] || job.type}
                    </span>
                    {meta.workplace && meta.workplace.toLowerCase() !== job.type && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-oc-gold/10 text-oc-navy dark:text-oc-gold">
                        {meta.workplace}
                      </span>
                    )}
                    {job.salary && (
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                        {job.salary}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] text-gray-400 pt-2 border-t border-oc-gold/10">
                    <span className={`inline-flex items-center gap-1 ${meta.isExpired ? 'text-red-400 font-semibold' : ''}`}>
                      <Clock size={11} />
                      {deadlineLabel || 'Open listing'}
                    </span>
                    <span>Posted: {job.time}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Column: Sticky Detail Pane (Desktop) */}
          <div className="hidden lg:block sticky top-20 h-[calc(100vh-14rem)] rounded-3xl overflow-hidden border border-oc-gold/15 shadow-lg bg-white dark:bg-oc-navy">
            {renderDetailPane(false)}
          </div>
        </div>
      ) : (
        <div className="text-center py-14 bg-white dark:bg-oc-navy rounded-3xl border border-dashed border-oc-gold/25">
          <Briefcase className="mx-auto text-oc-gold/40 mb-3" size={44} />
          <p className="font-serif font-bold text-lg text-oc-navy dark:text-oc-gold-light">
            {jobs.length === 0 ? 'No jobs posted yet' : 'No jobs match your filters'}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {jobs.length === 0
              ? 'Employers and business owners can post verified vacancies right here.'
              : 'Try broadening your keyword, city, or filter options.'}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2.5">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="px-4 py-2 rounded-xl border border-oc-gold/25 text-xs font-bold text-oc-navy dark:text-oc-gold hover:bg-oc-gold/10 transition-colors cursor-pointer"
              >
                Clear all filters
              </button>
            )}
            {canPostJob && jobs.length === 0 && (
              <button
                type="button"
                onClick={onOpenPostJob}
                className="px-5 py-2 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy text-xs font-bold cursor-pointer"
              >
                Post First Job
              </button>
            )}
          </div>
        </div>
      )}

      {/* Mobile Slide-Over Job Detail Drawer */}
      <AnimatePresence>
        {mobileDetailOpen && selectedItem && (
          <div className="fixed inset-0 z-[75] lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileDetailOpen(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            />
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 280 }}
              className="relative ml-auto w-full max-w-lg h-full bg-white dark:bg-oc-navy shadow-2xl"
            >
              {renderDetailPane(true)}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
