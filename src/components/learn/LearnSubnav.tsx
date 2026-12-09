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
      className="grid grid-cols-2 gap-1.5 rounded-xl border border-neutral-200 bg-neutral-100 p-2 sm:flex sm:flex-wrap sm:items-center sm:gap-1"
    >
      {LEARN_ROUTES.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) =>
            cn(
              'inline-flex min-h-11 items-center justify-center rounded-lg px-2.5 py-2 text-center text-xs font-medium leading-tight transition-colors sm:px-3 sm:whitespace-normal',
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
