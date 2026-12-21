import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, LoaderCircle, MessageSquare, Star, Trash2 } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/src/components/ui/avatar';
import { Button } from '@/src/components/ui/button';
import { AppShell } from '@/src/components/layout/AppShell';
import { PublicSiteLayout } from '@/src/components/layout/PublicSiteLayout';
import { Seo } from '@/src/components/seo/Seo';
import { useAuth } from '@/src/contexts/AuthContext';
import { supabase } from '@/src/lib/supabase';
import { cn, getInitials } from '@/src/lib/utils';
import { studentReviewSchema } from '@/src/lib/validators';
import type { StudentReview } from '@/src/types/database';

const REVIEW_COLUMNS =
  'id, author_id, rating, review_text, public_email, display_name, avatar_url, academic_year, department, college_name, created_at';

type ReviewAccountUser = {
  emailAddress?: string | null;
  email?: string | null;
  emailVerified?: boolean;
  primaryEmailAddress?: {
    emailAddress?: string | null;
    verification?: { status?: string | null } | null;
  } | null;
};

function getAccountEmail(user: ReviewAccountUser | null): string {
  return String(
    user?.primaryEmailAddress?.emailAddress ||
      user?.emailAddress ||
      user?.email ||
      '',
  ).trim();
}

function getEmailVerified(user: ReviewAccountUser | null): boolean {
  return (
    user?.primaryEmailAddress?.verification?.status === 'verified' ||
    user?.emailVerified === true
  );
}

