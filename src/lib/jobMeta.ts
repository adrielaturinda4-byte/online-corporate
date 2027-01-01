import type { Job } from '../types';

export const JOB_CATEGORIES = [
  'Digital & content',
  'Engineering & tech',
  'Finance & admin',
  'Operations',
  'Sales & marketing',
  'Leadership & management',
  'Customer service',
  'Other',
] as const;

export const JOB_SENIORITY_LEVELS = [
  'Internship / Trainee',
  'Entry level',
  'Mid level',
  'Senior level',
  'Executive / Lead',
] as const;

export const JOB_WORKPLACE_MODES = ['On-site', 'Hybrid', 'Remote'] as const;

export const JOB_ROLE_COUNTS = ['1 role', '2–5 roles', '6–10 roles', '10+ roles'] as const;

export const JOB_TIMELINES = [
  'Urgent (This week)',
  'Within 2 weeks',
  'Within 1 month',
  'Flexible',
] as const;

export const JOB_TYPE_LABELS: Record<Job['type'], string> = {
  fulltime: 'Full-time',
  parttime: 'Part-time',
  contract: 'Contract',
  remote: 'Remote',
};

export interface StructuredJobDraft {
  summary: string;
  duties: string;
  requirements: string;
  notes: string;
  categories: string[];
  seniority: string;
  workplace: string;
  rolesCount: string;
  timeline: string;
  deadline: string;
  website: string;
  posterFullName: string;
  companyName: string;
}

export interface ParsedJobDetails {
  isStructured: boolean;
  summary: string;
  duties: string[];
  requirements: string[];
  notes: string;
  categories: string[];
  seniority: string;
  workplace: string;
  rolesCount: string;
  timeline: string;
  deadline: string;
  website: string;
  daysLeft: number | null;
  isExpired: boolean;
  ageDays: number | null;
}

function splitBullets(raw: string): string[] {
  return raw
    .split(/\n+/)
    .map(line => line.replace(/^[\s•\-*]+/, '').trim())
    .filter(Boolean);
}

export function formatStructuredJobDesc(draft: StructuredJobDraft): string {
  const parts: string[] = [];

  if (draft.summary.trim()) {
    parts.push(`Summary of position:\n${draft.summary.trim()}`);
  }

  const dutiesList = splitBullets(draft.duties);
  if (dutiesList.length > 0) {
    parts.push(`Duties & Responsibilities:\n${dutiesList.map(item => `• ${item}`).join('\n')}`);
  }

  const reqList = splitBullets(draft.requirements);
  if (reqList.length > 0) {
    parts.push(`Requirements & Qualifications:\n${reqList.map(item => `• ${item}`).join('\n')}`);
  }

  if (draft.notes.trim()) {
    parts.push(`Additional Details:\n${draft.notes.trim()}`);
  }

  const metaLines: string[] = [];
  if (draft.categories.length > 0) metaLines.push(`Category: ${draft.categories.join(', ')}`);
  if (draft.seniority) metaLines.push(`Seniority: ${draft.seniority}`);
  if (draft.workplace) metaLines.push(`Workplace: ${draft.workplace}`);
  if (draft.rolesCount) metaLines.push(`Roles: ${draft.rolesCount}`);
  if (draft.timeline) metaLines.push(`Timeline: ${draft.timeline}`);
  if (draft.deadline) metaLines.push(`Deadline: ${draft.deadline}`);
  if (draft.website.trim()) metaLines.push(`Website: ${draft.website.trim()}`);

  if (metaLines.length > 0) {
    parts.push(`Hiring Details:\n${metaLines.join('\n')}`);
  }

  return parts.join('\n\n');
}

function computeAgeDays(timeStr?: string): number | null {
  if (!timeStr) return null;
  const parsed = Date.parse(timeStr);
  if (Number.isNaN(parsed)) return null;
  const diff = Date.now() - parsed;
  return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
}

function computeDaysLeft(deadlineStr?: string): { daysLeft: number | null; isExpired: boolean } {
  if (!deadlineStr) return { daysLeft: null, isExpired: false };
  const target = new Date(`${deadlineStr}T23:59:59`);
  if (Number.isNaN(target.getTime())) return { daysLeft: null, isExpired: false };
  const diffMs = target.getTime() - Date.now();
  const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  if (days < 0) return { daysLeft: 0, isExpired: true };
  return { daysLeft: days, isExpired: false };
}

export function parseJobDetails(job: Job): ParsedJobDetails {
  const raw = (job.desc || '').trim();
  const ageDays = computeAgeDays(job.time);

  const sectionRegex = /^(Summary of position|Duties & Responsibilities|Requirements & Qualifications|Additional Details|Hiring Details):\s*$/gim;
  const matches: { heading: string; start: number; bodyStart: number }[] = [];
  let match: RegExpExecArray | null;

  while ((match = sectionRegex.exec(raw)) !== null) {
    matches.push({
      heading: match[1].toLowerCase(),
      start: match.index,
      bodyStart: match.index + match[0].length,
    });
  }

  const defaultWorkplace = job.type === 'remote' ? 'Remote' : '';

  if (matches.length === 0) {
    return {
      isStructured: false,
      summary: raw,
      duties: [],
      requirements: [],
      notes: '',
      categories: [],
      seniority: '',
      workplace: defaultWorkplace,
      rolesCount: '',
      timeline: '',
      deadline: '',
      website: '',
      daysLeft: null,
      isExpired: false,
      ageDays,
    };
  }

  let summary = '';
  let duties: string[] = [];
  let requirements: string[] = [];
  let notes = '';
  let categories: string[] = [];
  let seniority = '';
  let workplace = defaultWorkplace;
  let rolesCount = '';
  let timeline = '';
  let deadline = '';
  let website = '';

  const leading = raw.slice(0, matches[0].start).trim();
  if (leading) summary = leading;

  matches.forEach((sec, idx) => {
    const end = idx + 1 < matches.length ? matches[idx + 1].start : raw.length;
    const body = raw.slice(sec.bodyStart, end).trim();

    if (sec.heading === 'summary of position') {
      summary = [summary, body].filter(Boolean).join('\n\n');
    } else if (sec.heading === 'duties & responsibilities') {
      duties = splitBullets(body);
    } else if (sec.heading === 'requirements & qualifications') {
      requirements = splitBullets(body);
    } else if (sec.heading === 'additional details') {
      notes = body;
    } else if (sec.heading === 'hiring details') {
      body.split('\n').forEach(line => {
        const colonIdx = line.indexOf(':');
        if (colonIdx === -1) return;
        const key = line.slice(0, colonIdx).trim().toLowerCase();
        const val = line.slice(colonIdx + 1).trim();
        if (!val) return;
        if (key === 'category') {
          categories = val.split(',').map(s => s.trim()).filter(Boolean);
        } else if (key === 'seniority') {
          seniority = val;
        } else if (key === 'workplace') {
          workplace = val;
        } else if (key === 'roles') {
          rolesCount = val;
        } else if (key === 'timeline') {
          timeline = val;
        } else if (key === 'deadline') {
          deadline = val;
        } else if (key === 'website') {
          website = val;
        }
      });
    }
  });

  const { daysLeft, isExpired } = computeDaysLeft(deadline);

  return {
    isStructured: true,
    summary: summary || raw,
    duties,
    requirements,
    notes,
    categories,
    seniority,
    workplace: workplace || defaultWorkplace,
    rolesCount,
    timeline,
    deadline,
    website,
    daysLeft,
    isExpired,
    ageDays,
  };
}
