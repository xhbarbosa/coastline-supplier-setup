import clsx from 'clsx';
import type { Party, Stage } from '../../store/types';
import { Badge, type Tone } from './basics';

const PARTY_COLORS = ['#0F766E', '#B45309', '#4D7C0F', '#1D4ED8', '#7C3AED', '#BE185D', '#0369A1', '#C2410C'];
export function colorFor(key: string) {
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PARTY_COLORS[h % PARTY_COLORS.length]!;
}
export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
}

export function Avatar({ name, color, size = 28, square, className }: { name: string; color?: string; size?: number; square?: boolean; className?: string }) {
  return (
    <span
      className={clsx('inline-flex shrink-0 items-center justify-center font-semibold text-white', square ? 'rounded-lg' : 'rounded-full', className)}
      style={{ width: size, height: size, fontSize: Math.max(10, size * 0.38), backgroundColor: color ?? colorFor(name) }}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

const KIND_LABEL: Record<Party['kind'], string> = { supplier: 'Main contact', teammate: 'Teammate', retailer: 'Coastline' };

export function OwnerChip({ party, you, className }: { party: Party; you?: boolean; className?: string }) {
  if (you) {
    return (
      <span className={clsx('inline-flex items-center gap-2', className)}>
        <Avatar name={party.name} color="#0D9488" size={24} />
        <span className="font-semibold text-brand-700">You</span>
      </span>
    );
  }
  return (
    <span className={clsx('inline-flex min-w-0 items-center gap-2', className)}>
      <Avatar name={party.name} size={24} />
      <span className="truncate text-slate-800">
        {party.name.split(' ')[0]} <span className="text-slate-400">· {party.title ? party.title : KIND_LABEL[party.kind]}</span>
      </span>
    </span>
  );
}

const STAGE: Record<Stage, { label: string; tone: Tone }> = {
  invited: { label: 'Invited', tone: 'neutral' },
  in_progress: { label: 'In progress', tone: 'sky' },
  submitted: { label: 'Waiting on you', tone: 'violet' },
  changes_requested: { label: 'Changes requested', tone: 'amber' },
  live: { label: 'Live', tone: 'emerald' },
  declined: { label: 'Declined', tone: 'neutral' },
};
export function StatusPill({ stage }: { stage: Stage }) {
  const s = STAGE[stage];
  return (
    <Badge tone={s.tone}>
      <span className={clsx('h-1.5 w-1.5 rounded-full', stage === 'live' ? 'bg-emerald-500' : stage === 'submitted' ? 'bg-violet-500' : stage === 'changes_requested' ? 'bg-amber-500' : stage === 'in_progress' ? 'bg-sky-500' : stage === 'declined' ? 'bg-red-400' : 'bg-slate-400')} />
      {s.label}
    </Badge>
  );
}
