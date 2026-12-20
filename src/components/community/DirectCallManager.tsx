import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  CameraOff,
  Clock3,
  Mic,
  MicOff,
  Phone,
  PhoneIncoming,
  PhoneOff,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { supabase } from '@/src/lib/supabase';

type CallType = 'audio' | 'video';
type CallStatus = 'ringing' | 'active' | 'ended' | 'missed' | 'rejected';
type CallSession = {
  id: string;
  conversation_id: string;
  caller_id: string;
  callee_id: string;
  call_type: CallType;
  status: CallStatus;
  room_name: string;
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
};

type Props = {
  userId: string;
  conversationId: string;
  peerId?: string;
  peerName?: string;
  controlsTargetId?: string;
};

const LIVEKIT_CLIENT_URL = 'https://esm.sh/livekit-client@2.15.6';

function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function formatCallTime(value: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    day: 'numeric',
    month: 'short',
  }).format(new Date(value));
}

export function DirectCallManager({ userId, conversationId, peerId, peerName, controlsTargetId = 'direct-chat-call-controls' }: Props) {
  const [activeCall, setActiveCall] = useState<CallSession | null>(null);
  const [callHistory, setCallHistory] = useState<CallSession[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [connectionState, setConnectionState] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const [callError, setCallError] = useState<string | null>(null);
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [speakerEnabled, setSpeakerEnabled] = useState(true);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [resolvedPeerName, setResolvedPeerName] = useState<string | null>(null);
  const [controlsTarget, setControlsTarget] = useState<HTMLElement | null>(null);
  const roomRef = useRef<any>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLDivElement | null>(null);
  const remoteAudioRef = useRef<HTMLDivElement | null>(null);
  const terminalTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeCallRef = useRef<CallSession | null>(null);
  activeCallRef.current = activeCall;
  const conversationIdRef = useRef(conversationId);
  conversationIdRef.current = conversationId;

  useEffect(() => {
    setControlsTarget(document.getElementById(controlsTargetId));
  }, [controlsTargetId, conversationId]);

  const refreshHistory = useCallback(async () => {
    if (!supabase || !conversationId) { setCallHistory([]); return; }
    const { data } = await supabase
      .from('call_sessions')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false })
      .limit(8);
    if (data) setCallHistory(data as CallSession[]);
  }, [conversationId]);

  useEffect(() => { void refreshHistory(); }, [refreshHistory]);

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;

    const loadPending = async () => {
      const { data } = await supabase!
        .from('call_sessions')
        .select('*')
        .or(`caller_id.eq.${userId},callee_id.eq.${userId}`)
        .in('status', ['ringing', 'active'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!cancelled && data) setActiveCall((current) => current ?? data as CallSession);
    };

    void loadPending();

    const channel = supabase
      .channel(`direct-calls:${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'call_sessions' }, (payload) => {
        const row = (payload.new ?? payload.old) as CallSession;
        if (!row?.id) return;

        if (payload.eventType === 'INSERT' && (row.callee_id === userId || row.caller_id === userId) && ['ringing', 'active'].includes(row.status)) {
          setActiveCall((current) => current ?? row);
        }

        if (payload.eventType === 'UPDATE') {
          setActiveCall((current) => current?.id === row.id ? row : current);
          if (['ended', 'missed', 'rejected'].includes(row.status)) {
            if (terminalTimerRef.current) clearTimeout(terminalTimerRef.current);
            terminalTimerRef.current = setTimeout(() => {
              setActiveCall((current) => current?.id === row.id ? null : current);
              setConnectionState('idle');
            }, 2200);
          }
        }

        if (row.conversation_id === conversationIdRef.current) {
          void supabase?.from('call_sessions').select('*').eq('conversation_id', row.conversation_id).order('created_at', { ascending: false }).limit(8).then(({ data }) => { if (data) setCallHistory(data as CallSession[]); });
        }
      })
      .subscribe();

    return () => {
      cancelled = true;
      if (terminalTimerRef.current) clearTimeout(terminalTimerRef.current);
      const call = activeCallRef.current;
      if (call && (call.status === 'ringing' || call.status === 'active')) {
        const status = call.status === 'active' || call.caller_id === userId ? 'ended' : 'rejected';
        void supabase?.from('call_sessions').update({ status }).eq('id', call.id);
      }
      void supabase?.removeChannel(channel);
    };
  }, [userId]);

  const updateStatus = useCallback(async (call: CallSession, status: CallStatus) => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from('call_sessions')
      .update({ status })
      .eq('id', call.id)
      .select('*')
      .single();
    if (error) {
      setCallError(error.message);
      return;
    }
    setActiveCall(data as CallSession);
    void refreshHistory();
    if (['ended', 'missed', 'rejected'].includes(status)) {
      setConnectionState('idle');
      if (terminalTimerRef.current) clearTimeout(terminalTimerRef.current);
      terminalTimerRef.current = setTimeout(() => {
        setActiveCall((current) => current?.id === call.id ? null : current);
      }, 2200);
    }
  }, [refreshHistory]);

  const startCall = async (callType: CallType) => {
    if (!supabase || !conversationId || !peerId || activeCall) return;
    setCallError(null);
    // Clear an abandoned ringing invitation before creating a new one.
    const staleBefore = new Date(Date.now() - 45_000).toISOString();
    const { data: staleCalls } = await supabase
      .from('call_sessions')
      .select('id')
      .eq('conversation_id', conversationId)
      .eq('status', 'ringing')
      .lt('created_at', staleBefore);
    for (const staleCall of staleCalls ?? []) {
      await supabase.from('call_sessions').update({ status: 'missed' }).eq('id', staleCall.id);
    }

    const { data, error } = await supabase
      .from('call_sessions')
      .insert({
        conversation_id: conversationId,
        caller_id: userId,
        callee_id: peerId,
        call_type: callType,
        room_name: crypto.randomUUID(),
      })
      .select('*')
      .single();
    if (error) {
      setCallError(error.message.includes('unique') ? 'A call is already in progress in this conversation.' : error.message);
      return;
    }
    setActiveCall(data as CallSession);
    void refreshHistory();
  };

  const acceptCall = async () => {
    if (!activeCall) return;
    await updateStatus(activeCall, 'active');
  };

  const declineCall = async () => {
    if (!activeCall) return;
    await updateStatus(activeCall, 'rejected');
  };

  const endCall = async () => {
    if (!activeCall) return;
    await updateStatus(activeCall, 'ended');
  };

  // Mark an unanswered outgoing call as missed after 45 seconds.
  useEffect(() => {
    if (!activeCall || activeCall.caller_id !== userId || activeCall.status !== 'ringing') return;
      const elapsed = Date.now() - new Date(activeCall.created_at).getTime();
    const remaining = Math.max(0, 45_000 - elapsed);
    const timer = setTimeout(() => {
      void updateStatus(activeCall, 'missed');
    }, remaining);
    return () => clearTimeout(timer);
  }, [activeCall, updateStatus, userId]);

  // Both participants receive a token only after the callee accepts the call.
  useEffect(() => {
    if (!activeCall || activeCall.status !== 'active' || !supabase) return;
    let cancelled = false;
    let room: any = null;

    const connect = async () => {
      setConnectionState('connecting');
      setCallError(null);
      try {
        const { data, error } = await supabase!.functions.invoke('livekit-token', {
          body: { callId: activeCall.id },
        });
        if (error) throw new Error(error.message || 'Unable to create a secure call token.');
        if (!data?.token || !data?.serverUrl) throw new Error('The call service returned an invalid connection token.');

        const livekit = await import(/* @vite-ignore */ LIVEKIT_CLIENT_URL);
        if (cancelled) return;
        room = new livekit.Room({ adaptiveStream: true, dynacast: true });
        roomRef.current = room;

        room.on(livekit.RoomEvent.TrackSubscribed, (track: any) => {
          if (track.kind === 'video' && remoteVideoRef.current) {
            remoteVideoRef.current.replaceChildren(track.attach());
          } else if (track.kind === 'audio' && remoteAudioRef.current) {
            const element = track.attach();
            element.muted = !speakerEnabled;
            remoteAudioRef.current.appendChild(element);
          }
        });
        room.on(livekit.RoomEvent.TrackUnsubscribed, (track: any) => {
          track.detach().forEach((element: HTMLElement) => element.remove());
        });
        room.on(livekit.RoomEvent.Disconnected, () => {
          if (!cancelled) setConnectionState('idle');
        });

        await room.connect(data.serverUrl, data.token);
        if (cancelled) {
          await room.disconnect();
          return;
        }
        await room.localParticipant.setMicrophoneEnabled(true);
        if (activeCall.call_type === 'video') {
          const publication = await room.localParticipant.setCameraEnabled(true);
          const track = publication?.track;
          if (track && localVideoRef.current) track.attach(localVideoRef.current);
          setCameraEnabled(true);
        } else {
          setCameraEnabled(false);
        }
        setMicEnabled(true);
        setConnectionState('connected');
      } catch (error) {
        if (!cancelled) {
          setConnectionState('error');
          setCallError(error instanceof Error ? error.message : 'Unable to join the call.');
        }
      }
    };

    void connect();
    return () => {
      cancelled = true;
      if (roomRef.current === room) roomRef.current = null;
      if (room) void room.disconnect();
      remoteVideoRef.current?.replaceChildren();
      remoteAudioRef.current?.replaceChildren();
      if (localVideoRef.current) localVideoRef.current.srcObject = null;
    };
  }, [activeCall?.id, activeCall?.status, activeCall?.call_type]);

  useEffect(() => {
    if (!activeCall?.started_at || activeCall.status !== 'active') {
      setElapsedSeconds(0);
      return;
    }
    const update = () => setElapsedSeconds(Math.max(0, Math.floor((Date.now() - new Date(activeCall.started_at!).getTime()) / 1000)));
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [activeCall?.started_at, activeCall?.status]);

  const toggleMic = async () => {
    const next = !micEnabled;
    await roomRef.current?.localParticipant.setMicrophoneEnabled(next);
    setMicEnabled(next);
  };

  const toggleCamera = async () => {
    const next = !cameraEnabled;
    const publication = await roomRef.current?.localParticipant.setCameraEnabled(next);
    if (next && publication?.track && localVideoRef.current) publication.track.attach(localVideoRef.current);
    if (!next && localVideoRef.current) localVideoRef.current.srcObject = null;
    setCameraEnabled(next);
  };

  const toggleSpeaker = () => {
    const next = !speakerEnabled;
    setSpeakerEnabled(next);
    if (remoteAudioRef.current) {
      remoteAudioRef.current.querySelectorAll('audio').forEach((audio) => { audio.muted = !next; });
    }
  };

  const activePeerName = resolvedPeerName || peerName || 'Student';
  useEffect(() => {
    if (!supabase || !activeCall) { setResolvedPeerName(null); return; }
    const otherId = activeCall.caller_id === userId ? activeCall.callee_id : activeCall.caller_id;
    let cancelled = false;
    void supabase.from('profiles').select('name').eq('id', otherId).maybeSingle().then(({ data }) => {
      if (!cancelled) setResolvedPeerName(data?.name || null);
    });
    return () => { cancelled = true; };
  }, [activeCall?.caller_id, activeCall?.callee_id, userId]);

  const incoming = activeCall?.callee_id === userId && activeCall.status === 'ringing';
  const outgoing = activeCall?.caller_id === userId && activeCall.status === 'ringing';
  const terminal = activeCall && ['ended', 'missed', 'rejected'].includes(activeCall.status);

  return (
    <>
      {controlsTarget && createPortal(
        <div className="flex items-center gap-1">
      {conversationId && peerId && (
        <>
          <button type="button" onClick={() => void startCall('audio')} disabled={Boolean(activeCall)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-200 px-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-40" aria-label="Start voice call">
            <Phone className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Voice</span>
          </button>
          <button type="button" onClick={() => void startCall('video')} disabled={Boolean(activeCall)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-200 px-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-40" aria-label="Start video call">
            <Video className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Video</span>
          </button>
          <div className="relative">
            <button type="button" onClick={() => setHistoryOpen((open) => !open)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 text-neutral-600 hover:bg-neutral-100" aria-label="Call history">
              <Clock3 className="h-4 w-4" />
            </button>
            {historyOpen && (
              <div className="absolute right-0 top-full z-40 mt-2 w-72 rounded-xl border border-neutral-200 bg-white p-3 text-left shadow-xl">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold text-neutral-900">Recent calls</p>
                  <button type="button" onClick={() => setHistoryOpen(false)} aria-label="Close call history"><X className="h-3.5 w-3.5" /></button>
                </div>
                {callHistory.length === 0 ? <p className="py-4 text-center text-xs text-neutral-500">No calls yet.</p> : (
                  <div className="space-y-2">
                    {callHistory.map((call) => (
                      <div key={call.id} className="flex items-center justify-between gap-2 border-b border-neutral-100 pb-2 last:border-0">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-neutral-800">{call.call_type === 'video' ? 'Video call' : 'Voice call'} · {call.status}</p>
                          <p className="text-[10px] text-neutral-500">{formatCallTime(call.created_at)}{call.started_at && call.ended_at ? ` · ${formatDuration(Math.max(0, Math.floor((new Date(call.ended_at).getTime() - new Date(call.started_at).getTime()) / 1000)))}` : call.status === 'missed' ? ' · No answer' : ''}</p>
                        </div>
                        <span className="text-[10px] text-neutral-400">{call.caller_id === userId ? 'Outgoing' : 'Incoming'}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </>
        </div>,
        controlsTarget,
      )}

      {activeCall && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-3 backdrop-blur-sm">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-neutral-100 px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-neutral-950">{activeCall.call_type === 'video' ? 'Video call' : 'Voice call'}</p>
                <p className="text-xs text-neutral-500">{activePeerName}</p>
              </div>
              <button type="button" onClick={() => activeCall.status === 'ringing' || activeCall.status === 'active' ? void endCall() : setActiveCall(null)} className="rounded-full p-2 text-neutral-500 hover:bg-neutral-100" aria-label="Close call"><X className="h-4 w-4" /></button>
            </div>

            {incoming ? (
              <div className="space-y-4 px-6 py-10 text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-neutral-100"><PhoneIncoming className="h-7 w-7 text-neutral-800" /></div>
                <div><p className="text-base font-semibold text-neutral-950">{activePeerName} is calling</p><p className="mt-1 text-xs text-neutral-500">Incoming {activeCall.call_type} call</p></div>
                <div className="flex justify-center gap-3">
                  <button type="button" onClick={() => void declineCall()} className="inline-flex items-center gap-2 rounded-full bg-neutral-100 px-5 py-3 text-sm font-semibold text-neutral-800 hover:bg-neutral-200"><PhoneOff className="h-4 w-4" /> Decline</button>
                  <button type="button" onClick={() => void acceptCall()} className="inline-flex items-center gap-2 rounded-full bg-neutral-900 px-5 py-3 text-sm font-semibold text-white hover:bg-neutral-800"><Phone className="h-4 w-4" /> Accept</button>
                </div>
              </div>
            ) : outgoing ? (
              <div className="space-y-4 px-6 py-10 text-center">
                <div className="mx-auto flex h-16 w-16 animate-pulse items-center justify-center rounded-full bg-neutral-100"><Phone className="h-7 w-7 text-neutral-800" /></div>
                <div><p className="text-base font-semibold text-neutral-950">Calling {activePeerName}…</p><p className="mt-1 text-xs text-neutral-500">Waiting for them to answer</p></div>
                <button type="button" onClick={() => void endCall()} className="inline-flex items-center gap-2 rounded-full bg-neutral-900 px-5 py-3 text-sm font-semibold text-white"><PhoneOff className="h-4 w-4" /> Cancel call</button>
              </div>
            ) : terminal ? (
              <div className="px-6 py-8 text-center">
                <p className="text-sm font-semibold text-neutral-900">{activeCall.status === 'missed' ? 'No answer' : activeCall.status === 'rejected' ? 'Call declined' : 'Call ended'}</p>
                <p className="mt-1 text-xs text-neutral-500">This call is saved in your call history.</p>
              </div>
            ) : (
              <div className="space-y-4 p-4">
                {activeCall.call_type === 'video' ? (
                  <div className="relative aspect-video overflow-hidden rounded-xl bg-neutral-950">
                    <div ref={remoteVideoRef} className="h-full w-full [&_video]:h-full [&_video]:w-full [&_video]:object-cover" />
                    <video ref={localVideoRef} autoPlay muted playsInline className="absolute bottom-3 right-3 h-24 w-32 rounded-lg border border-white/30 bg-neutral-800 object-cover" />
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center rounded-xl bg-neutral-50 py-12">
                    <div className="flex h-20 w-20 items-center justify-center rounded-full bg-neutral-200 text-2xl font-semibold text-neutral-800">{activePeerName.slice(0, 1).toUpperCase()}</div>
                    <p className="mt-4 text-sm font-semibold text-neutral-900">{activePeerName}</p>
                  </div>
                )}
                <div className="flex items-center justify-center gap-3">
                  <button type="button" onClick={() => void toggleMic()} className={`rounded-full p-3 ${micEnabled ? 'bg-neutral-100 text-neutral-800' : 'bg-red-100 text-red-700'}`} aria-label={micEnabled ? 'Mute microphone' : 'Unmute microphone'}>{micEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}</button>
                  {activeCall.call_type === 'video' && <button type="button" onClick={() => void toggleCamera()} className={`rounded-full p-3 ${cameraEnabled ? 'bg-neutral-100 text-neutral-800' : 'bg-red-100 text-red-700'}`} aria-label={cameraEnabled ? 'Turn camera off' : 'Turn camera on'}>{cameraEnabled ? <Camera className="h-4 w-4" /> : <CameraOff className="h-4 w-4" />}</button>}
                  <button type="button" onClick={toggleSpeaker} className={`rounded-full p-3 ${speakerEnabled ? 'bg-neutral-100 text-neutral-800' : 'bg-red-100 text-red-700'}`} aria-label={speakerEnabled ? 'Mute speaker' : 'Unmute speaker'}>{speakerEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}</button>
                  <button type="button" onClick={() => void endCall()} className="rounded-full bg-red-600 p-3 text-white hover:bg-red-700" aria-label="End call"><PhoneOff className="h-4 w-4" /></button>
                </div>
                <div className="text-center text-xs text-neutral-500">{connectionState === 'connecting' ? 'Connecting securely…' : connectionState === 'error' ? 'Connection problem' : connectionState === 'connected' ? formatDuration(elapsedSeconds) : 'Connecting…'}</div>
              </div>
            )}
            {callError && <p role="alert" className="border-t border-red-100 bg-red-50 px-4 py-2 text-xs text-red-700">{callError}</p>}
            <div ref={remoteAudioRef} className="sr-only" />
          </div>
        </div>
      )}
    </>
  );
}
