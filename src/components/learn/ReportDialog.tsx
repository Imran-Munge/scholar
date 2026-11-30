import { useState } from 'react';
import { useAuth } from '@/src/contexts/AuthContext';
import { supabase } from '@/src/lib/supabase';
import { Button } from '@/src/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { Label } from '@/src/components/ui/label';
import { Textarea } from '@/src/components/ui/input';
import { NoticeBanner } from '@/src/components/shared/Feedback';

interface ReportDialogProps {
  target: { type: string; id: string; title: string } | null;
  onClose: () => void;
  onReported?: () => void;
}

export function ReportDialog({ target, onClose, onReported }: ReportDialogProps) {
  const { user } = useAuth();
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user?.id || !target || !reason.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const { error: insertErr } = await supabase.from('reports').insert({
        reporter_id: user.id,
        target_type: target.type,
        target_id: target.id,
        reason: reason.trim(),
      });
      if (insertErr) {
        if (insertErr.code === '23505') {
          throw new Error('You already have an open report for this item.');
        }
        throw insertErr;
      }
      setReason('');
      onReported?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit report');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Report content</DialogTitle>
          <DialogDescription>
            Flag &ldquo;{target?.title}&rdquo; for administrator moderation.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <NoticeBanner tone="error" message={error} />}
          <div className="space-y-1.5">
            <Label htmlFor="report-reason">Reason</Label>
            <Textarea
              id="report-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Describe the issue (incorrect syllabus, broken file, spam, copyright)..."
              required
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !reason.trim()}>
              {submitting ? 'Submitting...' : 'Submit report'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
