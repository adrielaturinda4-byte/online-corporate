import React, { useState, useMemo, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Images,
  Video,
  Link2,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Check,
  ThumbsUp,
  MessageSquare,
  Share2,
  Trash2,
  Loader2,
  AlertCircle,
  UserCircle,
  Play,
  ArrowLeft,
  ArrowRight,
  Search,
  Globe,
  Film,
  Maximize2,
  Building,
  UploadCloud
} from 'lucide-react';
import type { CommunityMediaItem, CommunityPost, User } from '../types';
import {
  getPostMedia,
  getEmbedVideoUrl,
  isDirectVideoUrl,
  formatRelativeTime,
  formatFileSize,
  getInitials,
  MAX_INLINE_VIDEO_BYTES,
  MAX_STORAGE_VIDEO_BYTES,
  MAX_POST_IMAGES
} from '../lib/communityMedia';
import { uploadCommunityVideoToSupabase } from '../lib/supabase';
import { VerifiedBadge } from './VerifiedBadge';

interface AuthorOption {
  key: string;
  email: string;
  name: string;
  photo: string;
  roleLabel: string;
  subtitle: string;
  isVerified?: boolean;
  isBusiness?: boolean;
}

interface CommunityFeedProps {
  currentUser: User | null;
  users: Record<string, User>;
  usersList: User[];
  isMainAdmin: boolean;
  communityPosts: CommunityPost[];
  onAddPost: (
    content: string,
    options?: {
      media?: CommunityMediaItem[];
      author?: { email: string; name: string; photo?: string };
    }
  ) => Promise<{ success: boolean; error?: string }>;
  onLikePost: (postId: string) => void;
  onDeletePost: (postId: string) => void;
  onOpenProfile: (email: string) => void;
  onReplyToPost: (post: CommunityPost) => void;
  compressImageFile: (file: File, maxSize: number, onResult: (dataUrl: string) => void) => void;
}

function Avatar({
  src,
  name,
  className = 'w-10 h-10 rounded-full'
}: {
  src?: string;
  name: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div
        className={`${className} bg-oc-navy/10 dark:bg-oc-gold/15 text-oc-navy dark:text-oc-gold font-bold text-xs flex items-center justify-center shrink-0 select-none`}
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
      className={`${className} object-cover shrink-0`}
    />
  );
}

