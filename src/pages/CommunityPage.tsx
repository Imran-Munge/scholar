import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ArrowLeft,
  Ban,
  ExternalLink,
  Film,
  Forward,
  MoreVertical,
  Reply,
  Trash2,
  Flag,
  ImagePlus,
  MessageSquare,
  Plus,
  Search,
  Send,
  Smile,
  Users,
} from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';
import { DirectCallManager } from '@/src/components/community/DirectCallManager';
import { useReferenceData } from '@/src/hooks/useReferenceData';
import { supabase } from '@/src/lib/supabase';
import { formatDateTime, formatShortDate, getInitials, isSafeHttpUrl } from '@/src/lib/utils';
import { communitySchema, postSchema } from '@/src/lib/validators';
import type {
  Block,
  Community,
  CommunityComment,
  CommunityPost,
  Conversation,
  Message,
  Profile,
} from '@/src/types/database';
import { EmptyState, FormFieldError, ListSkeleton, NoticeBanner, PageHeader } from '@/src/components/shared/Feedback';
import { SearchableCombobox } from '@/src/components/shared/SearchableCombobox';
import { Avatar, AvatarFallback, AvatarImage } from '@/src/components/ui/avatar';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/src/components/ui/dialog';
import { Input, Textarea } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { NativeSelect } from '@/src/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/src/components/ui/tabs';

type CommunityTab = 'communities' | 'feed' | 'students' | 'messages';

function formatChatError(error: unknown, fallback: string): string {
  if (!error || typeof error !== 'object') return fallback;
  const value = error as { message?: unknown; code?: unknown; details?: unknown; hint?: unknown };
  const message = typeof value.message === 'string' ? value.message : fallback;
  return [
    message,
    typeof value.code === 'string' ? `Code: ${value.code}` : null,
    typeof value.details === 'string' ? value.details : null,
    typeof value.hint === 'string' ? value.hint : null,
  ].filter(Boolean).join(' · ');
}

