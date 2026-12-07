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
      <span className={clsx('inline-flex items-center font-semibold text-brand-600', className)}>You</span>
    );
  }
  return (
    <span className={clsx('inline-flex min-w-0 items-center', className)}>
      <span className="truncate font-medium text-slate-900">
        {party.name.split(' ')[0]}<span className="font-normal text-slate-500">, {party.title ? party.title : KIND_LABEL[party.kind]}</span>
      </span>
    </span>
  );
}

const STAGE: Record<Stage, { label: string; tone: Tone }> = {
  invited: { label: 'Invited', tone: 'neutral' },
  in_progress: { label: 'In progress', tone: 'sky' },
  submitted: { label: 'Waiting on you', tone: 'brand' },
  changes_requested: { label: 'Changes requested', tone: 'amber' },
  live: { label: 'Live', tone: 'emerald' },
  declined: { label: 'Declined', tone: 'neutral' },
};
export function StatusPill({ stage }: { stage: Stage }) {
  const s = STAGE[stage];
  return (
    <Badge tone={s.tone}>{s.label}</Badge>
  );
}