function ReviewStars({ rating, label }: { rating: number; label?: string }) {
  return (
    <span role="img" className="inline-flex items-center gap-1" aria-label={label || `${rating} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, index) => (
        <Star
          key={index}
          aria-hidden="true"
          className={cn(
            'h-4 w-4',
            index < rating ? 'fill-amber-400 text-amber-500' : 'fill-transparent text-neutral-300',
          )}
        />
      ))}
    </span>
  );
}

function formatReviewDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function ReviewsContent() {
  const { profile, user } = useAuth();
  const navigate = useNavigate();
  const formRef = useRef<HTMLElement | null>(null);
  const [reviews, setReviews] = useState<StudentReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [reviewText, setReviewText] = useState('');
  const [identityConsent, setIdentityConsent] = useState(false);
  const [showEmail, setShowEmail] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const accountEmail = getAccountEmail(user);
  const canShareEmail = Boolean(accountEmail && getEmailVerified(user));
  const profileYear =
    profile?.diploma_years?.name || profile?.semesters?.diploma_years?.name || null;
  const profileDepartment = profile?.branches?.name || null;
  const profileCollege = profile?.colleges?.name || null;
  const displayName = profile?.name || 'Student';

  const loadReviews = useCallback(async () => {
    if (!supabase) {
      setLoadError('Reviews are unavailable because the database is not configured.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      let timeoutId: number | undefined;
      const result = await Promise.race([
        supabase
          .from('student_reviews')
          .select(REVIEW_COLUMNS)
          .order('created_at', { ascending: false }),
        new Promise<never>((_, reject) => {
          timeoutId = window.setTimeout(
            () => reject(new Error('Reviews request timed out after 15 seconds.')),
            15_000,
          );
        }),
      ]).finally(() => {
        if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      });
      const { data, error } = result;

      if (error) {
        console.error('Unable to load public student reviews:', error);
        setLoadError(
        error?.message?.toLowerCase?.().includes('timed out')
          ? 'The reviews server is taking too long to respond. Check your connection and try again.'
          : 'Reviews could not be loaded. Please try again.',
      );
        return;
      }

      setReviews((data || []) as StudentReview[]);
    } catch (error) {
      console.error('Unable to load public student reviews:', error);
      setLoadError(
        error instanceof Error && error.message.toLowerCase().includes('timed out')
          ? 'The reviews server is taking too long to respond. Check your connection and try again.'
          : 'Reviews could not be loaded. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  const averageRating = useMemo(() => {
    if (!reviews.length) return null;
    return reviews.reduce((total, review) => total + review.rating, 0) / reviews.length;
  }, [reviews]);

  const openFeedbackForm = () => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (!profile) {
      navigate('/profile');
      return;
    }
    if (formOpen) {
      setFormOpen(false);
      return;
    }
    setFormOpen((isOpen) => !isOpen);
    setFormError(null);
    setStatusMessage(null);
    window.setTimeout(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
  };

  const submitReview = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setStatusMessage(null);

    const submission = studentReviewSchema.safeParse({
      rating,
      review_text: reviewText,
      identity_consent: identityConsent,
      show_email: showEmail,
      public_email: showEmail ? accountEmail : '',
    });

    if (!submission.success) {
      setFormError(submission.error.issues[0]?.message || 'Check the review details and try again.');
      return;
    }
    if (!supabase) {
      setFormError('Reviews are unavailable because the database is not configured.');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase
        .from('student_reviews')
        .insert({
          rating: submission.data.rating,
          review_text: submission.data.review_text,
          identity_consent: submission.data.identity_consent,
          show_email: submission.data.show_email,
          public_email: submission.data.show_email ? submission.data.public_email : null,
        })
        .select(REVIEW_COLUMNS)
        .single();

      if (error) {
        console.error('Unable to publish student review:', error);
        setFormError('Your feedback could not be published. Please try again.');
        return;
      }

      setReviews((current) => [data as StudentReview, ...current]);
      setRating(0);
      setReviewText('');
      setIdentityConsent(false);
      setShowEmail(false);
      setFormOpen(false);
      setStatusMessage('Your feedback is now public. Thank you for sharing it.');
    } catch (error) {
      console.error('Unable to publish student review:', error);
      setFormError('Your feedback could not be published. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const deleteReview = async (review: StudentReview) => {
    if (!supabase || deletingId) return;
    if (!window.confirm('Remove this review and its public profile details?')) return;

    setDeletingId(review.id);
    setFormError(null);
    setStatusMessage(null);
    try {
      const { error } = await supabase
        .from('student_reviews')
        .delete()
        .eq('id', review.id)
        .eq('author_id', profile?.id || '');

      if (error) {
        console.error('Unable to remove student review:', error);
        setFormError('This review could not be removed. Please try again.');
        return;
      }

      setReviews((current) => current.filter((item) => item.id !== review.id));
      setStatusMessage('Your review and its public profile details were removed.');
    } catch (error) {
      console.error('Unable to remove student review:', error);
      setFormError('This review could not be removed. Please try again.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <>
      <Seo
        title="Student Reviews | Backbench"
        description="Read student feedback about Backbench and share your own experience."
        path="/reviews"
      />
      <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <section className="flex flex-col gap-6 border-b border-neutral-200 pb-7 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <h1 className="text-3xl font-semibold leading-tight tracking-[-0.035em] text-neutral-950 sm:text-4xl">
              Student reviews
            </h1>
            <p className="mt-3 text-base leading-7 text-neutral-600">
              Read student experiences and share what your time on Backbench has been like.
            </p>
            <p className="mt-3 text-sm text-neutral-600">
              {loading ? 'Loading reviews…' : loadError ? 'Review count unavailable' : (
                <>
                  {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}
              {averageRating !== null && (
                <>
                  <span className="px-2 text-neutral-400" aria-hidden="true">·</span>
                  Average {averageRating.toFixed(1)} out of 5
                </>
              )}
                </>
              )}
            </p>
          </div>
          <Button
            type="button"
            className="min-h-11 shrink-0"
            onClick={openFeedbackForm}
            aria-expanded={formOpen}
            aria-controls={formOpen ? 'student-review-form' : undefined}
          >
            <MessageSquare aria-hidden="true" className="mr-2 h-4 w-4" />
            {formOpen ? 'Close form' : 'Add feedback'}
          </Button>
        </section>

        {statusMessage && (
          <p role="status" className="mt-5 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            {statusMessage}
          </p>
        )}
        {formError && !formOpen && (
          <p role="alert" className="mt-5 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
            {formError}
          </p>
        )}

        {formOpen && (
          <section
            id="student-review-form"
            ref={formRef}
            aria-labelledby="review-form-heading"
            className="mt-7 scroll-mt-6 rounded-xl border border-neutral-200 bg-white p-5 sm:p-7"
          >
            <div className="flex items-start gap-4">
              <Avatar className="h-12 w-12 shrink-0">
                {profile?.avatar_url && <AvatarImage src={profile.avatar_url} alt="" />}
                <AvatarFallback>{getInitials(displayName)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <h2 id="review-form-heading" className="text-xl font-semibold tracking-tight">
                  Add your feedback
                </h2>
                <p className="mt-1 text-sm leading-6 text-neutral-600">
                  Your Backbench profile details will be shown with your review after you consent below.
                </p>
              </div>
            </div>

            <form className="mt-6 space-y-5" onSubmit={submitReview}>
              <fieldset>
                <legend className="text-sm font-medium text-neutral-900">Your rating</legend>
                <div className="mt-2 flex gap-2" aria-label="Choose a rating">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={rating === value}
                      aria-label={`${value} ${value === 1 ? 'star' : 'stars'}`}
                      onClick={() => setRating(value)}
                      className={cn(
                        'inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2',
                        rating >= value
                          ? 'border-neutral-900 bg-neutral-900 text-amber-300'
                          : 'border-neutral-300 bg-white text-neutral-400 hover:bg-neutral-50',
                      )}
                    >
                      <Star aria-hidden="true" className={cn('h-5 w-5', rating >= value && 'fill-current')} />
                    </button>
                  ))}
                </div>
              </fieldset>

              <div>
                <label htmlFor="review-text" className="text-sm font-medium text-neutral-900">
                  Your experience
                </label>
                <textarea
                  id="review-text"
                  value={reviewText}
                  onChange={(event) => setReviewText(event.target.value)}
                  rows={5}
                  maxLength={1200}
                  placeholder="What has been useful? What could be better?"
                  className="ui-control mt-2 min-h-32 w-full resize-y rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-sm leading-6 text-neutral-950 placeholder:text-neutral-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
                  aria-describedby="review-text-hint"
                  required
                />
                <p id="review-text-hint" className="mt-1 text-xs text-neutral-600">
                  10–1,200 characters. Your review will be visible to anyone.
                </p>
              </div>

              <div className="rounded-lg bg-neutral-50 p-4">
                <p className="text-sm font-semibold text-neutral-900">Public reviewer details</p>
                <p className="mt-1 text-sm leading-6 text-neutral-700">
                  {displayName}
                  {[profileYear, profileDepartment, profileCollege].filter(Boolean).length > 0 && (
                    <> · {[profileYear, profileDepartment, profileCollege].filter(Boolean).join(' · ')}</>
                  )}
                </p>
                <p className="mt-1 text-xs leading-5 text-neutral-600">
                  These details come from your Backbench profile and are not independently checked against your school.
                </p>
                <label className="mt-3 flex cursor-pointer items-start gap-3 text-sm leading-5 text-neutral-800">
                  <input
                    type="checkbox"
                    checked={identityConsent}
                    onChange={(event) => setIdentityConsent(event.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-neutral-900"
                    required
                  />
                  <span>
                    I agree to show my name, profile photo, year, department, and college with this public review.
                  </span>
                </label>
                <label className="mt-3 flex cursor-pointer items-start gap-3 text-sm leading-5 text-neutral-800">
                  <input
                    type="checkbox"
                    checked={showEmail}
                    onChange={(event) => setShowEmail(event.target.checked)}
                    disabled={!canShareEmail}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-neutral-900"
                  />
                  <span>
                    Also show my account email{accountEmail ? ` (${accountEmail})` : ''} publicly.
                    {!canShareEmail && (
                      <span className="mt-1 block text-xs text-neutral-600">
                        A verified account email is required to share it.
                      </span>
                    )}
                  </span>
                </label>
              </div>

              {formError && (
                <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
                  {formError}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="max-w-lg text-xs leading-5 text-neutral-600">
                  Your review is published immediately. You can remove your review later from this page.
                </p>
                <Button type="submit" disabled={submitting} className="min-h-11">
                  {submitting ? (
                    <>
                      <LoaderCircle aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" />
                      Publishing…
                    </>
                  ) : (
                    <>
                      Publish review
                      <ArrowRight aria-hidden="true" className="ml-2 h-4 w-4" />
                    </>
                  )}
                </Button>
              </div>
            </form>
          </section>
        )}

        <section aria-labelledby="reviews-list-heading" className="mt-8">
          <div className="flex items-center justify-between gap-4 border-b border-neutral-200 pb-3">
            <h2 id="reviews-list-heading" className="text-lg font-semibold tracking-tight">
              All reviews
            </h2>
            <span className="text-sm text-neutral-600">Newest first</span>
          </div>

          {loading ? (
            <div role="status" className="flex min-h-36 items-center justify-center gap-3 text-sm text-neutral-600">
              <LoaderCircle aria-hidden="true" className="h-4 w-4 animate-spin" />
              Loading reviews…
            </div>
          ) : loadError ? (
            <div className="mt-5 rounded-xl border border-neutral-200 bg-white p-6 text-center">
              <p role="alert" className="text-sm text-neutral-700">{loadError}</p>
              <Button type="button" variant="outline" className="mt-4" onClick={() => void loadReviews()}>
                Try again
              </Button>
            </div>
          ) : reviews.length === 0 ? (
            <div className="mt-5 rounded-xl border border-neutral-200 bg-white px-5 py-12 text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-neutral-100 text-neutral-700">
                <MessageSquare aria-hidden="true" className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-semibold text-neutral-950">Be the first to share your experience</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-neutral-600">
                Your feedback can help other students understand what Backbench offers.
              </p>
              <Button type="button" className="mt-5" onClick={openFeedbackForm}>
                Add feedback
              </Button>
            </div>
          ) : (
            <ul className="divide-y divide-neutral-200">
              {reviews.map((review) => {
                const academicDetails = [
                  review.academic_year,
                  review.department,
                  review.college_name,
                ].filter(Boolean);

                return (
                  <li key={review.id} className="py-6 sm:py-7">
                    <article>
                      <div className="flex items-start gap-3">
                        <Avatar className="h-11 w-11 shrink-0">
                          {review.avatar_url && <AvatarImage src={review.avatar_url} alt="" />}
                          <AvatarFallback>{getInitials(review.display_name)}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                            <div>
                              <h3 className="font-semibold text-neutral-950">{review.display_name}</h3>
                              <p className="mt-0.5 text-sm text-neutral-600">
                                {academicDetails.length ? academicDetails.join(' · ') : 'Student'}
                              </p>
                            </div>
                            <div className="flex flex-col items-start gap-1 sm:items-end">
                              <ReviewStars rating={review.rating} />
                              <time dateTime={review.created_at} className="text-xs text-neutral-600">
                                {formatReviewDate(review.created_at)}
                              </time>
                            </div>
                          </div>

                          <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-7 text-neutral-800">
                            {review.review_text}
                          </p>

                          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                            {review.public_email ? (
                              <a
                                href={`mailto:${review.public_email}`}
                                className="break-all text-sm text-neutral-700 underline decoration-neutral-400 underline-offset-4 hover:text-neutral-950"
                              >
                                {review.public_email}
                              </a>
                            ) : <span />}
                            {profile?.id === review.author_id && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => void deleteReview(review)}
                                disabled={deletingId === review.id}
                                aria-label={`Remove your review by ${review.display_name}`}
                                className="text-neutral-600 hover:text-red-700"
                              >
                                {deletingId === review.id ? (
                                  <LoaderCircle aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" />
                                ) : (
                                  <Trash2 aria-hidden="true" className="mr-2 h-4 w-4" />
                                )}
                                Remove review
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {!user && (
          <p className="mt-8 text-center text-sm text-neutral-600">
            Sign in with a Backbench account to publish feedback.{' '}
            <Link to="/login" className="font-medium text-neutral-900 underline underline-offset-4">
              Sign in
            </Link>
          </p>
        )}
      </div>
    </>
  );
}

export function ReviewsPage() {
  const { profile, user } = useAuth();
  const page = <ReviewsContent />;

  if (profile && user) {
    return <AppShell>{page}</AppShell>;
  }

  return <PublicSiteLayout showFooter>{page}</PublicSiteLayout>;
}
