import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type { Job, User } from '../types';
import {
  formatStructuredJobDesc,
  JOB_CATEGORIES,
  JOB_ROLE_COUNTS,
  JOB_SENIORITY_LEVELS,
  JOB_TIMELINES,
  JOB_WORKPLACE_MODES,
} from '../lib/jobMeta';

interface PostJobModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
  users: Record<string, User>;
  jobs: Job[];
  onSubmitJob: (job: Job) => void;
  onOpenTerms: () => void;
}

export const PostJobModal: React.FC<PostJobModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  users,
  jobs,
  onSubmitJob,
  onOpenTerms,
}) => {
  const [step, setStep] = useState<1 | 2>(1);

  // Step 1 fields
  const [title, setTitle] = useState('');
  const [posterFullName, setPosterFullName] = useState('');
  const [contact, setContact] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [website, setWebsite] = useState('');
  const [location, setLocation] = useState('');
  const [jobType, setJobType] = useState<Job['type']>('fulltime');
  const [workplace, setWorkplace] = useState<string>('On-site');
  const [salary, setSalary] = useState('');
  const [deadline, setDeadline] = useState('');

  // Step 2 fields
  const [categories, setCategories] = useState<string[]>([]);
  const [rolesCount, setRolesCount] = useState('');
  const [timeline, setTimeline] = useState('');
  const [seniority, setSeniority] = useState('');
  const [summary, setSummary] = useState('');
  const [duties, setDuties] = useState('');
  const [requirements, setRequirements] = useState('');
  const [notes, setNotes] = useState('');
  const [confirmedHonest, setConfirmedHonest] = useState(false);

  const [step1Error, setStep1Error] = useState('');
  const [step2Errors, setStep2Errors] = useState<{ timeline?: string; summary?: string; honest?: string }>({});

  // Pre-fill defaults whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setTitle('');
    setPosterFullName(currentUser.name || '');
    setContact(currentUser.contact || currentUser.email || '');
    setCompanyName(currentUser.bizName || currentUser.business || currentUser.name || '');
    setWebsite(currentUser.website || '');
    setLocation(currentUser.location || 'Kampala, Uganda');
    setJobType('fulltime');
    setWorkplace('On-site');
    setSalary('');
    setDeadline('');
    setCategories([]);
    setRolesCount('');
    setTimeline('');
    setSeniority('Entry level');
    setSummary('');
    setDuties('');
    setRequirements('');
    setNotes('');
    setConfirmedHonest(false);
    setStep1Error('');
    setStep2Errors({});
  }, [isOpen, currentUser]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const liveStats = useMemo(() => {
    const allUsers = Object.values(users) as User[];
    const businesses = allUsers.filter(
      u => u?.role === 'BusinessOwner' || u?.role === 'Employer'
    ).length;
    return {
      members: allUsers.length,
      businesses,
      activeJobs: jobs.length,
    };
  }, [users, jobs]);

  const toggleCategory = (cat: string) => {
    setCategories(prev =>
      prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat]
    );
  };

  const handleContinueStep1 = () => {
    if (!title.trim()) {
      setStep1Error('Please enter a job title.');
      return;
    }
    if (!contact.trim()) {
      setStep1Error('Please enter an email or phone number for applications.');
      return;
    }
    if (!location.trim()) {
      setStep1Error('Please enter the job location or city.');
      return;
    }
    setStep1Error('');
    setStep(2);
  };

  const handlePublish = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: { timeline?: string; summary?: string; honest?: string } = {};

    if (!timeline) errs.timeline = 'Select a timeline';
    if (!summary.trim()) errs.summary = 'Write a short summary of the position';
    if (!confirmedHonest) errs.honest = 'Please confirm this is a real, fee-free job opening';

    if (Object.keys(errs).length > 0) {
      setStep2Errors(errs);
      return;
    }

    const formattedDesc = formatStructuredJobDesc({
      summary,
      duties,
      requirements,
      notes,
      categories,
      seniority,
      workplace,
      rolesCount,
      timeline,
      deadline,
      website,
      posterFullName,
      companyName,
    });

    const newJob: Job = {
      id: Date.now(),
      title: title.trim(),
      type: jobType,
      salary: salary.trim(),
      location: location.trim(),
      contact: contact.trim(),
      desc: formattedDesc,
      posterEmail: currentUser.email,
      posterName: companyName.trim() || currentUser.bizName || currentUser.name || currentUser.email,
      posterRole: currentUser.role || 'Employer',
      time: new Date().toLocaleDateString(),
    };

    onSubmitJob(newJob);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5 bg-black/65 backdrop-blur-sm"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Post a Job Vacancy"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 14 }}
            transition={{ duration: 0.2 }}
            onClick={e => e.stopPropagation()}
            className="relative w-full max-w-5xl max-h-[92vh] overflow-y-auto bg-oc-cream dark:bg-oc-navy-mid rounded-3xl shadow-2xl border border-oc-gold/20 p-5 sm:p-7"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h2 className="text-2xl sm:text-3xl font-serif font-bold text-oc-navy dark:text-oc-gold-light">
                  Post a Job Vacancy
                </h2>
                <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-1">
                  Tell candidates what you&apos;re hiring for — structured listings help attract better applicants.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-full text-gray-400 hover:text-oc-navy dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            {/* 2-Column Layout: Left Wizard Card | Right Trust Panel */}
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_310px] gap-5 items-start">
              {/* Left Form Card */}
              <div className="bg-white dark:bg-oc-navy rounded-3xl p-5 sm:p-7 border border-oc-gold/15 shadow-sm">
                {/* Step Indicator */}
                <div className="flex items-center justify-between mb-5">
                  <span className="text-[11px] font-black uppercase tracking-widest text-gray-400">
                    Step {step} of 2
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className={`h-1.5 w-8 rounded-full transition-colors ${step >= 1 ? 'bg-oc-gold' : 'bg-gray-200 dark:bg-white/10'}`} />
                    <span className={`h-1.5 w-8 rounded-full transition-colors ${step >= 2 ? 'bg-oc-gold' : 'bg-gray-200 dark:bg-white/10'}`} />
                  </div>
                </div>

                {step === 1 ? (
                  <div className="space-y-4">
                    {step1Error && (
                      <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center gap-2">
                        <AlertCircle size={15} className="shrink-0" />
                        <span>{step1Error}</span>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-bold text-oc-navy dark:text-gray-200 mb-1.5">
                        Job title *
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Internal Audit Assistant"
                        value={title}
                        onChange={e => {
                          setTitle(e.target.value);
                          setStep1Error('');
                        }}
                        className="w-full bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/20 focus:border-oc-gold rounded-xl px-4 py-3 text-sm outline-none transition-colors"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-oc-navy dark:text-gray-200 mb-1.5">
                          Your name
                        </label>
                        <input
                          type="text"
                          placeholder="Full name"
                          value={posterFullName}
                          onChange={e => setPosterFullName(e.target.value)}
                          className="w-full bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/20 focus:border-oc-gold rounded-xl px-4 py-3 text-sm outline-none transition-colors"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-oc-navy dark:text-gray-200 mb-1.5">
                          Work email / contact *
                        </label>
                        <input
                          type="text"
                          placeholder="hr@company.ug or +256..."
                          value={contact}
                          onChange={e => {
                            setContact(e.target.value);
                            setStep1Error('');
                          }}
                          className="w-full bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/20 focus:border-oc-gold rounded-xl px-4 py-3 text-sm outline-none transition-colors"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-oc-navy dark:text-gray-200 mb-1.5">
                          Company
                        </label>
                        <input
                          type="text"
                          placeholder="Business or organization name"
                          value={companyName}
                          onChange={e => setCompanyName(e.target.value)}
                          className="w-full bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/20 focus:border-oc-gold rounded-xl px-4 py-3 text-sm outline-none transition-colors"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-oc-navy dark:text-gray-200 mb-1.5">
                          Company website <span className="font-normal text-gray-400">(optional)</span>
                        </label>
                        <input
                          type="text"
                          placeholder="https://"
                          value={website}
                          onChange={e => setWebsite(e.target.value)}
                          className="w-full bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/20 focus:border-oc-gold rounded-xl px-4 py-3 text-sm outline-none transition-colors"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-oc-navy dark:text-gray-200 mb-1.5">
                          Location / City *
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Kampala, Uganda"
                          value={location}
                          onChange={e => {
                            setLocation(e.target.value);
                            setStep1Error('');
                          }}
                          className="w-full bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/20 focus:border-oc-gold rounded-xl px-4 py-3 text-sm outline-none transition-colors"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-oc-navy dark:text-gray-200 mb-1.5">
                          Salary / Pay <span className="font-normal text-gray-400">(optional)</span>
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. UGX 1,500,000 / mo"
                          value={salary}
                          onChange={e => setSalary(e.target.value)}
                          className="w-full bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/20 focus:border-oc-gold rounded-xl px-4 py-3 text-sm outline-none transition-colors"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-oc-navy dark:text-gray-200 mb-1.5">
                          Job type
                        </label>
                        <select
                          value={jobType}
                          onChange={e => {
                            const val = e.target.value as Job['type'];
                            setJobType(val);
                            if (val === 'remote') setWorkplace('Remote');
                          }}
                          className="w-full bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/20 focus:border-oc-gold rounded-xl px-4 py-3 text-sm outline-none cursor-pointer"
                        >
                          <option value="fulltime">Full-time</option>
                          <option value="parttime">Part-time</option>
                          <option value="contract">Contract</option>
                          <option value="remote">Remote</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-oc-navy dark:text-gray-200 mb-1.5">
                          Workplace mode
                        </label>
                        <select
                          value={workplace}
                          onChange={e => setWorkplace(e.target.value)}
                          className="w-full bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/20 focus:border-oc-gold rounded-xl px-4 py-3 text-sm outline-none cursor-pointer"
                        >
                          {JOB_WORKPLACE_MODES.map(mode => (
                            <option key={mode} value={mode}>{mode}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="sm:w-1/2 sm:pr-2">
                      <label className="block text-xs font-bold text-oc-navy dark:text-gray-200 mb-1.5">
                        Application deadline <span className="font-normal text-gray-400">(optional)</span>
                      </label>
                      <input
                        type="date"
                        value={deadline}
                        onChange={e => setDeadline(e.target.value)}
                        className="w-full bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/20 focus:border-oc-gold rounded-xl px-4 py-3 text-sm outline-none"
                      />
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-oc-gold/10">
                      <button
                        type="button"
                        onClick={onClose}
                        className="px-5 py-2.5 rounded-xl border border-oc-gold/25 text-xs font-bold text-oc-navy dark:text-gray-200 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleContinueStep1}
                        className="px-7 py-2.5 rounded-xl bg-oc-gold text-oc-navy text-xs font-bold shadow-md hover:opacity-90 transition-opacity cursor-pointer"
                      >
                        Continue
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handlePublish} className="space-y-4">
                    {/* Categories Checkbox Cards (2-col grid matching screenshot 4) */}
                    <div>
                      <label className="block text-xs font-bold text-oc-navy dark:text-gray-200 mb-2">
                        Which department fits this role? <span className="font-normal text-gray-400">(optional)</span>
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {JOB_CATEGORIES.map(cat => {
                          const checked = categories.includes(cat);
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => toggleCategory(cat)}
                              className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-left text-xs font-semibold transition-all cursor-pointer ${
                                checked
                                  ? 'border-oc-gold bg-oc-gold/10 text-oc-navy dark:text-oc-gold-light'
                                  : 'border-oc-gold/15 bg-oc-cream/40 dark:bg-white/5 text-gray-600 dark:text-gray-300 hover:border-oc-gold/40'
                              }`}
                            >
                              <span
                                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                  checked
                                    ? 'bg-oc-gold border-oc-gold text-oc-navy'
                                    : 'border-gray-400/60 bg-white dark:bg-transparent'
                                }`}
                              >
                                {checked && <Check size={11} strokeWidth={3} />}
                              </span>
                              <span className="truncate">{cat}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Roles + Timeline + Seniority */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      <div>
                        <label className="block text-xs font-bold text-oc-navy dark:text-gray-200 mb-1.5">
                          How many roles?
                        </label>
                        <select
                          value={rolesCount}
                          onChange={e => setRolesCount(e.target.value)}
                          className="w-full bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/20 focus:border-oc-gold rounded-xl px-3 py-2.5 text-xs outline-none cursor-pointer"
                        >
                          <option value="">Select</option>
                          {JOB_ROLE_COUNTS.map(rc => (
                            <option key={rc} value={rc}>{rc}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-oc-navy dark:text-gray-200 mb-1.5">
                          Timeline *
                        </label>
                        <select
                          value={timeline}
                          onChange={e => {
                            setTimeline(e.target.value);
                            setStep2Errors(prev => ({ ...prev, timeline: undefined }));
                          }}
                          className={`w-full bg-oc-cream/60 dark:bg-white/5 border rounded-xl px-3 py-2.5 text-xs outline-none cursor-pointer ${
                            step2Errors.timeline
                              ? 'border-red-500'
                              : 'border-oc-gold/20 focus:border-oc-gold'
                          }`}
                        >
                          <option value="">Select</option>
                          {JOB_TIMELINES.map(t => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                        {step2Errors.timeline && (
                          <p className="text-[11px] font-semibold text-red-500 mt-1">
                            {step2Errors.timeline}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-oc-navy dark:text-gray-200 mb-1.5">
                          Seniority
                        </label>
                        <select
                          value={seniority}
                          onChange={e => setSeniority(e.target.value)}
                          className="w-full bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/20 focus:border-oc-gold rounded-xl px-3 py-2.5 text-xs outline-none cursor-pointer"
                        >
                          {JOB_SENIORITY_LEVELS.map(level => (
                            <option key={level} value={level}>{level}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Summary */}
                    <div>
                      <label className="block text-xs font-bold text-oc-navy dark:text-gray-200 mb-1.5">
                        Summary of position *
                      </label>
                      <textarea
                        rows={3}
                        placeholder="Describe the purpose of this role and who you're looking for..."
                        value={summary}
                        onChange={e => {
                          setSummary(e.target.value);
                          setStep2Errors(prev => ({ ...prev, summary: undefined }));
                        }}
                        className={`w-full bg-oc-cream/60 dark:bg-white/5 border rounded-xl px-4 py-3 text-sm outline-none transition-colors ${
                          step2Errors.summary
                            ? 'border-red-500'
                            : 'border-oc-gold/20 focus:border-oc-gold'
                        }`}
                      />
                      {step2Errors.summary && (
                        <p className="text-[11px] font-semibold text-red-500 mt-1">
                          {step2Errors.summary}
                        </p>
                      )}
                    </div>

                    {/* Duties */}
                    <div>
                      <label className="block text-xs font-bold text-oc-navy dark:text-gray-200 mb-1.5">
                        Duties &amp; Responsibilities <span className="font-normal text-gray-400">(one per line)</span>
                      </label>
                      <textarea
                        rows={3}
                        placeholder={'Conduct daily branch reconciliations\nSupport customers and track KPIs\nPrepare weekly operations reports'}
                        value={duties}
                        onChange={e => setDuties(e.target.value)}
                        className="w-full bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/20 focus:border-oc-gold rounded-xl px-4 py-3 text-sm outline-none transition-colors"
                      />
                    </div>

                    {/* Requirements */}
                    <div>
                      <label className="block text-xs font-bold text-oc-navy dark:text-gray-200 mb-1.5">
                        Requirements &amp; Qualifications <span className="font-normal text-gray-400">(optional, one per line)</span>
                      </label>
                      <textarea
                        rows={2}
                        placeholder={'2+ years experience in a similar role\nStrong communication skills'}
                        value={requirements}
                        onChange={e => setRequirements(e.target.value)}
                        className="w-full bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/20 focus:border-oc-gold rounded-xl px-4 py-3 text-sm outline-none transition-colors"
                      />
                    </div>

                    {/* Anything else */}
                    <div>
                      <label className="block text-xs font-bold text-oc-navy dark:text-gray-200 mb-1.5">
                        Anything else candidates should know? <span className="font-normal text-gray-400">(optional)</span>
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Benefits, working hours, interview process..."
                        value={notes}
                        onChange={e => setNotes(e.target.value)}
                        className="w-full bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/20 focus:border-oc-gold rounded-xl px-4 py-3 text-sm outline-none transition-colors"
                      />
                    </div>

                    {/* Honest Posting Confirmation */}
                    <div
                      className={`p-3 rounded-xl border ${
                        step2Errors.honest
                          ? 'bg-red-500/5 border-red-500/40'
                          : confirmedHonest
                          ? 'bg-emerald-500/5 border-emerald-500/30'
                          : 'bg-oc-cream/60 dark:bg-white/5 border-oc-gold/20'
                      }`}
                    >
                      <label className="flex items-start gap-2.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={confirmedHonest}
                          onChange={e => {
                            setConfirmedHonest(e.target.checked);
                            if (e.target.checked) setStep2Errors(prev => ({ ...prev, honest: undefined }));
                          }}
                          className="mt-0.5 w-4 h-4 rounded accent-oc-gold cursor-pointer shrink-0"
                        />
                        <span className="text-xs text-gray-600 dark:text-gray-300 leading-snug">
                          I confirm this is a real job opening, I will not charge candidates any fee to apply, and I agree to the{' '}
                          <button
                            type="button"
                            onClick={e => {
                              e.preventDefault();
                              onOpenTerms();
                            }}
                            className="font-bold text-oc-gold hover:underline cursor-pointer"
                          >
                            Terms and Conditions
                          </button>
                          .
                        </span>
                      </label>
                      {step2Errors.honest && (
                        <p className="text-[11px] font-semibold text-red-500 mt-1.5 pl-6">
                          {step2Errors.honest}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-oc-gold/10">
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="px-4 py-2.5 rounded-xl border border-oc-gold/25 text-xs font-bold text-oc-navy dark:text-gray-200 hover:bg-black/5 dark:hover:bg-white/10 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <ArrowLeft size={14} />
                        <span>Back</span>
                      </button>
                      <button
                        type="submit"
                        className="px-7 py-2.5 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy text-xs font-bold shadow-md hover:opacity-90 transition-opacity cursor-pointer"
                      >
                        Publish Listing
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Right Column: Honest Trust Panel (styled after screenshot 3) */}
              <div className="bg-oc-gold/12 dark:bg-oc-navy rounded-3xl p-6 border border-oc-gold/25 space-y-5">
                <h3 className="text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
                  Why employers hire on Online Corporate
                </h3>

                {/* Real live platform metrics (no fabricated numbers) */}
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <div className="text-2xl font-serif font-bold text-oc-navy dark:text-oc-gold">
                      {liveStats.members}
                    </div>
                    <div className="text-[11px] text-gray-600 dark:text-gray-400 leading-tight mt-0.5">
                      Registered profiles
                    </div>
                  </div>
                  <div>
                    <div className="text-2xl font-serif font-bold text-oc-navy dark:text-oc-gold">
                      {liveStats.businesses}
                    </div>
                    <div className="text-[11px] text-gray-600 dark:text-gray-400 leading-tight mt-0.5">
                      Employers &amp; businesses
                    </div>
                  </div>
                  <div>
                    <div className="text-2xl font-serif font-bold text-oc-navy dark:text-oc-gold">
                      {liveStats.activeJobs}
                    </div>
                    <div className="text-[11px] text-gray-600 dark:text-gray-400 leading-tight mt-0.5">
                      Live job posts
                    </div>
                  </div>
                </div>

                <div className="border-t border-oc-gold/20 pt-4 space-y-3 text-xs text-oc-navy-mid dark:text-gray-200">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle size={15} className="text-oc-gold shrink-0 mt-0.5" />
                    <span>Structured job cards make duties and qualifications easy to scan.</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Sparkles size={15} className="text-oc-gold shrink-0 mt-0.5" />
                    <span>Track every candidate from Applied to Interviewing and Offered.</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <CheckCircle size={15} className="text-oc-gold shrink-0 mt-0.5" />
                    <span>Message candidates directly or schedule Book Call interviews.</span>
                  </div>
                </div>

                <div className="border-t border-oc-gold/20 pt-4 flex items-start gap-2 text-[11px] text-gray-600 dark:text-gray-300 leading-relaxed">
                  <ShieldAlert size={14} className="text-amber-500 shrink-0 mt-0.5" />
                  <span>
                    Basic posting is free. Fake jobs or charging applicants fees violates our Terms and may result in account suspension.
                  </span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
