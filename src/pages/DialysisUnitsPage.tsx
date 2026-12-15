import React, { useEffect, useState } from 'react';
import {
  Activity,
  BedDouble,
  CheckCircle2,
  ClipboardPlus,
  Droplets,
  Play,
  Plus,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  BedOperationalStatus,
  DialysisMachine,
  DialysisSessionRecord,
  DialysisUnit,
  PartnerHospital,
  PatientRegistration,
  PatientRegistrationInput,
  StaffMember,
  StartDialysisSessionInput,
  UserRole,
} from '../types';
import { Modal } from '../components/Modal';
import { PatientRegistrationModal } from '../components/PatientRegistrationModal';
import { StartDialysisModal } from '../components/StartDialysisModal';
import { CompleteDialysisModal } from '../components/CompleteDialysisModal';
import { StatusLabel } from '../components/StatusLabel';

interface DialysisUnitsPageProps {
  activeRole: UserRole;
  assignedUnitId: string;
  hospitals: PartnerHospital[];
  units: DialysisUnit[];
  machines: DialysisMachine[];
  staff: StaffMember[];
  patientRegistrations: PatientRegistration[];
  dialysisSessions: DialysisSessionRecord[];
  initialFilterHospitalId?: string;
  onClearInitialFilter: () => void;
  onUpdateBedStatus: (unitId: string, bedCode: string, nextStatus: BedOperationalStatus) => void;
  onStartDialysisSession: (input: StartDialysisSessionInput) => Promise<DialysisSessionRecord>;
  onCompleteDialysisSession: (
    sessionId: string,
    options: {
      postWeightKg?: number;
      notes?: string;
      nextBedStatus: 'Sanitization' | 'Available';
      outcome: 'Completed' | 'Cancelled';
    }
  ) => Promise<void>;
  onAddBedsToUnit: (
    unitId: string,
    count: number,
    shiftSchedule: 'Morning' | 'Afternoon' | 'Evening',
    initialStatus?: BedOperationalStatus
  ) => void;
  onSetUnitBedCapacity: (
    unitId: string,
    targetCount: number,
    shiftSchedule: 'Morning' | 'Afternoon' | 'Evening',
    initialStatus?: BedOperationalStatus
  ) => void;
  onRemoveBedFromUnit: (unitId: string, bedCode: string) => void;
  onRegisterPatient: (
    payload: PatientRegistrationInput,
    existingId?: string
  ) => Promise<PatientRegistration | void>;
  onOpenUnitPatients: (unitId: string) => void;
}

const MAX_BEDS_PER_UNIT = 20;

