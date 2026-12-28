import React, { useState, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Plus,
  Images,
  Video,
  Link2,
  X,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  ArrowRight,
  Trash2,
  Pencil,
  ExternalLink,
  MessageSquare,
  Send,
  Film,
  LayoutGrid,
  UploadCloud,
  Loader2,
  AlertCircle,
  CheckCircle,
  Play,
  Maximize2
} from 'lucide-react';
import type { CommunityMediaItem, PortfolioItem, User } from '../types';
import {
  getPortfolioMedia,
  getEmbedVideoUrl,
  isDirectVideoUrl,
  formatFileSize,
  MAX_INLINE_VIDEO_BYTES,
  MAX_STORAGE_VIDEO_BYTES,
  MAX_PORTFOLIO_IMAGES
} from '../lib/communityMedia';
import { uploadCommunityVideoToSupabase, uploadImageDataUrlToSupabase } from '../lib/supabase';

const INQUIRY_TOPICS = [
  'Request Quote',
  'Similar Project',
  'Timeline & Availability',
  'Ask a Question'
] as const;

function normalizeSafeUrl(raw?: string): { value: string; error?: string } {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { value: '' };
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    return { value: '', error: 'Please enter a valid web link (e.g. myproject.com or https://myproject.com).' };
  }
  const hasProtocol = /^https?:\/\//i.test(trimmed);
  const candidate = hasProtocol ? trimmed : `https://${trimmed.replace(/^\/+/, '')}`;
  try {
    const parsed = new URL(candidate);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { value: '', error: 'Link must start with http:// or https://.' };
    }
    if (!parsed.hostname || (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost') || /\s/.test(trimmed)) {
      return { value: '', error: 'Please enter a valid link like myproject.com or https://myproject.com.' };
    }
    return { value: candidate };
  } catch {
    return { value: '', error: 'Please enter a valid link like myproject.com or https://myproject.com.' };
  }
}

function getSafeHref(raw?: string): string | null {
  const { value, error } = normalizeSafeUrl(raw);
  return !error && value ? value : null;
}

function getMediaSummaryLabel(media: CommunityMediaItem[]): string {
  const photos = media.filter(m => m.type === 'image').length;
  const videos = media.filter(m => m.type === 'video').length;
  return [
    photos > 0 ? `${photos} photo${photos > 1 ? 's' : ''}` : '',
    videos > 0 ? `${videos} video${videos > 1 ? 's' : ''}` : ''
  ].filter(Boolean).join(' · ');
}

function getCoverMedia(item: PortfolioItem): CommunityMediaItem | null {
  const media = getPortfolioMedia(item);
  if (media.length === 0) return null;
  // Prefer first image for crisp cover if available, otherwise first video
  return media.find(m => m.type === 'image') || media[0];
}

