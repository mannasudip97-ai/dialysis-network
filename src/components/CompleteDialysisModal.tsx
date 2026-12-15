import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { DialysisSessionRecord } from '../types';
import { Modal } from './Modal';

interface CompleteDialysisModalProps {
  open: boolean;
  onClose: () => void;
  session: DialysisSessionRecord | null;
  unitCode?: string;
  onCompleteSession: (
    sessionId: string,
    options: {
      postWeightKg?: number;
      notes?: string;
      nextBedStatus: 'Sanitization' | 'Available';
      outcome: 'Completed' | 'Cancelled';
    }
  ) => Promise<void>;
}

export const CompleteDialysisModal: React.FC<CompleteDialysisModalProps> = ({
  open,
  onClose,
  session,
  unitCode,
  onCompleteSession,
}) => {
  const [postWeightInput, setPostWeightInput] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [nextBedStatus, setNextBedStatus] = useState<'Sanitization' | 'Available'>('Sanitization');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (!open || !session) return;
    setPostWeightInput('');
    setNotes(session.notes || '');
    setNextBedStatus('Sanitization');
    setSubmitting(false);
    setErrorMsg('');
  }, [open, session]);

  if (!session) return null;

  const startedLabel = new Date(session.startedAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const handleFinish = async (outcome: 'Completed' | 'Cancelled') => {
    setErrorMsg('');
    let parsedPostWeight: number | undefined;
    if (outcome === 'Completed' && postWeightInput.trim()) {
      const val = Number(postWeightInput);
      if (Number.isNaN(val) || val <= 0 || val > 300) {
        setErrorMsg('Enter a valid post-dialysis weight in kg.');
        return;
      }
      parsedPostWeight = Math.round(val * 10) / 10;
    }

    setSubmitting(true);
    try {
      await onCompleteSession(session.id, {
        postWeightKg: parsedPostWeight,
        notes: notes.trim().slice(0, 300) || undefined,
        nextBedStatus: outcome === 'Cancelled' ? 'Available' : nextBedStatus,
        outcome,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update dialysis session.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`End Dialysis Session · ${session.sessionCode}`}
      subtitle={`${unitCode || session.unitId} · Bed ${session.bedCode} · ${session.shift} Shift`}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono font-bold text-teal-800 tabular-nums">
                {session.patientRegCode}
              </p>
              <p className="mt-0.5 text-sm font-bold text-stone-900">{session.patientName}</p>
            </div>
            <div className="text-right font-mono text-[11px] text-stone-600 tabular-nums">
              <p>Started: {startedLabel}</p>
              {session.preWeightKg !== undefined && <p>Pre-Wt: {session.preWeightKg} kg</p>}
              {session.bpReading && <p>Pre-BP: {session.bpReading}</p>}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="complete-post-weight" className="block text-xs font-semibold text-stone-700">
              Post-Dialysis Weight (kg)
            </label>
            <input
              id="complete-post-weight"
              type="number"
              step="0.1"
              min={10}
              max={250}
              value={postWeightInput}
              onChange={(e) => setPostWeightInput(e.target.value)}
              placeholder="e.g. 62.0"
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-xs text-stone-900 tabular-nums focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="complete-next-bed" className="block text-xs font-semibold text-stone-700">
              Bed Status After Completion
            </label>
            <select
              id="complete-next-bed"
              value={nextBedStatus}
              onChange={(e) => setNextBedStatus(e.target.value as 'Sanitization' | 'Available')}
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-900 focus:border-teal-600 focus:outline-none"
            >
              <option value="Sanitization">Sanitization (Recommended)</option>
              <option value="Available">Available Immediately</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="complete-notes" className="block text-xs font-semibold text-stone-700">
            Post-Session Remarks
          </label>
          <input
            id="complete-notes"
            type="text"
            maxLength={300}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="UF achieved, vitals stable, access dressing clean"
            className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 focus:border-teal-600 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-4">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleFinish('Cancelled')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 whitespace-nowrap"
          >
            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cancel Session</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              Close
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleFinish('Completed')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-700 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:opacity-95 disabled:opacity-50 whitespace-nowrap"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Complete Dialysis</span>
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
