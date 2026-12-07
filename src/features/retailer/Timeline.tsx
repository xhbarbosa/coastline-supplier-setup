import clsx from 'clsx';
import {
  Ban, BellRing, CheckCircle2, Mail, Plug, MessageSquareWarning, PencilLine, PlayCircle, Rocket, RotateCcw, Send, Users,
} from 'lucide-react';
import { useState, type ComponentType } from 'react';
import { Avatar } from '../../components/ui';
import { DANA } from '../../store/seed';
import type { TimelineEvent } from '../../store/types';

const TZ = 'America/New_York';
const dayKey = (ms: number) => new Date(ms).toLocaleDateString('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const dayLabel = (ms: number) => new Date(ms).toLocaleDateString('en-US', { timeZone: TZ, weekday: 'long', month: 'short', day: 'numeric' });
const timeLabel = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });

type Tone = 'slate' | 'sky' | 'violet' | 'emerald' | 'amber' | 'red';
interface Milestone { icon: ComponentType<{ className?: string }>; tone: Tone }

/** The moments that move a setup forward get an icon; everything else is detail. */
function milestone(text: string): Milestone | undefined {
  if (/^Invited |^Invite (emailed|email delivered|created)/.test(text)) return { icon: Mail, tone: 'slate' };
  if (/^Opened the setup/.test(text)) return { icon: PlayCircle, tone: 'sky' };
  if (/^Sent the setup to Coastline/.test(text)) return { icon: Send, tone: 'violet' };
  if (/^Approved/.test(text)) return { icon: Rocket, tone: 'emerald' };
  if (/^Requested changes|^Asked for a fix in their Shopify/.test(text)) return { icon: MessageSquareWarning, tone: 'amber' };
  if (/^Changed .* after sending/.test(text)) return { icon: PencilLine, tone: 'amber' };
  if (/^Declined/.test(text)) return { icon: Ban, tone: 'red' };
  if (/^Reopened/.test(text)) return { icon: RotateCcw, tone: 'slate' };
  if (/nudge/i.test(text)) return { icon: BellRing, tone: 'slate' };
  if (/^Test order passed/.test(text)) return { icon: CheckCircle2, tone: 'emerald' };
  if (/^Connected /.test(text)) return { icon: Plug, tone: 'sky' };
  if (/^Sent ".*" to |^Took back/.test(text)) return { icon: Users, tone: 'sky' };
  return undefined;
}

const TONE: Record<Tone, string> = {
  slate: 'bg-slate-100 text-slate-600',
  sky: 'bg-sky-50 text-sky-700',
  violet: 'bg-violet-50 text-violet-700',
  emerald: 'bg-emerald-50 text-emerald-700',
  amber: 'bg-amber-50 text-amber-700',
  red: 'bg-red-50 text-red-700',
};

/** "Gabriel Barbosa de Araujo" → "Gabriel"; Coastline's own user reads "You". */
function actor(who: string) {
  if (who === DANA.name) return { label: 'You', avatar: who };
  if (who === 'System' || who.startsWith('Coastline')) return { label: who === 'System' ? 'Coastline' : who, avatar: undefined };
  return { label: who.split(' ')[0] ?? who, avatar: who };
}

interface Run { who: string; events: TimelineEvent[] }
interface Day { key: string; at: number; runs: Run[] }

/** Newest first, grouped by day, then by runs of the same person, so names and dates aren't repeated on every line. */
function group(events: TimelineEvent[]): Day[] {
  const days: Day[] = [];
  // newest first; events logged in the same minute keep their order (reversed)
  for (const e of events.map((e, i) => ({ e, i })).sort((a, b) => b.e.at - a.e.at || b.i - a.i).map((x) => x.e)) {
    const k = dayKey(e.at);
    let day = days.at(-1);
    if (!day || day.key !== k) days.push((day = { key: k, at: e.at, runs: [] }));
    const run = day.runs.at(-1);
    if (run && run.who === e.who) run.events.push(e);
    else day.runs.push({ who: e.who, events: [e] });
  }
  return days;
}

export function Timeline({ events }: { events: TimelineEvent[] }) {
  const days = group(events);
  return (
    <div className="space-y-5">
      {days.map((d) => (
        <section key={d.key}>
          <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-400">{dayLabel(d.at)}</h3>
          <div className="space-y-3.5">
            {d.runs.map((r, i) => {
              const a = actor(r.who);
              return (
                <div key={i}>
                  <p className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-slate-800">
                    {a.avatar ? <Avatar name={a.avatar} size={22} /> : <span className="h-[22px] w-[22px] shrink-0 rounded-full bg-slate-200" />}
                    {a.label}
                  </p>
                  <ol className="ml-[10px] space-y-2 border-l border-slate-200 pl-[18px]">
                    {blocks(r.events).map((b, j) => (b.kind === 'one'
                      ? <Entry key={j} e={b.e} />
                      : <Details key={`${j}-${b.events[0]!.at}`} events={b.events} />))}
                  </ol>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

/** Long stretches of small edits fold up, so the moments that matter stay on screen. */
const FOLD_AFTER = 4;
const SHOW_WHEN_FOLDED = 2;
type Block = { kind: 'one'; e: TimelineEvent } | { kind: 'details'; events: TimelineEvent[] };
function blocks(events: TimelineEvent[]): Block[] {
  const out: Block[] = [];
  let run: TimelineEvent[] = [];
  const flush = () => {
    if (run.length > FOLD_AFTER) out.push({ kind: 'details', events: run });
    else run.forEach((e) => out.push({ kind: 'one', e }));
    run = [];
  };
  for (const e of events) {
    if (milestone(e.text)) { flush(); out.push({ kind: 'one', e }); } else run.push(e);
  }
  flush();
  return out;
}

function Details({ events }: { events: TimelineEvent[] }) {
  const [open, setOpen] = useState(false);
  const shown = open ? events : events.slice(0, SHOW_WHEN_FOLDED);
  return (
    <>
      {shown.map((e, i) => <Entry key={i} e={e} />)}
      <li className="relative">
        <span className="absolute -left-[22px] top-[6px] h-[7px] w-[7px] rounded-full border border-dashed border-slate-300 bg-white" />
        <button type="button" onClick={() => setOpen(!open)} className="text-xs font-medium text-brand-700 hover:underline">
          {open ? 'Show less' : `Show ${events.length - SHOW_WHEN_FOLDED} more`}
        </button>
      </li>
    </>
  );
}

function Entry({ e }: { e: TimelineEvent }) {
  const m = milestone(e.text);
  return (
    <li className="relative">
      {m ? (
        <span className={clsx('absolute -left-[29px] top-0 flex h-[20px] w-[20px] items-center justify-center rounded-full ring-2 ring-white', TONE[m.tone])}>
          <m.icon className="h-3 w-3" />
        </span>
      ) : (
        <span className="absolute -left-[22px] top-[6px] h-[7px] w-[7px] rounded-full bg-slate-300 ring-2 ring-white" />
      )}
      <div className="flex items-baseline gap-3">
        <p className={clsx('min-w-0 flex-1 text-sm leading-snug', m ? 'font-medium text-slate-900' : 'text-slate-600')}>{e.text}</p>
        <span className="shrink-0 text-xs tabular-nums text-slate-400">{timeLabel(e.at)}</span>
      </div>
    </li>
  );
}
