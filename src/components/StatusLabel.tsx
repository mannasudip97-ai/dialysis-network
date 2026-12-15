import React from 'react';
import { AlertCircle, CheckCircle2, Clock, Wrench } from 'lucide-react';

type Tone = 'success' | 'warning' | 'danger' | 'neutral' | 'info';

interface StatusLabelProps {
  label: string;
  tone?: Tone;
}

const TONE_MAP: Record<Tone, { bg: string; text: string; icon: React.ReactNode }> = {
  success: {
    bg: 'bg-emerald-100/80 border-emerald-300/80',
    text: 'text-emerald-900',
    icon: <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />,
  },
  warning: {
    bg: 'bg-amber-100/85 border-amber-300/80',
    text: 'text-amber-950',
    icon: <Clock className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />,
  },
  danger: {
    bg: 'bg-rose-100/85 border-rose-300/80',
    text: 'text-rose-950',
    icon: <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-700" aria-hidden="true" />,
  },
  info: {
    bg: 'bg-cyan-100/80 border-cyan-300/80',
    text: 'text-cyan-950',
    icon: <Wrench className="h-3.5 w-3.5 shrink-0 text-cyan-700" aria-hidden="true" />,
  },
  neutral: {
    bg: 'bg-stone-100 border-stone-300/80',
    text: 'text-stone-800',
    icon: <Clock className="h-3.5 w-3.5 shrink-0 text-stone-600" aria-hidden="true" />,
  },
};

export const StatusLabel: React.FC<StatusLabelProps> = ({ label, tone = 'neutral' }) => {
  const style = TONE_MAP[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${style.bg} ${style.text}`}
    >
      {style.icon}
      <span>{label}</span>
    </span>
  );
};