function PortfolioMediaStage({
  media,
  title,
  autoControls = true
}: {
  media: CommunityMediaItem;
  title: string;
  autoControls?: boolean;
}) {
  if (media.type === 'video') {
    const embedUrl = getEmbedVideoUrl(media.url);
    if (embedUrl) {
      return (
        <div className="w-full aspect-video max-h-[65vh] bg-black rounded-2xl overflow-hidden shadow-2xl">
          <iframe
            src={embedUrl}
            title={media.name || title}
            className="w-full h-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      );
    }
    return (
      <video
        src={media.url}
        controls={autoControls}
        playsInline
        preload="metadata"
        className="max-h-[65vh] max-w-full rounded-2xl bg-black shadow-2xl"
      />
    );
  }

  return (
    <img
      src={media.url}
      alt={media.name || title}
      className="max-h-[65vh] max-w-full object-contain rounded-2xl shadow-2xl select-none"
    />
  );
}

function PortfolioLightboxModal({
  item,
  initialIndex = 0,
  onClose,
  canInquire,
  onInquire
}: {
  item: PortfolioItem;
  initialIndex?: number;
  onClose: () => void;
  canInquire: boolean;
  onInquire?: (item: PortfolioItem) => void;
}) {
  const media = useMemo(() => getPortfolioMedia(item), [item]);
  const [index, setIndex] = useState(Math.min(initialIndex, Math.max(0, media.length - 1)));

  useEffect(() => {
    setIndex(Math.min(initialIndex, Math.max(0, media.length - 1)));
  }, [initialIndex, media.length, item.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (media.length > 1) {
        if (e.key === 'ArrowRight') setIndex(prev => (prev + 1) % media.length);
        if (e.key === 'ArrowLeft') setIndex(prev => (prev - 1 + media.length) % media.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [media.length, onClose]);

  const currentMedia = media[index];
  const safeLink = getSafeHref(item.link);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[90] bg-black/90 backdrop-blur-md flex flex-col justify-between p-4 md:p-6 overflow-y-auto"
      onClick={onClose}
    >
      {/* Top Bar */}
      <div
        className="w-full max-w-5xl mx-auto flex items-center justify-between gap-4 pb-3"
        onClick={e => e.stopPropagation()}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-base md:text-lg font-serif font-bold text-white truncate">
              {item.title}
            </h3>
            {item.category && (
              <span className="px-2 py-0.5 rounded-md bg-oc-gold/20 text-oc-gold text-[10px] font-bold uppercase tracking-wider shrink-0">
                {item.category}
              </span>
            )}
          </div>
          {media.length > 0 && (
            <p className="text-[11px] text-gray-400">
              {index + 1} of {media.length} · {getMediaSummaryLabel(media)}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors shrink-0 cursor-pointer"
          aria-label="Close lightbox"
        >
          <X size={20} />
        </button>
      </div>

      {/* Center Stage */}
      <div
        className="flex-1 flex items-center justify-center relative w-full max-w-5xl mx-auto my-2 min-h-[240px]"
        onClick={e => e.stopPropagation()}
      >
        {media.length > 1 && (
          <button
            type="button"
            onClick={() => setIndex(prev => (prev - 1 + media.length) % media.length)}
            className="absolute left-0 md:-left-2 z-10 p-2.5 rounded-full bg-black/60 hover:bg-oc-gold text-white hover:text-oc-navy transition-colors border border-white/10 cursor-pointer"
            aria-label="Previous media"
          >
            <ChevronLeft size={20} />
          </button>
        )}

        <div className="flex items-center justify-center w-full px-10 md:px-14">
          {currentMedia ? (
            <PortfolioMediaStage media={currentMedia} title={item.title} />
          ) : (
            <div className="w-full max-w-md aspect-video rounded-2xl bg-white/5 border border-white/10 flex flex-col items-center justify-center text-gray-400">
              <LayoutGrid size={40} className="mb-2 opacity-40" />
              <span className="text-xs">No media attached to this project</span>
            </div>
          )}
        </div>

        {media.length > 1 && (
          <button
            type="button"
            onClick={() => setIndex(prev => (prev + 1) % media.length)}
            className="absolute right-0 md:-right-2 z-10 p-2.5 rounded-full bg-black/60 hover:bg-oc-gold text-white hover:text-oc-navy transition-colors border border-white/10 cursor-pointer"
            aria-label="Next media"
          >
            <ChevronRight size={20} />
          </button>
        )}
      </div>

      {/* Bottom Thumbnail Strip + Details + Actions */}
      <div
        className="w-full max-w-5xl mx-auto pt-3 space-y-3"
        onClick={e => e.stopPropagation()}
      >
        {media.length > 1 && (
          <div className="flex items-center justify-center gap-2 overflow-x-auto pb-1">
            {media.map((m, idx) => (
              <button
                key={m.id || idx}
                type="button"
                onClick={() => setIndex(idx)}
                className={`relative w-16 h-12 rounded-lg overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                  idx === index ? 'border-oc-gold scale-105' : 'border-white/15 opacity-60 hover:opacity-100'
                }`}
              >
                {m.type === 'image' ? (
                  <img src={m.url} alt="" className="w-full h-full object-cover" />
                ) : isDirectVideoUrl(m.url) ? (
                  <video src={m.url} className="w-full h-full object-cover" muted playsInline preload="metadata" />
                ) : (
                  <div className="w-full h-full bg-oc-navy flex items-center justify-center text-oc-gold">
                    <Film size={16} />
                  </div>
                )}
                {m.type === 'video' && (
                  <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                    <Play size={14} className="text-white fill-white" />
                  </div>
                )}
              </button>
            ))}
          </div>
        )}

        <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs md:text-sm text-gray-200 leading-relaxed whitespace-pre-wrap">
              {item.description || 'No project description provided.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {safeLink && (
              <a
                href={safeLink}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <ExternalLink size={14} />
                <span>Visit Link</span>
              </a>
            )}
            {canInquire && onInquire && (
              <button
                type="button"
                onClick={() => onInquire(item)}
                className="px-4 py-2 rounded-xl bg-oc-gold hover:bg-oc-gold-light text-oc-navy text-xs font-bold inline-flex items-center gap-1.5 shadow-lg transition-colors cursor-pointer"
              >
                <MessageSquare size={14} />
                <span>Inquire About This Work</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function PortfolioInquiryModal({
  item,
  recipientName,
  onClose,
  onSendInquiry,
  onOpenChat
}: {
  item: PortfolioItem;
  recipientName: string;
  onClose: () => void;
  onSendInquiry: (item: PortfolioItem, message: string) => void;
  onOpenChat?: () => void;
}) {
  const [topic, setTopic] = useState<string>('Request Quote');
  const [budgetOrTimeline, setBudgetOrTimeline] = useState('');
  const [note, setNote] = useState(
    `Hi ${recipientName}, I saw your portfolio project "${item.title}" and would love to ask about your work and availability for a similar project.`
  );
  const [sent, setSent] = useState(false);

  const cover = getCoverMedia(item);

  const handleTopicSelect = (nextTopic: string) => {
    setTopic(nextTopic);
    if (nextTopic === 'Request Quote') {
      setNote(`Hi ${recipientName}, I saw your portfolio project "${item.title}". Could you share a quote or estimate for similar work?`);
    } else if (nextTopic === 'Similar Project') {
      setNote(`Hi ${recipientName}, I really liked your work on "${item.title}" and want to discuss hiring you for a similar project.`);
    } else if (nextTopic === 'Timeline & Availability') {
      setNote(`Hi ${recipientName}, regarding "${item.title}", what is your current availability and typical turnaround time?`);
    } else {
      setNote(`Hi ${recipientName}, I have a question about your portfolio project "${item.title}": `);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    const lines = [
      `Portfolio Inquiry — ${topic}`,
      `Project: ${item.title}${item.category ? ` (${item.category})` : ''}`,
      budgetOrTimeline.trim() ? `Budget / Timeline: ${budgetOrTimeline.trim()}` : '',
      '',
      note.trim()
    ].filter(Boolean);
    onSendInquiry(item, lines.join('\n'));
    setSent(true);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[95] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.94, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.94, opacity: 0 }}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-md bg-white dark:bg-oc-navy border border-oc-gold/25 rounded-3xl p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-oc-gold">
              Work Inquiry
            </p>
            <h3 className="text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
              Ask about this work
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-gray-400 hover:text-oc-navy dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Project preview strip */}
        <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-oc-cream dark:bg-white/5 border border-oc-gold/10">
          <div className="w-16 h-12 rounded-xl overflow-hidden bg-oc-navy shrink-0 flex items-center justify-center">
            {cover?.type === 'image' ? (
              <img src={cover.url} alt="" className="w-full h-full object-cover" />
            ) : cover?.type === 'video' ? (
              <Film size={18} className="text-oc-gold" />
            ) : (
              <LayoutGrid size={18} className="text-oc-gold/40" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-oc-navy dark:text-white truncate">{item.title}</div>
            <div className="text-[11px] text-gray-500 dark:text-gray-400 truncate">To: {recipientName}</div>
          </div>
        </div>

        {sent ? (
          <div className="py-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center mx-auto">
              <CheckCircle size={26} />
            </div>
            <h4 className="font-serif font-bold text-base text-oc-navy dark:text-white">
              Inquiry Sent!
            </h4>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Your inquiry about <span className="font-semibold text-oc-navy dark:text-white">"{item.title}"</span> has been delivered to {recipientName}'s inbox.
            </p>
            <div className="flex items-center justify-center gap-2 pt-2">
              {onOpenChat && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenChat();
                  }}
                  className="px-4 py-2.5 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare size={14} />
                  <span>Open Conversation</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-gray-200 dark:border-white/15 text-xs font-bold text-gray-600 dark:text-gray-300 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-oc-gold block mb-1.5">
                Inquiry Topic
              </label>
              <div className="flex flex-wrap gap-1.5">
                {INQUIRY_TOPICS.map(t => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => handleTopicSelect(t)}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                      topic === t
                        ? 'bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy border-transparent'
                        : 'bg-oc-cream/60 dark:bg-white/5 text-gray-600 dark:text-gray-300 border-oc-gold/15 hover:border-oc-gold'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-oc-gold block mb-1">
                Budget or Timeline <span className="text-gray-400 normal-case font-normal">(optional)</span>
              </label>
              <input
                type="text"
                value={budgetOrTimeline}
                onChange={e => setBudgetOrTimeline(e.target.value)}
                placeholder="e.g. $500–$1,000 · Need it within 2 weeks"
                className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/15 rounded-xl px-3.5 py-2.5 text-xs outline-none focus:border-oc-gold text-oc-navy dark:text-white"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-oc-gold block mb-1">
                Your Message
              </label>
              <textarea
                required
                value={note}
                onChange={e => setNote(e.target.value)}
                rows={4}
                className="w-full bg-oc-cream dark:bg-white/5 border border-oc-gold/15 rounded-xl px-3.5 py-2.5 text-xs outline-none focus:border-oc-gold resize-none text-oc-navy dark:text-white"
                placeholder="Ask about pricing, process, materials, or similar work..."
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-gray-500 hover:text-oc-navy dark:hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!note.trim()}
                className="px-5 py-2.5 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy text-xs font-bold inline-flex items-center gap-1.5 shadow-lg disabled:opacity-50 cursor-pointer"
              >
                <Send size={13} />
                <span>Send Inquiry</span>
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </motion.div>
  );
}

/* =========================================================================
   1. PORTFOLIO MANAGER (Owner's My Card — Multi-Photo, Video Upload, Edit)
   ========================================================================= */

interface PortfolioManagerProps {
  currentUser: User;
  onUpdatePortfolio: (items: PortfolioItem[]) => Promise<{ success: boolean; error?: string }>;
  compressImageFile: (file: File, maxSize: number, onResult: (dataUrl: string) => void) => void;
}

export function PortfolioManager({
  currentUser,
  onUpdatePortfolio,
  compressImageFile
}: PortfolioManagerProps) {
  const items = currentUser.portfolio || [];
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [link, setLink] = useState('');
  const [media, setMedia] = useState<CommunityMediaItem[]>([]);
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [showVideoLinkInput, setShowVideoLinkInput] = useState(false);
  const [isProcessingMedia, setIsProcessingMedia] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [statusNotice, setStatusNotice] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [lightboxItem, setLightboxItem] = useState<PortfolioItem | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setCategory('');
    setDescription('');
    setLink('');
    setMedia([]);
    setVideoUrlInput('');
    setShowVideoLinkInput(false);
    setFormError('');
    setStatusNotice('');
  };

  const openAddForm = () => {
    resetForm();
    setIsFormOpen(true);
  };

  const openEditForm = (item: PortfolioItem) => {
    setEditingId(item.id);
    setTitle(item.title || '');
    setCategory(item.category || '');
    setDescription(item.description || '');
    setLink(item.link || '');
    setMedia(getPortfolioMedia(item));
    setVideoUrlInput('');
    setShowVideoLinkInput(false);
    setFormError('');
    setStatusNotice('');
    setIsFormOpen(true);
  };

  const handleImageFiles = async (files: File[]) => {
    const imageFiles = files.filter(f => f.type.startsWith('image/'));
    if (imageFiles.length === 0) return;

    const currentImageCount = media.filter(m => m.type === 'image').length;
    const slotsLeft = MAX_PORTFOLIO_IMAGES - currentImageCount;
    if (slotsLeft <= 0) {
      setFormError(`You can attach up to ${MAX_PORTFOLIO_IMAGES} photos per portfolio project.`);
      return;
    }

    const batch = imageFiles.slice(0, slotsLeft);
    setFormError('');
    setIsProcessingMedia(true);

    try {
      const results = await Promise.all(
        batch.map(async (file): Promise<CommunityMediaItem> => {
          const dataUrl = await new Promise<string>(resolve => {
            compressImageFile(file, 900, resolve);
          });
          const storedUrl = await uploadImageDataUrlToSupabase(dataUrl, 'portfolio-photos', currentUser.email);
          return {
            id: `pimg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            type: 'image',
            url: storedUrl,
            name: file.name,
            mimeType: file.type || 'image/jpeg'
          };
        })
      );
      setMedia(prev => [...prev, ...results]);
      if (imageFiles.length > slotsLeft) {
        setStatusNotice(`Added ${batch.length} photos (limit is ${MAX_PORTFOLIO_IMAGES} photos per project).`);
      }
    } finally {
      setIsProcessingMedia(false);
    }
  };

  const readFileAsDataUrl = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read video file.'));
      reader.readAsDataURL(file);
    });

  const handleVideoFiles = async (files: File[]) => {
    const videoFiles = files.filter(f => f.type.startsWith('video/'));
    if (videoFiles.length === 0) return;

    setFormError('');
    setStatusNotice('');
    setIsProcessingMedia(true);

    try {
      for (const file of videoFiles) {
        if (file.size > MAX_STORAGE_VIDEO_BYTES) {
          setFormError(`"${file.name}" (${formatFileSize(file.size)}) exceeds the ${formatFileSize(MAX_STORAGE_VIDEO_BYTES)} limit.`);
          continue;
        }

        const uploadRes = await uploadCommunityVideoToSupabase(file, currentUser.email);
        if (uploadRes.url) {
          setMedia(prev => [
            ...prev,
            {
              id: `pvid_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
              type: 'video',
              url: uploadRes.url,
              name: `${file.name} (${formatFileSize(file.size)})`,
              mimeType: file.type
            }
          ]);
          continue;
        }

        // Fallback to inline base64 for smaller clips if Storage bucket isn't configured
        if (file.size <= MAX_INLINE_VIDEO_BYTES) {
          const dataUrl = await readFileAsDataUrl(file);
          setMedia(prev => [
            ...prev,
            {
              id: `pvid_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
              type: 'video',
              url: dataUrl,
              name: `${file.name} (${formatFileSize(file.size)})`,
              mimeType: file.type
            }
          ]);
          setStatusNotice(`Attached "${file.name}" directly. For videos over ${formatFileSize(MAX_INLINE_VIDEO_BYTES)}, create a public Supabase Storage bucket named "community-media".`);
        } else {
          setFormError(
            `"${file.name}" is ${formatFileSize(file.size)}. Without the public "community-media" Storage bucket in Supabase, only clips up to ${formatFileSize(MAX_INLINE_VIDEO_BYTES)} or YouTube/Vimeo links can be attached.`
          );
        }
      }
    } catch (err: any) {
      setFormError(err?.message || 'Failed to attach video.');
    } finally {
      setIsProcessingMedia(false);
    }
  };

  const handleAddVideoLink = () => {
    const check = normalizeSafeUrl(videoUrlInput);
    if (!videoUrlInput.trim()) return;
    if (check.error) {
      setFormError(check.error);
      return;
    }
    const url = check.value;
    if (!getEmbedVideoUrl(url) && !isDirectVideoUrl(url)) {
      setFormError('Please paste a YouTube, Vimeo, or direct video (.mp4 / .webm / .mov) link.');
      return;
    }
    setFormError('');
    setMedia(prev => [
      ...prev,
      {
        id: `pvurl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        type: 'video',
        url,
        name: getEmbedVideoUrl(url) ? 'Video Link' : 'Direct Video'
      }
    ]);
    setVideoUrlInput('');
    setShowVideoLinkInput(false);
  };

  const moveMedia = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= media.length) return;
    setMedia(prev => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const removeMedia = (id: string) => {
    setMedia(prev => prev.filter(m => m.id !== id));
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from<File>(e.dataTransfer.files);
    const imgs = files.filter(f => f.type.startsWith('image/'));
    const vids = files.filter(f => f.type.startsWith('video/'));
    if (imgs.length) handleImageFiles(imgs);
    if (vids.length) handleVideoFiles(vids);
  };

  const handleSave = async () => {
    if (!title.trim()) {
      setFormError('Please enter a project title.');
      return;
    }
    const linkCheck = normalizeSafeUrl(link);
    if (linkCheck.error) {
      setFormError(linkCheck.error);
      return;
    }

    setFormError('');
    setIsSaving(true);
    try {
      const coverImg = media.find(m => m.type === 'image')?.url || '';
      const nextItem: PortfolioItem = {
        id: editingId || Date.now().toString(),
        title: title.trim(),
        category: category.trim(),
        description: description.trim(),
        link: linkCheck.value,
        image: coverImg,
        media,
        createdAt: editingId
          ? items.find(i => i.id === editingId)?.createdAt || Date.now()
          : Date.now()
      };

      const updated = editingId
        ? items.map(i => (i.id === editingId ? nextItem : i))
        : [nextItem, ...items];

      const res = await onUpdatePortfolio(updated);
      if (!res.success) {
        setFormError(res.error || 'Could not save portfolio project. Please try again.');
        return;
      }
      resetForm();
      setIsFormOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const updated = items.filter(i => i.id !== id);
    await onUpdatePortfolio(updated);
    setConfirmDeleteId(null);
  };

  return (
    <div className="pt-6 border-t border-oc-gold/5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <label className="text-[10px] text-oc-gold uppercase font-bold tracking-wider flex items-center gap-1.5">
            <LayoutGrid size={12} />
            Showcase Your Work (Portfolio)
          </label>
          <p className="text-[11px] text-gray-500 mt-0.5">
            Add projects with multiple photos, videos, or YouTube/Vimeo links. Clients can inquire directly.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddForm}
          className="bg-oc-gold text-oc-navy px-3.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wide inline-flex items-center gap-1.5 hover:opacity-90 transition-all cursor-pointer"
        >
          <Plus size={12} />
          Add Project
        </button>
      </div>

      {/* Add / Edit Project Form */}
      <AnimatePresence>
        {isFormOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`p-4 md:p-5 rounded-2xl border transition-all space-y-3.5 ${
              isDragging
                ? 'bg-oc-gold/10 border-oc-gold border-dashed'
                : 'bg-oc-cream/50 dark:bg-white/5 border-oc-gold/20'
            }`}
          >
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-oc-navy dark:text-oc-gold-light uppercase tracking-wider">
                {editingId ? 'Edit Portfolio Project' : 'New Portfolio Project'}
              </h4>
              <button
                type="button"
                onClick={() => {
                  setIsFormOpen(false);
                  resetForm();
                }}
                className="text-gray-400 hover:text-oc-navy dark:hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {formError && (
              <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-[11px] flex items-start gap-2">
                <AlertCircle size={14} className="shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            {statusNotice && (
              <div className="p-2.5 rounded-xl bg-oc-gold/10 border border-oc-gold/25 text-oc-navy dark:text-oc-gold-light text-[11px]">
                {statusNotice}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                className="w-full bg-white dark:bg-oc-navy border border-oc-gold/15 rounded-xl px-3.5 py-2.5 text-xs outline-none focus:border-oc-gold text-oc-navy dark:text-white"
                placeholder="Project Title *"
                value={title}
                onChange={e => setTitle(e.target.value)}
              />
              <input
                className="w-full bg-white dark:bg-oc-navy border border-oc-gold/15 rounded-xl px-3.5 py-2.5 text-xs outline-none focus:border-oc-gold text-oc-navy dark:text-white"
                placeholder="Category (e.g. Branding, Construction, Web)"
                value={category}
                onChange={e => setCategory(e.target.value)}
              />
            </div>

            <textarea
              className="w-full bg-white dark:bg-oc-navy border border-oc-gold/15 rounded-xl px-3.5 py-2.5 text-xs outline-none focus:border-oc-gold h-20 resize-none text-oc-navy dark:text-white"
              placeholder="Describe the work done, tools used, results achieved..."
              value={description}
              onChange={e => setDescription(e.target.value)}
            />

            <input
              type="text"
              inputMode="url"
              autoCapitalize="none"
              spellCheck={false}
              className="w-full bg-white dark:bg-oc-navy border border-oc-gold/15 rounded-xl px-3.5 py-2.5 text-xs outline-none focus:border-oc-gold text-oc-navy dark:text-white"
              placeholder="External project link (optional, with or without https://)"
              value={link}
              onChange={e => setLink(e.target.value)}
            />

            {/* Media Toolbar */}
            <div className="rounded-xl border border-dashed border-oc-gold/30 bg-white/70 dark:bg-black/20 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  disabled={isProcessingMedia}
                  className="px-3 py-2 rounded-xl bg-oc-cream dark:bg-white/10 hover:bg-oc-gold/15 text-oc-navy dark:text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Images size={14} className="text-oc-gold" />
                  <span>Add Photos ({media.filter(m => m.type === 'image').length}/{MAX_PORTFOLIO_IMAGES})</span>
                </button>

                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  disabled={isProcessingMedia}
                  className="px-3 py-2 rounded-xl bg-oc-cream dark:bg-white/10 hover:bg-oc-gold/15 text-oc-navy dark:text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <Video size={14} className="text-oc-gold" />
                  <span>Upload Video</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowVideoLinkInput(prev => !prev)}
                  className="px-3 py-2 rounded-xl bg-oc-cream dark:bg-white/10 hover:bg-oc-gold/15 text-oc-navy dark:text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Link2 size={14} className="text-oc-gold" />
                  <span>Video Link</span>
                </button>

                {isProcessingMedia && (
                  <span className="text-[11px] text-oc-gold inline-flex items-center gap-1.5 ml-auto">
                    <Loader2 size={13} className="animate-spin" />
                    Processing media...
                  </span>
                )}
              </div>

              <p className="text-[10px] text-gray-500 flex items-center gap-1.5">
                <UploadCloud size={12} />
                <span>Select multiple photos at once or drag & drop photos/videos here. Clips up to 4 MB attach directly.</span>
              </p>

              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = Array.from<File>(e.target.files || []);
                  e.target.value = '';
                  if (files.length) handleImageFiles(files);
                }}
              />
              <input
                ref={videoInputRef}
                type="file"
                accept="video/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = Array.from<File>(e.target.files || []);
                  e.target.value = '';
                  if (files.length) handleVideoFiles(files);
                }}
              />

              {showVideoLinkInput && (
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    inputMode="url"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={videoUrlInput}
                    onChange={e => setVideoUrlInput(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddVideoLink();
                      }
                    }}
                    placeholder="Paste YouTube, Vimeo, or direct .mp4 link..."
                    className="flex-1 bg-white dark:bg-oc-navy border border-oc-gold/20 rounded-xl px-3 py-2 text-xs outline-none focus:border-oc-gold text-oc-navy dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddVideoLink}
                    className="px-3.5 py-2 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy text-xs font-bold cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              )}

              {/* Staged Media Grid */}
              {media.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 pt-2">
                  {media.map((m, idx) => (
                    <div
                      key={m.id}
                      className="group relative aspect-video rounded-xl overflow-hidden bg-oc-navy border border-oc-gold/15"
                    >
                      {m.type === 'image' ? (
                        <img src={m.url} alt={m.name || ''} className="w-full h-full object-cover" />
                      ) : isDirectVideoUrl(m.url) ? (
                        <video src={m.url} className="w-full h-full object-cover" muted playsInline preload="metadata" />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-oc-gold p-1 text-center">
                          <Film size={18} />
                          <span className="text-[9px] font-bold mt-1 truncate max-w-full">Video Link</span>
                        </div>
                      )}

                      {idx === 0 && (
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-oc-gold text-oc-navy text-[8px] font-black uppercase">
                          Cover
                        </span>
                      )}
                      {m.type === 'video' && (
                        <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-white text-[8px] font-bold flex items-center gap-0.5">
                          <Film size={9} /> Video
                        </span>
                      )}

                      <div className="absolute top-1 right-1 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() => removeMedia(m.id)}
                          className="p-1 rounded-full bg-red-500 text-white shadow cursor-pointer"
                          title="Remove"
                        >
                          <X size={10} />
                        </button>
                      </div>

                      {media.length > 1 && (
                        <div className="absolute bottom-1 right-1 flex items-center gap-0.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveMedia(idx, -1)}
                            className="p-1 rounded bg-black/70 text-white disabled:opacity-30 cursor-pointer"
                            title="Move left"
                          >
                            <ArrowLeft size={10} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === media.length - 1}
                            onClick={() => moveMedia(idx, 1)}
                            className="p-1 rounded bg-black/70 text-white disabled:opacity-30 cursor-pointer"
                            title="Move right"
                          >
                            <ArrowRight size={10} />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setIsFormOpen(false);
                  resetForm();
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold text-gray-500 hover:text-oc-navy dark:hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSaving || isProcessingMedia || !title.trim()}
                onClick={handleSave}
                className="px-5 py-2 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy text-xs font-bold inline-flex items-center gap-1.5 shadow-md disabled:opacity-50 cursor-pointer"
              >
                {isSaving && <Loader2 size={13} className="animate-spin" />}
                <span>{editingId ? 'Save Changes' : 'Save Project'}</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Owner Portfolio Cards */}
      {items.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {items.map(p => {
            const mediaList = getPortfolioMedia(p);
            const cover = getCoverMedia(p);
            const summary = getMediaSummaryLabel(mediaList);
            const safeLink = getSafeHref(p.link);

            return (
              <div
                key={p.id}
                className="rounded-2xl overflow-hidden bg-white dark:bg-oc-navy border border-oc-gold/15 hover:border-oc-gold/40 transition-all flex flex-col shadow-sm"
              >
                <div
                  onClick={() => setLightboxItem(p)}
                  className="relative aspect-video bg-oc-navy cursor-pointer group overflow-hidden"
                >
                  {cover?.type === 'image' ? (
                    <img src={cover.url} className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" alt={p.title} />
                  ) : cover?.type === 'video' && isDirectVideoUrl(cover.url) ? (
                    <video src={cover.url} className="w-full h-full object-cover" muted playsInline preload="metadata" />
                  ) : cover?.type === 'video' ? (
                    <div className="w-full h-full flex flex-col items-center justify-center text-oc-gold">
                      <Film size={28} />
                      <span className="text-[10px] font-bold uppercase mt-1">Video Project</span>
                    </div>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-oc-gold/25">
                      <LayoutGrid size={28} />
                    </div>
                  )}

                  {cover?.type === 'video' && (
                    <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                      <div className="w-10 h-10 rounded-full bg-oc-gold text-oc-navy flex items-center justify-center shadow-lg">
                        <Play size={16} className="fill-current ml-0.5" />
                      </div>
                    </div>
                  )}

                  {summary && (
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-lg bg-black/70 text-white text-[10px] font-semibold backdrop-blur-sm">
                      {summary}
                    </span>
                  )}

                  <span className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                    <Maximize2 size={12} />
                  </span>
                </div>

                <div className="p-3.5 flex-1 flex flex-col gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h5 className="font-bold text-xs text-oc-navy dark:text-white truncate">{p.title}</h5>
                      {p.category && (
                        <span className="text-[9px] font-bold uppercase tracking-wider text-oc-gold shrink-0">
                          {p.category}
                        </span>
                      )}
                    </div>
                    {p.description && (
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 line-clamp-2 mt-1">
                        {p.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-auto pt-2 border-t border-oc-gold/10 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setLightboxItem(p)}
                        className="text-[10px] font-bold text-oc-gold hover:underline cursor-pointer"
                      >
                        View ({mediaList.length})
                      </button>
                      {safeLink && (
                        <a
                          href={safeLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[10px] font-semibold text-gray-400 hover:text-oc-gold inline-flex items-center gap-0.5"
                        >
                          <ExternalLink size={10} /> Link
                        </a>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {confirmDeleteId === p.id ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleDelete(p.id)}
                            className="px-2 py-1 rounded-lg bg-red-500 text-white text-[9px] font-bold uppercase cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded-lg bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-gray-300 text-[9px] font-bold uppercase cursor-pointer"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditForm(p)}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-oc-gold hover:bg-oc-gold/10 transition-colors cursor-pointer"
                            title="Edit project"
                          >
                            <Pencil size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(p.id)}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                            title="Delete project"
                          >
                            <Trash2 size={12} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        !isFormOpen && (
          <div className="py-8 px-4 rounded-2xl border border-dashed border-oc-gold/20 bg-oc-cream/30 dark:bg-white/5 text-center space-y-2">
            <Images className="mx-auto text-oc-gold/40" size={28} />
            <p className="text-xs font-semibold text-gray-500 dark:text-gray-400">
              No portfolio projects yet. Showcase your best work with multiple photos and videos.
            </p>
          </div>
        )
      )}

      <AnimatePresence>
        {lightboxItem && (
          <PortfolioLightboxModal
            item={lightboxItem}
            onClose={() => setLightboxItem(null)}
            canInquire={false}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

/* =========================================================================
   2. PORTFOLIO GALLERY (Profile Viewer — Gallery, Lightbox, Ask Inquiries)
   ========================================================================= */

interface PortfolioGalleryProps {
  profile: User;
  currentUser: User | null;
  onSendInquiry: (item: PortfolioItem, message: string) => void;
  onOpenChat: () => void;
}

export function PortfolioGallery({
  profile,
  currentUser,
  onSendInquiry,
  onOpenChat
}: PortfolioGalleryProps) {
  const items = profile.portfolio || [];
  const [filter, setFilter] = useState<'all' | 'photos' | 'videos'>('all');
  const [lightboxItem, setLightboxItem] = useState<PortfolioItem | null>(null);
  const [inquiryItem, setInquiryItem] = useState<PortfolioItem | null>(null);

  const isOwnProfile = Boolean(
    currentUser?.email &&
      profile.email &&
      currentUser.email.trim().toLowerCase() === profile.email.trim().toLowerCase()
  );
  const recipientName = profile.bizName || profile.name || profile.email.split('@')[0];

  const hasVideos = items.some(i => getPortfolioMedia(i).some(m => m.type === 'video'));
  const hasPhotos = items.some(i => getPortfolioMedia(i).some(m => m.type === 'image'));

  const filteredItems = useMemo(() => {
    if (filter === 'all') return items;
    return items.filter(i => {
      const m = getPortfolioMedia(i);
      if (filter === 'videos') return m.some(x => x.type === 'video');
      return m.some(x => x.type === 'image');
    });
  }, [items, filter]);

  return (
    <div className="mt-8 pt-8 border-t border-oc-gold/10 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <LayoutGrid size={16} className="text-oc-gold" />
          <h4 className="text-xs uppercase font-bold tracking-widest text-oc-gold">
            Portfolio / Gallery {items.length > 0 ? `(${items.length})` : ''}
          </h4>
        </div>

        {hasVideos && hasPhotos && (
          <div className="flex items-center gap-1 bg-oc-cream dark:bg-white/5 p-1 rounded-xl border border-oc-gold/10">
            {(['all', 'photos', 'videos'] as const).map(f => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase transition-all cursor-pointer ${
                  filter === f
                    ? 'bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy'
                    : 'text-gray-500 hover:text-oc-navy dark:hover:text-white'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        )}
      </div>

      {filteredItems.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {filteredItems.map(p => {
            const mediaList = getPortfolioMedia(p);
            const cover = getCoverMedia(p);
            const summary = getMediaSummaryLabel(mediaList);
            const safeLink = getSafeHref(p.link);

            return (
              <div
                key={p.id}
                className="group rounded-2xl overflow-hidden bg-white dark:bg-white/[0.03] border border-oc-gold/15 hover:border-oc-gold/45 transition-all flex flex-col shadow-sm"
              >
                <div
                  onClick={() => setLightboxItem(p)}
                  className="relative aspect-video bg-oc-navy cursor-pointer overflow-hidden"
                >
                  {cover?.type === 'image' ? (
                    <img
                      src={cover.url}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      alt={p.title}
                    />
                  ) : cover?.type === 'video' && isDirectVideoUrl(cover.url) ? (
                    <video
                      src={cover.url}
                      className="w-full h-full object-cover"
                      muted
                      playsInline
                      preload="metadata"
                    />
                  ) : cover?.type === 'video' ? (
                    <div className="w-full h-full flex flex-col items-center justify-center text-oc-gold">
                      <Film size={28} />
                      <span className="text-[10px] font-bold uppercase mt-1">Video Showcase</span>
                    </div>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-oc-gold/25">
                      <LayoutGrid size={26} />
                      <span className="text-[10px] font-bold uppercase mt-1">Project</span>
                    </div>
                  )}

                  {cover?.type === 'video' && (
                    <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                      <div className="w-10 h-10 rounded-full bg-oc-gold text-oc-navy flex items-center justify-center shadow-lg">
                        <Play size={16} className="fill-current ml-0.5" />
                      </div>
                    </div>
                  )}

                  {summary && (
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-lg bg-black/70 text-white text-[10px] font-semibold backdrop-blur-sm">
                      {summary}
                    </span>
                  )}

                  <span className="absolute bottom-2 right-2 px-2 py-1 rounded-lg bg-black/65 text-white text-[10px] font-bold opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1">
                    <Maximize2 size={10} /> Open
                  </span>
                </div>

                <div className="p-3.5 flex-1 flex flex-col gap-2">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h5 className="text-xs font-bold text-oc-navy dark:text-white line-clamp-1">
                        {p.title}
                      </h5>
                      {p.category && (
                        <span className="text-[9px] font-bold uppercase tracking-wider text-oc-gold shrink-0">
                          {p.category}
                        </span>
                      )}
                    </div>
                    {p.description && (
                      <p className="text-[11px] text-gray-500 dark:text-gray-400 line-clamp-2 mt-1 leading-relaxed">
                        {p.description}
                      </p>
                    )}
                  </div>

                  <div className="mt-auto pt-2.5 border-t border-oc-gold/10 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setLightboxItem(p)}
                        className="text-[11px] font-bold text-oc-navy dark:text-oc-gold hover:underline cursor-pointer"
                      >
                        View Work
                      </button>
                      {safeLink && (
                        <a
                          href={safeLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[10px] font-semibold text-gray-400 hover:text-oc-gold inline-flex items-center gap-0.5"
                        >
                          <ExternalLink size={10} /> Link
                        </a>
                      )}
                    </div>

                    {!isOwnProfile && currentUser && (
                      <button
                        type="button"
                        onClick={() => setInquiryItem(p)}
                        className="px-3 py-1.5 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy text-[10px] font-bold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity cursor-pointer"
                      >
                        <MessageSquare size={11} />
                        <span>Inquire</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="py-8 bg-oc-cream/20 dark:bg-white/5 rounded-2xl border border-dashed border-oc-gold/15 text-center">
          <p className="text-xs text-gray-500 italic">
            {items.length > 0 ? 'No projects match this filter.' : 'No portfolio items shared yet.'}
          </p>
        </div>
      )}

      <AnimatePresence>
        {lightboxItem && (
          <PortfolioLightboxModal
            item={lightboxItem}
            onClose={() => setLightboxItem(null)}
            canInquire={!isOwnProfile && Boolean(currentUser)}
            onInquire={(item) => {
              setLightboxItem(null);
              setInquiryItem(item);
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {inquiryItem && (
          <PortfolioInquiryModal
            item={inquiryItem}
            recipientName={recipientName}
            onClose={() => setInquiryItem(null)}
            onSendInquiry={onSendInquiry}
            onOpenChat={onOpenChat}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
