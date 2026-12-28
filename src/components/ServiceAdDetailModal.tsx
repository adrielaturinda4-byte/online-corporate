import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  Mail,
  MapPin,
  Maximize2,
  Megaphone,
  MessageSquare,
  Phone,
  Play,
  Share2,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { Announcement, User } from '../types';
import { getEmbedVideoUrl, getInitials } from '../lib/communityMedia';
import { VerifiedBadge } from './VerifiedBadge';

interface ServiceAdDetailModalProps {
  ad: Announcement | null;
  posterUser?: User;
  otherAdsFromPoster: Announcement[];
  currentUser: User | null;
  isMainAdmin: boolean;
  onClose: () => void;
  onSelectAd: (ad: Announcement) => void;
  onInquire: (ad: Announcement) => void;
  onBookCall: (user: User) => void;
  onOpenProfile: (email: string) => void;
  onOpenLightbox: (ad: Announcement, index: number) => void;
  onDelete: (id: number) => Promise<void> | void;
}

const calcAvgRating = (ratings: number[] = []): string => {
  if (!ratings || ratings.length === 0) return 'New';
  const avg = ratings.reduce((a, b) => a + b, 0) / ratings.length;
  return avg.toFixed(1);
};

const normalizeExternalUrl = (raw?: string): string | null => {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed.replace(/^\/+/, '')}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.href;
  } catch {
    return null;
  }
};