// Manual status cycling skips 'Occupied (Sample)' so beds can only be occupied by starting dialysis for a registered patient.
const MANUAL_BED_STATUS_CYCLE: BedOperationalStatus[] = [
  'Available',
  'Sanitization',
  'Maintenance',
];

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export const DialysisUnitsPage: React.FC<DialysisUnitsPageProps> = ({
  activeRole,
  assignedUnitId,
  hospitals,
  units,
  machines,
  staff,
  patientRegistrations,
  dialysisSessions,
  initialFilterHospitalId,
  onClearInitialFilter,
  onUpdateBedStatus,
  onStartDialysisSession,
  onCompleteDialysisSession,
  onAddBedsToUnit,
  onSetUnitBedCapacity,
  onRemoveBedFromUnit,
  onRegisterPatient,
  onOpenUnitPatients,
}) => {
  const isAdmin = activeRole === 'Admin';
  const [hospitalFilter, setHospitalFilter] = useState<string>(initialFilterHospitalId || 'ALL');
  const [addBedsUnitId, setAddBedsUnitId] = useState<string | null>(null);
  const [registerPatientUnitId, setRegisterPatientUnitId] = useState<string | null>(null);
  const [startModalState, setStartModalState] = useState<{
    unitId: string;
    bedCode?: string;
    patientId?: string;
  } | null>(null);
  const [completingSession, setCompletingSession] = useState<DialysisSessionRecord | null>(null);
  const [targetBedCount, setTargetBedCount] = useState<number>(4);
  const [newBedShift, setNewBedShift] = useState<'Morning' | 'Afternoon' | 'Evening'>('Morning');
  const [newBedStatus, setNewBedStatus] = useState<BedOperationalStatus>('Available');

  const todayIso = getTodayIsoDate();

  useEffect(() => {
    if (initialFilterHospitalId) {
      setHospitalFilter(initialFilterHospitalId);
    }
  }, [initialFilterHospitalId]);

  const filteredUnits = isAdmin
    ? hospitalFilter === 'ALL'
      ? units
      : units.filter((u) => u.hospitalId === hospitalFilter)
    : units.filter((u) => u.id === assignedUnitId);

  const modalUnit = units.find((u) => u.id === addBedsUnitId) || null;
  const startTargetUnit = startModalState
    ? units.find((u) => u.id === startModalState.unitId) || null
    : null;
  const startTargetHospital = startTargetUnit
    ? hospitals.find((h) => h.id === startTargetUnit.hospitalId)
    : undefined;
  const completingUnit = completingSession
    ? units.find((u) => u.id === completingSession.unitId)
    : undefined;

  const getBedTone = (status: BedOperationalStatus) => {
    switch (status) {
      case 'Available':
        return 'success';
      case 'Occupied (Sample)':
        return 'info';
      case 'Sanitization':
        return 'warning';
      case 'Maintenance':
        return 'danger';
    }
  };

  const getBedSurface = (status: BedOperationalStatus) => {
    switch (status) {
      case 'Available':
        return 'border-emerald-200 bg-emerald-50/50';
      case 'Occupied (Sample)':
        return 'border-sky-200 bg-sky-50/60';
      case 'Sanitization':
        return 'border-amber-200 bg-amber-50/60';
      case 'Maintenance':
        return 'border-rose-200 bg-rose-50/60';
    }
  };

  const getBedIconColor = (status: BedOperationalStatus) => {
    switch (status) {
      case 'Available':
        return 'bg-emerald-600 text-white';
      case 'Occupied (Sample)':
        return 'bg-sky-600 text-white';
      case 'Sanitization':
        return 'bg-amber-600 text-white';
      case 'Maintenance':
        return 'bg-rose-600 text-white';
    }
  };

  const modalUnitActiveBedCodes = new Set(
    modalUnit
      ? dialysisSessions
          .filter((s) => s.unitId === modalUnit.id && s.status === 'In Progress')
          .map((s) => s.bedCode)
      : []
  );
  const modalRemovableCount = modalUnit
    ? modalUnit.beds.filter(
        (b) => b.status === 'Available' && !modalUnitActiveBedCodes.has(b.bedCode)
      ).length
    : 0;
  const modalMinAllowedBeds = modalUnit
    ? Math.max(1, modalUnit.beds.length - modalRemovableCount)
    : 1;

  const openManageBedsModal = (unit: DialysisUnit) => {
    setAddBedsUnitId(unit.id);
    setTargetBedCount(
      unit.totalBeds < MAX_BEDS_PER_UNIT
        ? Math.min(MAX_BEDS_PER_UNIT, unit.totalBeds + 1)
        : MAX_BEDS_PER_UNIT
    );
    setNewBedStatus('Available');
  };

  const handleConfirmAddBeds = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalUnit) return;
    const clamped = Math.min(MAX_BEDS_PER_UNIT, Math.max(modalMinAllowedBeds, targetBedCount));
    onSetUnitBedCapacity(modalUnit.id, clamped, newBedShift, newBedStatus);
    setAddBedsUnitId(null);
    setNewBedStatus('Available');
  };

  return (
    <div className="space-y-6">
      {/* Header & Filter Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-teal-200 bg-gradient-to-r from-teal-50/80 via-white to-orange-50/70 p-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-base font-bold text-stone-900">
            {isAdmin ? 'Dialysis Units & Daily Intake Operations' : 'Assigned Dialysis Unit Operations'}
          </h2>
          <p className="mt-0.5 text-xs text-stone-600">
            Register daily patients in the unit first, then start dialysis on an available bed slot
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!isAdmin ? (
            <span className="rounded-md border border-teal-200 bg-teal-50 px-3 py-1.5 font-mono text-xs font-semibold text-teal-800">
              Scoped to {filteredUnits[0]?.unitCode || 'Assigned Unit'}
            </span>
          ) : (
            <div className="flex items-center gap-2">
              <label htmlFor="unit-hospital-filter" className="text-xs font-medium text-stone-600">
                Partner Hospital:
              </label>
              <select
                id="unit-hospital-filter"
                value={hospitalFilter}
                onChange={(e) => {
                  setHospitalFilter(e.target.value);
                  onClearInitialFilter();
                }}
                className="rounded-lg border border-teal-200 bg-white px-3 py-2 text-xs font-medium text-stone-800 focus:border-teal-600 focus:outline-none"
              >
                <option value="ALL">All Partner Units ({units.length})</option>
                {hospitals.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} ({h.city})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Units List */}
      <div className={`grid grid-cols-1 gap-6 ${isAdmin ? 'lg:grid-cols-2' : 'max-w-4xl'}`}>
        {filteredUnits.map((unit) => {
          const hospital = hospitals.find((h) => h.id === unit.hospitalId);
          const useTwoColGrid = unit.beds.length > 4;

          const unitPatients = patientRegistrations.filter((p) => p.unitId === unit.id);
          const unitSessions = dialysisSessions.filter((s) => s.unitId === unit.id);
          const activeUnitSessions = unitSessions.filter((s) => s.status === 'In Progress');
          const todayCompletedSessions = unitSessions.filter(
            (s) => s.sessionDate === todayIso && s.status === 'Completed'
          );
          const todayRegisteredCount = unitPatients.filter(
            (p) => p.registrationDate === todayIso
          ).length;
          const availableBedsCount = unit.beds.filter(
            (b) =>
              b.status === 'Available' &&
              !activeUnitSessions.some((s) => s.bedCode === b.bedCode)
          ).length;

          // Sort unit queue: In Progress patients first, then today's registrations, then Active/Scheduled
          const sortedQueuePatients = [...unitPatients].sort((a, b) => {
            const aActive = activeUnitSessions.some((s) => s.patientId === a.id) ? 0 : 1;
            const bActive = activeUnitSessions.some((s) => s.patientId === b.id) ? 0 : 1;
            if (aActive !== bActive) return aActive - bActive;
            const aToday = a.registrationDate === todayIso ? 0 : 1;
            const bToday = b.registrationDate === todayIso ? 0 : 1;
            if (aToday !== bToday) return aToday - bToday;
            return (b.createdAt || '').localeCompare(a.createdAt || '');
          });

          return (
            <section
              key={unit.id}
              className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs"
            >
              <div className="h-1.5 w-full bg-gradient-to-r from-teal-500 via-emerald-500 to-orange-500" />
              <div className="p-5">
                {/* Unit Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-teal-700">{unit.unitCode}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-indigo-700">
                        {unit.totalBeds}-Bed Unit
                      </span>
                    </div>
                    <h3 className="font-display mt-1 text-base font-bold text-slate-900">
                      {unit.unitName}
                    </h3>
                    {isAdmin && (
                      <p className="mt-0.5 text-xs text-slate-600">
                        Host Nursing Home:{' '}
                        <span className="font-semibold text-blue-800">
                          {hospital ? `${hospital.name} (${hospital.city})` : 'Unassigned'}
                        </span>
                      </p>
                    )}
                  </div>

                  <StatusLabel
                    label={unit.status}
                    tone={
                      unit.status === 'Operational'
                        ? 'success'
                        : unit.status === 'Partial Capacity'
                        ? 'warning'
                        : 'danger'
                    }
                  />
                </div>

                {/* Unit Metadata Row */}
                <div className="grid grid-cols-3 gap-3 border-b border-slate-100 py-3.5 text-xs">
                  <div>
                    <span className="flex items-center gap-1 text-slate-500">
                      <UserCheck className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                      <span>Unit Manager</span>
                    </span>
                    <p className="mt-1 truncate font-semibold text-slate-900">
                      {unit.unitManagerName}
                    </p>
                  </div>
                  <div>
                    <span className="flex items-center gap-1 text-slate-500">
                      <Droplets className="h-3.5 w-3.5 text-cyan-600" aria-hidden="true" />
                      <span>RO Plant Status</span>
                    </span>
                    <p
                      className={`mt-1 font-semibold ${
                        unit.roPlantState === 'Nominal'
                          ? 'text-emerald-700'
                          : unit.roPlantState === 'Backwash Scheduled'
                          ? 'text-amber-700'
                          : 'text-rose-700'
                      }`}
                    >
                      {unit.roPlantState}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-500">Today&apos;s Sessions</span>
                    <p className="mt-1 font-mono text-sm font-bold text-violet-700 tabular-nums">
                      {unit.todaySessionsCount} / {unit.dailyCapacitySessions}
                    </p>
                  </div>
                </div>

                {/* Bed Slots List / Grid */}
                <div className="mt-4">
                  <div className="mb-2.5 flex items-center justify-between text-xs font-semibold text-slate-600">
                    <span>
                      Unit Bed Slots ({unit.totalBeds} / {MAX_BEDS_PER_UNIT} beds · {unit.floorWing})
                    </span>
                    <span className="font-mono text-[11px] text-emerald-700 tabular-nums">
                      {availableBedsCount} Available · {activeUnitSessions.length} Active
                    </span>
                  </div>

                  <div
                    className={`grid gap-2.5 ${
                      useTwoColGrid ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                    }`}
                  >
                    {unit.beds.map((bed) => {
                      const machine = machines.find(
                        (m) =>
                          m.id === bed.assignedMachineId ||
                          (m.unitId === unit.id && m.bedCode === bed.bedCode)
                      );
                      const activeSessionOnBed = activeUnitSessions.find(
                        (s) => s.bedCode === bed.bedCode
                      );
                      const cycleIdx = MANUAL_BED_STATUS_CYCLE.indexOf(bed.status);
                      const nextManualStatus =
                        MANUAL_BED_STATUS_CYCLE[(cycleIdx + 1) % MANUAL_BED_STATUS_CYCLE.length];

                      const displayStatus: BedOperationalStatus = activeSessionOnBed
                        ? 'Occupied (Sample)'
                        : bed.status;

                      return (
                        <div
                          key={bed.bedCode}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition-colors ${getBedSurface(
                            displayStatus
                          )}`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${getBedIconColor(
                                displayStatus
                              )}`}
                            >
                              <BedDouble className="h-3.5 w-3.5" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-xs font-bold text-slate-900">
                                  {bed.bedCode}
                                </span>
                                <span className="text-slate-400">·</span>
                                <span className="truncate font-mono text-[11px] font-medium text-indigo-700">
                                  {machine ? machine.assetTag : 'Standby'}
                                </span>
                              </div>
                              <p className="truncate text-[11px] text-slate-600">
                                {activeSessionOnBed
                                  ? `${activeSessionOnBed.patientRegCode} · ${activeSessionOnBed.patientName}`
                                  : `${bed.shiftSchedule} · ${bed.currentSlotRef}`}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {activeSessionOnBed ? (
                              <button
                                type="button"
                                onClick={() => setCompletingSession(activeSessionOnBed)}
                                className="inline-flex items-center gap-1 rounded-md border border-sky-300 bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-700 whitespace-nowrap"
                              >
                                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                <span>End Session</span>
                              </button>
                            ) : (
                              <>
                                {bed.status === 'Available' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setStartModalState({
                                        unitId: unit.id,
                                        bedCode: bed.bedCode,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
                                    title={
                                      unitPatients.length === 0
                                        ? 'Register a patient in this unit first to start dialysis'
                                        : `Start dialysis on ${bed.bedCode}`
                                    }
                                  >
                                    <Play className="h-2.5 w-2.5" aria-hidden="true" />
                                    <span>Start</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateBedStatus(unit.id, bed.bedCode, nextManualStatus)
                                  }
                                  title={`Change bed state to ${nextManualStatus}`}
                                  className="rounded-md transition-transform hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-blue-600"
                                >
                                  <StatusLabel
                                    label={bed.status === 'Occupied (Sample)' ? 'Occupied' : bed.status}
                                    tone={getBedTone(bed.status)}
                                  />
                                </button>
                              </>
                            )}
                            {unit.beds.length > 1 &&
                              bed.status === 'Available' &&
                              !activeSessionOnBed && (
                                <button
                                  type="button"
                                  onClick={() => onRemoveBedFromUnit(unit.id, bed.bedCode)}
                                  title={`Remove unused ${bed.bedCode}`}
                                  aria-label={`Remove ${bed.bedCode}`}
                                  className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-rose-100 hover:text-rose-700"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Working Staff in This Unit */}
                <div className="mt-4 rounded-lg border border-violet-200/80 bg-violet-50/40 p-3.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-violet-900">
                    <span>Staff Working in Unit</span>
                    <span className="font-mono text-emerald-700 tabular-nums">
                      {staff.filter((s) => s.unitId === unit.id && s.status === 'On Duty').length} On
                      Duty / {staff.filter((s) => s.unitId === unit.id).length} Total
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {staff.filter((s) => s.unitId === unit.id).length === 0 ? (
                      <span className="text-xs text-slate-500">No staff assigned yet.</span>
                    ) : (
                      staff
                        .filter((s) => s.unitId === unit.id)
                        .map((member) => (
                          <div
                            key={member.id}
                            className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                          >
                            <span className="font-semibold text-slate-900">{member.fullName}</span>
                            <span className="text-slate-400">·</span>
                            <span className="text-indigo-700">{member.role}</span>
                            <span className="text-slate-400">·</span>
                            <span
                              className={`font-semibold ${
                                member.status === 'On Duty'
                                  ? 'text-emerald-700'
                                  : member.status === 'On Leave'
                                  ? 'text-amber-700'
                                  : 'text-slate-500'
                              }`}
                            >
                              {member.status}
                            </span>
                          </div>
                        ))
                    )}
                  </div>
                </div>

                {/* Daily Registered Patients & Dialysis Queue */}
                <div className="mt-4 rounded-lg border border-teal-200/80 bg-teal-50/45 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-teal-950">
                    <span className="flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                      <span>Daily Patients &amp; Dialysis Queue</span>
                    </span>
                    <span className="font-mono text-[11px] text-teal-800 tabular-nums">
                      {todayRegisteredCount} Today · {activeUnitSessions.length} Running ·{' '}
                      {todayCompletedSessions.length} Done · {unitPatients.length} Total
                    </span>
                  </div>

                  {unitPatients.length === 0 ? (
                    <div className="mt-2.5 rounded-md border border-amber-200 bg-amber-50/80 px-3 py-2.5 text-xs text-stone-700">
                      <p className="font-semibold text-stone-900">
                        Register a patient in {unit.unitCode} to start dialysis
                      </p>
                      <p className="mt-0.5 text-[11px] text-stone-600">
                        Daily patients must be registered in this unit first before a bed session can
                        be started.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-2.5 space-y-2">
                      {sortedQueuePatients.slice(0, 5).map((patient) => {
                        const activeSession = activeUnitSessions.find(
                          (s) => s.patientId === patient.id
                        );
                        const completedToday = todayCompletedSessions.find(
                          (s) => s.patientId === patient.id
                        );
                        const isTodayIntake = patient.registrationDate === todayIso;
                        const canStart =
                          !activeSession &&
                          (patient.status === 'Active' || patient.status === 'Scheduled');

                        return (
                          <div
                            key={patient.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-teal-200 bg-white px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-[11px] font-bold text-teal-700 tabular-nums">
                                  {patient.registrationCode}
                                </span>
                                <span className="text-stone-300">·</span>
                                <span className="font-semibold text-stone-900">
                                  {patient.fullName}
                                </span>
                                <span className="text-stone-300">·</span>
                                <span className="text-[11px] text-stone-600">
                                  {patient.preferredShift}
                                </span>
                                {isTodayIntake && (
                                  <>
                                    <span className="text-stone-300">·</span>
                                    <span className="font-semibold text-orange-700">
                                      Today&apos;s Intake
                                    </span>
                                  </>
                                )}
                              </div>
                              <p className="mt-0.5 text-[11px] text-stone-500">
                                {activeSession ? (
                                  <span className="font-semibold text-sky-700">
                                    In Dialysis on {activeSession.bedCode} ({activeSession.sessionCode})
                                  </span>
                                ) : completedToday ? (
                                  <span className="font-semibold text-emerald-700">
                                    Completed today on {completedToday.bedCode}
                                  </span>
                                ) : (
                                  <span>
                                    {patient.accessType} · Status: {patient.status}
                                  </span>
                                )}
                              </p>
                            </div>

                            <div className="shrink-0">
                              {activeSession ? (
                                <button
                                  type="button"
                                  onClick={() => setCompletingSession(activeSession)}
                                  className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-100 whitespace-nowrap"
                                >
                                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                  <span>Complete</span>
                                </button>
                              ) : canStart ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setStartModalState({
                                      unitId: unit.id,
                                      patientId: patient.id,
                                      bedCode: patient.assignedBedCode,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
                                >
                                  <Play className="h-2.5 w-2.5" aria-hidden="true" />
                                  <span>Start Dialysis</span>
                                </button>
                              ) : (
                                <span className="text-[11px] font-medium text-stone-500">
                                  {patient.status}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-teal-200/60 pt-2.5">
                    <button
                      type="button"
                      onClick={() => onOpenUnitPatients(unit.id)}
                      className="text-xs font-semibold text-teal-800 hover:text-teal-950 hover:underline whitespace-nowrap"
                    >
                      View Full Unit Registry ({unitPatients.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setRegisterPatientUnitId(unit.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-teal-700 to-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:opacity-95 whitespace-nowrap"
                    >
                      <ClipboardPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Register Patient</span>
                    </button>
                  </div>
                </div>

                {/* Unit Actions */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
                  {unitPatients.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => setRegisterPatientUnitId(unit.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-100 whitespace-nowrap"
                    >
                      <ClipboardPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Register Patient to Start</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setStartModalState({ unitId: unit.id })}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-teal-600 to-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-95 whitespace-nowrap"
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Start Dialysis Session</span>
                    </button>
                  )}

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={unit.totalBeds >= MAX_BEDS_PER_UNIT}
                      onClick={() => onAddBedsToUnit(unit.id, 1, 'Morning')}
                      title={
                        unit.totalBeds >= MAX_BEDS_PER_UNIT
                          ? 'Maximum 20 beds per unit reached'
                          : 'Add 1 Available bed to this unit'
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-100 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>+1 Bed</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openManageBedsModal(unit)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-orange-500 to-rose-500 px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 whitespace-nowrap tabular-nums"
                    >
                      <BedDouble className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {unit.totalBeds >= MAX_BEDS_PER_UNIT
                          ? `Beds (${unit.totalBeds}/20)`
                          : `Add Beds (${unit.totalBeds}/20)`}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {filteredUnits.length === 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <Activity className="mx-auto h-8 w-8 text-teal-500" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-slate-900">No dialysis units found</p>
        </div>
      )}

      {/* Configure / Add Unit Beds Modal (1 to 20 Beds) */}
      <Modal
        open={Boolean(modalUnit)}
        onClose={() => setAddBedsUnitId(null)}
        title={`Unit Bed Capacity · ${modalUnit?.unitCode || 'Unit'}`}
        subtitle={
          modalUnit
            ? `Each unit supports 1 to ${MAX_BEDS_PER_UNIT} beds. Currently ${modalUnit.totalBeds} of ${MAX_BEDS_PER_UNIT} beds active.`
            : undefined
        }
        maxWidthClass="max-w-xl"
      >
        {modalUnit && (() => {
          const delta = targetBedCount - modalUnit.totalBeds;
          const remainingToAdd = MAX_BEDS_PER_UNIT - modalUnit.totalBeds;
          return (
            <form onSubmit={handleConfirmAddBeds} className="space-y-4">
              {/* 1–20 Visual Slot Grid */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-stone-700">
                    Select Total Beds for This Unit (1–20)
                  </span>
                  <span className="font-mono text-xs font-bold text-teal-800 tabular-nums">
                    Target: {targetBedCount} / {MAX_BEDS_PER_UNIT} Beds
                  </span>
                </div>

                <div className="mt-2 grid grid-cols-5 gap-1.5 sm:grid-cols-10">
                  {Array.from({ length: MAX_BEDS_PER_UNIT }, (_, idx) => idx + 1).map((num) => {
                    const locked = num < modalMinAllowedBeds;
                    const isExistingRetained = num <= modalUnit.totalBeds && num <= targetBedCount;
                    const isNewlyAdded = num > modalUnit.totalBeds && num <= targetBedCount;
                    const isRemoved = num <= modalUnit.totalBeds && num > targetBedCount;

                    let btnClass =
                      'border-stone-200 bg-white text-stone-600 hover:border-teal-400 hover:text-teal-800';
                    if (locked) {
                      btnClass =
                        'border-stone-200 bg-stone-100 text-stone-400 cursor-not-allowed';
                    } else if (isNewlyAdded) {
                      btnClass = 'border-orange-500 bg-orange-500 text-white';
                    } else if (isExistingRetained) {
                      btnClass = 'border-teal-700 bg-teal-700 text-white';
                    } else if (isRemoved) {
                      btnClass = 'border-rose-300 border-dashed bg-rose-50 text-rose-700';
                    }

                    return (
                      <button
                        key={num}
                        type="button"
                        disabled={locked}
                        onClick={() => setTargetBedCount(num)}
                        title={
                          locked
                            ? 'Active/occupied beds cannot be removed'
                            : `Set unit to ${num} ${num === 1 ? 'bed' : 'beds'}`
                        }
                        className={`rounded-lg border py-2 font-mono text-xs font-bold tabular-nums transition-colors ${btnClass}`}
                      >
                        {num}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] text-stone-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-teal-700" aria-hidden="true" />
                    Current Beds
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-xs bg-orange-500" aria-hidden="true" />
                    New Beds to Add
                  </span>
                  {modalMinAllowedBeds > 1 && (
                    <span>Locked below {modalMinAllowedBeds} (active/non-available beds)</span>
                  )}
                </div>
              </div>

              {/* Slider + Quick Increment Controls */}
              <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="unit-bed-range" className="text-xs font-semibold text-stone-700">
                    Adjust Capacity ({modalMinAllowedBeds}–{MAX_BEDS_PER_UNIT})
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[1, 2, 4].map((inc) => (
                      <button
                        key={inc}
                        type="button"
                        disabled={remainingToAdd <= 0 || targetBedCount >= MAX_BEDS_PER_UNIT}
                        onClick={() =>
                          setTargetBedCount((prev) => Math.min(MAX_BEDS_PER_UNIT, prev + inc))
                        }
                        className="rounded-md border border-orange-200 bg-white px-2.5 py-1 font-mono text-xs font-semibold text-orange-700 hover:bg-orange-50 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        +{inc}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={targetBedCount === MAX_BEDS_PER_UNIT}
                      onClick={() => setTargetBedCount(MAX_BEDS_PER_UNIT)}
                      className="rounded-md border border-teal-200 bg-teal-50 px-2.5 py-1 font-mono text-xs font-semibold text-teal-800 hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Max 20
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <input
                    id="unit-bed-range"
                    type="range"
                    min={modalMinAllowedBeds}
                    max={MAX_BEDS_PER_UNIT}
                    value={targetBedCount}
                    onChange={(e) => setTargetBedCount(Number(e.target.value))}
                    className="h-2 flex-1 cursor-pointer accent-teal-700"
                  />
                  <input
                    type="number"
                    aria-label="Target total beds (1 to 20)"
                    min={modalMinAllowedBeds}
                    max={MAX_BEDS_PER_UNIT}
                    value={targetBedCount}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!Number.isNaN(val)) {
                        setTargetBedCount(
                          Math.min(MAX_BEDS_PER_UNIT, Math.max(modalMinAllowedBeds, val))
                        );
                      }
                    }}
                    className="w-16 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-center font-mono text-sm font-bold text-stone-900 tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              {/* New Bed Defaults (only needed when adding beds) */}
              {delta > 0 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Default Shift Schedule (New Beds)
                    </label>
                    <select
                      value={newBedShift}
                      onChange={(e) =>
                        setNewBedShift(e.target.value as 'Morning' | 'Afternoon' | 'Evening')
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                    >
                      <option value="Morning">Morning</option>
                      <option value="Afternoon">Afternoon</option>
                      <option value="Evening">Evening</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Initial Bed Condition
                    </label>
                    <select
                      value={newBedStatus}
                      onChange={(e) => setNewBedStatus(e.target.value as BedOperationalStatus)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                    >
                      <option value="Available">Available</option>
                      <option value="Sanitization">Sanitization</option>
                      <option value="Maintenance">Maintenance</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="rounded-lg border border-teal-200 bg-teal-50/70 p-3 text-xs text-teal-900">
                {delta > 0 ? (
                  <span>
                    Adding{' '}
                    <strong className="font-mono">
                      +{delta} {delta === 1 ? 'Bed' : 'Beds'}
                    </strong>{' '}
                    · Capacity:{' '}
                    <strong className="font-mono">
                      {modalUnit.totalBeds} → {targetBedCount} / {MAX_BEDS_PER_UNIT} Beds
                    </strong>{' '}
                    ({targetBedCount * 3} daily shift capacity)
                  </span>
                ) : delta < 0 ? (
                  <span>
                    Removing{' '}
                    <strong className="font-mono">
                      {Math.abs(delta)} unused Available{' '}
                      {Math.abs(delta) === 1 ? 'Bed' : 'Beds'}
                    </strong>{' '}
                    · Capacity:{' '}
                    <strong className="font-mono">
                      {modalUnit.totalBeds} → {targetBedCount} / {MAX_BEDS_PER_UNIT} Beds
                    </strong>
                  </span>
                ) : (
                  <span>
                    Current capacity:{' '}
                    <strong className="font-mono">
                      {modalUnit.totalBeds} / {MAX_BEDS_PER_UNIT} Beds
                    </strong>{' '}
                    ({modalUnit.totalBeds * 3} daily shift capacity)
                  </span>
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setAddBedsUnitId(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={delta === 0}
                  className="rounded-lg bg-gradient-to-r from-orange-500 via-rose-500 to-teal-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {delta > 0
                    ? `Add ${delta} ${delta === 1 ? 'Bed' : 'Beds'} (Total ${targetBedCount}/20)`
                    : delta < 0
                    ? `Update to ${targetBedCount} Beds`
                    : 'Select New Bed Count'}
                </button>
              </div>
            </form>
          );
        })()}
      </Modal>

      {/* Unit-Scoped Patient Registration Modal */}
      <PatientRegistrationModal
        open={Boolean(registerPatientUnitId)}
        onClose={() => setRegisterPatientUnitId(null)}
        activeRole={activeRole}
        assignedUnitId={assignedUnitId}
        units={units}
        hospitals={hospitals}
        defaultUnitId={registerPatientUnitId || undefined}
        onSubmit={onRegisterPatient}
        onRegisteredStartDialysis={(created) =>
          setStartModalState({
            unitId: created.unitId,
            patientId: created.id,
            bedCode: created.assignedBedCode,
          })
        }
      />

      {/* Registration-Gated Start Dialysis Modal */}
      <StartDialysisModal
        open={Boolean(startTargetUnit)}
        onClose={() => setStartModalState(null)}
        unit={startTargetUnit}
        hospital={startTargetHospital}
        patients={patientRegistrations}
        activeSessions={dialysisSessions.filter((s) => s.status === 'In Progress')}
        machines={machines}
        preselectedBedCode={startModalState?.bedCode}
        preselectedPatientId={startModalState?.patientId}
        onStartSession={async (input) => {
          await onStartDialysisSession(input);
        }}
        onRequestRegisterPatient={(unitId) => setRegisterPatientUnitId(unitId)}
      />

      {/* Complete / End Dialysis Session Modal */}
      <CompleteDialysisModal
        open={Boolean(completingSession)}
        onClose={() => setCompletingSession(null)}
        session={completingSession}
        unitCode={completingUnit?.unitCode}
        onCompleteSession={onCompleteDialysisSession}
      />
    </div>
  );
};
