import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';
import {
  Users,
  Activity,
  TrendingUp,
  TrendingDown,
  Minus,
  Eye,
  ShieldCheck,
  Briefcase,
  Globe,
  CalendarDays,
  MessageSquare,
  Lightbulb,
  Wifi,
  Info
} from 'lucide-react';
import type {
  User,
  CommunityPost,
  Job,
  JobApplication,
  ProfessionalEvent,
  Announcement,
  Appointment,
  Suggestion,
  Message
} from '../types';

interface AdminAnalyticsProps {
  users: Record<string, User>;
  communityPosts: CommunityPost[];
  jobs: Job[];
  applications: JobApplication[];
  events: ProfessionalEvent[];
  announcements: Announcement[];
  appointments: Appointment[];
  suggestions: Suggestion[];
  messages: Record<string, Message[]>;
  onlineUsers: string[];
  isDarkMode?: boolean;
}

type TimeRange = '30d' | '6m' | '12m';
type ChartFocus = 'mau' | 'signups' | 'activity' | 'all';

interface ActivityEvent {
  email: string;
  ts: number;
  kind: 'profile' | 'post' | 'like' | 'job' | 'application' | 'event' | 'appointment' | 'suggestion' | 'message';
}

interface BucketRow {
  key: string;
  label: string;
  start: number;
  end: number;
  mau: number;
  signups: number;
  posts: number;
  jobs: number;
  applications: number;
  events: number;
  suggestions: number;
  activity: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function safeTimestamp(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 1_500_000_000_000 && value < 4_000_000_000_000) {
    return value;
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed) && parsed > 1_500_000_000_000 && parsed < 4_000_000_000_000) {
      return parsed;
    }
  }
  return null;
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function cleanEmail(email?: string): string {
  return (email || '').trim().toLowerCase();
}

