import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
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
  Database,
  HardDrive,
  RefreshCw,
  Download,
  FileImage,
  Film,
  FileText,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Layers,
  Info,
  FolderOpen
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
  Notification,
  Message
} from '../types';
import {
  fetchDatabaseStorageReport,
  type DatabaseStorageReport
} from '../lib/supabase';

interface AdminStorageReportProps {
  users: Record<string, User>;
  communityPosts: CommunityPost[];
  jobs: Job[];
  applications: JobApplication[];
  events: ProfessionalEvent[];
  announcements: Announcement[];
  appointments: Appointment[];
  suggestions: Suggestion[];
  notifications: Notification[];
  messages: Record<string, Message[]>;
  isDarkMode?: boolean;
}

const TABLE_LABELS: Record<string, string> = {
  profiles: 'Profiles & Identity Cards',
  community_posts: 'Community Posts & Media',
  jobs: 'Job Listings',
  job_applications: 'Job Applications',
  events: 'Professional Events',
  announcements: 'Announcements',
  messages: 'Messages',
  appointments: 'Appointments',
  suggestions: 'Member Suggestions',
  notifications: 'Notifications',
  search_history: 'Search History',
  checkouts: 'Checkouts & Billing'
};

// Supabase Free Tier default quotas for reference progress bars
const SUPABASE_DB_QUOTA_BYTES = 500 * 1024 * 1024; // 500 MB
const SUPABASE_STORAGE_QUOTA_BYTES = 1024 * 1024 * 1024; // 1 GB