export const ServiceAdDetailModal: React.FC<ServiceAdDetailModalProps> = ({
  ad,
  posterUser,
  otherAdsFromPoster,
  currentUser,
  isMainAdmin,
  onClose,
  onSelectAd,
  onInquire,
  onBookCall,
  onOpenProfile,
  onOpenLightbox,
  onDelete,
}) => {
  const [mediaIdx, setMediaIdx] = useState(0);
  const [copiedContact, setCopiedContact] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setMediaIdx(0);
    setCopiedContact(false);
    setCopiedShare(false);
    setConfirmDelete(false);
    setAvatarFailed(false);
  }, [ad?.id]);

  useEffect(() => {
    if (!ad) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [ad, onClose]);

  const media = useMemo(
    () => (ad && Array.isArray(ad.media) ? ad.media.filter(m => m && m.url) : []),
    [ad]
  );

  const safeIdx = media.length > 0 ? Math.min(mediaIdx, media.length - 1) : 0;
  const activeMedia = media[safeIdx];
  const activeEmbed = activeMedia?.type === 'video' ? getEmbedVideoUrl(activeMedia.url) : null;

  const isOwner = Boolean(
    ad &&
      currentUser &&
      currentUser.email.trim().toLowerCase() === (ad.posterEmail || '').trim().toLowerCase()
  );
  const canDelete = Boolean(isOwner || isMainAdmin);
  const canContactPoster = Boolean(
    ad && currentUser && !isOwner
  );

  const contactRaw = (ad?.contact || '').trim();
  const isEmailContact = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactRaw);
  const isPhoneContact = /^\+?[0-9()\s-]{7,}$/.test(contactRaw);
  const websiteHref = normalizeExternalUrl(ad?.website || posterUser?.website);

  const posterName = posterUser?.bizName || posterUser?.name || ad?.posterName || 'Member';
  const posterAvatar = posterUser?.photo || posterUser?.logo;

  const detailFacts = useMemo(() => {
    if (!ad) return [];
    const items: { label: string; value: string }[] = [];
    if (ad.price) items.push({ label: 'Price / Rate', value: ad.price });
    if (ad.deliveryMode) items.push({ label: 'Delivery Mode', value: ad.deliveryMode });
    if (ad.location || posterUser?.location) {
      items.push({ label: 'Location', value: ad.location || posterUser?.location || '' });
    }
    if (ad.turnaround) items.push({ label: 'Turnaround', value: ad.turnaround });
    if (ad.availability) items.push({ label: 'Availability', value: ad.availability });
    return items.filter(i => i.value.trim().length > 0);
  }, [ad, posterUser?.location]);

  const copyText = async (text: string, kind: 'contact' | 'share') => {
    try {
      await navigator.clipboard.writeText(text);
      if (kind === 'contact') {
        setCopiedContact(true);
        setTimeout(() => setCopiedContact(false), 2000);
      } else {
        setCopiedShare(true);
        setTimeout(() => setCopiedShare(false), 2000);
      }
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  const handleShareSummary = () => {
    if (!ad) return;
    const parts = [
      ad.title,
      ad.price ? `Rate: ${ad.price}` : '',
      ad.occupation ? `Category: ${ad.occupation}` : '',
      ad.location ? `Location: ${ad.location}` : '',
      `By: ${posterName}`,
      `Contact: ${ad.contact}`,
      '',
      ad.desc,
    ].filter(Boolean);
    copyText(parts.join('\n'), 'share');
  };

  return (
    <AnimatePresence>
      {ad && (
        <div className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onClose}
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="service-ad-detail-title"
            className="relative w-full max-w-5xl max-h-[92vh] bg-white dark:bg-oc-navy rounded-3xl shadow-2xl border border-oc-gold/20 flex flex-col overflow-hidden"
          >
            {/* Top Modal Bar */}
            <div className="flex items-center justify-between gap-4 px-5 sm:px-7 py-4 border-b border-oc-gold/15 bg-oc-cream/60 dark:bg-oc-navy-mid/60 shrink-0">
              <div className="min-w-0 flex items-center gap-2.5 text-xs text-gray-500 dark:text-gray-400">
                <Megaphone size={16} className="text-oc-gold shrink-0" />
                <span className="font-semibold text-oc-navy dark:text-oc-gold-light truncate">
                  {ad.type === 'service' ? 'Service Ad Details' : 'Announcement Details'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="shrink-0 tabular-nums">{ad.time}</span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleShareSummary}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-oc-navy border border-oc-gold/20 hover:border-oc-gold text-xs font-semibold text-oc-navy dark:text-gray-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copiedShare ? <Check size={13} className="text-emerald-500" /> : <Share2 size={13} />}
                  <span>{copiedShare ? 'Copied' : 'Share'}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 rounded-full text-gray-500 hover:text-oc-navy dark:hover:text-white hover:bg-oc-gold/10 transition-colors cursor-pointer"
                  aria-label="Close service ad details"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-7">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
                {/* Main Column: Media + Description + Highlights */}
                <div className="lg:col-span-7 space-y-6 min-w-0">
                  {/* Media Stage */}
                  {activeMedia ? (
                    <div className="space-y-3">
                      <div className="relative w-full aspect-[16/10] bg-oc-navy rounded-2xl overflow-hidden border border-oc-gold/15 group">
                        {activeMedia.type === 'image' ? (
                          <img
                            src={activeMedia.url}
                            alt={activeMedia.name || ad.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain bg-black/90 cursor-zoom-in"
                            onClick={() => onOpenLightbox(ad, safeIdx)}
                          />
                        ) : activeEmbed ? (
                          <iframe
                            src={activeEmbed}
                            title={activeMedia.name || ad.title}
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                            className="w-full h-full bg-black"
                          />
                        ) : (
                          <video
                            src={activeMedia.url}
                            controls
                            playsInline
                            className="w-full h-full object-contain bg-black"
                          />
                        )}

                        {media.length > 1 && (
                          <>
                            <button
                              type="button"
                              onClick={() => setMediaIdx((safeIdx - 1 + media.length) % media.length)}
                              className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white transition-colors cursor-pointer"
                              aria-label="Previous media"
                            >
                              <ChevronLeft size={18} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setMediaIdx((safeIdx + 1) % media.length)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/60 hover:bg-black/80 text-white transition-colors cursor-pointer"
                              aria-label="Next media"
                            >
                              <ChevronRight size={18} />
                            </button>
                          </>
                        )}

                        <div className="absolute top-3 right-3 flex items-center gap-2">
                          <span className="px-2.5 py-1 rounded-lg bg-black/65 text-white text-[11px] font-semibold tabular-nums">
                            {safeIdx + 1} / {media.length}
                          </span>
                          <button
                            type="button"
                            onClick={() => onOpenLightbox(ad, safeIdx)}
                            className="p-1.5 rounded-lg bg-black/65 hover:bg-black/85 text-white transition-colors cursor-pointer"
                            title="Open fullscreen"
                            aria-label="Open fullscreen"
                          >
                            <Maximize2 size={14} />
                          </button>
                        </div>
                      </div>

                      {media.length > 1 && (
                        <div className="flex gap-2 overflow-x-auto pb-1">
                          {media.map((item, i) => {
                            const selected = i === safeIdx;
                            return (
                              <button
                                key={item.id || i}
                                type="button"
                                onClick={() => setMediaIdx(i)}
                                className={`relative w-20 h-14 rounded-xl overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                                  selected
                                    ? 'border-oc-gold ring-2 ring-oc-gold/25'
                                    : 'border-transparent opacity-70 hover:opacity-100'
                                }`}
                                aria-label={`View media ${i + 1}`}
                              >
                                {item.type === 'image' ? (
                                  <img
                                    src={item.url}
                                    alt={item.name || `${ad.title} ${i + 1}`}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <div className="w-full h-full bg-oc-navy flex items-center justify-center text-oc-gold">
                                    <Play size={16} fill="currentColor" />
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="w-full rounded-2xl bg-gradient-to-br from-oc-navy via-oc-navy-mid to-oc-navy p-8 border border-oc-gold/20 text-white">
                      <p className="text-xs font-semibold text-oc-gold-light mb-2">
                        {ad.occupation || 'Service Offer'}
                      </p>
                      <h3 className="text-2xl font-serif font-bold text-balance">{ad.title}</h3>
                    </div>
                  )}

                  {/* Headline & Metadata */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500 dark:text-gray-400">
                      {ad.occupation && (
                        <span className="font-semibold text-oc-gold">{ad.occupation}</span>
                      )}
                      {ad.occupation && (ad.location || ad.deliveryMode) && (
                        <span aria-hidden="true">·</span>
                      )}
                      {(ad.location || posterUser?.location) && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={12} className="text-oc-gold/80" />
                          {ad.location || posterUser?.location}
                        </span>
                      )}
                      {ad.deliveryMode && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{ad.deliveryMode}</span>
                        </>
                      )}
                    </div>

                    <h2
                      id="service-ad-detail-title"
                      className="text-2xl sm:text-3xl font-serif font-bold text-oc-navy dark:text-white leading-tight text-balance"
                    >
                      {ad.title}
                    </h2>

                    {ad.price && (
                      <div className="text-lg font-bold text-oc-gold tabular-nums">
                        {ad.price}
                      </div>
                    )}
                  </div>

                  {/* Full Description */}
                  <div className="pt-4 border-t border-oc-gold/10 space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      Service Description
                    </h3>
                    <p className="text-sm text-gray-700 dark:text-gray-200 leading-relaxed whitespace-pre-line">
                      {ad.desc}
                    </p>
                  </div>

                  {/* Deliverables / What's Included */}
                  {ad.highlights && ad.highlights.length > 0 && (
                    <div className="pt-4 border-t border-oc-gold/10 space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                        What&apos;s Included
                      </h3>
                      <ul className="grid sm:grid-cols-2 gap-2.5">
                        {ad.highlights.map((item, idx) => (
                          <li
                            key={`${item}-${idx}`}
                            className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-200"
                          >
                            <CheckCircle2 size={15} className="text-oc-gold shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* More Ads from this Provider */}
                  {otherAdsFromPoster.length > 0 && (
                    <div className="pt-5 border-t border-oc-gold/10 space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                        More from {posterName}
                      </h3>
                      <div className="grid sm:grid-cols-2 gap-3">
                        {otherAdsFromPoster.slice(0, 4).map(other => {
                          const thumb = (other.media || []).find(m => m && m.type === 'image');
                          return (
                            <button
                              key={other.id}
                              type="button"
                              onClick={() => onSelectAd(other)}
                              className="flex items-center gap-3 p-3 rounded-xl bg-oc-cream/60 dark:bg-white/5 border border-oc-gold/10 hover:border-oc-gold/40 text-left transition-colors cursor-pointer"
                            >
                              {thumb ? (
                                <img
                                  src={thumb.url}
                                  alt={other.title}
                                  referrerPolicy="no-referrer"
                                  className="w-12 h-12 rounded-lg object-cover shrink-0"
                                />
                              ) : (
                                <div className="w-12 h-12 rounded-lg bg-oc-navy text-oc-gold flex items-center justify-center shrink-0">
                                  <Megaphone size={16} />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-bold text-oc-navy dark:text-white truncate">
                                  {other.title}
                                </div>
                                <div className="text-[11px] text-gray-500 dark:text-gray-400 truncate mt-0.5">
                                  {other.price || other.occupation || other.time}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Sidebar Column: Facts + Actions + Poster */}
                <div className="lg:col-span-5 space-y-5">
                  {/* At a Glance Details */}
                  {detailFacts.length > 0 && (
                    <div className="p-5 rounded-2xl bg-oc-cream/70 dark:bg-oc-navy-mid/70 border border-oc-gold/15 space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                        Service Summary
                      </h3>
                      <dl className="divide-y divide-oc-gold/10 text-sm">
                        {detailFacts.map(fact => (
                          <div key={fact.label} className="flex items-center justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
                            <dt className="text-xs text-gray-500 dark:text-gray-400 shrink-0">{fact.label}</dt>
                            <dd className="text-xs font-bold text-oc-navy dark:text-white text-right tabular-nums">
                              {fact.value}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}

                  {/* Contact & Action Card */}
                  <div className="p-5 rounded-2xl bg-white dark:bg-oc-navy-mid/60 border border-oc-gold/20 space-y-3.5 shadow-sm">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      Get in Touch
                    </h3>

                    <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-oc-cream/70 dark:bg-oc-navy border border-oc-gold/10">
                      <div className="min-w-0 flex items-center gap-2">
                        {isEmailContact ? (
                          <Mail size={14} className="text-oc-gold shrink-0" />
                        ) : isPhoneContact ? (
                          <Phone size={14} className="text-oc-gold shrink-0" />
                        ) : (
                          <Clock size={14} className="text-oc-gold shrink-0" />
                        )}
                        <span className="text-xs font-semibold text-oc-navy dark:text-white truncate">
                          {contactRaw}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(contactRaw, 'contact')}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-oc-gold hover:underline shrink-0 cursor-pointer"
                      >
                        {copiedContact ? <Check size={12} /> : <Copy size={12} />}
                        <span>{copiedContact ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>

                    <div className="space-y-2">
                      {canContactPoster && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onInquire(ad);
                          }}
                          className="w-full py-2.5 px-4 rounded-xl bg-oc-gold text-oc-navy font-bold text-xs flex items-center justify-center gap-2 hover:bg-oc-gold-light transition-colors cursor-pointer"
                        >
                          <MessageSquare size={15} />
                          <span>Send Inquiry Message</span>
                        </button>
                      )}

                      {canContactPoster && posterUser && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onBookCall(posterUser);
                          }}
                          className="w-full py-2.5 px-4 rounded-xl bg-oc-navy dark:bg-white/10 text-oc-gold dark:text-white font-bold text-xs flex items-center justify-center gap-2 hover:opacity-90 transition-opacity cursor-pointer"
                        >
                          <CalendarDays size={15} />
                          <span>Book a Call</span>
                        </button>
                      )}

                      {(isEmailContact || isPhoneContact || websiteHref) && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {isEmailContact && (
                            <a
                              href={`mailto:${contactRaw}?subject=${encodeURIComponent(`Inquiry: ${ad.title}`)}`}
                              className="flex-1 min-w-[120px] py-2 px-3 rounded-xl border border-oc-gold/25 hover:border-oc-gold text-xs font-semibold text-oc-navy dark:text-gray-200 flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <Mail size={13} className="text-oc-gold" />
                              <span>Email</span>
                            </a>
                          )}
                          {isPhoneContact && (
                            <a
                              href={`tel:${contactRaw.replace(/\s+/g, '')}`}
                              className="flex-1 min-w-[120px] py-2 px-3 rounded-xl border border-oc-gold/25 hover:border-oc-gold text-xs font-semibold text-oc-navy dark:text-gray-200 flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <Phone size={13} className="text-oc-gold" />
                              <span>Call</span>
                            </a>
                          )}
                          {websiteHref && (
                            <a
                              href={websiteHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex-1 min-w-[120px] py-2 px-3 rounded-xl border border-oc-gold/25 hover:border-oc-gold text-xs font-semibold text-oc-navy dark:text-gray-200 flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <Globe size={13} className="text-oc-gold" />
                              <span>Website</span>
                              <ExternalLink size={11} />
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Provider / Poster Card */}
                  <div className="p-5 rounded-2xl bg-oc-cream/50 dark:bg-oc-navy-mid/40 border border-oc-gold/15 space-y-3">
                    <div className="flex items-start gap-3">
                      {posterAvatar && !avatarFailed ? (
                        <img
                          src={posterAvatar}
                          alt={posterName}
                          referrerPolicy="no-referrer"
                          onError={() => setAvatarFailed(true)}
                          className="w-12 h-12 rounded-xl object-cover border border-oc-gold/20 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-oc-navy text-oc-gold border border-oc-gold/20 flex items-center justify-center font-serif font-bold text-sm shrink-0">
                          {getInitials(posterName)}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-sm text-oc-navy dark:text-white truncate">
                            {posterName}
                          </span>
                          {posterUser?.isVerified && <VerifiedBadge variant="icon" size="xs" />}
                        </div>
                        <div className="text-[11px] text-gray-500 dark:text-gray-400 truncate mt-0.5">
                          {posterUser?.speciality || posterUser?.occupation || ad.posterRole}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-gray-500 dark:text-gray-400 mt-1 tabular-nums">
                          <span className="inline-flex items-center gap-0.5 text-oc-gold font-semibold">
                            <Star size={11} fill="currentColor" />
                            {calcAvgRating(posterUser?.ratings)}
                          </span>
                          {posterUser?.location && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{posterUser.location}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {posterUser?.description && (
                      <p className="text-xs text-gray-600 dark:text-gray-300 line-clamp-2 leading-relaxed">
                        {posterUser.description}
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenProfile(ad.posterEmail);
                      }}
                      className="w-full py-2 px-3 rounded-xl bg-white dark:bg-oc-navy border border-oc-gold/20 hover:border-oc-gold text-xs font-bold text-oc-navy dark:text-oc-gold-light transition-colors cursor-pointer"
                    >
                      View Full Profile
                    </button>
                  </div>

                  {/* Delete Control (Owner / Admin only) with inline confirm */}
                  {canDelete && (
                    <div className="pt-1">
                      {!confirmDelete ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(true)}
                          className="w-full py-2 px-3 rounded-xl text-xs font-semibold text-red-500 hover:bg-red-500/10 border border-transparent hover:border-red-500/20 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Trash2 size={13} />
                          <span>Remove Service Ad</span>
                        </button>
                      ) : (
                        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-red-600 dark:text-red-400">
                            Delete this ad?
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDelete(false)}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white dark:bg-oc-navy text-gray-600 dark:text-gray-300 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await onDelete(ad.id);
                                onClose();
                              }}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-red-500 text-white hover:bg-red-600 cursor-pointer"
                            >
                              Confirm
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
