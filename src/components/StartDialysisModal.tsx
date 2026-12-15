import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BedDouble,
  ClipboardPlus,
  Loader2,
  Play,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  DialysisMachine,
  DialysisSessionRecord,
  DialysisUnit,
  PartnerHospital,
  PatientRegistration,
  StartDialysisSessionInput,
} from '../types';
import { Modal } from './Modal';

interface StartDialysisModalProps {
  open: boolean;
  onClose: () => void;
  unit: DialysisUnit | null;
  hospital?: PartnerHospital;
  patients: PatientRegistration[];
  activeSessions: DialysisSessionRecord[];
  machines: DialysisMachine[];
  preselectedBedCode?: string;
  preselectedPatientId?: string;
  onStartSession: (input: StartDialysisSessionInput) => Promise<void>;
  onRequestRegisterPatient: (unitId: string) => void;
}

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export const StartDialysisModal: React.FC<StartDialysisModalProps> = ({
  open,
  onClose,
  unit,
  hospital,
  patients,
  activeSessions,
  machines,
  preselectedBedCode,
  preselectedPatientId,
  onStartSession,
  onRequestRegisterPatient,
}) => {
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [selectedBedCode, setSelectedBedCode] = useState<string>('');
  const [shift, setShift] = useState<'Morning' | 'Afternoon' | 'Evening'>('Morning');
  const [preWeightInput, setPreWeightInput] = useState<string>('');
  const [bpReading, setBpReading] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const todayIso = getTodayIsoDate();

  const unitPatients = useMemo(() => {
    if (!unit) return [];
    return patients.filter((p) => p.unitId === unit.id);
  }, [unit, patients]);

  const inProgressPatientIds = useMemo(
    () => new Set(activeSessions.filter((s) => s.status === 'In Progress').map((s) => s.patientId)),
    [activeSessions]
  );

  const eligiblePatients = useMemo(() => {
    const list = unitPatients.filter(
      (p) => (p.status === 'Active' || p.status === 'Scheduled') && !inProgressPatientIds.has(p.id)
    );
    return [...list].sort((a, b) => {
      const aToday = a.registrationDate === todayIso ? 0 : 1;
      const bToday = b.registrationDate === todayIso ? 0 : 1;
      if (aToday !== bToday) return aToday - bToday;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });
  }, [unitPatients, inProgressPatientIds, todayIso]);

  const availableBeds = useMemo(() => {
    if (!unit) return [];
    const occupiedBedCodes = new Set(
      activeSessions
        .filter((s) => s.unitId === unit.id && s.status === 'In Progress')
        .map((s) => s.bedCode)
    );
    return unit.beds.filter(
      (b) => b.status === 'Available' && !occupiedBedCodes.has(b.bedCode)
    );
  }, [unit, activeSessions]);

  useEffect(() => {
    if (!open || !unit) return;
    setErrorMsg('');
    setSubmitting(false);
    setPreWeightInput('');
    setBpReading('');
    setNotes('');

    const matchedPatient =
      (preselectedPatientId && eligiblePatients.find((p) => p.id === preselectedPatientId)) ||
      eligiblePatients[0] ||
      null;

    setSelectedPatientId(matchedPatient?.id || '');
    if (matchedPatient) {
      setShift(matchedPatient.preferredShift);
    }

    const matchedBed =
      (preselectedBedCode && availableBeds.find((b) => b.bedCode === preselectedBedCode)) ||
      (matchedPatient?.assignedBedCode &&
        availableBeds.find((b) => b.bedCode === matchedPatient.assignedBedCode)) ||
      availableBeds[0] ||
      null;

    setSelectedBedCode(matchedBed?.bedCode || '');
    if (!matchedPatient && matchedBed) {
      setShift(matchedBed.shiftSchedule);
    }
  }, [open, unit, preselectedBedCode, preselectedPatientId, eligiblePatients, availableBeds]);

  const selectedPatient = eligiblePatients.find((p) => p.id === selectedPatientId) || null;
  const selectedBed = availableBeds.find((b) => b.bedCode === selectedBedCode) || null;
  const linkedMachine = selectedBed
    ? machines.find(
        (m) =>
          m.id === selectedBed.assignedMachineId ||
          (unit && m.unitId === unit.id && m.bedCode === selectedBed.bedCode)
      )
    : undefined;

  const handlePatientSelectChange = (nextPatientId: string) => {
    setSelectedPatientId(nextPatientId);
    const pat = eligiblePatients.find((p) => p.id === nextPatientId);
    if (!pat) return;
    setShift(pat.preferredShift);
    if (!preselectedBedCode && pat.assignedBedCode) {
      const preferredAvailable = availableBeds.find((b) => b.bedCode === pat.assignedBedCode);
      if (preferredAvailable) {
        setSelectedBedCode(preferredAvailable.bedCode);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unit) return;
    setErrorMsg('');

    if (!selectedPatient) {
      setErrorMsg('Select a registered patient in this unit before starting dialysis.');
      return;
    }
    if (!selectedBed) {
      setErrorMsg('Select an Available bed slot in this unit.');
      return;
    }

    let parsedPreWeight: number | undefined;
    if (preWeightInput.trim()) {
      const val = Number(preWeightInput);
      if (Number.isNaN(val) || val <= 0 || val > 300) {
        setErrorMsg('Enter a valid pre-dialysis weight in kg (e.g. 62.5).');
        return;
      }
      parsedPreWeight = Math.round(val * 10) / 10;
    }

    setSubmitting(true);
    try {
      await onStartSession({
        unitId: unit.id,
        patientId: selectedPatient.id,
        bedCode: selectedBed.bedCode,
        shift,
        preWeightKg: parsedPreWeight,
        bpReading: bpReading.trim().slice(0, 32) || undefined,
        notes: notes.trim().slice(0, 300) || undefined,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start dialysis session.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!unit) return null;

  const hasRegisteredPatients = unitPatients.length > 0;
  const hasEligiblePatients = eligiblePatients.length > 0;
  const hasAvailableBeds = availableBeds.length > 0;
  const canStart = hasEligiblePatients && hasAvailableBeds;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Start Dialysis Session · ${unit.unitCode}`}
      subtitle={`${unit.unitName}${hospital ? ` · ${hospital.name}` : ''} · Registration-verified unit intake`}
      maxWidthClass="max-w-xl"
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

        {/* Strict Registration Gate: No registered patients or none eligible */}
        {!hasRegisteredPatients ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-stone-800">
            <div className="flex items-start gap-2.5">
              <ClipboardPlus className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <div className="space-y-2">
                <p className="font-bold text-stone-900">
                  Patient Registration Required Before Starting Dialysis
                </p>
                <p className="leading-relaxed text-stone-600">
                  No patients are registered in <span className="font-mono font-semibold">{unit.unitCode}</span>{' '}
                  yet. Register today&apos;s patient in this unit first, then you can start their dialysis
                  session on an available bed.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onRequestRegisterPatient(unit.id);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-teal-600 to-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95 whitespace-nowrap"
                  >
                    <ClipboardPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Register Patient in {unit.unitCode}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : !hasEligiblePatients ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-stone-800">
            <div className="flex items-start gap-2.5">
              <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <div className="space-y-2">
                <p className="font-bold text-stone-900">
                  No Eligible Registered Patients Available to Start
                </p>
                <p className="leading-relaxed text-stone-600">
                  Every registered patient in <span className="font-mono font-semibold">{unit.unitCode}</span>{' '}
                  either already has an active dialysis session in progress or is marked On Hold /
                  Discharged. Register a new daily patient in this unit to start a session.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onRequestRegisterPatient(unit.id);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-teal-600 to-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95 whitespace-nowrap"
                  >
                    <ClipboardPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Register New Daily Patient</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {!hasAvailableBeds && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
              >
                <BedDouble className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <span>
                  All beds in <span className="font-mono font-semibold">{unit.unitCode}</span> are currently
                  Occupied, in Sanitization, or under Maintenance. Complete an active session or mark a bed
                  Available first.
                </span>
              </div>
            )}

            {/* Step 1: Select Unit-Registered Patient */}
            <div className="rounded-xl border border-teal-200 bg-teal-50/45 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="start-session-patient" className="text-xs font-semibold text-stone-800">
                  Registered Patient in {unit.unitCode} *
                </label>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequestRegisterPatient(unit.id);
                  }}
                  className="text-[11px] font-semibold text-teal-800 hover:underline whitespace-nowrap"
                >
                  + Register Another Patient
                </button>
              </div>
              <select
                id="start-session-patient"
                value={selectedPatientId}
                onChange={(e) => handlePatientSelectChange(e.target.value)}
                required
                className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-900 focus:border-teal-600 focus:outline-none"
              >
                {eligiblePatients.map((p) => {
                  const isToday = p.registrationDate === todayIso;
                  return (
                    <option key={p.id} value={p.id}>
                      {isToday ? '[Today] ' : ''}
                      {p.registrationCode} · {p.fullName} ({p.accessType} · {p.status})
                    </option>
                  );
                })}
              </select>

              {selectedPatient && (
                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-600">
                  <span className="font-semibold text-stone-900">
                    {selectedPatient.age} yrs · {selectedPatient.gender} · {selectedPatient.bloodGroup}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Access: {selectedPatient.accessType}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Reg: {selectedPatient.registrationDate}
                  </span>
                  {selectedPatient.assignedBedCode && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-teal-800">
                        Preferred Bed: {selectedPatient.assignedBedCode}
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Step 2: Bed Slot & Shift */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="start-session-bed" className="block text-xs font-semibold text-stone-700">
                  Available Bed Slot *
                </label>
                <select
                  id="start-session-bed"
                  value={selectedBedCode}
                  onChange={(e) => setSelectedBedCode(e.target.value)}
                  disabled={!hasAvailableBeds}
                  required
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-xs font-semibold text-stone-900 focus:border-teal-600 focus:outline-none disabled:bg-stone-100"
                >
                  {availableBeds.length === 0 ? (
                    <option value="">No Available Beds</option>
                  ) : (
                    availableBeds.map((bed) => {
                      const mach = machines.find(
                        (m) =>
                          m.id === bed.assignedMachineId ||
                          (m.unitId === unit.id && m.bedCode === bed.bedCode)
                      );
                      return (
                        <option key={bed.bedCode} value={bed.bedCode}>
                          {bed.bedCode} · {mach ? mach.assetTag : 'Standby'} ({bed.shiftSchedule})
                        </option>
                      );
                    })
                  )}
                </select>
                {linkedMachine && (
                  <p className="mt-1 font-mono text-[11px] text-stone-500">
                    Machine: {linkedMachine.assetTag} ({linkedMachine.model})
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="start-session-shift" className="block text-xs font-semibold text-stone-700">
                  Dialysis Shift *
                </label>
                <select
                  id="start-session-shift"
                  value={shift}
                  onChange={(e) =>
                    setShift(e.target.value as 'Morning' | 'Afternoon' | 'Evening')
                  }
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-900 focus:border-teal-600 focus:outline-none"
                >
                  <option value="Morning">Morning</option>
                  <option value="Afternoon">Afternoon</option>
                  <option value="Evening">Evening</option>
                </select>
              </div>
            </div>

            {/* Step 3: Optional Pre-Dialysis Vitals & Notes */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="start-pre-weight" className="block text-xs font-semibold text-stone-700">
                  Pre-Weight (kg)
                </label>
                <input
                  id="start-pre-weight"
                  type="number"
                  step="0.1"
                  min={10}
                  max={250}
                  value={preWeightInput}
                  onChange={(e) => setPreWeightInput(e.target.value)}
                  placeholder="e.g. 64.5"
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-xs text-stone-900 tabular-nums focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="start-pre-bp" className="block text-xs font-semibold text-stone-700">
                  Pre-BP (mmHg)
                </label>
                <input
                  id="start-pre-bp"
                  type="text"
                  maxLength={32}
                  value={bpReading}
                  onChange={(e) => setBpReading(e.target.value)}
                  placeholder="e.g. 134/82"
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-xs text-stone-900 tabular-nums focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="start-notes" className="block text-xs font-semibold text-stone-700">
                  Session Remarks
                </label>
                <input
                  id="start-notes"
                  type="text"
                  maxLength={300}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Heparin / UF target"
                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-4">
              <p className="flex items-center gap-1.5 text-[11px] text-stone-500">
                <ShieldCheck className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
                <span>Verified registered patient in {unit.unitCode}</span>
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !canStart}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-teal-600 via-emerald-600 to-orange-500 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:opacity-95 disabled:opacity-50 whitespace-nowrap"
                >
                  {submitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>Start Dialysis Session</span>
                </button>
              </div>
            </div>
          </form>
        )}

        {hasRegisteredPatients && (
          <div className="flex items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-[11px] text-stone-600">
            <Activity className="h-3.5 w-3.5 shrink-0 text-teal-700" aria-hidden="true" />
            <span>
              Daily rule enforced: Only patients registered under <strong className="font-mono">{unit.unitCode}</strong> can start dialysis here.
            </span>
          </div>
        )}
      </div>
    </Modal>
  );
};