function VideoPlayer({
  url,
  className = 'w-full max-h-[520px] rounded-xl bg-black',
  autoPlay = false,
  controls = true
}: {
  url: string;
  className?: string;
  autoPlay?: boolean;
  controls?: boolean;
}) {
  const embedUrl = getEmbedVideoUrl(url);
  if (embedUrl) {
    return (
      <div className={`relative w-full aspect-video overflow-hidden rounded-xl bg-black ${className}`}>
        <iframe
          src={autoPlay ? `${embedUrl}?autoplay=1` : embedUrl}
          title="Embedded video"
          className="absolute inset-0 w-full h-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  }
  return (
    <video
      src={url}
      controls={controls}
      autoPlay={autoPlay}
      playsInline
      preload="metadata"
      className={className}
    />
  );
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

export function CommunityFeed({
  currentUser,
  users,
  usersList,
  isMainAdmin,
  communityPosts,
  onAddPost,
  onLikePost,
  onDeletePost,
  onOpenProfile,
  onReplyToPost,
  compressImageFile
}: CommunityFeedProps) {
  // Composer state
  const [content, setContent] = useState('');
  const [stagedMedia, setStagedMedia] = useState<CommunityMediaItem[]>([]);
  const [isProcessingMedia, setIsProcessingMedia] = useState(false);
  const [processingLabel, setProcessingLabel] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [composerError, setComposerError] = useState('');
  const [composerSuccess, setComposerSuccess] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  // Video URL drawer
  const [showVideoUrlInput, setShowVideoUrlInput] = useState(false);
  const [videoUrlDraft, setVideoUrlDraft] = useState('');

  // Author selector state
  const [selectedAuthorKey, setSelectedAuthorKey] = useState<string>('');
  const [isAuthorMenuOpen, setIsAuthorMenuOpen] = useState(false);
  const [authorSearch, setAuthorSearch] = useState('');
  const authorMenuRef = useRef<HTMLDivElement>(null);

  // Feed filter state
  const [mediaFilter, setMediaFilter] = useState<'all' | 'photos' | 'videos'>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [expandedPosts, setExpandedPosts] = useState<Record<string, boolean>>({});
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [copiedPostId, setCopiedPostId] = useState<string | null>(null);

  // Lightbox state
  const [lightbox, setLightbox] = useState<{
    post: CommunityPost;
    media: CommunityMediaItem[];
    index: number;
  } | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  // Build selectable "Post as" accounts
  const authorOptions = useMemo<AuthorOption[]>(() => {
    if (!currentUser) return [];
    const options: AuthorOption[] = [];
    const myEmail = currentUser.email.trim().toLowerCase();

    const hasBizIdentity = Boolean(currentUser.bizName && currentUser.bizName.trim());
    const hasPersonalIdentity = Boolean(currentUser.name && currentUser.name.trim());

    if (hasBizIdentity) {
      options.push({
        key: `${myEmail}::biz`,
        email: myEmail,
        name: currentUser.bizName!.trim(),
        photo: currentUser.logo || currentUser.photo || '',
        roleLabel: currentUser.role || 'Business',
        subtitle: `${myEmail} · Business identity`,
        isVerified: currentUser.isVerified,
        isBusiness: true
      });
    }

    if (!hasBizIdentity || (hasPersonalIdentity && currentUser.name!.trim() !== currentUser.bizName!.trim())) {
      options.push({
        key: `${myEmail}::personal`,
        email: myEmail,
        name: (currentUser.name || currentUser.bizName || myEmail).trim(),
        photo: currentUser.photo || currentUser.logo || '',
        roleLabel: currentUser.role || 'Member',
        subtitle: myEmail,
        isVerified: currentUser.isVerified,
        isBusiness: false
      });
    }

    // Admins can choose any registered account as the author of a post
    if (isMainAdmin) {
      const sortedOthers = [...usersList]
        .filter(u => u.email.trim().toLowerCase() !== myEmail)
        .sort((a, b) => (a.bizName || a.name || a.email).localeCompare(b.bizName || b.name || b.email));

      sortedOthers.forEach(u => {
        const cleanEmail = u.email.trim().toLowerCase();
        options.push({
          key: cleanEmail,
          email: cleanEmail,
          name: (u.bizName || u.name || cleanEmail).trim(),
          photo: u.photo || u.logo || '',
          roleLabel: u.role || 'Member',
          subtitle: cleanEmail,
          isVerified: u.isVerified,
          isBusiness: u.role === 'BusinessOwner'
        });
      });
    }

    return options;
  }, [currentUser, usersList, isMainAdmin]);

  const selectedAuthor = useMemo<AuthorOption | null>(() => {
    if (authorOptions.length === 0) return null;
    return authorOptions.find(o => o.key === selectedAuthorKey) || authorOptions[0];
  }, [authorOptions, selectedAuthorKey]);

  const filteredAuthorOptions = useMemo(() => {
    const q = authorSearch.trim().toLowerCase();
    if (!q) return authorOptions;
    return authorOptions.filter(
      o =>
        o.name.toLowerCase().includes(q) ||
        o.email.toLowerCase().includes(q) ||
        o.roleLabel.toLowerCase().includes(q)
    );
  }, [authorOptions, authorSearch]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (authorMenuRef.current && !authorMenuRef.current.contains(e.target as Node)) {
        setIsAuthorMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!lightbox) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
      if (e.key === 'ArrowRight') {
        setLightbox(prev => (prev ? { ...prev, index: (prev.index + 1) % prev.media.length } : null));
      }
      if (e.key === 'ArrowLeft') {
        setLightbox(prev =>
          prev ? { ...prev, index: (prev.index - 1 + prev.media.length) % prev.media.length } : null
        );
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [lightbox]);

  const handleImageFiles = async (files: File[]) => {
    const imageFiles = files.filter(f => f.type.startsWith('image/'));
    if (imageFiles.length === 0) return;

    const currentImageCount = stagedMedia.filter(m => m.type === 'image').length;
    const remainingSlots = MAX_POST_IMAGES - currentImageCount;
    if (remainingSlots <= 0) {
      setComposerError(`You can attach up to ${MAX_POST_IMAGES} images per post.`);
      return;
    }

    const toProcess = imageFiles.slice(0, remainingSlots);
    setComposerError('');
    setIsProcessingMedia(true);
    setProcessingLabel(`Optimizing ${toProcess.length} image${toProcess.length > 1 ? 's' : ''}...`);

    const compressedItems: CommunityMediaItem[] = [];
    for (const file of toProcess) {
      const dataUrl = await new Promise<string>(resolve => {
        compressImageFile(file, 1000, resolve);
      });
      compressedItems.push({
        id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        type: 'image',
        url: dataUrl,
        name: file.name,
        mimeType: 'image/jpeg'
      });
    }

    setStagedMedia(prev => [...prev, ...compressedItems]);
    if (imageFiles.length > remainingSlots) {
      setComposerError(`Only the first ${remainingSlots} image${remainingSlots > 1 ? 's' : ''} were added (max ${MAX_POST_IMAGES} per post).`);
    }
    setIsProcessingMedia(false);
    setProcessingLabel('');
  };

  const handleVideoFiles = async (files: File[]) => {
    const videoFiles = files.filter(f => f.type.startsWith('video/'));
    if (videoFiles.length === 0) return;

    setComposerError('');
    setIsProcessingMedia(true);
    const activeEmail = selectedAuthor?.email || currentUser?.email || 'member';

    const newVideos: CommunityMediaItem[] = [];
    const errors: string[] = [];

    for (const file of videoFiles) {
      if (file.size > MAX_STORAGE_VIDEO_BYTES) {
        errors.push(`"${file.name}" is ${formatFileSize(file.size)}. Please choose a video under 50 MB.`);
        continue;
      }

      setProcessingLabel(`Uploading "${file.name}"...`);
      const uploadRes = await uploadCommunityVideoToSupabase(file, activeEmail);

      if (uploadRes.url) {
        newVideos.push({
          id: `vid_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          type: 'video',
          url: uploadRes.url,
          name: file.name,
          mimeType: file.type || 'video/mp4'
        });
        continue;
      }

      // If no Supabase Storage bucket exists yet, allow small videos directly inside the post record
      if (file.size <= MAX_INLINE_VIDEO_BYTES) {
        setProcessingLabel(`Preparing "${file.name}"...`);
        try {
          const dataUrl = await fileToDataUrl(file);
          newVideos.push({
            id: `vid_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            type: 'video',
            url: dataUrl,
            name: file.name,
            mimeType: file.type || 'video/mp4'
          });
        } catch {
          errors.push(`Could not read "${file.name}".`);
        }
      } else {
        errors.push(
          `"${file.name}" (${formatFileSize(file.size)}) exceeds the 4 MB direct upload limit. Create a public Supabase Storage bucket named "community-media" for videos up to 50 MB, or paste a YouTube/Vimeo link.`
        );
      }
    }

    if (newVideos.length > 0) {
      setStagedMedia(prev => [...prev, ...newVideos]);
    }
    if (errors.length > 0) {
      setComposerError(errors[0]);
    }
    setIsProcessingMedia(false);
    setProcessingLabel('');
  };

  const handleAddVideoUrl = () => {
    const raw = videoUrlDraft.trim();
    if (!raw) return;

    const embed = getEmbedVideoUrl(raw);
    const direct = isDirectVideoUrl(raw);
    if (!embed && !direct && !/^https?:\/\//i.test(raw)) {
      setComposerError('Please enter a valid https:// video link (YouTube, Vimeo, or direct .mp4/.webm URL).');
      return;
    }

    setStagedMedia(prev => [
      ...prev,
      {
        id: `vurl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'video',
        url: raw,
        name: embed ? 'Embedded Video' : 'Video Link'
      }
    ]);
    setVideoUrlDraft('');
    setShowVideoUrlInput(false);
    setComposerError('');
  };

  const moveMediaItem = (index: number, direction: -1 | 1) => {
    setStagedMedia(prev => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const removeMediaItem = (id: string) => {
    setStagedMedia(prev => prev.filter(item => item.id !== id));
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = Array.from(e.dataTransfer.files || []) as File[];
    if (dropped.length === 0) return;
    await handleImageFiles(dropped);
    await handleVideoFiles(dropped);
  };

  const handlePublish = async () => {
    if (isSubmitting || isProcessingMedia) return;
    if (!content.trim() && stagedMedia.length === 0) return;

    setIsSubmitting(true);
    setComposerError('');
    setComposerSuccess('');

    const res = await onAddPost(content.trim(), {
      media: stagedMedia,
      author: selectedAuthor
        ? {
            email: selectedAuthor.email,
            name: selectedAuthor.name,
            photo: selectedAuthor.photo
          }
        : undefined
    });

    setIsSubmitting(false);

    if (!res.success) {
      setComposerError(res.error || 'Could not publish your post. Please try again.');
      return;
    }

    setContent('');
    setStagedMedia([]);
    setVideoUrlDraft('');
    setShowVideoUrlInput(false);
    setComposerSuccess(
      selectedAuthor ? `Published as ${selectedAuthor.name}.` : 'Post published to the community feed.'
    );
    setTimeout(() => setComposerSuccess(''), 3500);
  };

  const postsWithMedia = useMemo(
    () =>
      communityPosts.map(post => ({
        post,
        media: getPostMedia(post)
      })),
    [communityPosts]
  );

  const uniquePostAuthors = useMemo(() => {
    const map = new Map<string, { email: string; name: string; photo?: string }>();
    communityPosts.forEach(p => {
      const email = p.authorEmail.trim().toLowerCase();
      if (!map.has(email)) {
        const live = users[email];
        map.set(email, {
          email,
          name: p.authorName || live?.bizName || live?.name || email,
          photo: p.authorPhoto || live?.photo || live?.logo
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [communityPosts, users]);

  const counts = useMemo(() => {
    const photos = postsWithMedia.filter(({ media }) => media.some(m => m.type === 'image')).length;
    const videos = postsWithMedia.filter(({ media }) => media.some(m => m.type === 'video')).length;
    return { all: postsWithMedia.length, photos, videos };
  }, [postsWithMedia]);

  const filteredPosts = useMemo(() => {
    return postsWithMedia.filter(({ post, media }) => {
      if (mediaFilter === 'photos' && !media.some(m => m.type === 'image')) return false;
      if (mediaFilter === 'videos' && !media.some(m => m.type === 'video')) return false;
      if (accountFilter !== 'all' && post.authorEmail.trim().toLowerCase() !== accountFilter) return false;
      return true;
    });
  }, [postsWithMedia, mediaFilter, accountFilter]);

  const handleShare = (post: CommunityPost) => {
    const text = `${post.authorName}: ${post.content}`.slice(0, 280);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedPostId(post.id);
    setTimeout(() => setCopiedPostId(curr => (curr === post.id ? null : curr)), 2000);
  };

  const renderMediaGrid = (post: CommunityPost, media: CommunityMediaItem[]) => {
    if (media.length === 0) return null;

    if (media.length === 1) {
      const item = media[0];
      if (item.type === 'video') {
        return (
          <div className="mt-4 relative group">
            <VideoPlayer url={item.url} className="w-full max-h-[500px] rounded-2xl bg-black" />
            <button
              type="button"
              onClick={() => setLightbox({ post, media, index: 0 })}
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-gray-500 dark:text-gray-400 hover:text-oc-gold transition-colors cursor-pointer"
            >
              <Maximize2 size={13} />
              <span>Open fullscreen viewer</span>
            </button>
          </div>
        );
      }
      return (
        <button
          type="button"
          onClick={() => setLightbox({ post, media, index: 0 })}
          className="mt-4 w-full overflow-hidden rounded-2xl bg-black/5 dark:bg-white/5 cursor-zoom-in block text-left"
        >
          <img
            src={item.url}
            alt={item.name || `${post.authorName} attachment`}
            referrerPolicy="no-referrer"
            className="w-full max-h-[520px] object-cover transition-transform duration-300 hover:scale-[1.015]"
          />
        </button>
      );
    }

    const visibleItems = media.slice(0, 4);
    const remainingCount = media.length - 4;
    const isThree = media.length === 3;

    return (
      <div
        className={`mt-4 grid gap-1.5 rounded-2xl overflow-hidden ${
          isThree ? 'grid-cols-2 grid-rows-2 h-[340px] sm:h-[420px]' : 'grid-cols-2'
        }`}
      >
        {visibleItems.map((item, idx) => {
          const isOverflowTile = idx === 3 && remainingCount > 0;
          const tileSpan = isThree && idx === 0 ? 'row-span-2 h-full' : isThree ? 'h-full' : 'aspect-[4/3]';
          return (
            <button
              key={item.id || idx}
              type="button"
              onClick={() => setLightbox({ post, media, index: idx })}
              className={`relative overflow-hidden bg-oc-navy/10 dark:bg-black/40 group cursor-pointer ${tileSpan}`}
            >
              {item.type === 'video' ? (
                <>
                  {getEmbedVideoUrl(item.url) ? (
                    <div className="w-full h-full bg-oc-navy flex flex-col items-center justify-center text-oc-gold-light gap-2 p-4">
                      <div className="w-12 h-12 rounded-full bg-oc-gold text-oc-navy flex items-center justify-center shadow-lg">
                        <Play size={20} fill="currentColor" className="ml-0.5" />
                      </div>
                      <span className="text-xs font-medium text-white/90 truncate max-w-full">
                        {item.name || 'Video'}
                      </span>
                    </div>
                  ) : (
                    <>
                      <video
                        src={item.url}
                        muted
                        playsInline
                        preload="metadata"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-black/30 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                        <div className="w-12 h-12 rounded-full bg-black/65 text-white flex items-center justify-center backdrop-blur-sm border border-white/25">
                          <Play size={20} fill="currentColor" className="ml-0.5" />
                        </div>
                      </div>
                    </>
                  )}
                </>
              ) : (
                <img
                  src={item.url}
                  alt={item.name || `Attachment ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              )}

              {isOverflowTile && (
                <div className="absolute inset-0 bg-black/60 backdrop-blur-[1px] flex items-center justify-center text-white font-semibold text-2xl tabular-nums">
                  +{remainingCount}
                </div>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Hidden multi-file inputs */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={e => {
          const files = Array.from(e.target.files || []) as File[];
          e.target.value = '';
          if (files.length > 0) handleImageFiles(files);
        }}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,video/*"
        multiple
        className="hidden"
        onChange={e => {
          const files = Array.from(e.target.files || []) as File[];
          e.target.value = '';
          if (files.length > 0) handleVideoFiles(files);
        }}
      />

      {/* Modern Composer */}
      {currentUser && (
        <section
          onDragOver={e => {
            e.preventDefault();
            if (!isDragging) setIsDragging(true);
          }}
          onDragLeave={e => {
            if (e.currentTarget === e.target) setIsDragging(false);
          }}
          onDrop={handleDrop}
          className={`relative bg-white dark:bg-oc-navy rounded-2xl border transition-colors p-5 sm:p-6 shadow-sm ${
            isDragging
              ? 'border-oc-gold ring-2 ring-oc-gold/25'
              : 'border-oc-navy/10 dark:border-white/10'
          }`}
        >
          {isDragging && (
            <div className="absolute inset-0 z-20 rounded-2xl bg-oc-cream/95 dark:bg-oc-navy/95 flex flex-col items-center justify-center gap-2 text-oc-navy dark:text-oc-gold pointer-events-none">
              <UploadCloud size={32} />
              <p className="text-sm font-semibold">Drop photos or videos to attach</p>
            </div>
          )}

          {/* Top Row: Post-as Account Selector */}
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="relative flex-1 min-w-0" ref={authorMenuRef}>
              <button
                type="button"
                onClick={() => authorOptions.length > 1 && setIsAuthorMenuOpen(o => !o)}
                className={`flex items-center gap-3 text-left rounded-xl p-1.5 -ml-1.5 transition-colors max-w-full ${
                  authorOptions.length > 1
                    ? 'hover:bg-oc-cream dark:hover:bg-white/5 cursor-pointer'
                    : 'cursor-default'
                }`}
              >
                <Avatar
                  src={selectedAuthor?.photo}
                  name={selectedAuthor?.name || currentUser.email}
                  className="w-11 h-11 rounded-full"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-sm text-oc-navy dark:text-white truncate">
                      {selectedAuthor?.name || currentUser.bizName || currentUser.name}
                    </span>
                    {selectedAuthor?.isVerified && <VerifiedBadge variant="icon" size="xs" />}
                    {authorOptions.length > 1 && (
                      <ChevronDown
                        size={14}
                        className={`text-gray-400 shrink-0 transition-transform ${
                          isAuthorMenuOpen ? 'rotate-180' : ''
                        }`}
                      />
                    )}
                  </div>
                  <div className="text-xs text-gray-500 dark:text-gray-400 truncate flex items-center gap-1.5">
                    <span>{authorOptions.length > 1 ? 'Posting as' : selectedAuthor?.roleLabel}</span>
                    {authorOptions.length > 1 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{selectedAuthor?.roleLabel}</span>
                      </>
                    )}
                  </div>
                </div>
              </button>

              <AnimatePresence>
                {isAuthorMenuOpen && authorOptions.length > 1 && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.16 }}
                    className="absolute left-0 top-full mt-2 w-80 max-w-[calc(100vw-3rem)] bg-white dark:bg-oc-navy-mid border border-oc-navy/10 dark:border-white/10 rounded-2xl shadow-xl z-40 overflow-hidden"
                  >
                    <div className="p-3 border-b border-oc-navy/5 dark:border-white/10">
                      <p className="text-xs font-semibold text-oc-navy dark:text-white mb-2">
                        Select account making this post
                      </p>
                      {authorOptions.length > 4 && (
                        <div className="relative">
                          <Search
                            size={14}
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                          />
                          <input
                            type="text"
                            value={authorSearch}
                            onChange={e => setAuthorSearch(e.target.value)}
                            placeholder="Search accounts..."
                            className="w-full bg-oc-cream dark:bg-oc-navy rounded-lg py-2 pl-8 pr-3 text-xs outline-none text-oc-navy dark:text-white border border-oc-navy/10 dark:border-white/10 focus:border-oc-gold"
                          />
                        </div>
                      )}
                    </div>
                    <div className="max-h-64 overflow-y-auto p-1.5 space-y-0.5">
                      {filteredAuthorOptions.length > 0 ? (
                        filteredAuthorOptions.map(opt => {
                          const isSelected = selectedAuthor?.key === opt.key;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => {
                                setSelectedAuthorKey(opt.key);
                                setIsAuthorMenuOpen(false);
                                setAuthorSearch('');
                              }}
                              className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-oc-gold/15 text-oc-navy dark:text-oc-gold-light'
                                  : 'hover:bg-oc-cream dark:hover:bg-white/5 text-oc-navy dark:text-gray-200'
                              }`}
                            >
                              <Avatar
                                src={opt.photo}
                                name={opt.name}
                                className="w-9 h-9 rounded-full"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-semibold flex items-center gap-1 truncate">
                                  <span className="truncate">{opt.name}</span>
                                  {opt.isBusiness && (
                                    <Building size={11} className="text-oc-gold shrink-0" />
                                  )}
                                  {opt.isVerified && <VerifiedBadge variant="icon" size="xs" />}
                                </div>
                                <div className="text-[11px] text-gray-500 dark:text-gray-400 truncate">
                                  {opt.roleLabel} · {opt.subtitle}
                                </div>
                              </div>
                              {isSelected && <Check size={15} className="text-oc-gold shrink-0" />}
                            </button>
                          );
                        })
                      ) : (
                        <div className="p-4 text-center text-xs text-gray-500">
                          No matching accounts found.
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Composer Text Area */}
          <textarea
            value={content}
            onChange={e => setContent(e.target.value)}
            placeholder={`Share an update, project highlight, or video as ${
              selectedAuthor?.name || currentUser.name || 'your account'
            }...`}
            rows={3}
            className="w-full bg-oc-cream/60 dark:bg-oc-navy-mid/70 rounded-xl p-4 text-[15px] leading-relaxed text-oc-navy dark:text-white placeholder:text-gray-400 dark:placeholder:text-gray-500 outline-none focus:ring-2 focus:ring-oc-gold/40 border border-transparent focus:border-oc-gold/40 resize-y min-h-[96px] transition-colors"
          />

          {/* Optional Video URL Input */}
          <AnimatePresence>
            {showVideoUrlInput && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="mt-3 flex flex-col sm:flex-row gap-2"
              >
                <input
                  type="url"
                  value={videoUrlDraft}
                  onChange={e => setVideoUrlDraft(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddVideoUrl();
                    }
                  }}
                  placeholder="Paste YouTube, Vimeo, or direct .mp4 video URL..."
                  className="flex-1 bg-oc-cream dark:bg-oc-navy-mid border border-oc-navy/10 dark:border-white/15 rounded-xl px-4 py-2.5 text-sm outline-none focus:border-oc-gold text-oc-navy dark:text-white"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleAddVideoUrl}
                    className="px-4 py-2.5 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Attach Video
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowVideoUrlInput(false);
                      setVideoUrlDraft('');
                    }}
                    className="px-3 py-2.5 rounded-xl text-xs font-medium text-gray-500 hover:text-oc-navy dark:hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Staged Media Preview Grid */}
          {stagedMedia.length > 0 && (
            <div className="mt-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
                <span className="tabular-nums">
                  {stagedMedia.filter(m => m.type === 'image').length} photo
                  {stagedMedia.filter(m => m.type === 'image').length === 1 ? '' : 's'}
                  <span aria-hidden="true"> · </span>
                  {stagedMedia.filter(m => m.type === 'video').length} video
                  {stagedMedia.filter(m => m.type === 'video').length === 1 ? '' : 's'} attached
                </span>
                <button
                  type="button"
                  onClick={() => setStagedMedia([])}
                  className="text-red-500 hover:text-red-600 font-medium cursor-pointer"
                >
                  Clear all
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {stagedMedia.map((item, idx) => (
                  <div
                    key={item.id}
                    className="relative aspect-[4/3] rounded-xl overflow-hidden bg-oc-navy/10 dark:bg-black/40 border border-oc-navy/10 dark:border-white/10 group"
                  >
                    {item.type === 'video' ? (
                      getEmbedVideoUrl(item.url) ? (
                        <div className="w-full h-full bg-oc-navy flex flex-col items-center justify-center p-3 text-center text-white">
                          <Film size={24} className="text-oc-gold mb-1.5" />
                          <span className="text-[11px] font-medium truncate max-w-full">
                            {item.name || 'Embedded video'}
                          </span>
                        </div>
                      ) : (
                        <video
                          src={item.url}
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover"
                        />
                      )
                    ) : (
                      <img
                        src={item.url}
                        alt={item.name || `Selected image ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    )}

                    {/* Top scrim controls */}
                    <div className="absolute inset-x-0 top-0 p-2 bg-gradient-to-b from-black/70 to-transparent flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium text-white truncate">
                        {item.type === 'video' ? 'Video' : `Photo ${idx + 1}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeMediaItem(item.id)}
                        aria-label="Remove attachment"
                        className="w-6 h-6 rounded-full bg-black/60 hover:bg-red-600 text-white flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <X size={12} />
                      </button>
                    </div>

                    {/* Reorder controls */}
                    {stagedMedia.length > 1 && (
                      <div className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/70 to-transparent flex items-center justify-between">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveMediaItem(idx, -1)}
                          aria-label="Move earlier"
                          className="p-1 rounded-md bg-black/50 text-white disabled:opacity-30 hover:bg-oc-gold hover:text-oc-navy transition-colors cursor-pointer disabled:cursor-default"
                        >
                          <ArrowLeft size={12} />
                        </button>
                        <button
                          type="button"
                          disabled={idx === stagedMedia.length - 1}
                          onClick={() => moveMediaItem(idx, 1)}
                          aria-label="Move later"
                          className="p-1 rounded-md bg-black/50 text-white disabled:opacity-30 hover:bg-oc-gold hover:text-oc-navy transition-colors cursor-pointer disabled:cursor-default"
                        >
                          <ArrowRight size={12} />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Processing / Error / Success Feedback */}
          {isProcessingMedia && (
            <div className="mt-3 flex items-center gap-2 text-xs text-oc-navy dark:text-oc-gold">
              <Loader2 size={14} className="animate-spin shrink-0" />
              <span>{processingLabel || 'Processing media...'}</span>
            </div>
          )}

          {composerError && (
            <div className="mt-3 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{composerError}</span>
            </div>
          )}

          {composerSuccess && (
            <div className="mt-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <Check size={15} className="shrink-0" />
              <span>{composerSuccess}</span>
            </div>
          )}

          {/* Action Toolbar */}
          <div className="mt-4 pt-4 border-t border-oc-navy/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={isProcessingMedia}
                onClick={() => imageInputRef.current?.click()}
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-oc-navy dark:text-gray-200 hover:bg-oc-cream dark:hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Images size={16} className="text-oc-gold" />
                <span>Photos</span>
              </button>
              <button
                type="button"
                disabled={isProcessingMedia}
                onClick={() => videoInputRef.current?.click()}
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-oc-navy dark:text-gray-200 hover:bg-oc-cream dark:hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Video size={16} className="text-oc-gold" />
                <span>Upload Video</span>
              </button>
              <button
                type="button"
                disabled={isProcessingMedia}
                onClick={() => setShowVideoUrlInput(v => !v)}
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-oc-navy dark:text-gray-200 hover:bg-oc-cream dark:hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Link2 size={16} className="text-oc-gold" />
                <span>Video Link</span>
              </button>
            </div>

            <button
              type="button"
              disabled={(!content.trim() && stagedMedia.length === 0) || isSubmitting || isProcessingMedia}
              onClick={handlePublish}
              className="px-5 py-2.5 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy text-xs font-semibold hover:opacity-90 transition-opacity disabled:opacity-40 flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              {isSubmitting && <Loader2 size={14} className="animate-spin" />}
              <span>{isSubmitting ? 'Publishing...' : 'Publish Post'}</span>
            </button>
          </div>
        </section>
      )}

      {/* Feed Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-oc-navy border border-oc-navy/10 dark:border-white/10 self-start">
          {[
            { id: 'all', label: 'All Posts', count: counts.all },
            { id: 'photos', label: 'Photos', count: counts.photos },
            { id: 'videos', label: 'Videos', count: counts.videos }
          ].map(tab => {
            const active = mediaFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMediaFilter(tab.id as any)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                  active
                    ? 'bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy'
                    : 'text-gray-600 dark:text-gray-300 hover:text-oc-navy dark:hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`tabular-nums text-[11px] ${active ? 'opacity-80' : 'text-gray-400'}`}>
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {uniquePostAuthors.length > 1 && (
          <div className="flex items-center gap-2">
            <label htmlFor="community-account-filter" className="text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap">
              Account
            </label>
            <select
              id="community-account-filter"
              value={accountFilter}
              onChange={e => setAccountFilter(e.target.value)}
              className="bg-white dark:bg-oc-navy border border-oc-navy/10 dark:border-white/10 rounded-xl px-3 py-2 text-xs text-oc-navy dark:text-white outline-none focus:border-oc-gold max-w-[200px]"
            >
              <option value="all">All accounts</option>
              {uniquePostAuthors.map(a => (
                <option key={a.email} value={a.email}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Feed List */}
      <div className="space-y-5">
        {filteredPosts.length > 0 ? (
          filteredPosts.map(({ post, media }) => {
            const cleanAuthor = post.authorEmail.trim().toLowerCase();
            const liveAuthor = users[cleanAuthor];
            const displayName = post.authorName || liveAuthor?.bizName || liveAuthor?.name || cleanAuthor;
            const displayPhoto = post.authorPhoto || liveAuthor?.photo || liveAuthor?.logo || '';
            const myEmail = currentUser?.email?.trim().toLowerCase() || '';
            const isLiked = Boolean(myEmail && post.likes.includes(myEmail));
            const canDelete = Boolean(currentUser && (myEmail === cleanAuthor || isMainAdmin));
            const isLong = post.content.length > 320;
            const isExpanded = Boolean(expandedPosts[post.id]);
            const visibleContent =
              isLong && !isExpanded ? `${post.content.slice(0, 320).trimEnd()}...` : post.content;

            return (
              <motion.article
                key={post.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="bg-white dark:bg-oc-navy border border-oc-navy/10 dark:border-white/10 rounded-2xl overflow-hidden shadow-sm"
              >
                <div className="p-5 sm:p-6">
                  {/* Author Header */}
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(post.authorEmail)}
                      className="flex items-center gap-3 text-left group min-w-0 cursor-pointer"
                      title="View account profile"
                    >
                      <Avatar
                        src={displayPhoto}
                        name={displayName}
                        className="w-11 h-11 rounded-full"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-oc-navy dark:text-white group-hover:text-oc-gold transition-colors flex items-center gap-1.5 truncate">
                          <span className="truncate">{displayName}</span>
                          {liveAuthor?.isVerified && <VerifiedBadge variant="icon" size="xs" />}
                        </div>
                        <div className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1.5 truncate">
                          <span className="truncate">@{cleanAuthor.split('@')[0]}</span>
                          {liveAuthor?.role && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{liveAuthor.role}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums whitespace-nowrap">{formatRelativeTime(post.timestamp)}</span>
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenProfile(post.authorEmail)}
                        className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-oc-navy dark:text-gray-200 hover:bg-oc-cream dark:hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <UserCircle size={14} className="text-oc-gold" />
                        <span>View Account</span>
                      </button>

                      {canDelete && (
                        pendingDeleteId === post.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onDeletePost(post.id);
                                setPendingDeleteId(null);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(null)}
                              className="px-2 py-1.5 rounded-lg text-xs text-gray-500 hover:text-oc-navy dark:hover:text-white cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPendingDeleteId(post.id)}
                            aria-label="Delete post"
                            className="p-2 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                          >
                            <Trash2 size={15} />
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {/* Post Text */}
                  {post.content && (
                    <div className="text-[15px] leading-relaxed text-oc-navy-mid dark:text-gray-200 whitespace-pre-wrap break-words">
                      {visibleContent}
                      {isLong && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedPosts(prev => ({ ...prev, [post.id]: !prev[post.id] }))
                          }
                          className="ml-1.5 text-sm font-semibold text-oc-gold hover:underline cursor-pointer"
                        >
                          {isExpanded ? 'Show less' : 'Read more'}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Responsive Multi-Image / Video Gallery */}
                  {renderMediaGrid(post, media)}

                  {/* Footer Actions */}
                  <div className="mt-5 pt-4 border-t border-oc-navy/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 sm:gap-4">
                      <button
                        type="button"
                        onClick={() => onLikePost(post.id)}
                        className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                          isLiked
                            ? 'bg-oc-gold/15 text-oc-gold'
                            : 'text-gray-500 dark:text-gray-400 hover:bg-oc-cream dark:hover:bg-white/5 hover:text-oc-navy dark:hover:text-white'
                        }`}
                      >
                        <ThumbsUp size={15} fill={isLiked ? 'currentColor' : 'none'} />
                        <span className="tabular-nums">{post.likes.length}</span>
                        <span>{post.likes.length === 1 ? 'Like' : 'Likes'}</span>
                      </button>

                      {myEmail !== cleanAuthor && (
                        <button
                          type="button"
                          onClick={() => onReplyToPost(post)}
                          className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-gray-500 dark:text-gray-400 hover:bg-oc-cream dark:hover:bg-white/5 hover:text-oc-navy dark:hover:text-white transition-colors cursor-pointer"
                        >
                          <MessageSquare size={15} />
                          <span>Message</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleShare(post)}
                        className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-gray-500 dark:text-gray-400 hover:bg-oc-cream dark:hover:bg-white/5 hover:text-oc-navy dark:hover:text-white transition-colors cursor-pointer"
                      >
                        {copiedPostId === post.id ? (
                          <>
                            <Check size={15} className="text-emerald-500" />
                            <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                          </>
                        ) : (
                          <>
                            <Share2 size={15} />
                            <span>Share</span>
                          </>
                        )}
                      </button>
                    </div>

                    {media.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLightbox({ post, media, index: 0 })}
                        className="text-xs text-gray-500 dark:text-gray-400 hover:text-oc-gold tabular-nums transition-colors cursor-pointer"
                      >
                        View all {media.length} media
                      </button>
                    )}
                  </div>
                </div>
              </motion.article>
            );
          })
        ) : (
          <div className="text-center py-20 px-6 bg-white/70 dark:bg-oc-navy/70 rounded-2xl border border-dashed border-oc-navy/15 dark:border-white/15">
            <Globe className="mx-auto text-oc-gold/50 mb-4" size={44} />
            <h3 className="text-lg font-serif font-bold text-oc-navy dark:text-white">
              {communityPosts.length === 0 ? 'No community posts yet' : 'No posts match this filter'}
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
              {communityPosts.length === 0
                ? 'Share photos, a short video, or a company update to start the conversation.'
                : 'Switch the media or account filter to see more updates.'}
            </p>
            {(mediaFilter !== 'all' || accountFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setMediaFilter('all');
                  setAccountFilter('all');
                }}
                className="mt-4 px-4 py-2 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy text-xs font-semibold cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Fullscreen Media Lightbox */}
      <AnimatePresence>
        {lightbox && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[80] bg-black/92 backdrop-blur-sm flex flex-col"
            onClick={() => setLightbox(null)}
          >
            {/* Top Bar */}
            <div
              className="flex items-center justify-between px-4 sm:px-6 py-4 text-white border-b border-white/10"
              onClick={e => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => {
                  const email = lightbox.post.authorEmail;
                  setLightbox(null);
                  onOpenProfile(email);
                }}
                className="flex items-center gap-3 text-left cursor-pointer group min-w-0"
              >
                <Avatar
                  src={lightbox.post.authorPhoto || users[lightbox.post.authorEmail]?.photo}
                  name={lightbox.post.authorName}
                  className="w-9 h-9 rounded-full"
                />
                <div className="min-w-0">
                  <div className="text-sm font-semibold group-hover:text-oc-gold transition-colors truncate">
                    {lightbox.post.authorName}
                  </div>
                  <div className="text-xs text-white/60 tabular-nums">
                    {lightbox.index + 1} / {lightbox.media.length}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label="Close viewer"
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* Active Media */}
            <div
              className="flex-1 relative flex items-center justify-center p-4 sm:p-8 min-h-0"
              onClick={e => e.stopPropagation()}
            >
              {lightbox.media.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightbox(prev =>
                      prev ? { ...prev, index: (prev.index - 1 + prev.media.length) % prev.media.length } : null
                    )
                  }
                  aria-label="Previous item"
                  className="absolute left-3 sm:left-6 z-10 p-3 rounded-full bg-black/60 hover:bg-oc-gold hover:text-oc-navy text-white border border-white/15 transition-colors cursor-pointer"
                >
                  <ChevronLeft size={22} />
                </button>
              )}

              {lightbox.media[lightbox.index]?.type === 'video' ? (
                <div className="w-full max-w-4xl max-h-full">
                  <VideoPlayer
                    url={lightbox.media[lightbox.index].url}
                    autoPlay
                    className="w-full max-h-[72vh] rounded-xl bg-black"
                  />
                </div>
              ) : (
                <img
                  src={lightbox.media[lightbox.index]?.url}
                  alt={lightbox.media[lightbox.index]?.name || 'Post media'}
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-[72vh] object-contain rounded-xl shadow-2xl"
                />
              )}

              {lightbox.media.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setLightbox(prev =>
                      prev ? { ...prev, index: (prev.index + 1) % prev.media.length } : null
                    )
                  }
                  aria-label="Next item"
                  className="absolute right-3 sm:right-6 z-10 p-3 rounded-full bg-black/60 hover:bg-oc-gold hover:text-oc-navy text-white border border-white/15 transition-colors cursor-pointer"
                >
                  <ChevronRight size={22} />
                </button>
              )}
            </div>

            {/* Thumbnail Strip */}
            {lightbox.media.length > 1 && (
              <div
                className="flex items-center justify-center gap-2 px-4 py-4 border-t border-white/10 overflow-x-auto"
                onClick={e => e.stopPropagation()}
              >
                {lightbox.media.map((m, idx) => (
                  <button
                    key={m.id || idx}
                    type="button"
                    onClick={() => setLightbox(prev => (prev ? { ...prev, index: idx } : null))}
                    className={`relative w-14 h-14 rounded-lg overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                      idx === lightbox.index ? 'border-oc-gold opacity-100' : 'border-transparent opacity-50 hover:opacity-80'
                    }`}
                  >
                    {m.type === 'video' ? (
                      <div className="w-full h-full bg-oc-navy flex items-center justify-center text-oc-gold">
                        <Play size={16} fill="currentColor" />
                      </div>
                    ) : (
                      <img src={m.url} alt="" className="w-full h-full object-cover" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