export const AdminAnalytics: React.FC<AdminAnalyticsProps> = ({
  users,
  communityPosts,
  jobs,
  applications,
  events,
  announcements,
  appointments,
  suggestions,
  messages,
  onlineUsers,
  isDarkMode = false
}) => {
  const [timeRange, setTimeRange] = useState<TimeRange>('6m');
  const [chartFocus, setChartFocus] = useState<ChartFocus>('all');

  const userList = useMemo(() => Object.values(users) as User[], [users]);
  const onlineSet = useMemo(() => new Set(onlineUsers.map(cleanEmail).filter(Boolean)), [onlineUsers]);

  // Extract all real, timestamped platform activity events
  const analytics = useMemo(() => {
    const now = Date.now();
    const activityEvents: ActivityEvent[] = [];
    const signupTimestamps: { email: string; ts: number }[] = [];

    userList.forEach(u => {
      const email = cleanEmail(u.email);
      if (!email) return;
      const createdTs = safeTimestamp(u.createdAt);
      const updatedTs = safeTimestamp(u.updatedAt);

      if (createdTs) {
        signupTimestamps.push({ email, ts: createdTs });
        activityEvents.push({ email, ts: createdTs, kind: 'profile' });
      }
      if (updatedTs) {
        activityEvents.push({ email, ts: updatedTs, kind: 'profile' });
      }
      if (onlineSet.has(email)) {
        activityEvents.push({ email, ts: now, kind: 'profile' });
      }
    });

    communityPosts.forEach(p => {
      const ts = safeTimestamp(p.timestamp);
      const author = cleanEmail(p.authorEmail);
      if (ts && author) {
        activityEvents.push({ email: author, ts, kind: 'post' });
      }
      if (ts && Array.isArray(p.likes)) {
        p.likes.forEach(liker => {
          const le = cleanEmail(liker);
          if (le) activityEvents.push({ email: le, ts, kind: 'like' });
        });
      }
    });

    jobs.forEach(j => {
      const ts = safeTimestamp(j.id) || safeTimestamp(j.time);
      const poster = cleanEmail(j.posterEmail);
      if (ts && poster) {
        activityEvents.push({ email: poster, ts, kind: 'job' });
      }
    });

    applications.forEach(a => {
      const ts = safeTimestamp(a.appliedAt) || safeTimestamp(a.updatedAt);
      const candidate = cleanEmail(a.candidateEmail);
      if (ts && candidate) {
        activityEvents.push({ email: candidate, ts, kind: 'application' });
      }
      const empTs = safeTimestamp(a.updatedAt);
      const employer = cleanEmail(a.employerEmail);
      if (empTs && employer && a.status !== 'Applied') {
        activityEvents.push({ email: employer, ts: empTs, kind: 'application' });
      }
    });

    events.forEach(ev => {
      const ts = safeTimestamp(ev.date);
      const host = cleanEmail(ev.hostEmail);
      if (ts && host) {
        activityEvents.push({ email: host, ts, kind: 'event' });
      }
      if (ts && Array.isArray(ev.attendees)) {
        ev.attendees.forEach(att => {
          const ae = cleanEmail(att);
          if (ae) activityEvents.push({ email: ae, ts, kind: 'event' });
        });
      }
    });

    appointments.forEach(ap => {
      const ts = safeTimestamp(ap.createdAt);
      if (!ts) return;
      const host = cleanEmail(ap.hostEmail);
      const booker = cleanEmail(ap.bookerEmail);
      if (host) activityEvents.push({ email: host, ts, kind: 'appointment' });
      if (booker) activityEvents.push({ email: booker, ts, kind: 'appointment' });
    });

    suggestions.forEach(s => {
      const ts = safeTimestamp(s.createdAt);
      const sender = cleanEmail(s.senderEmail);
      if (ts && sender) {
        activityEvents.push({ email: sender, ts, kind: 'suggestion' });
      }
    });

    Object.values(messages).forEach(thread => {
      if (!Array.isArray(thread)) return;
      thread.forEach(msg => {
        const ts = safeTimestamp(msg.time);
        const from = cleanEmail(msg.from);
        if (ts && from) {
          activityEvents.push({ email: from, ts, kind: 'message' });
        }
      });
    });

    // Rolling 30-day MAU vs previous 30-day MAU
    const currentMauSet = new Set<string>();
    const prevMauSet = new Set<string>();
    const activeLast24hSet = new Set<string>(onlineSet);
    let newMembers30d = 0;
    let newMembersPrev30d = 0;

    activityEvents.forEach(ev => {
      if (ev.ts >= now - 30 * DAY_MS && ev.ts <= now + DAY_MS) {
        currentMauSet.add(ev.email);
      } else if (ev.ts >= now - 60 * DAY_MS && ev.ts < now - 30 * DAY_MS) {
        prevMauSet.add(ev.email);
      }
      if (ev.ts >= now - DAY_MS && ev.ts <= now + DAY_MS) {
        activeLast24hSet.add(ev.email);
      }
    });

    signupTimestamps.forEach(s => {
      if (s.ts >= now - 30 * DAY_MS && s.ts <= now + DAY_MS) {
        newMembers30d += 1;
      } else if (s.ts >= now - 60 * DAY_MS && s.ts < now - 30 * DAY_MS) {
        newMembersPrev30d += 1;
      }
    });

    const currentMau = currentMauSet.size;
    const prevMau = prevMauSet.size;
    const mauDeltaPct =
      prevMau > 0 ? Math.round(((currentMau - prevMau) / prevMau) * 100) : currentMau > 0 ? null : 0;

    const totalUsers = userList.length;
    const verifiedUsers = userList.filter(u => u.isVerified).length;
    const verifiedRate = totalUsers > 0 ? Math.round((verifiedUsers / totalUsers) * 100) : 0;
    const totalProfileViews = userList.reduce((acc, u) => acc + (Number(u.views) || 0), 0);
    const totalPostLikes = communityPosts.reduce((acc, p) => acc + (Array.isArray(p.likes) ? p.likes.length : 0), 0);
    const engagementRate = totalUsers > 0 ? Math.round((currentMau / totalUsers) * 100) : 0;

    // Build time buckets for charts
    const buckets: BucketRow[] = [];
    const today = new Date();

    if (timeRange === '30d') {
      for (let i = 29; i >= 0; i -= 1) {
        const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
        const start = d.getTime();
        const end = start + DAY_MS - 1;
        buckets.push({
          key: dayKey(d),
          label: `${MONTH_NAMES[d.getMonth()]} ${d.getDate()}`,
          start,
          end,
          mau: 0,
          signups: 0,
          posts: 0,
          jobs: 0,
          applications: 0,
          events: 0,
          suggestions: 0,
          activity: 0
        });
      }
    } else {
      const monthCount = timeRange === '12m' ? 12 : 6;
      for (let i = monthCount - 1; i >= 0; i -= 1) {
        const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
        const start = d.getTime();
        const end = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime() - 1;
        buckets.push({
          key: monthKey(d),
          label: `${MONTH_NAMES[d.getMonth()]} '${String(d.getFullYear()).slice(2)}`,
          start,
          end,
          mau: 0,
          signups: 0,
          posts: 0,
          jobs: 0,
          applications: 0,
          events: 0,
          suggestions: 0,
          activity: 0
        });
      }
    }

    buckets.forEach(bucket => {
      const activeEmails = new Set<string>();
      const windowStart = timeRange === '30d' ? bucket.end - 30 * DAY_MS : bucket.start;

      activityEvents.forEach(ev => {
        if (ev.ts >= windowStart && ev.ts <= bucket.end) {
          activeEmails.add(ev.email);
        }
        if (ev.ts >= bucket.start && ev.ts <= bucket.end) {
          if (ev.kind === 'post') bucket.posts += 1;
          if (ev.kind === 'job') bucket.jobs += 1;
          if (ev.kind === 'application') bucket.applications += 1;
          if (ev.kind === 'event') bucket.events += 1;
          if (ev.kind === 'suggestion') bucket.suggestions += 1;
          if (ev.kind !== 'profile') bucket.activity += 1;
        }
      });

      bucket.mau = activeEmails.size;
      bucket.signups = signupTimestamps.filter(s => s.ts >= bucket.start && s.ts <= bucket.end).length;
    });

    // Role breakdown
    const roleCounts = {
      Employee: 0,
      Employer: 0,
      BusinessOwner: 0
    };
    userList.forEach(u => {
      if (u.role === 'BusinessOwner') roleCounts.BusinessOwner += 1;
      else if (u.role === 'Employer') roleCounts.Employer += 1;
      else roleCounts.Employee += 1;
    });

    const roleBreakdown = [
      { name: 'Employees', value: roleCounts.Employee, color: '#3b82f6' },
      { name: 'Employers', value: roleCounts.Employer, color: '#10b981' },
      { name: 'Business Owners', value: roleCounts.BusinessOwner, color: '#d4af37' }
    ].filter(item => item.value > 0);

    // Top members by profile views & post activity
    const postCountByEmail: Record<string, number> = {};
    communityPosts.forEach(p => {
      const e = cleanEmail(p.authorEmail);
      if (e) postCountByEmail[e] = (postCountByEmail[e] || 0) + 1;
    });

    const topMembers = [...userList]
      .map(u => {
        const e = cleanEmail(u.email);
        return {
          user: u,
          views: Number(u.views) || 0,
          posts: postCountByEmail[e] || 0,
          isOnline: onlineSet.has(e)
        };
      })
      .sort((a, b) => b.views - a.views || b.posts - a.posts)
      .slice(0, 6);

    return {
      currentMau,
      prevMau,
      mauDeltaPct,
      activeLast24h: activeLast24hSet.size,
      newMembers30d,
      newMembersPrev30d,
      totalUsers,
      verifiedUsers,
      verifiedRate,
      engagementRate,
      totalProfileViews,
      totalPostLikes,
      buckets,
      roleBreakdown,
      topMembers
    };
  }, [
    userList,
    onlineSet,
    communityPosts,
    jobs,
    applications,
    events,
    appointments,
    suggestions,
    messages,
    timeRange
  ]);

  const axisColor = isDarkMode ? '#94a3b8' : '#64748b';
  const gridColor = isDarkMode ? 'rgba(255,255,255,0.08)' : 'rgba(15,25,35,0.08)';
  const tooltipStyle: React.CSSProperties = {
    backgroundColor: isDarkMode ? '#0f1923' : '#ffffff',
    borderColor: isDarkMode ? 'rgba(212,175,55,0.35)' : 'rgba(15,25,35,0.12)',
    borderRadius: '14px',
    color: isDarkMode ? '#f8fafc' : '#0f1923',
    fontSize: '12px',
    boxShadow: '0 10px 25px rgba(0,0,0,0.15)'
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-oc-navy p-5 rounded-2xl border border-oc-gold/15 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
              Platform Analytics &amp; MAU
            </h3>
            <span className="px-2 py-0.5 rounded-md bg-oc-navy/10 dark:bg-oc-gold/15 text-oc-navy dark:text-oc-gold text-[10px] font-bold uppercase tracking-wider">
              Admin Only
            </span>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            Live growth, monthly active users (MAU), and engagement across Online Corporate.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-oc-cream/70 dark:bg-oc-navy-light/60 border border-oc-navy/10 dark:border-white/10 self-start md:self-auto">
          {[
            { id: '30d', label: '30 Days' },
            { id: '6m', label: '6 Months' },
            { id: '12m', label: '12 Months' }
          ].map(opt => {
            const active = timeRange === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTimeRange(opt.id as TimeRange)}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy shadow-sm'
                    : 'text-gray-600 dark:text-gray-300 hover:text-oc-navy dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {/* MAU Card */}
        <div className="col-span-2 sm:col-span-1 bg-gradient-to-br from-oc-navy to-slate-900 text-white p-5 rounded-2xl border border-oc-gold/30 shadow-md flex flex-col justify-between">
          <div className="flex items-center justify-between text-oc-gold-light">
            <span className="text-[10px] font-bold uppercase tracking-wider">MAU (30d)</span>
            <Activity size={17} className="text-oc-gold" />
          </div>
          <div className="mt-3">
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-black tabular-nums text-white">{analytics.currentMau}</span>
              <span className="text-[11px] font-semibold text-oc-gold">
                {analytics.engagementRate}% of users
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-1 text-[11px] text-gray-300">
              {analytics.mauDeltaPct === null ? (
                <span className="text-emerald-300 font-semibold">Active baseline</span>
              ) : analytics.mauDeltaPct > 0 ? (
                <>
                  <TrendingUp size={13} className="text-emerald-400" />
                  <span className="text-emerald-400 font-semibold tabular-nums">+{analytics.mauDeltaPct}%</span>
                  <span>vs prior 30d</span>
                </>
              ) : analytics.mauDeltaPct < 0 ? (
                <>
                  <TrendingDown size={13} className="text-rose-400" />
                  <span className="text-rose-400 font-semibold tabular-nums">{analytics.mauDeltaPct}%</span>
                  <span>vs prior 30d</span>
                </>
              ) : (
                <>
                  <Minus size={13} className="text-gray-400" />
                  <span className="text-gray-300 font-semibold tabular-nums">0%</span>
                  <span>vs prior 30d</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Active Now / 24h */}
        <div className="bg-white dark:bg-oc-navy p-5 rounded-2xl border border-oc-gold/15 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">Online Now</span>
            <Wifi size={17} />
          </div>
          <div className="mt-3">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-2xl font-black tabular-nums text-oc-navy dark:text-white">
                {onlineSet.size}
              </span>
            </div>
            <div className="text-[10px] text-gray-400 mt-1 tabular-nums">
              {analytics.activeLast24h} active in last 24h
            </div>
          </div>
        </div>

        {/* New Members */}
        <div className="bg-white dark:bg-oc-navy p-5 rounded-2xl border border-oc-gold/15 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">New Members</span>
            <Users size={17} className="text-oc-gold" />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black tabular-nums text-oc-navy dark:text-white">
              {analytics.newMembers30d}
            </div>
            <div className="text-[10px] text-gray-400 mt-1 tabular-nums">
              Last 30d · {analytics.totalUsers} total
            </div>
          </div>
        </div>

        {/* Verified Rate */}
        <div className="bg-white dark:bg-oc-navy p-5 rounded-2xl border border-oc-gold/15 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-blue-500">
            <span className="text-[10px] font-bold uppercase tracking-wider">Verified Rate</span>
            <ShieldCheck size={17} />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black tabular-nums text-oc-navy dark:text-white">
              {analytics.verifiedRate}%
            </div>
            <div className="text-[10px] text-gray-400 mt-1 tabular-nums">
              {analytics.verifiedUsers} of {analytics.totalUsers} verified
            </div>
          </div>
        </div>

        {/* Profile Views */}
        <div className="bg-white dark:bg-oc-navy p-5 rounded-2xl border border-oc-gold/15 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-gray-500 dark:text-gray-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">Card Views</span>
            <Eye size={17} className="text-oc-gold" />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black tabular-nums text-oc-navy dark:text-white">
              {analytics.totalProfileViews.toLocaleString()}
            </div>
            <div className="text-[10px] text-gray-400 mt-1 tabular-nums">
              {analytics.totalPostLikes} post likes total
            </div>
          </div>
        </div>
      </div>

      {/* Main MAU & Growth Graph */}
      <div className="bg-white dark:bg-oc-navy rounded-2xl border border-oc-gold/15 shadow-sm p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-base font-serif font-bold text-oc-navy dark:text-oc-gold-light">
              {timeRange === '30d' ? 'Daily Rolling MAU & Activity Trend' : 'Monthly Active Users (MAU) Trend'}
            </h4>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Unique active members per {timeRange === '30d' ? 'rolling 30-day window' : 'calendar month'}, alongside signups and interactions.
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-oc-cream/60 dark:bg-oc-navy-light/50 border border-oc-navy/10 dark:border-white/10 self-start sm:self-auto">
            {[
              { id: 'all', label: 'All' },
              { id: 'mau', label: 'MAU' },
              { id: 'signups', label: 'Signups' },
              { id: 'activity', label: 'Activity' }
            ].map(tab => {
              const active = chartFocus === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setChartFocus(tab.id as ChartFocus)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy'
                      : 'text-gray-600 dark:text-gray-300 hover:text-oc-navy dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="h-[300px] sm:h-[340px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={analytics.buckets} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="ocMauGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#d4af37" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#d4af37" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="ocSignupsGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="ocActivityGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="label"
                stroke={axisColor}
                fontSize={11}
                tickLine={false}
                axisLine={false}
                minTickGap={timeRange === '30d' ? 24 : 8}
              />
              <YAxis
                stroke={axisColor}
                fontSize={11}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip contentStyle={tooltipStyle} />
              {(chartFocus === 'all' || chartFocus === 'mau') && (
                <Area
                  type="monotone"
                  dataKey="mau"
                  name="MAU (Active Users)"
                  stroke="#d4af37"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#ocMauGrad)"
                  activeDot={{ r: 5 }}
                />
              )}
              {(chartFocus === 'all' || chartFocus === 'signups') && (
                <Area
                  type="monotone"
                  dataKey="signups"
                  name="New Signups"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#ocSignupsGrad)"
                />
              )}
              {(chartFocus === 'all' || chartFocus === 'activity') && (
                <Area
                  type="monotone"
                  dataKey="activity"
                  name="Platform Actions"
                  stroke="#10b981"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#ocActivityGrad)"
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Inline Legend */}
        <div className="flex flex-wrap items-center gap-5 pt-2 border-t border-oc-navy/10 dark:border-white/10 text-xs text-gray-500 dark:text-gray-400">
          <span className="flex items-center gap-2">
            <span className="w-3 h-1 rounded-full bg-[#d4af37]" />
            <span>MAU (Active Users)</span>
          </span>
          <span className="flex items-center gap-2">
            <span className="w-3 h-1 rounded-full bg-[#3b82f6]" />
            <span>New Signups</span>
          </span>
          <span className="flex items-center gap-2">
            <span className="w-3 h-1 rounded-full bg-[#10b981]" />
            <span>Platform Actions (posts, likes, jobs, apps, events, suggestions)</span>
          </span>
        </div>
      </div>

      {/* Secondary Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Content & Hiring Bar Chart */}
        <div className="lg:col-span-2 bg-white dark:bg-oc-navy rounded-2xl border border-oc-gold/15 shadow-sm p-5 sm:p-6 space-y-4">
          <div>
            <h4 className="text-base font-serif font-bold text-oc-navy dark:text-oc-gold-light">
              Content &amp; Hiring Activity
            </h4>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Posts, job listings, applications, events, and member suggestions over time.
            </p>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.buckets} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke={axisColor}
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={timeRange === '30d' ? 24 : 8}
                />
                <YAxis stroke={axisColor} fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="posts" name="Posts" fill="#d4af37" radius={[4, 4, 0, 0]} />
                <Bar dataKey="jobs" name="Jobs" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="applications" name="Applications" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="events" name="Events" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="suggestions" name="Suggestions" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Role Breakdown Donut Chart */}
        <div className="bg-white dark:bg-oc-navy rounded-2xl border border-oc-gold/15 shadow-sm p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <h4 className="text-base font-serif font-bold text-oc-navy dark:text-oc-gold-light">
              Members by Role
            </h4>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Distribution of registered Online Corporate accounts.
            </p>
          </div>

          {analytics.roleBreakdown.length > 0 ? (
            <div className="h-[190px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics.roleBreakdown}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={78}
                    paddingAngle={3}
                  >
                    {analytics.roleBreakdown.map(entry => (
                      <Cell key={entry.name} fill={entry.color} stroke="transparent" />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[190px] flex items-center justify-center text-xs text-gray-400">
              No member data yet
            </div>
          )}

          <div className="space-y-2.5 pt-2 border-t border-oc-navy/10 dark:border-white/10">
            {analytics.roleBreakdown.map(item => {
              const pct = analytics.totalUsers > 0 ? Math.round((item.value / analytics.totalUsers) * 100) : 0;
              return (
                <div key={item.name} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-oc-navy dark:text-gray-200 font-medium">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                    {item.name}
                  </span>
                  <span className="font-bold tabular-nums text-oc-navy dark:text-white">
                    {item.value}{' '}
                    <span className="text-gray-400 font-normal">({pct}%)</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Platform Totals Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Community Posts', value: communityPosts.length, icon: Globe },
          { label: 'Job Listings', value: jobs.length, icon: Briefcase },
          { label: 'Applications', value: applications.length, icon: Users },
          { label: 'Events', value: events.length, icon: CalendarDays },
          { label: 'Announcements', value: announcements.length, icon: MessageSquare },
          { label: 'Suggestions', value: suggestions.length, icon: Lightbulb }
        ].map(stat => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="bg-white dark:bg-oc-navy p-4 rounded-2xl border border-oc-navy/10 dark:border-white/10 flex items-center gap-3"
            >
              <div className="w-9 h-9 rounded-xl bg-oc-gold/10 text-oc-gold flex items-center justify-center shrink-0">
                <Icon size={17} />
              </div>
              <div className="min-w-0">
                <div className="text-lg font-black tabular-nums text-oc-navy dark:text-white leading-none">
                  {stat.value}
                </div>
                <div className="text-[10px] text-gray-500 dark:text-gray-400 truncate mt-1">
                  {stat.label}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Breakdown Table & Top Profiles */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Monthly / Daily Breakdown Table */}
        <div className="lg:col-span-2 bg-white dark:bg-oc-navy rounded-2xl border border-oc-gold/15 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-oc-navy/10 dark:border-white/10">
            <h4 className="text-base font-serif font-bold text-oc-navy dark:text-oc-gold-light">
              {timeRange === '30d' ? 'Recent Daily Breakdown' : 'Monthly Metrics Breakdown'}
            </h4>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-oc-cream/60 dark:bg-oc-navy-light/50 text-gray-500 dark:text-gray-400 uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4 font-bold">Period</th>
                  <th className="py-3 px-3 font-bold text-right">MAU</th>
                  <th className="py-3 px-3 font-bold text-right">Signups</th>
                  <th className="py-3 px-3 font-bold text-right">Posts</th>
                  <th className="py-3 px-3 font-bold text-right">Jobs</th>
                  <th className="py-3 px-3 font-bold text-right">Apps</th>
                  <th className="py-3 px-4 font-bold text-right">Events</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-oc-navy/5 dark:divide-white/5">
                {[...analytics.buckets].reverse().slice(0, 12).map(row => (
                  <tr key={row.key} className="hover:bg-oc-cream/30 dark:hover:bg-white/5 transition-colors">
                    <td className="py-3 px-4 font-semibold text-oc-navy dark:text-white whitespace-nowrap">
                      {row.label}
                    </td>
                    <td className="py-3 px-3 text-right font-black tabular-nums text-oc-gold">
                      {row.mau}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-oc-navy dark:text-gray-200">
                      {row.signups}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-gray-600 dark:text-gray-300">
                      {row.posts}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-gray-600 dark:text-gray-300">
                      {row.jobs}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-gray-600 dark:text-gray-300">
                      {row.applications}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-gray-600 dark:text-gray-300">
                      {row.events}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Most Viewed Members */}
        <div className="bg-white dark:bg-oc-navy rounded-2xl border border-oc-gold/15 shadow-sm overflow-hidden flex flex-col">
          <div className="p-5 border-b border-oc-navy/10 dark:border-white/10">
            <h4 className="text-base font-serif font-bold text-oc-navy dark:text-oc-gold-light">
              Top Member Cards
            </h4>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
              Ranked by profile views &amp; community posts.
            </p>
          </div>
          <div className="divide-y divide-oc-navy/5 dark:divide-white/5 flex-1">
            {analytics.topMembers.length > 0 ? (
              analytics.topMembers.map(({ user, views, posts, isOnline }) => (
                <div key={user.email} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          isOnline ? 'bg-emerald-500' : 'bg-gray-300 dark:bg-gray-600'
                        }`}
                        title={isOnline ? 'Online' : 'Offline'}
                      />
                      <span className="text-xs font-bold text-oc-navy dark:text-white truncate">
                        {user.bizName || user.name || user.email}
                      </span>
                      {user.isVerified && <ShieldCheck size={12} className="text-blue-500 shrink-0" />}
                    </div>
                    <div className="text-[10px] text-gray-500 dark:text-gray-400 truncate pl-3.5">
                      {user.role === 'BusinessOwner'
                        ? 'Business Owner'
                        : user.role === 'Employer'
                        ? 'Employer'
                        : 'Employee'}
                      {posts > 0 ? ` · ${posts} ${posts === 1 ? 'post' : 'posts'}` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-black tabular-nums text-oc-navy dark:text-oc-gold">
                      {views.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-gray-400">views</div>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-xs text-gray-400">No members yet</div>
            )}
          </div>
        </div>
      </div>

      {/* Data Transparency Note */}
      <div className="flex items-start gap-2.5 text-[11px] text-gray-500 dark:text-gray-400 px-1">
        <Info size={14} className="text-oc-gold shrink-0 mt-0.5" />
        <p>
          All metrics are computed live from real Online Corporate records—MAU counts unique members with profile activity, community posts/likes, job postings/applications, events, appointments, suggestions, or live presence within each 30-day window. No historical estimates or mock figures are used.
        </p>
      </div>
    </div>
  );
};
