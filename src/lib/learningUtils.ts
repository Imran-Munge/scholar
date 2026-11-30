import { isSafeHttpUrl } from '@/src/lib/utils';
import type { Session } from '@/src/types/database';

export type EffectiveSessionStatus = 'upcoming' | 'live' | 'completed';

export function getEffectiveSessionStatus(sess: Session, nowMs = Date.now()): EffectiveSessionStatus {
  if (sess.status === 'completed' || sess.status === 'recorded') {
    return 'completed';
  }

  let startMs: number | null = null;
  let endMs: number | null = null;

  if (sess.session_date && sess.start_time) {
    const startCandidate = new Date(`${sess.session_date}T${sess.start_time.slice(0, 8)}`).getTime();
    if (!Number.isNaN(startCandidate)) startMs = startCandidate;
  } else if (sess.scheduled_at) {
    const startCandidate = new Date(sess.scheduled_at).getTime();
    if (!Number.isNaN(startCandidate)) startMs = startCandidate;
  }

  if (sess.session_date && sess.end_time) {
    const endCandidate = new Date(`${sess.session_date}T${sess.end_time.slice(0, 8)}`).getTime();
    if (!Number.isNaN(endCandidate)) endMs = endCandidate;
  } else if (startMs !== null) {
    endMs = startMs + Math.max(15, sess.duration_minutes || 60) * 60 * 1000;
  }

  if (startMs !== null && endMs !== null) {
    if (nowMs > endMs) return 'completed';
    if (nowMs >= startMs && nowMs <= endMs) return 'live';
    return 'upcoming';
  }

  if (sess.status === 'live') return 'live';
  return 'upcoming';
}

export async function verifyAndOpenDownload(url: string, fileName?: string): Promise<boolean> {
  if (!isSafeHttpUrl(url)) {
    throw new Error('Invalid or unsafe file URL.');
  }

  try {
    const headRes = await fetch(url, { method: 'HEAD' });
    if (!headRes.ok && headRes.status !== 405) {
      throw new Error(`File download unavailable (HTTP ${headRes.status}).`);
    }
    if (headRes.status === 405) {
      const getRes = await fetch(url, { method: 'GET', headers: { Range: 'bytes=0-0' } });
      if (!getRes.ok && getRes.status !== 206) {
        throw new Error(`File download unavailable (HTTP ${getRes.status}).`);
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('File download unavailable')) {
      throw err;
    }
    // If CORS blocks preflight HEAD on external storage, allow opening only if URL is valid
    // Supabase public storage buckets allow CORS GET/HEAD; network offline still throws TypeError
    if (!navigator.onLine) {
      throw new Error('You appear to be offline. Connect to download this file.');
    }
  }

  const link = document.createElement('a');
  link.href = url;
  if (fileName) {
    link.download = fileName;
  }
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}
