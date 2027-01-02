import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  FileText,
  HelpCircle,
  Video,
} from 'lucide-react';
import { supabase } from '@/src/lib/supabase';
import { LearnSubnav } from '@/src/components/learn/LearnSubnav';
import { NoticeBanner, PageHeader } from '@/src/components/shared/Feedback';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';

interface HubCounts {
  notes: number | null;
  sessions: number | null;
  questionPapers: number | null;
}

export function LearningHubOverviewPage() {
  const [counts, setCounts] = useState<HubCounts>({
    notes: null,
    sessions: null,
    questionPapers: null,
  });
  const [error, setError] = useState<string | null>(null);

  const loadCounts = useCallback(async () => {
    if (!supabase) return;
    setError(null);
    try {
      const [nRes, sRes, qpRes] = await Promise.all([
        supabase.from('notes').select('*', { count: 'exact', head: true }),
        supabase
          .from('sessions')
          .select('*', { count: 'exact', head: true })
          .eq('is_published', true),
        supabase.from('question_papers').select('*', { count: 'exact', head: true }),
      ]);

      setCounts({
        notes: nRes.count ?? 0,
        sessions: sRes.count ?? 0,
        questionPapers: qpRes.count ?? 0,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Learning Hub summary');
    }
  }, []);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts]);

  const sections = [
    {
      title: 'Notes',
      description:
        'Browse peer & topper study notes filtered by college, board, branch, semester, subject, unit, and topic.',
      to: '/learn/notes',
      icon: BookOpen,
      count: counts.notes,
      unitLabel: 'notes',
    },
    {
      title: 'Lectures / Sessions',
      description:
        'Join live lectures, topper sessions, and mentor guidance calls via verified Google Meet and Classroom links.',
      to: '/learn/sessions',
      icon: Video,
      count: counts.sessions,
      unitLabel: 'published sessions',
    },
    {
      title: 'Question Papers',
      description:
        'Browse previous-year, unit, model, and semester papers, plus curated exam question banks.',
      to: '/learn/question-papers',
      icon: FileText,
      count: counts.questionPapers,
      unitLabel: 'papers',
    },

  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Learning Hub"
        description="Study notes, live sessions, and one organized question-paper library."
      />

      <LearnSubnav />

      {error && <NoticeBanner tone="error" message={error} />}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {sections.map((section) => {
          const Icon = section.icon;
          return (
            <Link key={section.to} to={section.to} className="group block">
              <Card className="h-full transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-neutral-300 group-hover:shadow-md flex flex-col justify-between">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-900">
                      <Icon className="h-4 w-4" />
                    </div>
                    <ArrowRight className="h-4 w-4 text-neutral-400 group-hover:text-neutral-950 transition-colors" />
                  </div>
                  <CardTitle className="pt-2">{section.title}</CardTitle>
                  <CardDescription>{section.description}</CardDescription>
                </CardHeader>
                <CardContent className="pt-3 border-t border-neutral-100">
                  <p className="text-xs font-mono text-neutral-600 tabular-nums">
                    {section.count === null
                      ? 'Loading...'
                      : `${section.count} ${section.unitLabel}`}
                  </p>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
