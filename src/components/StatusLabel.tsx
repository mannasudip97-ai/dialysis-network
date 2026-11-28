import React from 'react';
import { AlertCircle, CheckCircle2, Clock, Wrench } from 'lucide-react';

type Tone = 'success' | 'warning' | 'danger' | 'neutral' | 'info';

interface StatusLabelProps {
  label: string;
  tone?: Tone;
}

const TONE_MAP: Record<Tone, { bg: string; text: string; icon: React.ReactNode }> = {
  success: {
    bg: 'bg-emerald-50 border-emerald-200',
    text: 'text-emerald-800',
    icon: <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />,
  },
  warning: {
    bg: 'bg-amber-50 border-amber-200',
    text: 'text-amber-800',
    icon: <Clock className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />,
  },
  danger: {
    bg: 'bg-rose-50 border-rose-200',
    text: 'text-rose-800',
    icon: <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-600" aria-hidden="true" />,
  },
  info: {
    bg: 'bg-sky-50 border-sky-200',
    text: 'text-sky-800',
    icon: <Wrench className="h-3.5 w-3.5 shrink-0 text-sky-600" aria-hidden="true" />,
  },
  neutral: {
    bg: 'bg-slate-100 border-slate-200',
    text: 'text-slate-700',
    icon: <Clock className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />,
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