export function CommunityPage() {
  const { user, profile, hasPermission } = useAuth();
  const { colleges } = useReferenceData();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = (searchParams.get('tab') as CommunityTab) || 'communities';
  const [tab, setTab] = useState<CommunityTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Data states
  const [communities, setCommunities] = useState<Community[]>([]);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [commentsByPost, setCommentsByPost] = useState<Record<string, CommunityComment[]>>({});
  const [students, setStudents] = useState<Profile[]>([]);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [hiddenConversationIds, setHiddenConversationIds] = useState<Set<string>>(() => new Set());
  const [activeConversationId, setActiveConversationId] = useState<string | null>(() => searchParams.get('conversation'));
  const [messages, setMessages] = useState<Message[]>([]);
  const [hiddenMessageIds, setHiddenMessageIds] = useState<Set<string>>(() => new Set());
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [forwardingMessage, setForwardingMessage] = useState<Message | null>(null);
  const [messageActionId, setMessageActionId] = useState<string | null>(null);
  const [chatMenuOpen, setChatMenuOpen] = useState(false);
  const [messageInput, setMessageInput] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [gifQuery, setGifQuery] = useState('');
  const [gifResults, setGifResults] = useState<Array<{ slug: string; title: string; url: string }>>([]);
  const [gifLoading, setGifLoading] = useState(false);
  const [gifError, setGifError] = useState<string | null>(null);
  const [emojiQuery, setEmojiQuery] = useState('');
  const [recentGifs, setRecentGifs] = useState<Array<{ slug: string; title: string; url: string }>>(() => {
    try { return JSON.parse(localStorage.getItem('backbench:recent-gifs') || '[]') as Array<{ slug: string; title: string; url: string }>; }
    catch { return []; }
  });
  const [messageReactions, setMessageReactions] = useState<Array<{ id: string; message_id: string; user_id: string; emoji: string }>>([]);
  const [attachmentUrls, setAttachmentUrls] = useState<Record<string, string>>({});
  const [peerTyping, setPeerTyping] = useState(false);
  const [reactionPickerMessageId, setReactionPickerMessageId] = useState<string | null>(null);
  const typingChannelRef = useRef<ReturnType<NonNullable<typeof supabase>['channel']> | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const dismissPopovers = (event: PointerEvent) => {
      if ((event.target as HTMLElement | null)?.closest('[data-chat-popover]')) return;
      setShowEmojiPicker(false);
      setShowGifPicker(false);
      setReactionPickerMessageId(null);
      setChatMenuOpen(false);
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setShowEmojiPicker(false);
      setShowGifPicker(false);
      setReactionPickerMessageId(null);
      setChatMenuOpen(false);
    };
    document.addEventListener('pointerdown', dismissPopovers);
    document.addEventListener('keydown', dismissOnEscape);
    return () => {
      document.removeEventListener('pointerdown', dismissPopovers);
      document.removeEventListener('keydown', dismissOnEscape);
    };
  }, []);

  // Filters & drafts
  const [studentQuery, setStudentQuery] = useState('');
  const [reportingStudent, setReportingStudent] = useState<Profile | null>(null);
  const [studentReportReason, setStudentReportReason] = useState('');
  const [studentReportSubmitting, setStudentReportSubmitting] = useState(false);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commModalOpen, setCommModalOpen] = useState(false);
  const [postModalOpen, setPostModalOpen] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const shouldAutoScrollRef = useRef(true);
  const messageTouchStartRef = useRef<{ x: number; y: number } | null>(null);

  const isAdmin = hasPermission('admin.content.moderate');

  const loadCommunityData = useCallback(async () => {
    if (!supabase || !user?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [commRes, postRes, commentRes, studRes, blockRes, convRes, hiddenRes] = await Promise.all([
        supabase
          .from('communities')
          .select('*, colleges(*)')
          .eq('is_active', true)
          .order('created_at', { ascending: false }),
        supabase
          .from('community_posts')
          .select('*, profiles(id, name, username, role, avatar_url), communities(id, name)')
          .order('created_at', { ascending: false }),
        supabase
          .from('community_comments')
          .select('*, profiles(id, name, username, role)')
          .order('created_at', { ascending: true }),
        supabase
          .from('profiles')
          .select('id, name, username, role, college_id, branch_id, semester_id, headline, bio, avatar_path, avatar_url, github_url, linkedin_url, portfolio_url, points, is_verified, created_at, updated_at, board_id, course_id, year_id, colleges(*), branches!profiles_branch_id_fkey(*), semesters(*)')
          .order('name', { ascending: true }),
        supabase.from('blocks').select('*').eq('blocker_id', user.id),
        supabase
          .from('conversations')
          .select(
            '*, participant_one:profiles!conversations_participant_one_id_fkey(id, name, username, role, avatar_url), participant_two:profiles!conversations_participant_two_id_fkey(id, name, username, role, avatar_url)',
          )
          .or(`participant_one_id.eq.${user.id},participant_two_id.eq.${user.id}`)
          .order('last_message_at', { ascending: false }),
        supabase.from('conversation_hides').select('conversation_id').eq('user_id', user.id),
      ]);

      if (commRes.error) throw commRes.error;
      if (postRes.error) throw postRes.error;
      if (commentRes.error) throw commentRes.error;
      if (studRes.error) throw studRes.error;
      if (blockRes.error) throw blockRes.error;
      if (convRes.error) throw convRes.error;
      if (hiddenRes.error) throw hiddenRes.error;

      setCommunities((commRes.data as Community[]) ?? []);
      setPosts((postRes.data as CommunityPost[]) ?? []);

      const grouped: Record<string, CommunityComment[]> = {};
      for (const c of (commentRes.data as CommunityComment[]) ?? []) {
        if (!grouped[c.post_id]) grouped[c.post_id] = [];
        grouped[c.post_id].push(c);
      }
      setCommentsByPost(grouped);

      setStudents((studRes.data as unknown as Profile[]) ?? []);
      setBlocks((blockRes.data as Block[]) ?? []);
      const convList = (convRes.data as Conversation[]) ?? [];
      setConversations(convList);
      setHiddenConversationIds(new Set((hiddenRes.data ?? []).map((row) => row.conversation_id)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load community data');
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadCommunityData();
  }, [loadCommunityData]);

  // Open or create 1-to-1 conversation if ?peer=userId is passed
  const openOrCreateDirectConversation = useCallback(
    async (peerId: string) => {
      if (!supabase || !user?.id || peerId === user.id) return;
      setError(null);
      try {
        const existing = conversations.find(
          (c) =>
            (c.participant_one_id === user.id && c.participant_two_id === peerId) ||
            (c.participant_two_id === user.id && c.participant_one_id === peerId),
        );
        if (existing) {
          const { error: unhideError } = await supabase.from('conversation_hides')
            .delete().eq('conversation_id', existing.id).eq('user_id', user.id);
          if (unhideError) throw unhideError;
          setHiddenConversationIds((prev) => new Set([...prev].filter((id) => id !== existing.id)));
          setActiveConversationId(existing.id);
          setTab('messages');
          setSearchParams({ tab: 'messages', conversation: existing.id }, { replace: true });
          return;
        }

        const [p1, p2] = user.id < peerId ? [user.id, peerId] : [peerId, user.id];
        const { data: created, error: createErr } = await supabase
          .from('conversations')
          .insert({
            participant_one_id: p1,
            participant_two_id: p2,
          })
          .select(
            '*, participant_one:profiles!conversations_participant_one_id_fkey(id, name, username, role, avatar_url), participant_two:profiles!conversations_participant_two_id_fkey(id, name, username, role, avatar_url)',
          )
          .single();

        if (createErr) throw createErr;
        const conv = created as Conversation;
        setConversations((prev) => [conv, ...prev.filter((c) => c.id !== conv.id)]);
        setActiveConversationId(conv.id);
        setTab('messages');
        setSearchParams({ tab: 'messages', conversation: conv.id }, { replace: true });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to start 1-to-1 conversation');
      }
    },
    [conversations, setSearchParams, user?.id],
  );

  useEffect(() => {
    if (!supabase || !user?.id) return;
    const channel = supabase
      .channel(`conversation-hides:${user.id}`)
      .on('postgres_changes', {
        event: 'DELETE',
        schema: 'public',
        table: 'conversation_hides',
        filter: `user_id=eq.${user.id}`,
      }, (payload) => {
        const removed = payload.old as { conversation_id?: string };
        if (removed.conversation_id) {
          setHiddenConversationIds((prev) => new Set([...prev].filter((id) => id !== removed.conversation_id)));
        }
      })
      .subscribe();
    return () => { void supabase?.removeChannel(channel); };
  }, [user?.id]);

  useEffect(() => {
    const peerParam = searchParams.get('peer');
    const tabParam = searchParams.get('tab') as CommunityTab | null;
    if (tabParam && ['communities', 'feed', 'students', 'messages'].includes(tabParam)) {
      setTab(tabParam);
    }
    if (peerParam && user?.id && !loading) {
      void openOrCreateDirectConversation(peerParam);
      // The peer conversation callback updates the URL once it has resolved.
    }
  }, [loading, openOrCreateDirectConversation, searchParams, setSearchParams, user?.id]);

  // Load messages for active 1-to-1 conversation
  useEffect(() => {
    if (!supabase || !activeConversationId || !user?.id) {
      setMessages([]);
      setHiddenMessageIds(new Set());
      return;
    }

    let cancelled = false;
    setMessages([]);
    setHiddenMessageIds(new Set());
    Promise.all([
      supabase.from('messages').select('*').eq('conversation_id', activeConversationId).order('created_at', { ascending: true }),
      supabase.from('message_hides').select('message_id').eq('conversation_id', activeConversationId).eq('user_id', user.id),
    ]).then(([messageResult, hiddenResult]) => {
      if (cancelled) return;
      if (messageResult.error) {
        setError(messageResult.error.message);
        return;
      }
      if (hiddenResult.error) {
        setError(hiddenResult.error.message);
        return;
      }
      setMessages((messageResult.data as Message[]) ?? []);
      setHiddenMessageIds(new Set((hiddenResult.data ?? []).map((row) => row.message_id)));
    });

    // Supabase Realtime subscription for messages, reactions and typing state
    let typingTimeout: ReturnType<typeof setTimeout> | null = null;
    const channel = supabase
      .channel(`messages:${activeConversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${activeConversationId}`,
        },
        (payload) => {
          const incoming = payload.new as Message;
          setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
        },
      )
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `conversation_id=eq.${activeConversationId}` }, (payload) => {
        const updated = payload.new as Message;
        setMessages((prev) => prev.map((message) => message.id === updated.id ? updated : message));
      })
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'message_hides', filter: `user_id=eq.${user.id}`,
      }, (payload) => {
        const hidden = payload.new as { message_id: string; conversation_id: string };
        if (hidden.conversation_id === activeConversationId) {
          setHiddenMessageIds((prev) => new Set([...prev, hidden.message_id]));
        }
      })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (payload?.userId === user?.id) return;
        setPeerTyping(payload?.typing === true);
        if (typingTimeout) clearTimeout(typingTimeout);
        if (payload?.typing === true) {
          typingTimeout = setTimeout(() => setPeerTyping(false), 1800);
        }
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'message_reactions' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const reaction = payload.new as { id: string; message_id: string; user_id: string; emoji: string };
            setMessageReactions((prev) => prev.some((item) => item.id === reaction.id) ? prev : [...prev, reaction]);
          } else if (payload.eventType === 'DELETE') {
            const removed = payload.old as { id?: string };
            if (removed.id) setMessageReactions((prev) => prev.filter((item) => item.id !== removed.id));
          }
        },
      )
      .subscribe();
    typingChannelRef.current = channel;

    return () => {
      cancelled = true;
      if (typingTimeout) clearTimeout(typingTimeout);
      typingChannelRef.current = null;
      setPeerTyping(false);
      void supabase?.removeChannel(channel);
    };
  }, [activeConversationId, user?.id]);

  useEffect(() => {
    const client = supabase;
    if (!client || messages.length === 0) {
      setMessageReactions([]);
      setAttachmentUrls({});
      return;
    }

    let cancelled = false;
    const ids = messages.map((message) => message.id);
    void client
      .from('message_reactions')
      .select('id, message_id, user_id, emoji')
      .in('message_id', ids)
      .then(({ data, error: reactionError }) => {
        if (cancelled) return;
        if (reactionError) {
          setError(reactionError.message);
          return;
        }
        setMessageReactions((data as Array<{ id: string; message_id: string; user_id: string; emoji: string }>) ?? []);
      });

    const attachments = messages.filter((message) => message.attachment_path);
    void Promise.all(attachments.map(async (message) => {
      const { data, error: urlError } = await client.storage
        .from('chat-media')
        .createSignedUrl(message.attachment_path!, 3600);
      if (urlError || !data?.signedUrl) return null;
      return [message.id, data.signedUrl] as const;
    })).then((entries) => {
      if (cancelled) return;
      setAttachmentUrls(Object.fromEntries(entries.filter((entry): entry is readonly [string, string] => entry !== null)));
    });

    return () => { cancelled = true; };
  }, [messages]);

  const handleToggleReaction = async (messageId: string, emoji: string) => {
    if (!supabase || !user?.id) return;
    const existing = messageReactions.find((reaction) =>
      reaction.message_id === messageId && reaction.user_id === user.id && reaction.emoji === emoji
    );
    if (existing) {
      const { error: deleteError } = await supabase.from('message_reactions').delete().eq('id', existing.id);
      if (deleteError) setError(deleteError.message);
      else setMessageReactions((prev) => prev.filter((reaction) => reaction.id !== existing.id));
      return;
    }
    const { data, error: insertError } = await supabase
      .from('message_reactions')
      .insert({ message_id: messageId, user_id: user.id, emoji })
      .select('id, message_id, user_id, emoji')
      .single();
    if (insertError) setError(insertError.message);
    else if (data) setMessageReactions((prev) => [...prev, data]);
  };

  const handleSendGif = async (gif: { slug: string; title: string; url: string }) => {
    if (!supabase || !user?.id || !activeConversationId) return;
    setSendingMsg(true);
    setError(null);
    let optimisticId: string | null = null;
    try {
      const conversationId = activeConversationId;
      optimisticId = 'optimistic-' + crypto.randomUUID();
      const optimisticMessage = {
        id: optimisticId,
        conversation_id: conversationId,
        sender_id: user.id,
        content: gif.title.trim() || 'GIF',
        message_type: 'gif',
        attachment_url: gif.url,
        attachment_provider: 'klipy',
        attachment_slug: gif.slug,
        reply_to_message_id: replyingTo?.id || null,
        created_at: new Date().toISOString(),
        is_deleted: false,
      } as Message;
      setMessages((prev) => [...prev, optimisticMessage]);
      setRecentGifs((previous) => {
        const next = [gif, ...previous.filter((item) => item.slug !== gif.slug)].slice(0, 12);
        try { localStorage.setItem('backbench:recent-gifs', JSON.stringify(next)); } catch { /* Storage may be unavailable. */ }
        return next;
      });
      setReplyingTo(null);
      setShowGifPicker(false);
      setGifQuery('');
      setGifResults([]);
      const { data, error: messageError } = await supabase.from('messages').insert({
        conversation_id: conversationId,
        sender_id: user.id,
        content: gif.title.trim() || 'GIF',
        message_type: 'gif',
        attachment_url: gif.url,
        attachment_provider: 'klipy',
        attachment_slug: gif.slug,
        reply_to_message_id: replyingTo?.id || null,
      }).select('*').single();
      if (messageError) throw messageError;
      if (data) setMessages((prev) => [...prev.filter((message) => message.id !== optimisticId && message.id !== data.id), data as Message]);
    } catch (err) {
      if (optimisticId) setMessages((prev) => prev.filter((message) => message.id !== optimisticId));
      setError(formatChatError(err, 'Unable to send GIF'));
    } finally {
      setSendingMsg(false);
    }
  };

  useEffect(() => {
    if (!showGifPicker) return;
    const appKey = import.meta.env.VITE_KLIPY_APP_KEY?.trim();
    if (!appKey) {
      setGifError('GIF search is not configured yet. Add VITE_KLIPY_APP_KEY to your environment.');
      return;
    }
    const query = gifQuery.trim();
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      setGifLoading(true);
      setGifError(null);
      try {
        const params = new URLSearchParams({
          page: '1',
          per_page: '24',
          ...(query ? { q: query } : {}),
          customer_id: user?.id || 'backbench',
          locale: 'in',
          content_filter: 'high',
          format_filter: 'gif',
        });
        const endpoint = query ? 'search' : 'trending';
        const response = await fetch(`https://api.klipy.com/api/v1/${encodeURIComponent(appKey)}/gifs/${endpoint}?${params.toString()}`, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (!response.ok) throw new Error('GIF search is temporarily unavailable.');
        const payload = await response.json() as { result?: boolean; data?: unknown };
        const root = payload.data ?? payload;
        const rows = Array.isArray(root)
          ? root
          : root && typeof root === 'object'
            ? Object.values(root as Record<string, unknown>).find(Array.isArray) as unknown[] | undefined
            : undefined;
        const findMediaUrl = (value: unknown): string | null => {
          if (typeof value === 'string') {
            try {
              const url = new URL(value);
              return url.protocol === 'https:' && ['static.klipy.com', 'static1.klipy.com', 'static2.klipy.com'].includes(url.hostname) ? value : null;
            } catch { return null; }
          }
          if (!value || typeof value !== 'object') return null;
          const entries = Object.entries(value as Record<string, unknown>);
          const preferred = ['gif', 'url', 'file', 'media', 'original', 'hd', 'large', 'src'];
          entries.sort(([a], [b]) => preferred.indexOf(a) - preferred.indexOf(b));
          for (const [, child] of entries) {
            const found = findMediaUrl(child);
            if (found) return found;
          }
          return null;
        };
        const results = (rows ?? []).flatMap((row, index) => {
          if (!row || typeof row !== 'object') return [];
          const item = row as Record<string, unknown>;
          const url = findMediaUrl(item);
          if (!url) return [];
          return [{
            slug: typeof item.slug === 'string' ? item.slug : typeof item.id === 'string' ? item.id : `klipy-${index}`,
            title: typeof item.title === 'string' ? item.title : typeof item.name === 'string' ? item.name : 'GIF',
            url,
          }];
        });
        setGifResults(results);
        if (!results.length && query) setGifError('No GIF results found. Try another search.');
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setGifError(err instanceof Error ? err.message : 'Unable to search GIFs.');
      } finally {
        if (!controller.signal.aborted) setGifLoading(false);
      }
    }, 350);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [gifQuery, showGifPicker, user?.id]);

  const handleSendImage = async (file: File) => {
    if (!supabase || !user?.id || !activeConversationId) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type) || file.size > 8 * 1024 * 1024) {
      setError('Choose a JPG, PNG, WebP or GIF smaller than 8 MB.');
      return;
    }
    setSendingMsg(true);
    setError(null);
    try {
      const extension = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'img';
      const path = `${activeConversationId}/${user.id}/${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabase.storage.from('chat-media').upload(path, file, {
        contentType: file.type,
        upsert: false,
      });
      if (uploadError) throw uploadError;
      const { error: messageError } = await supabase.from('messages').insert({
        conversation_id: activeConversationId,
        sender_id: user.id,
        content: file.name.trim() || 'Image',
        message_type: 'image',
        attachment_path: path,
        attachment_mime_type: file.type,
        attachment_name: file.name,
        attachment_size: file.size,
        reply_to_message_id: replyingTo?.id || null,
      });
      if (messageError) {
        await supabase.storage.from('chat-media').remove([path]);
        throw messageError;
      }
      setReplyingTo(null);
    } catch (err) {
      setError(formatChatError(err, 'Unable to send image'));
    } finally {
      setSendingMsg(false);
    }
  };

  useEffect(() => {
    const container = chatScrollRef.current;
    if (!container || !shouldAutoScrollRef.current) return;
    container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
  }, [messages.length, peerTyping]);

  useEffect(() => {
    shouldAutoScrollRef.current = true;
    const frame = requestAnimationFrame(() => {
      const container = chatScrollRef.current;
      if (container) container.scrollTo({ top: container.scrollHeight, behavior: 'auto' });
    });
    return () => cancelAnimationFrame(frame);
  }, [activeConversationId]);

  const commForm = useForm<z.infer<typeof communitySchema>>({
    resolver: zodResolver(communitySchema) as never,
  });

  const postForm = useForm<z.infer<typeof postSchema>>({
    resolver: zodResolver(postSchema) as never,
    defaultValues: { post_type: 'discussion' },
  });

  const handleCreateCommunity = async (values: z.infer<typeof communitySchema>) => {
    if (!supabase || !user?.id) return;
    setError(null);
    try {
      const { error: insertErr } = await supabase.from('communities').insert({
        name: values.name,
        description: values.description,
        college_id: values.college_id || null,
        whatsapp_link: values.whatsapp_link,
        created_by: user.id,
      });
      if (insertErr) throw insertErr;
      commForm.reset();
      setCommModalOpen(false);
      await loadCommunityData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create community');
    }
  };

  const handleCreatePost = async (values: z.infer<typeof postSchema>) => {
    if (!supabase || !user?.id) return;
    setError(null);
    try {
      const { error: insertErr } = await supabase.from('community_posts').insert({
        title: values.title,
        content: values.content,
        post_type: values.post_type,
        community_id: values.community_id || null,
        author_id: user.id,
      });
      if (insertErr) throw insertErr;
      postForm.reset();
      setPostModalOpen(false);
      await loadCommunityData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish post');
    }
  };

  const handleAddComment = async (postId: string) => {
    if (!supabase || !user?.id) return;
    const text = (commentDrafts[postId] || '').trim();
    if (!text) return;
    try {
      const { error: insertErr } = await supabase.from('community_comments').insert({
        post_id: postId,
        author_id: user.id,
        content: text,
      });
      if (insertErr) throw insertErr;
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
      await loadCommunityData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add comment');
    }
  };

  const handleToggleBlock = async (targetUserId: string) => {
    if (!supabase || !user?.id) return;
    const isBlocked = blocks.some((b) => b.blocked_id === targetUserId);
    try {
      if (isBlocked) {
        const { error: deleteError } = await supabase
          .from('blocks')
          .delete()
          .eq('blocker_id', user.id)
          .eq('blocked_id', targetUserId);
        if (deleteError) throw deleteError;
      } else {
        const { error: insertError } = await supabase.from('blocks').insert({
          blocker_id: user.id,
          blocked_id: targetUserId,
        });
        if (insertError) throw insertError;
        if (activeConversation) {
          const peerId = activeConversation.participant_one_id === user.id
            ? activeConversation.participant_two_id
            : activeConversation.participant_one_id;
          if (peerId === targetUserId) {
            setActiveConversationId(null);
            setSearchParams({ tab: 'messages' }, { replace: true });
          }
        }
      }
      await loadCommunityData();
    } catch (err) {
      setError(formatChatError(err, 'Unable to update block list'));
    }
  };

  const handleReportStudent = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase || !user?.id || !reportingStudent || !studentReportReason.trim()) return;
    setStudentReportSubmitting(true);
    setError(null);
    try {
      const { error: reportError } = await supabase.from('reports').insert({
        reporter_id: user.id,
        target_type: 'profile',
        target_id: reportingStudent.id,
        reason: studentReportReason.trim(),
      });
      if (reportError) {
        if (reportError.code === '23505') throw new Error('You already have an open report for this student.');
        throw reportError;
      }
      setReportingStudent(null);
      setStudentReportReason('');
    } catch (err) {
      setError(formatChatError(err, 'Unable to submit student report'));
    } finally {
      setStudentReportSubmitting(false);
    }
  };

  const handleReportPost = async (postId: string) => {
    if (!supabase || !user?.id) return;
    try {
      const { error: reportError } = await supabase.from('reports').insert({
        reporter_id: user.id,
        target_type: 'community_post',
        target_id: postId,
        reason: 'Reported by community member for review',
      });
      if (reportError) {
        if (reportError.code === '23505') throw new Error('You already have an open report for this post.');
        throw reportError;
      }
      setError(null);
    } catch (err) {
      setError(formatChatError(err, 'Unable to submit report'));
    }
  };

  const handleSendDirectMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user?.id || !activeConversationId || sendingMsg) return;
    const text = messageInput.trim();
    if (!text) return;

    const conversationId = activeConversationId;
    const replyId = replyingTo?.id || null;
    const optimisticId = 'optimistic-' + crypto.randomUUID();
    const optimisticMessage = {
      id: optimisticId,
      conversation_id: conversationId,
      sender_id: user.id,
      content: text,
      message_type: 'text',
      reply_to_message_id: replyId,
      created_at: new Date().toISOString(),
      is_deleted: false,
    } as Message;

    // Render immediately; persist and reconcile with Realtime.
    setMessages((prev) => [...prev, optimisticMessage]);
    setMessageInput('');
    setReplyingTo(null);
    setError(null);
    setSendingMsg(true);
    if (typingChannelRef.current) {
      void typingChannelRef.current.send({ type: 'broadcast', event: 'typing', payload: { userId: user.id, typing: false } });
    }

    try {
      const { data, error: sendErr } = await supabase.from('messages').insert({
        conversation_id: conversationId,
        sender_id: user.id,
        content: text,
        reply_to_message_id: replyId,
      }).select('*').single();
      if (sendErr) throw sendErr;
      if (data) {
        setMessages((prev) => [...prev.filter((message) => message.id !== optimisticId && message.id !== data.id), data as Message]);
      }
    } catch (err) {
      setMessages((prev) => prev.filter((message) => message.id !== optimisticId));
      setMessageInput((current) => current || text);
      setError(formatChatError(err, 'Unable to send message'));
    } finally {
      setSendingMsg(false);
    }
  };

  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.username.toLowerCase().includes(q) ||
        (s.colleges?.name || '').toLowerCase().includes(q) ||
        (s.branches?.code || '').toLowerCase().includes(q)
      );
    });
  }, [studentQuery, students]);

  const visibleConversations = useMemo(() => conversations.filter((conversation) => !hiddenConversationIds.has(conversation.id)), [conversations, hiddenConversationIds]);

  const activeConversation = conversations.find((c) => c.id === activeConversationId) ?? null;
  const visibleMessages = useMemo(() => messages.filter((message) => !hiddenMessageIds.has(message.id)), [messages, hiddenMessageIds]);

  const handleDeleteMessageForMe = async (message: Message) => {
    if (!supabase || !user?.id || hiddenMessageIds.has(message.id)) return;
    const { error: hideError } = await supabase.from('message_hides').insert({
      message_id: message.id, conversation_id: message.conversation_id, user_id: user.id,
    });
    if (hideError) { setError(hideError.message); return; }
    setHiddenMessageIds((prev) => new Set([...prev, message.id]));
    setMessageActionId(null);
  };

  const handleDeleteMessage = async (message: Message) => {
    if (!supabase || !user?.id || message.sender_id !== user.id || message.is_deleted) return;
    if (!window.confirm('Delete this message for everyone?')) return;
    const deletedAt = new Date().toISOString();
    const { error: deleteError } = await supabase.from('messages').update({
      is_deleted: true, deleted_at: deletedAt, deleted_by: user.id, content: 'This message was deleted', message_type: 'text',
      attachment_path: null, attachment_mime_type: null, attachment_name: null, attachment_size: null,
      attachment_url: null, attachment_provider: null, attachment_slug: null,
    }).eq('id', message.id).eq('sender_id', user.id).eq('is_deleted', false);
    if (deleteError) { setError(deleteError.message); return; }
    if (message.attachment_path) await supabase.storage.from('chat-media').remove([message.attachment_path]);
    setMessages((prev) => prev.map((item) => item.id === message.id ? {
      ...item, is_deleted: true, deleted_at: deletedAt, deleted_by: user.id, content: 'This message was deleted', message_type: 'text',
      attachment_path: null, attachment_mime_type: null, attachment_name: null, attachment_size: null,
      attachment_url: null, attachment_provider: null, attachment_slug: null,
    } : item));
    setMessageActionId(null);
  };

  const handleDeleteChat = async () => {
    if (!supabase || !user?.id || !activeConversation) return;
    if (!window.confirm('Delete this chat from your inbox? The other person will still have their messages.')) return;
    const { error: hideError } = await supabase.from('conversation_hides').insert({
      conversation_id: activeConversation.id, user_id: user.id,
    });
    if (hideError) { setError(hideError.message); return; }
    setHiddenConversationIds((prev) => new Set([...prev, activeConversation.id]));
    setChatMenuOpen(false);
    setActiveConversationId(null);
    setSearchParams({ tab: 'messages' }, { replace: true });
  };

  const handleForwardMessage = async (targetConversationId: string) => {
    if (!supabase || !user?.id || !forwardingMessage || forwardingMessage.is_deleted) return;
    const source = forwardingMessage;
    setSendingMsg(true);
    setError(null);
    try {
      let attachmentPath: string | null = null;
      let attachmentMimeType = source.attachment_mime_type || null;
      let attachmentName = source.attachment_name || null;
      let attachmentSize = source.attachment_size || null;
      if (source.message_type === 'image' && source.attachment_path) {
        const { data: blob, error: downloadError } = await supabase.storage.from('chat-media').download(source.attachment_path);
        if (downloadError || !blob) throw downloadError || new Error('Unable to read the original image.');
        attachmentMimeType = blob.type || attachmentMimeType || 'image/jpeg';
        attachmentName = attachmentName || 'Forwarded image';
        attachmentSize = blob.size;
        const extension = attachmentName.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'img';
        attachmentPath = `${targetConversationId}/${user.id}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage.from('chat-media').upload(attachmentPath, blob, { contentType: attachmentMimeType, upsert: false });
        if (uploadError) throw uploadError;
      }
      const { error: forwardError } = await supabase.from('messages').insert({
        conversation_id: targetConversationId, sender_id: user.id, content: source.content.trim() || (source.message_type === 'image' ? source.attachment_name?.trim() || 'Image' : source.message_type === 'gif' ? 'GIF' : 'Forwarded message'),
        message_type: source.message_type || 'text', attachment_path: attachmentPath,
        attachment_mime_type: attachmentMimeType, attachment_name: attachmentName, attachment_size: attachmentSize,
        attachment_url: source.message_type === 'gif' ? source.attachment_url : null,
        attachment_provider: source.message_type === 'gif' ? source.attachment_provider : null,
        attachment_slug: source.message_type === 'gif' ? source.attachment_slug : null,
        forwarded_from_message_id: source.id,
      });
      if (forwardError) {
        if (attachmentPath) await supabase.storage.from('chat-media').remove([attachmentPath]);
        throw forwardError;
      }
      setForwardingMessage(null);
      setMessageActionId(null);
    } catch (err) { setError(formatChatError(err, 'Unable to forward message')); }
    finally { setSendingMsg(false); }
  };
  const activePeer =
    activeConversation && user?.id
      ? activeConversation.participant_one_id === user.id
        ? activeConversation.participant_two
        : activeConversation.participant_one
      : null;

  return (
    <div className={activeConversation ? "flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-neutral-50" : "min-w-0 space-y-6"}>
      {user?.id && (
        <DirectCallManager
          userId={user.id}
          conversationId={activeConversation?.id || ''}
          peerId={activeConversation ? (activeConversation.participant_one_id === user.id ? activeConversation.participant_two_id : activeConversation.participant_one_id) : ''}
          peerName={activePeer?.name || 'Student'}
        />
      )}
      {!activeConversation && <PageHeader
        title="Community"
        description="Join official college WhatsApp groups, discuss in the feed, find peers, and chat 1-to-1."
        action={
          <div className="flex items-center gap-2">
            {tab === 'communities' && isAdmin && (
              <Dialog open={commModalOpen} onOpenChange={setCommModalOpen}>
                <DialogTrigger asChild>
                  <Button size="sm">
                    <Plus className="h-4 w-4" />
                    Add college group
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Add college WhatsApp community</DialogTitle>
                    <DialogDescription>
                      Provide an official WhatsApp group invite link for students to join externally.
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={commForm.handleSubmit(handleCreateCommunity)} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label>Community Name</Label>
                      <Input placeholder="IIT Delhi CSE Batch 2027" {...commForm.register('name')} />
                      <FormFieldError message={commForm.formState.errors.name?.message} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>College</Label>
                      <SearchableCombobox
                        value={commForm.watch('college_id') || ''}
                        onValueChange={(val) => commForm.setValue('college_id', val)}
                        options={colleges.map((c) => ({
                          value: c.id,
                          label: c.name,
                          subtitle: [c.code, c.city || c.district, c.type].filter(Boolean).join(' · '),
                          keywords: [c.code, c.city, c.district, c.type].filter(Boolean).join(' '),
                        }))}
                        placeholder="All / Multi-campus"
                        searchPlaceholder="Search college, city, or code..."
                        allowClear
                        clearLabel="All / Multi-campus"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>WhatsApp Group Invite Link</Label>
                      <Input
                        placeholder="https://chat.whatsapp.com/..."
                        {...commForm.register('whatsapp_link')}
                      />
                      <FormFieldError message={commForm.formState.errors.whatsapp_link?.message} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Description</Label>
                      <Textarea
                        placeholder="Course updates, exam reminders, and peer coordination..."
                        {...commForm.register('description')}
                      />
                      <FormFieldError message={commForm.formState.errors.description?.message} />
                    </div>
                    <DialogFooter>
                      <Button type="button" variant="outline" onClick={() => setCommModalOpen(false)}>
                        Cancel
                      </Button>
                      <Button type="submit" disabled={commForm.formState.isSubmitting}>
                        Save community
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            )}

            {tab === 'feed' && (
              <Dialog open={postModalOpen} onOpenChange={setPostModalOpen}>
                <DialogTrigger asChild>
                  <Button size="sm">
                    <Plus className="h-4 w-4" />
                    New post
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Create feed post</DialogTitle>
                    <DialogDescription>
                      Start an academic discussion, ask a doubt, or share a study tip.
                    </DialogDescription>
                  </DialogHeader>
                  <form onSubmit={postForm.handleSubmit(handleCreatePost)} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label>Title</Label>
                      <Input placeholder="Best reference for Dynamic Programming?" {...postForm.register('title')} />
                      <FormFieldError message={postForm.formState.errors.title?.message} />
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label>Category</Label>
                        <NativeSelect {...postForm.register('post_type')}>
                          <option value="discussion">Discussion</option>
                          <option value="question">Question</option>
                          <option value="resource">Resource</option>
                        </NativeSelect>
                      </div>
                      <div className="space-y-1.5">
                        <Label>College Community (optional)</Label>
                        <NativeSelect {...postForm.register('community_id')}>
                          <option value="">General Feed</option>
                          {communities.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </NativeSelect>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Body</Label>
                      <Textarea placeholder="Share full context..." {...postForm.register('content')} />
                      <FormFieldError message={postForm.formState.errors.content?.message} />
                    </div>
                    <DialogFooter>
                      <Button type="button" variant="outline" onClick={() => setPostModalOpen(false)}>
                        Cancel
                      </Button>
                      <Button type="submit" disabled={postForm.formState.isSubmitting}>
                        Publish post
                      </Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
            )}
          </div>
        }
      />}

      {error && <NoticeBanner tone="error" message={error} />}

      <Tabs
        className={activeConversation ? "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden" : "min-w-0"}
        value={tab}
        onValueChange={(v) => {
          const next = v as CommunityTab;
          setTab(next);
          setSearchParams({ tab: next }, { replace: true });
        }}
      >
        {!activeConversation && <TabsList className="w-full max-w-full flex-nowrap overflow-x-auto overscroll-x-contain touch-pan-x [scrollbar-width:none] sm:w-auto sm:flex-wrap">
          <TabsTrigger className="min-h-11" value="communities">College Communities</TabsTrigger>
          <TabsTrigger className="min-h-11" value="feed">Feed</TabsTrigger>
          <TabsTrigger className="min-h-11" value="students">Students</TabsTrigger>
          <TabsTrigger className="min-h-11" value="messages">Messages</TabsTrigger>
        </TabsList>}

        {/* College Communities (External WhatsApp links managed by admins) */}
        <TabsContent value="communities">
          {loading ? (
            <ListSkeleton />
          ) : communities.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No college communities added yet"
              description="Admins can publish verified WhatsApp group invite links for each college."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {communities.map((comm) => (
                <Card key={comm.id}>
                  <CardHeader className="pb-2">
                    <CardTitle>{comm.name}</CardTitle>
                    <CardDescription>
                      {comm.colleges?.name || 'Cross-campus Community'} · External WhatsApp Group
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <p className="text-sm text-neutral-600">{comm.description}</p>
                    <div className="flex items-center justify-between pt-2 border-t border-neutral-100">
                      <span className="text-xs text-neutral-400">Admin-verified link</span>
                      {isSafeHttpUrl(comm.whatsapp_link) && (
                        <Button size="sm" asChild>
                          <a href={comm.whatsapp_link} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="h-3.5 w-3.5" />
                            Join WhatsApp Group
                          </a>
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Academic Feed */}
        <TabsContent value="feed">
          {loading ? (
            <ListSkeleton />
          ) : posts.length === 0 ? (
            <EmptyState
              icon={MessageSquare}
              title="No posts in the feed yet"
              description="Start a conversation or ask a question to collaborate with peers."
            />
          ) : (
            <div className="space-y-4">
              {posts.map((post) => {
                const postComments = commentsByPost[post.id] ?? [];
                return (
                  <Card key={post.id}>
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <CardTitle>{post.title}</CardTitle>
                          <CardDescription>
                            {post.profiles?.name || 'Student'} (@{post.profiles?.username || 'user'}) ·{' '}
                            {post.post_type} · {formatShortDate(post.created_at)}
                          </CardDescription>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleReportPost(post.id)}
                          className="rounded-md p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-900"
                          title="Report post"
                        >
                          <Flag className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <p className="text-sm text-neutral-700 whitespace-pre-line leading-relaxed">
                        {post.content}
                      </p>

                      {/* Comments */}
                      <div className="pt-3 border-t border-neutral-100 space-y-3">
                        {postComments.length > 0 && (
                          <div className="space-y-2">
                            {postComments.map((c) => (
                              <div
                                key={c.id}
                                className="rounded-lg bg-neutral-50 border border-neutral-200/70 px-3 py-2 text-xs"
                              >
                                <span className="font-semibold text-neutral-900">
                                  {c.profiles?.name || 'Peer'}
                                </span>{' '}
                                <span className="text-neutral-400">
                                  · {formatShortDate(c.created_at)}
                                </span>
                                <p className="mt-1 text-neutral-700 text-sm">{c.content}</p>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="flex gap-2">
                          <Input
                            value={commentDrafts[post.id] || ''}
                            onChange={(e) =>
                              setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                            }
                            placeholder="Write a reply..."
                            className="h-9 text-xs"
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleAddComment(post.id)}
                          >
                            Reply
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Students Directory */}
        <TabsContent value="students" className="space-y-4">
          <div className="relative max-w-md">
            <Search className="h-4 w-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={studentQuery}
              onChange={(e) => setStudentQuery(e.target.value)}
              placeholder="Search students by name, username, college, or branch..."
              className="pl-9"
            />
          </div>

          {loading ? (
            <ListSkeleton />
          ) : filteredStudents.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No matching students"
              description="Try another search term."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {filteredStudents.map((stud) => {
                const isBlocked = blocks.some((b) => b.blocked_id === stud.id);
                return (
                  <Card key={stud.id}>
                    <CardContent className="p-5 space-y-4">
                      <div className="flex items-start gap-3">
                        <Avatar className="h-10 w-10">
                          {stud.avatar_url && <AvatarImage src={stud.avatar_url} alt={stud.name} />}
                          <AvatarFallback>{getInitials(stud.name)}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-neutral-950 truncate">
                            {stud.name}
                          </p>
                          <p className="text-xs text-neutral-500 truncate">
                            @{stud.username} · {stud.role}
                          </p>
                          <p className="text-xs text-neutral-500 truncate mt-0.5">
                            {[
                              stud.colleges?.short_name || stud.colleges?.name,
                              stud.branches?.code,
                              stud.semesters?.label,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                      </div>

                      {stud.id !== user?.id && (
                        <div className="flex items-center justify-between gap-2 pt-3 border-t border-neutral-100">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isBlocked}
                            onClick={() => openOrCreateDirectConversation(stud.id)}
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            Message
                          </Button>
                          <div className="flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setStudentReportReason('');
                                setReportingStudent(stud);
                              }}
                              aria-label={`Report ${stud.name}`}
                            >
                              <Flag className="h-3.5 w-3.5" />
                              Report
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => void handleToggleBlock(stud.id)}
                            >
                              <Ban className="h-3.5 w-3.5" />
                              {isBlocked ? 'Unblock' : 'Block'}
                            </Button>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <Dialog open={Boolean(reportingStudent)} onOpenChange={(open) => {
          if (!open && !studentReportSubmitting) {
            setReportingStudent(null);
            setStudentReportReason('');
          }
        }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Report student</DialogTitle>
              <DialogDescription>
                Report {reportingStudent?.name || 'this student'} for harassment, impersonation,
                inappropriate contact, safety concerns, or another community issue. Reports are
                sent to the moderation team for review.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleReportStudent} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="student-report-reason">What happened?</Label>
                <Textarea
                  id="student-report-reason"
                  value={studentReportReason}
                  onChange={(event) => setStudentReportReason(event.target.value)}
                  placeholder="Describe the behaviour and include relevant context. Do not include passwords or unnecessary sensitive information."
                  maxLength={2000}
                  required
                />
                <p className="text-xs text-neutral-500 text-right">{studentReportReason.length}/2000</p>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setReportingStudent(null)} disabled={studentReportSubmitting}>
                  Cancel
                </Button>
                <Button type="submit" disabled={studentReportSubmitting || !studentReportReason.trim()}>
                  {studentReportSubmitting ? 'Submitting...' : 'Submit report'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Native 1-to-1 Messaging ONLY (Supabase Realtime) */}
        <TabsContent value="messages" className={activeConversation ? "mt-0 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden" : "min-w-0"}>
          <div className={activeConversation ? "flex h-full min-h-0 min-w-0 flex-1 flex-col" : "w-full min-w-0"}>
            {/* Chat list is shown on its own until a conversation is selected. */}
            {!activeConversation && <Card className="flex w-full max-w-3xl flex-col overflow-hidden rounded-2xl border-neutral-200 shadow-sm">
              <CardHeader className="pb-3 border-b border-neutral-100">
                <CardTitle className="text-sm">Direct Messages (1-to-1)</CardTitle>
                <CardDescription>Private peer and mentor conversations</CardDescription>
              </CardHeader>
              <CardContent className="p-2 flex-1 overflow-y-auto">
                {visibleConversations.length === 0 ? (
                  <p className="text-xs text-neutral-500 p-4 text-center">
                    No conversations yet. Select a peer in Students or Guidance to message them.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {visibleConversations.map((conv) => {
                      const peer =
                        conv.participant_one_id === user?.id
                          ? conv.participant_two
                          : conv.participant_one;
                      const isActive = conv.id === activeConversationId;
                      return (
                        <button
                          key={conv.id}
                          type="button"
                          onClick={() => {
                            setActiveConversationId(conv.id);
                            setReplyingTo(null);
                            setMessageActionId(null);
                            setChatMenuOpen(false);
                            setSearchParams({ tab: "messages", conversation: conv.id }, { replace: true });
                          }}
                          className={`flex min-h-16 w-full min-w-0 items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-inset ${
                            isActive
                              ? 'bg-neutral-900 text-white'
                              : 'hover:bg-neutral-100 text-neutral-900'
                          }`}
                        >
                          <Avatar className="h-11 w-11 shrink-0">
                            {peer?.avatar_url && (
                              <AvatarImage src={peer.avatar_url} alt={peer.name || 'Peer'} />
                            )}
                            <AvatarFallback>{getInitials(peer?.name)}</AvatarFallback>
                          </Avatar>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold truncate">
                              {peer?.name || 'Student'}
                            </p>
                            <p
                              className={`text-[11px] truncate ${
                                isActive ? 'text-neutral-300' : 'text-neutral-500'
                              }`}
                            >
                              @{peer?.username || 'user'} · {formatShortDate(conv.last_message_at)}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>}

            {/* The selected conversation takes over the full screen. */}
            {activeConversation && <Card className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-none border-0 bg-white p-0 shadow-none">
                <>
                  <CardHeader className="flex min-h-16 shrink-0 flex-row items-center gap-2 border-b border-neutral-200 bg-white px-3 py-2 sm:px-4">
                    <Button type="button" size="icon" variant="ghost" className="min-h-11 min-w-11" aria-label="Back to conversations"
                      onClick={() => {
                        setActiveConversationId(null);
                        setSearchParams({ tab: "messages" }, { replace: true });
                        setShowEmojiPicker(false);
                        setShowGifPicker(false);
                        setReactionPickerMessageId(null);
                        setReplyingTo(null);
                        setChatMenuOpen(false);
                      }}>
                      <ArrowLeft className="h-5 w-5" />
                    </Button>
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <Avatar className="h-8 w-8">
                        {activePeer?.avatar_url && (
                          <AvatarImage src={activePeer.avatar_url} alt={activePeer.name} />
                        )}
                        <AvatarFallback>{getInitials(activePeer?.name)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-neutral-950">
                          {activePeer?.name || 'Student'}
                        </p>
                        <p className="truncate text-xs text-neutral-500">
                          @{activePeer?.username || 'user'} · {activePeer?.role || 'student'}
                        </p>
                      </div>
                    </div>
                    <div id="direct-chat-call-controls" className="ml-auto flex shrink-0 items-center gap-1" />
                    <div data-chat-popover className="relative shrink-0">
                      <Button type="button" size="icon" variant="ghost" className="min-h-11 min-w-11" aria-label="Chat options" onClick={() => setChatMenuOpen((open) => !open)}><MoreVertical className="h-5 w-5" /></Button>
                      {chatMenuOpen && <div className="absolute right-0 top-full z-40 mt-1 w-44 rounded-xl border border-neutral-200 bg-white p-1 shadow-xl">
                        <button type="button" onClick={() => void handleDeleteChat()} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50"><Trash2 className="h-4 w-4" /> Delete chat</button>
                      </div>}
                    </div>
                  </CardHeader>

                  <CardContent ref={chatScrollRef} onScroll={(event) => {
                    const el = event.currentTarget;
                    shouldAutoScrollRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
                  }} className="min-h-0 min-w-0 flex-1 touch-pan-y overscroll-y-contain overflow-x-hidden overflow-y-auto space-y-2 bg-neutral-50 px-3 py-4 sm:px-5 [-webkit-overflow-scrolling:touch]">
                    {visibleMessages.length === 0 ? (
                      <p className="text-xs text-neutral-500 text-center py-8">
                        Start your 1-to-1 conversation below.
                      </p>
                    ) : (
                      visibleMessages.map((msg) => {
                        const isMine = msg.sender_id === user?.id;
                        return (
                          <div
                            key={msg.id}
                            onContextMenu={(event) => { event.preventDefault(); setMessageActionId(msg.id); }}
                            onTouchStart={(event) => {
                              messageTouchStartRef.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
                              longPressTimerRef.current = setTimeout(() => setMessageActionId(msg.id), 500);
                            }}
                            onTouchEnd={(event) => {
                              if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
                              const start = messageTouchStartRef.current;
                              const dx = start ? event.changedTouches[0].clientX - start.x : 0;
                              const dy = start ? event.changedTouches[0].clientY - start.y : 0;
                              if (dx > 64 && Math.abs(dx) > Math.abs(dy) * 1.3 && !msg.is_deleted) setReplyingTo(msg);
                              messageTouchStartRef.current = null;
                            }}
                            onTouchMove={() => { if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current); }}
                            className={`group flex min-w-0 px-0.5 ${isMine ? 'justify-end' : 'justify-start'}`}
                          >
                            <div
                              className={`w-fit min-w-0 max-w-[min(88%,42rem)] break-words rounded-xl px-2.5 py-1.5 text-[13px] shadow-none [overflow-wrap:anywhere] sm:max-w-[78%] ${isMine ? 'bg-neutral-900 text-white' : 'border border-neutral-200 bg-white text-neutral-950'}`}
                            >
                              {msg.is_deleted ? (
                                <p className="italic text-neutral-400">This message was deleted</p>
                              ) : (
                                <>
                                  {msg.reply_to_message_id && (() => {
                                    const replied = messages.find((item) => item.id === msg.reply_to_message_id);
                                    return <div className="mb-1 border-l border-neutral-300 pl-2 text-xs text-neutral-500">
                                      <p className="font-semibold">{replied?.sender_id === user?.id ? 'You' : activePeer?.name || 'Reply'}</p>
                                      <p className="line-clamp-2">{!replied || replied.is_deleted ? 'This message was deleted' : replied.content || (replied.message_type === 'image' ? 'Photo' : 'Attachment')}</p>
                                    </div>;
                                  })()}
                                  {msg.forwarded_from_message_id && <p className="mb-1 text-[10px] italic text-neutral-400">Forwarded</p>}
                                  {msg.message_type === 'gif' && msg.attachment_url ? (
                                <div className="space-y-1">
                                  <img src={msg.attachment_url} alt={msg.content || 'Shared GIF'} loading="lazy" className="max-h-64 max-w-full rounded-lg object-contain" />

                                </div>
                              ) : msg.message_type === 'image' && attachmentUrls[msg.id] ? (
                                <a href={attachmentUrls[msg.id]} target="_blank" rel="noreferrer" className="block">
                                  <img src={attachmentUrls[msg.id]} alt={msg.attachment_name || 'Shared image'} loading="lazy" className="max-h-64 max-w-full rounded-lg object-contain" />
                                </a>
                              ) : (
                                <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                              )}
                                </>
                              )}
                              {!msg.is_deleted && <div className="mt-1 flex flex-wrap gap-1">
                                {Object.entries(messageReactions.filter((reaction) => reaction.message_id === msg.id).reduce<Record<string, { count: number; mine: boolean }>>((acc, reaction) => {
                                  acc[reaction.emoji] ??= { count: 0, mine: false };
                                  acc[reaction.emoji].count += 1;
                                  if (reaction.user_id === user?.id) acc[reaction.emoji].mine = true;
                                  return acc;
                                }, {})).map(([emoji, summary]) => (
                                  <button key={emoji} type="button" onClick={() => void handleToggleReaction(msg.id, emoji)} className={`inline-flex min-h-7 min-w-7 items-center justify-center rounded-full border px-2 py-0.5 text-[11px] ${summary.mine ? 'border-neutral-900 bg-neutral-200' : 'border-neutral-200 bg-white/80'}`} aria-label={`${emoji} reaction, ${summary.count} total`}>
                                    {emoji} {summary.count}
                                  </button>
                                ))}
                                <div data-chat-popover className="relative">
                                  <button type="button" onClick={() => setReactionPickerMessageId((current) => current === msg.id ? null : msg.id)} className="inline-flex h-7 w-7 items-center justify-center rounded-full text-xs text-neutral-500 hover:bg-neutral-200 hover:text-neutral-900" aria-label="React to message">＋</button>
                                  {reactionPickerMessageId === msg.id && (
                                    <div className="absolute bottom-full right-0 z-20 flex gap-1 rounded-full border border-neutral-200 bg-white p-1 shadow-md sm:left-0 sm:right-auto">
                                      {['👍', '❤️', '😂', '😮', '😢', '🙌'].map((emoji) => (
                                        <button key={emoji} type="button" onClick={() => { void handleToggleReaction(msg.id, emoji); setReactionPickerMessageId(null); }} className="flex h-8 w-8 items-center justify-center rounded-full p-1 text-base hover:bg-neutral-100" aria-label={`React ${emoji}`}>{emoji}</button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>}
                              {!msg.is_deleted && <div className={`chat-message-actions mt-1 flex flex-wrap items-center gap-0.5 transition-opacity ${messageActionId === msg.id ? "opacity-100" : "opacity-0 pointer-events-none"}`}>
                                <button type="button" onClick={() => { setReplyingTo(msg); setMessageActionId(null); }} className="flex h-7 items-center gap-1 rounded-md px-1.5 text-[10px] hover:bg-black/5" title="Reply" aria-label="Reply"><Reply className="inline h-3 w-3" /> Reply</button>
                                <button type="button" onClick={() => { setForwardingMessage(msg); setMessageActionId(null); }} className="flex h-7 items-center gap-1 rounded-md px-1.5 text-[10px] hover:bg-black/5" title="Forward" aria-label="Forward"><Forward className="inline h-3 w-3" /> Forward</button>
                                <button type="button" onClick={() => void handleDeleteMessageForMe(msg)} className="flex h-7 items-center gap-1 rounded-md px-1.5 text-[10px] text-red-600 hover:bg-red-50" title="Delete for me" aria-label="Delete for me"><Trash2 className="inline h-3 w-3" /> Delete for me</button>
                                {isMine && <button type="button" onClick={() => void handleDeleteMessage(msg)} className="flex h-7 items-center gap-1 rounded-md px-1.5 text-[10px] text-red-600 hover:bg-red-50" title="Delete for everyone" aria-label="Delete for everyone"><Trash2 className="inline h-3 w-3" /> Delete for everyone</button>}
                              </div>}
                              <p
                                className="mt-0.5 text-[9px] tabular-nums text-neutral-400"
                              >
                                {formatDateTime(msg.created_at)}
                              </p>
                            </div>
                          </div>
                        );
                      })
                    )}
                    {peerTyping && (
                      <p className="px-2 text-xs text-neutral-500" aria-live="polite">{activePeer?.name || 'Peer'} is typing…</p>
                    )}
                   </CardContent>

                  <form
                    onSubmit={handleSendDirectMessage}
                    className="z-20 shrink-0 min-w-0 border-t border-neutral-200 bg-white px-2 py-2 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-4"
                  >
                    {replyingTo && <div className="flex items-center justify-between rounded-lg border-l-2 border-neutral-900 bg-neutral-50 px-3 py-2 text-xs">
                      <div className="min-w-0"><p className="font-semibold">Replying to {replyingTo.sender_id === user?.id ? 'yourself' : activePeer?.name || 'peer'}</p><p className="truncate text-neutral-500">{replyingTo.content || (replyingTo.message_type === 'image' ? 'Photo' : 'Attachment')}</p></div>
                      <button type="button" onClick={() => setReplyingTo(null)} className="ml-2 flex min-h-11 min-w-11 items-center justify-center rounded p-1 hover:bg-neutral-200" aria-label="Cancel reply">×</button>
                    </div>}
                    <div className="flex min-w-0 items-center gap-1 px-0.5 py-1 sm:gap-2">
                    <div data-chat-popover className="relative order-3 shrink-0">
                      <Button type="button" size="icon" variant="ghost" className="h-11 w-11 rounded-full touch-manipulation" aria-label="Insert emoji" onClick={() => setShowEmojiPicker((open) => !open)}>
                        <Smile className="h-5 w-5" />
                      </Button>
                      {showEmojiPicker && (
                        <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-2 z-[100] flex max-h-[min(55dvh,420px)] w-[min(320px,calc(100vw-1rem))] flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white p-2 shadow-xl">
                          <div className="relative mb-2 shrink-0">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                            <Input autoFocus value={emojiQuery} onChange={(event) => setEmojiQuery(event.target.value)} placeholder="Search emojis…" aria-label="Search emojis" className="h-9 rounded-lg pl-9 text-sm" />
                          </div>
                          <div className="grid min-h-0 grid-cols-6 gap-1 overflow-y-auto overscroll-contain sm:grid-cols-8 [-webkit-overflow-scrolling:touch]">
                            {[
                              ['😀','grinning'],['😃','smiley'],['😄','smile'],['😁','grin'],['😆','laugh'],['😅','sweat smile'],['🤣','rofl'],['😂','joy tears'],['🙂','slight smile'],['🙃','upside down'],['😉','wink'],['😊','blush'],['😍','heart eyes'],['🥰','hearts'],['😘','kiss'],['😗','kiss'],['😎','cool'],['🤓','nerd'],['🥳','party'],['😭','sob'],['😢','cry'],['😡','angry'],['🤬','rage'],['😱','scream'],['🤔','think'],['🤫','shush'],['🤗','hug'],['🫡','salute'],['🙏','pray'],['👏','clap'],['🙌','celebrate'],['👍','thumbs up'],['👎','thumbs down'],['❤️','heart'],['🧡','orange heart'],['💛','yellow heart'],['💚','green heart'],['💙','blue heart'],['💜','purple heart'],['🖤','black heart'],['💔','broken heart'],['🔥','fire'],['✨','sparkles'],['⭐','star'],['🌟','glowing star'],['💯','hundred'],['🎉','party popper'],['🎊','confetti'],['💪','strong'],['🤝','handshake'],['💡','idea'],['📚','books'],['🚀','rocket'],['💻','laptop'],['🎓','graduation'],['☕','coffee'],['🍕','pizza'],['🍔','burger'],['🍟','fries'],['🍰','cake'],['⚽','football'],['🏏','cricket'],['🎮','gaming'],['🎵','music'],['🌈','rainbow'],['☀️','sun'],['🌙','moon'],['🐶','dog'],['🐱','cat'],['🐼','panda'],['🦋','butterfly'],['🌸','flower'],['🍀','clover'],['💐','bouquet'],['🎁','gift'],['🏆','trophy'],['🥇','medal'],['💸','money'],['💰','cash'],['👀','eyes'],['💬','speech'],['✅','check'],['❌','cross'],['⚡','lightning'],['💤','sleep'],['🤦','facepalm'],['🤷','shrug'],['🫶','heart hands'],['🫠','melting'],['🥹','holding tears'],['😴','sleeping'],['🤯','mind blown'],['🤩','star struck'],['😇','angel'],['🤢','nauseated'],['🥶','cold'],['🥵','hot']
                            ].filter(([emoji, name]) => !emojiQuery.trim() || (emoji + ' ' + name).toLowerCase().includes(emojiQuery.trim().toLowerCase())).map(([emoji, name]) => (
                              <button key={emoji} type="button" onClick={() => { setMessageInput((value) => value + emoji); setShowEmojiPicker(false); setEmojiQuery(''); }} className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-xl hover:bg-neutral-100 active:bg-neutral-200" aria-label={`Insert ${name}`} title={name}>{emoji}</button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                    <label className="order-1 inline-flex h-11 w-11 shrink-0 touch-manipulation cursor-pointer items-center justify-center rounded-full text-neutral-700 hover:bg-neutral-100 active:bg-neutral-200" title="Attach image" aria-label="Attach image">
                      <ImagePlus className="h-4 w-4" />
                      <input type="file" accept="image/*" className="sr-only" disabled={sendingMsg} onChange={(event) => { const file = event.target.files?.[0]; if (file) void handleSendImage(file); event.currentTarget.value = ''; }} />
                    </label>
                    <div className="relative order-4 shrink-0">
                      <Button type="button" size="icon" variant="ghost" className="h-11 w-11 shrink-0 rounded-full touch-manipulation" aria-label="Search GIFs" onClick={() => setShowGifPicker((open) => !open)} disabled={sendingMsg}>
                        <Film className="h-5 w-5" />
                      </Button>
                      {showGifPicker && (
                        <Dialog open={showGifPicker} onOpenChange={setShowGifPicker}>
                          <DialogContent data-chat-popover className="fixed left-1/2 top-1/2 z-[90] flex max-h-[min(72dvh,520px)] w-[min(94vw,420px)] -translate-x-1/2 -translate-y-1/2 flex-col gap-0 overflow-hidden rounded-xl border-0 bg-white p-0 shadow-xl">
                            <DialogHeader className="shrink-0 px-3 pb-1 pt-2.5 text-left">
                              <DialogTitle className="text-sm">GIFs</DialogTitle>
                              <DialogDescription className="text-[11px]">Search and tap to send</DialogDescription>
                            </DialogHeader>
                            <div className="shrink-0 px-3 py-2">
                              <div className="relative">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                                <Input autoFocus value={gifQuery} onChange={(event) => setGifQuery(event.target.value)} placeholder="Search GIFs…" aria-label="Search KLIPY GIFs" className="h-9 rounded-lg pl-9 text-sm" />
                              </div>
                            </div>
                            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
                              {!gifQuery.trim() && recentGifs.length > 0 && (
                                <section className="mb-3">
                                  <p className="mb-2 px-0.5 text-xs font-semibold text-neutral-600">Recently used</p>
                                  <div className="grid grid-cols-3 gap-1.5">
                                    {recentGifs.map((gif) => <button key={gif.slug} type="button" onClick={() => void handleSendGif(gif)} disabled={sendingMsg} className="group relative min-h-16 overflow-hidden rounded-md bg-neutral-100 text-left disabled:opacity-50" aria-label={`Send recently used GIF: ${gif.title}`}><img src={gif.url} alt={gif.title} loading="lazy" className="aspect-[4/3] h-full w-full object-cover" /><span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-2 pb-2 pt-5 text-[11px] text-white">{gif.title}</span></button>)}
                                  </div>
                                </section>
                              )}
                              <p className="mb-2 px-0.5 text-xs font-semibold text-neutral-600">{gifQuery.trim() ? 'Search results' : 'Trending GIFs'}</p>
                              {gifLoading && <p className="py-4 text-center text-sm text-neutral-500">{gifQuery.trim() ? 'Searching GIFs…' : 'Loading GIFs…'}</p>}
                              {gifError && <p role="alert" className="py-4 text-center text-sm text-red-600">{gifError}</p>}
                              {!gifLoading && !gifError && gifQuery.trim() && gifResults.length === 0 && <p className="py-8 text-center text-sm text-neutral-500">No GIFs found. Try another search.</p>}
                              <div className="grid grid-cols-3 gap-1.5">
                                {gifResults.map((gif) => (
                                  <button key={gif.slug} type="button" onClick={() => void handleSendGif(gif)} disabled={sendingMsg} className="group relative min-h-16 overflow-hidden rounded-md bg-neutral-100 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 disabled:opacity-50" aria-label={`Send GIF: ${gif.title}`}>
                                    <img src={gif.url} alt={gif.title} loading="lazy" className="aspect-[4/3] h-full w-full object-cover" />
                                    <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-2 pb-2 pt-5 text-[11px] font-medium text-white">{gif.title}</span>
                                  </button>
                                ))}
                              </div>
                            </div>
                            
                          </DialogContent>
                        </Dialog>
                      )}
                    </div>
                    <Input
                      className="order-2 h-11 min-w-0 flex-1 basis-0 rounded-full border-neutral-200 bg-neutral-50 px-4 text-base focus-visible:ring-1"
                      value={messageInput}
                      onChange={(e) => {
                        const nextValue = e.target.value;
                        setMessageInput(nextValue);
                        if (typingChannelRef.current && user?.id) {
                          void typingChannelRef.current.send({
                            type: 'broadcast',
                            event: 'typing',
                            payload: { userId: user.id, typing: Boolean(nextValue.trim()) },
                          });
                        }
                      }}
                      placeholder="Write a message..."
                      disabled={sendingMsg}
                    />
                    <Button type="submit" size="icon" className="order-5 h-11 w-11 min-w-11 shrink-0 rounded-full touch-manipulation" aria-label="Send message" disabled={sendingMsg || !messageInput.trim()}>
                      <Send className="h-4 w-4" />
                     </Button>
                    </div>
                  </form>
                </>
            </Card>}
          </div>
        </TabsContent>
      </Tabs>
      <Dialog open={Boolean(forwardingMessage)} onOpenChange={(open) => { if (!open) setForwardingMessage(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Forward message</DialogTitle><DialogDescription>Choose a conversation to forward this message to.</DialogDescription></DialogHeader>
          <div className="max-h-72 space-y-1 overflow-y-auto">
            {visibleConversations.filter((conversation) => conversation.id !== activeConversationId).map((conversation) => {
              const peer = conversation.participant_one_id === user?.id ? conversation.participant_two : conversation.participant_one;
              return <button key={conversation.id} type="button" disabled={sendingMsg} onClick={() => void handleForwardMessage(conversation.id)} className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-neutral-100 disabled:opacity-50">
                <Avatar className="h-9 w-9"><AvatarImage src={peer?.avatar_url || undefined} /><AvatarFallback>{getInitials(peer?.name)}</AvatarFallback></Avatar>
                <span className="truncate text-sm font-medium">{peer?.name || 'Student'}</span>
              </button>;
            })}
            {visibleConversations.filter((conversation) => conversation.id !== activeConversationId).length === 0 && <p className="py-5 text-center text-xs text-neutral-500">No other chats available to forward to.</p>}
          </div>
          <DialogFooter><Button type="button" variant="outline" onClick={() => setForwardingMessage(null)}>Cancel</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}