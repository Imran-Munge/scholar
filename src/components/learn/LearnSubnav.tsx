import { NavLink } from 'react-router-dom';
import { cn } from '@/src/lib/utils';

const LEARN_ROUTES = [
  { label: 'Overview', to: '/learn', end: true },
  { label: 'Notes', to: '/learn/notes', end: false },
  { label: 'Lectures / Sessions', to: '/learn/sessions', end: false },
  { label: 'Question Papers', to: '/learn/question-papers', end: false },
  { label: 'Previous Year Papers', to: '/learn/previous-year-papers', end: false },
  { label: 'Unit Papers', to: '/learn/unit-papers', end: false },
  { label: 'Repeated Questions', to: '/learn/repeated-questions', end: false },
  { label: 'Important Questions', to: '/learn/important-questions', end: false },
];

export function LearnSubnav() {
  return (
    <nav
      aria-label="Learning Hub sections"
      className="flex items-center gap-1 overflow-x-auto rounded-xl border border-neutral-200 bg-neutral-100 p-1"
    >
      {LEARN_ROUTES.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) =>
            cn(
              'inline-flex items-center justify-center whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-all',
              isActive
                ? 'bg-white text-neutral-950 shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                : 'text-neutral-600 hover:text-neutral-950',
            )
          }
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}