function measureJsonBytes(value: unknown): number {
  try {
    const json = JSON.stringify(value ?? '');
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(json).length;
    }
    return json.length;
  } catch {
    return 0;
  }
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb >= 100 ? 0 : 2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export const AdminStorageReport: React.FC<AdminStorageReportProps> = ({
  users,
  communityPosts,
  jobs,
  applications,
  events,
  announcements,
  appointments,
  suggestions,
  notifications,
  messages,
  isDarkMode = false
}) => {
  const [report, setReport] = useState<DatabaseStorageReport | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchDatabaseStorageReport();
      setReport(data);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load database storage report.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  // Measure live client-loaded payload bytes per table & media category
  const computed = useMemo(() => {
    const userList = Object.values(users) as User[];
    const flatMessages = Object.values(messages).flat();

    let profilePhotoBannerBytes = 0;
    let profileDocsBytes = 0;
    let profilePortfolioServiceBytes = 0;
    let profileTextBytes = 0;

    const topProfiles = userList
      .map(u => {
        const photoBanner = measureJsonBytes({ photo: u.photo, logo: u.logo, banner: u.banner });
        const docs = measureJsonBytes({ verificationDoc: u.verificationDoc, resumeContent: u.resumeContent });
        const portfolioServices = measureJsonBytes({ portfolio: u.portfolio, services: u.services });
        const total = measureJsonBytes(u);
        const text = Math.max(0, total - photoBanner - docs - portfolioServices);

        profilePhotoBannerBytes += photoBanner;
        profileDocsBytes += docs;
        profilePortfolioServiceBytes += portfolioServices;
        profileTextBytes += text;

        return {
          email: u.email,
          name: u.bizName || u.name || u.email,
          role: u.role || 'Employee',
          bytes: total,
          hasLargeDoc: docs > 20 * 1024,
          portfolioCount: Array.isArray(u.portfolio) ? u.portfolio.length : 0
        };
      })
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 5);

    let communityMediaBytes = 0;
    let communityTextBytes = 0;

    const topPosts = communityPosts
      .map(p => {
        const mediaBytes = measureJsonBytes({ image: p.image, media: p.media });
        const total = measureJsonBytes(p);
        const textBytes = Math.max(0, total - mediaBytes);
        communityMediaBytes += mediaBytes;
        communityTextBytes += textBytes;

        return {
          id: p.id,
          authorName: p.authorName || p.authorEmail,
          preview: (p.content || '').slice(0, 60) || 'Media update',
          bytes: total,
          mediaBytes
        };
      })
      .sort((a, b) => b.bytes - a.bytes)
      .slice(0, 5);

    const payloadBytesByTable: Record<string, number> = {
      profiles: measureJsonBytes(userList),
      community_posts: measureJsonBytes(communityPosts),
      jobs: measureJsonBytes(jobs),
      job_applications: measureJsonBytes(applications),
      events: measureJsonBytes(events),
      announcements: measureJsonBytes(announcements),
      messages: measureJsonBytes(flatMessages),
      appointments: measureJsonBytes(appointments),
      suggestions: measureJsonBytes(suggestions),
      notifications: measureJsonBytes(notifications),
      search_history: 0,
      checkouts: 0
    };

    const structuredOtherBytes =
      payloadBytesByTable.jobs +
      payloadBytesByTable.job_applications +
      payloadBytesByTable.events +
      payloadBytesByTable.announcements +
      payloadBytesByTable.messages +
      payloadBytesByTable.appointments +
      payloadBytesByTable.suggestions +
      payloadBytesByTable.notifications +
      profileTextBytes +
      communityTextBytes;

    const fallbackRowsByTable: Record<string, number> = {
      profiles: userList.length,
      community_posts: communityPosts.length,
      jobs: jobs.length,
      job_applications: applications.length,
      events: events.length,
      announcements: announcements.length,
      messages: flatMessages.length,
      appointments: appointments.length,
      suggestions: suggestions.length,
      notifications: notifications.length,
      search_history: 0,
      checkouts: 0
    };

    const tableRows = (report?.tables || Object.keys(TABLE_LABELS).map(table => ({
      table,
      rowCount: fallbackRowsByTable[table] ?? 0,
      diskBytes: null,
      exists: true
    }))).map(t => {
      const payloadBytes = payloadBytesByTable[t.table] ?? 0;
      const effectiveBytes = t.diskBytes !== null ? t.diskBytes : payloadBytes;
      const effectiveRows = t.rowCount > 0 ? t.rowCount : (fallbackRowsByTable[t.table] ?? 0);
      return {
        ...t,
        label: TABLE_LABELS[t.table] || t.table,
        rowCount: effectiveRows,
        payloadBytes,
        effectiveBytes,
        avgBytes: effectiveRows > 0 ? Math.round(effectiveBytes / effectiveRows) : 0
      };
    });

    const sumTableBytes = tableRows.reduce((acc, r) => acc + r.effectiveBytes, 0);
    const totalDbBytes = report?.exactDbBytes !== null && report?.exactDbBytes !== undefined
      ? report.exactDbBytes
      : sumTableBytes;
    const totalRows = tableRows.reduce((acc, r) => acc + r.rowCount, 0);
    const bucketBytes = report?.bucket?.totalBytes || 0;
    const combinedBytes = totalDbBytes + bucketBytes;

    const sortedTables = [...tableRows].sort((a, b) => b.effectiveBytes - a.effectiveBytes || b.rowCount - a.rowCount);
    const largestTable = sortedTables[0] || null;

    const chartBars = sortedTables
      .filter(t => t.effectiveBytes > 0 || t.rowCount > 0)
      .slice(0, 8)
      .map(t => ({
        name: t.table.replace('_', ' '),
        bytes: t.effectiveBytes,
        kb: Number((t.effectiveBytes / 1024).toFixed(2)),
        rows: t.rowCount
      }));

    const composition = [
      { name: 'Photos & Banners', value: profilePhotoBannerBytes, color: '#d4af37' },
      { name: 'Portfolios & Services', value: profilePortfolioServiceBytes, color: '#3b82f6' },
      { name: 'Verification & Resumes', value: profileDocsBytes, color: '#8b5cf6' },
      { name: 'Community Inline Media', value: communityMediaBytes, color: '#10b981' },
      { name: 'Text & Records', value: structuredOtherBytes, color: '#64748b' },
      { name: 'Storage Bucket Files', value: bucketBytes, color: '#f59e0b' }
    ].filter(item => item.value > 0);

    const compositionTotal = composition.reduce((acc, item) => acc + item.value, 0);

    return {
      tableRows: sortedTables,
      totalDbBytes,
      sumTableBytes,
      totalRows,
      bucketBytes,
      combinedBytes,
      largestTable,
      chartBars,
      composition,
      compositionTotal,
      topProfiles,
      topPosts
    };
  }, [
    users,
    communityPosts,
    jobs,
    applications,
    events,
    announcements,
    appointments,
    suggestions,
    notifications,
    messages,
    report
  ]);

  const handleExportCsv = () => {
    const header = ['Table', 'Label', 'Rows', 'Size (Bytes)', 'Size (Formatted)', 'Avg Bytes/Row', 'Source'];
    const source = report?.usingExactRpc ? 'Exact PostgreSQL Disk' : 'Live Payload Estimate';
    const lines = [
      header.join(','),
      ...computed.tableRows.map(r => [
        r.table,
        `"${r.label.replace(/"/g, '""')}"`,
        r.rowCount,
        r.effectiveBytes,
        `"${formatBytes(r.effectiveBytes)}"`,
        r.avgBytes,
        `"${r.diskBytes !== null ? 'Exact PostgreSQL Disk' : source}"`
      ].join(','))
    ];
    if (report?.bucket) {
      lines.push([
        'storage:community-media',
        '"Supabase Storage Bucket (community-media)"',
        report.bucket.fileCount,
        report.bucket.totalBytes,
        `"${formatBytes(report.bucket.totalBytes)}"`,
        report.bucket.fileCount > 0 ? Math.round(report.bucket.totalBytes / report.bucket.fileCount) : 0,
        '"Live Storage Scan"'
      ].join(','));
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `online-corporate-storage-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const dbQuotaPct = Math.min(100, (computed.totalDbBytes / SUPABASE_DB_QUOTA_BYTES) * 100);
  const storageQuotaPct = Math.min(100, (computed.bucketBytes / SUPABASE_STORAGE_QUOTA_BYTES) * 100);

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
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-oc-navy p-5 rounded-2xl border border-oc-gold/15 shadow-sm">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
              Database &amp; Storage Reports
            </h3>
            <span className="px-2 py-0.5 rounded-md bg-oc-navy/10 dark:bg-oc-gold/15 text-oc-navy dark:text-oc-gold text-[10px] font-bold uppercase tracking-wider">
              {report?.usingExactRpc ? 'Exact Postgres Disk' : 'Live Payload + Storage'}
            </span>
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            Live table row counts, data footprint, and Supabase media bucket usage.
            {report?.fetchedAt && (
              <span className="ml-1 text-gray-400">
                · Last scanned {new Date(report.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-xl border border-oc-gold/25 text-xs font-semibold text-oc-navy dark:text-oc-gold hover:bg-oc-gold/10 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={loadReport}
            disabled={isLoading}
            className="px-4 py-2 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy text-xs font-bold hover:opacity-90 transition-opacity flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {isLoading ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            <span>{isLoading ? 'Scanning...' : 'Refresh Report'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
          <AlertCircle size={16} className="shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Database Footprint */}
        <div className="bg-gradient-to-br from-oc-navy to-slate-900 text-white p-5 rounded-2xl border border-oc-gold/30 shadow-md flex flex-col justify-between">
          <div className="flex items-center justify-between text-oc-gold-light">
            <span className="text-[10px] font-bold uppercase tracking-wider">
              {report?.usingExactRpc ? 'Postgres DB Size' : 'DB Data Footprint'}
            </span>
            <Database size={17} className="text-oc-gold" />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black tabular-nums">{formatBytes(computed.totalDbBytes)}</div>
            <div className="text-[10px] text-gray-300 mt-1 tabular-nums">
              {computed.totalRows.toLocaleString()} live rows across {computed.tableRows.filter(t => t.exists).length} tables
            </div>
            <div className="mt-3 space-y-1">
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-oc-gold transition-all"
                  style={{ width: `${Math.max(dbQuotaPct > 0 ? 2 : 0, dbQuotaPct)}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-gray-400 tabular-nums">
                <span>{dbQuotaPct.toFixed(1)}% of 500 MB ref</span>
                <span>500 MB</span>
              </div>
            </div>
          </div>
        </div>

        {/* Media Storage Bucket */}
        <div className="bg-white dark:bg-oc-navy p-5 rounded-2xl border border-oc-gold/15 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-amber-600 dark:text-amber-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">Media Bucket</span>
            <HardDrive size={17} />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black tabular-nums text-oc-navy dark:text-white">
              {report?.bucket?.available ? formatBytes(computed.bucketBytes) : 'Not Active'}
            </div>
            <div className="text-[10px] text-gray-400 mt-1 tabular-nums">
              {report?.bucket?.available
                ? `${report.bucket.fileCount} uploaded files in community-media`
                : 'Bucket community-media not configured yet'}
            </div>
            <div className="mt-3 space-y-1">
              <div className="h-1.5 w-full rounded-full bg-oc-navy/10 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-amber-500 transition-all"
                  style={{ width: `${Math.max(storageQuotaPct > 0 ? 2 : 0, storageQuotaPct)}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] text-gray-400 tabular-nums">
                <span>{storageQuotaPct.toFixed(1)}% of 1 GB ref</span>
                <span>1 GB</span>
              </div>
            </div>
          </div>
        </div>

        {/* Combined Storage */}
        <div className="bg-white dark:bg-oc-navy p-5 rounded-2xl border border-oc-gold/15 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
            <span className="text-[10px] font-bold uppercase tracking-wider">Total Combined</span>
            <Layers size={17} />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-black tabular-nums text-oc-navy dark:text-white">
              {formatBytes(computed.combinedBytes)}
            </div>
            <div className="text-[10px] text-gray-400 mt-1">
              Database records + Storage bucket files
            </div>
          </div>
        </div>

        {/* Largest Table */}
        <div className="bg-white dark:bg-oc-navy p-5 rounded-2xl border border-oc-gold/15 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-blue-500">
            <span className="text-[10px] font-bold uppercase tracking-wider">Largest Table</span>
            <Database size={17} />
          </div>
          <div className="mt-3">
            <div className="text-lg font-black text-oc-navy dark:text-white truncate">
              {computed.largestTable?.table || '—'}
            </div>
            <div className="text-[10px] text-gray-400 mt-1 tabular-nums">
              {computed.largestTable
                ? `${formatBytes(computed.largestTable.effectiveBytes)} · ${computed.largestTable.rowCount.toLocaleString()} rows`
                : 'No data'}
            </div>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Table Size Bar Chart */}
        <div className="lg:col-span-2 bg-white dark:bg-oc-navy rounded-2xl border border-oc-gold/15 shadow-sm p-5 sm:p-6 space-y-4">
          <div>
            <h4 className="text-base font-serif font-bold text-oc-navy dark:text-oc-gold-light">
              Storage Usage by Table (KB)
            </h4>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Comparing table data footprint across Online Corporate.
            </p>
          </div>
          {computed.chartBars.length > 0 ? (
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={computed.chartBars}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 20, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                  <XAxis type="number" stroke={axisColor} fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={118}
                    stroke={axisColor}
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value: any, _name: any, item: any) => [
                      `${formatBytes(item?.payload?.bytes || Number(value) * 1024)} (${item?.payload?.rows ?? 0} rows)`,
                      'Size'
                    ]}
                  />
                  <Bar dataKey="kb" fill="#d4af37" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[280px] flex items-center justify-center text-xs text-gray-400">
              No storage data found yet
            </div>
          )}
        </div>

        {/* Data Composition Donut */}
        <div className="bg-white dark:bg-oc-navy rounded-2xl border border-oc-gold/15 shadow-sm p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <h4 className="text-base font-serif font-bold text-oc-navy dark:text-oc-gold-light">
              Space Composition
            </h4>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              What consumes the most space right now.
            </p>
          </div>

          {computed.composition.length > 0 ? (
            <div className="h-[180px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={computed.composition}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={74}
                    paddingAngle={2}
                  >
                    {computed.composition.map(entry => (
                      <Cell key={entry.name} fill={entry.color} stroke="transparent" />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value: any) => [formatBytes(Number(value)), 'Size']}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[180px] flex items-center justify-center text-xs text-gray-400">
              No records measured yet
            </div>
          )}

          <div className="space-y-2 pt-2 border-t border-oc-navy/10 dark:border-white/10">
            {computed.composition.map(item => {
              const pct = computed.compositionTotal > 0 ? (item.value / computed.compositionTotal) * 100 : 0;
              return (
                <div key={item.name} className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-2 text-oc-navy dark:text-gray-200 truncate">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                    <span className="truncate">{item.name}</span>
                  </span>
                  <span className="font-bold tabular-nums text-oc-navy dark:text-white shrink-0">
                    {formatBytes(item.value)}{' '}
                    <span className="text-gray-400 font-normal">({pct.toFixed(0)}%)</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Supabase Storage Bucket Card */}
      <div className="bg-white dark:bg-oc-navy rounded-2xl border border-oc-gold/15 shadow-sm p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
              <FolderOpen size={18} />
            </div>
            <div>
              <h4 className="text-base font-serif font-bold text-oc-navy dark:text-oc-gold-light">
                Supabase Storage Bucket: community-media
              </h4>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Uploaded videos and media files stored outside database rows.
              </p>
            </div>
          </div>
          {report?.bucket?.available && report.bucket.truncated && (
            <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
              Showing first 500 files
            </span>
          )}
        </div>

        {report?.bucket?.available ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-4 rounded-xl bg-oc-cream/50 dark:bg-oc-navy-light/50 border border-oc-navy/10 dark:border-white/10 flex items-center gap-3">
                <Film size={18} className="text-purple-500 shrink-0" />
                <div>
                  <div className="text-sm font-black tabular-nums text-oc-navy dark:text-white">
                    {formatBytes(report.bucket.videoBytes)}
                  </div>
                  <div className="text-[11px] text-gray-500 dark:text-gray-400 tabular-nums">
                    {report.bucket.videoCount} videos
                  </div>
                </div>
              </div>
              <div className="p-4 rounded-xl bg-oc-cream/50 dark:bg-oc-navy-light/50 border border-oc-navy/10 dark:border-white/10 flex items-center gap-3">
                <FileImage size={18} className="text-emerald-500 shrink-0" />
                <div>
                  <div className="text-sm font-black tabular-nums text-oc-navy dark:text-white">
                    {formatBytes(report.bucket.imageBytes)}
                  </div>
                  <div className="text-[11px] text-gray-500 dark:text-gray-400 tabular-nums">
                    {report.bucket.imageCount} images
                  </div>
                </div>
              </div>
              <div className="p-4 rounded-xl bg-oc-cream/50 dark:bg-oc-navy-light/50 border border-oc-navy/10 dark:border-white/10 flex items-center gap-3">
                <FileText size={18} className="text-blue-500 shrink-0" />
                <div>
                  <div className="text-sm font-black tabular-nums text-oc-navy dark:text-white">
                    {formatBytes(report.bucket.otherBytes)}
                  </div>
                  <div className="text-[11px] text-gray-500 dark:text-gray-400 tabular-nums">
                    {report.bucket.otherCount} other files
                  </div>
                </div>
              </div>
            </div>

            {report.bucket.largestFiles.length > 0 && (
              <div className="border-t border-oc-navy/10 dark:border-white/10 pt-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">
                  Largest Bucket Files
                </div>
                <div className="divide-y divide-oc-navy/5 dark:divide-white/5">
                  {report.bucket.largestFiles.map(file => (
                    <div key={file.path} className="py-2 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-oc-navy dark:text-white truncate">{file.name}</div>
                        <div className="text-[10px] text-gray-400 truncate">{file.path}</div>
                      </div>
                      <div className="font-bold tabular-nums text-oc-gold shrink-0">
                        {formatBytes(file.sizeBytes)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2.5">
            <AlertCircle size={16} className="shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                {report?.bucket?.error || 'Could not inspect the community-media bucket.'}
              </p>
              <p className="mt-1 opacity-85">
                If you haven&apos;t created it yet, add a public bucket named <strong>community-media</strong> in Supabase Storage to track uploaded videos and photos outside database rows.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Full Table-by-Table Report */}
      <div className="bg-white dark:bg-oc-navy rounded-2xl border border-oc-gold/15 shadow-sm overflow-hidden">
        <div className="p-5 border-b border-oc-navy/10 dark:border-white/10 flex items-center justify-between">
          <h4 className="text-base font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            Table-by-Table Database Report
          </h4>
          <span className="text-[11px] text-gray-400 tabular-nums">
            {computed.tableRows.length} tables monitored
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-oc-cream/60 dark:bg-oc-navy-light/50 text-gray-500 dark:text-gray-400 uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4 font-bold">Table</th>
                <th className="py-3 px-3 font-bold text-right">Rows</th>
                <th className="py-3 px-3 font-bold text-right">Size</th>
                <th className="py-3 px-3 font-bold text-right">Avg / Row</th>
                <th className="py-3 px-3 font-bold w-36">Share</th>
                <th className="py-3 px-4 font-bold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-oc-navy/5 dark:divide-white/5">
              {computed.tableRows.map(row => {
                const sharePct = computed.sumTableBytes > 0
                  ? (row.effectiveBytes / computed.sumTableBytes) * 100
                  : 0;
                return (
                  <tr key={row.table} className="hover:bg-oc-cream/30 dark:hover:bg-white/5 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-bold text-oc-navy dark:text-white">{row.table}</div>
                      <div className="text-[10px] text-gray-400">{row.label}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-semibold tabular-nums text-oc-navy dark:text-gray-200">
                      {row.rowCount.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right font-black tabular-nums text-oc-gold">
                      {formatBytes(row.effectiveBytes)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-gray-500 dark:text-gray-400">
                      {row.rowCount > 0 ? formatBytes(row.avgBytes) : '—'}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full bg-oc-navy/10 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-oc-gold"
                            style={{ width: `${Math.min(100, sharePct)}%` }}
                          />
                        </div>
                        <span className="text-[10px] tabular-nums text-gray-500 w-9 text-right">
                          {sharePct.toFixed(0)}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {!row.exists ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                          Missing
                        </span>
                      ) : row.rowCount > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                          <CheckCircle2 size={10} /> Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-500/10 text-gray-500 text-[10px] font-bold">
                          Empty
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Largest Individual Records */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-oc-navy rounded-2xl border border-oc-gold/15 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-oc-navy/10 dark:border-white/10">
            <h4 className="text-base font-serif font-bold text-oc-navy dark:text-oc-gold-light">
              Largest Member Profiles
            </h4>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
              Includes photos, banners, verification docs, portfolios, and services.
            </p>
          </div>
          <div className="divide-y divide-oc-navy/5 dark:divide-white/5">
            {computed.topProfiles.length > 0 ? (
              computed.topProfiles.map(p => (
                <div key={p.email} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-oc-navy dark:text-white truncate">{p.name}</div>
                    <div className="text-[10px] text-gray-400 truncate">
                      {p.role}
                      {p.portfolioCount > 0 ? ` · ${p.portfolioCount} portfolio` : ''}
                      {p.hasLargeDoc ? ' · includes doc/resume' : ''}
                    </div>
                  </div>
                  <div className="font-black tabular-nums text-oc-gold shrink-0">
                    {formatBytes(p.bytes)}
                  </div>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-xs text-gray-400">No profiles loaded</div>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-oc-navy rounded-2xl border border-oc-gold/15 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-oc-navy/10 dark:border-white/10">
            <h4 className="text-base font-serif font-bold text-oc-navy dark:text-oc-gold-light">
              Largest Community Posts
            </h4>
            <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
              Inline media attachments stored inside post records.
            </p>
          </div>
          <div className="divide-y divide-oc-navy/5 dark:divide-white/5">
            {computed.topPosts.length > 0 ? (
              computed.topPosts.map(p => (
                <div key={p.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold text-oc-navy dark:text-white truncate">{p.authorName}</div>
                    <div className="text-[10px] text-gray-400 truncate">{p.preview}</div>
                  </div>
                  <div className="font-black tabular-nums text-oc-gold shrink-0">
                    {formatBytes(p.bytes)}
                  </div>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-xs text-gray-400">No community posts yet</div>
            )}
          </div>
        </div>
      </div>

      {/* Transparency Note */}
      <div className="flex items-start gap-2.5 text-[11px] text-gray-500 dark:text-gray-400 px-1">
        <Info size={14} className="text-oc-gold shrink-0 mt-0.5" />
        <p>
          {report?.usingExactRpc
            ? 'Showing exact PostgreSQL on-disk table sizes (including indexes and TOAST storage) alongside live Supabase Storage bucket file sizes.'
            : 'Showing exact live Supabase row counts, exact community-media bucket file sizes, and measured JSON payload sizes for loaded records. Add the optional read-only get_database_storage_report() SQL function in Supabase to display exact PostgreSQL disk sizes (including indexes).'}
        </p>
      </div>
    </div>
  );
};
