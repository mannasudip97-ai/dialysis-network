import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardPlus,
  Download,
  Edit3,
  Phone,
  Play,
  Search,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  DialysisMachine,
  DialysisSessionRecord,
  DialysisUnit,
  PartnerHospital,
  PatientRegistration,
  PatientRegistrationInput,
  PatientRegistrationStatus,
  StartDialysisSessionInput,
  UserRole,
} from '../types';
import { StatusLabel } from '../components/StatusLabel';
import { PatientRegistrationModal } from '../components/PatientRegistrationModal';
import { StartDialysisModal } from '../components/StartDialysisModal';
import { CompleteDialysisModal } from '../components/CompleteDialysisModal';

interface PatientRegistrationPageProps {
  activeRole: UserRole;
  assignedUnitId: string;
  initialFilterUnitId?: string;
  onClearInitialFilter?: () => void;
  hospitals: PartnerHospital[];
  units: DialysisUnit[];
  machines: DialysisMachine[];
  patientRegistrations: PatientRegistration[];
  dialysisSessions: DialysisSessionRecord[];
  patientSyncError?: string;
  onRegisterPatient: (
    payload: PatientRegistrationInput,
    existingId?: string
  ) => Promise<PatientRegistration | void>;
  onUpdatePatientStatus: (
    patientId: string,
    nextStatus: PatientRegistrationStatus
  ) => Promise<void>;
  onRemovePatientRegistration: (patientId: string) => Promise<void>;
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
}

const STATUS_FILTERS: ('ALL' | PatientRegistrationStatus)[] = [
  'ALL',
  'Active',
  'Scheduled',
  'On Hold',
  'Discharged',
];

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function getStatusTone(
  status: PatientRegistrationStatus
): 'success' | 'info' | 'warning' | 'neutral' {
  switch (status) {
    case 'Active':
      return 'success';
    case 'Scheduled':
      return 'info';
    case 'On Hold':
      return 'warning';
    case 'Discharged':
      return 'neutral';
  }
}

export const PatientRegistrationPage: React.FC<PatientRegistrationPageProps> = ({
  activeRole,
  assignedUnitId,
  initialFilterUnitId,
  onClearInitialFilter,
  hospitals,
  units,
  machines,
  patientRegistrations,
  dialysisSessions,
  patientSyncError,
  onRegisterPatient,
  onUpdatePatientStatus,
  onRemovePatientRegistration,
  onStartDialysisSession,
  onCompleteDialysisSession,
}) => {
  const isAdmin = activeRole === 'Admin';
  const canDeletePatients = activeRole === 'Admin' || activeRole === 'Unit Manager';
  const todayIso = getTodayIsoDate();

  const [selectedUnitId, setSelectedUnitId] = useState<string>(
    isAdmin ? initialFilterUnitId || 'ALL' : assignedUnitId
  );
  const [statusFilter, setStatusFilter] = useState<'ALL' | PatientRegistrationStatus>('ALL');
  const [todayOnly, setTodayOnly] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [modalDefaultUnitId, setModalDefaultUnitId] = useState<string | undefined>(undefined);
  const [editingPatient, setEditingPatient] = useState<PatientRegistration | null>(null);
  const [startModalState, setStartModalState] = useState<{
    unitId: string;
    patientId?: string;
    bedCode?: string;
  } | null>(null);
  const [completingSession, setCompletingSession] = useState<DialysisSessionRecord | null>(null);
  const [actionError, setActionError] = useState<string>('');
  const [busyPatientId, setBusyPatientId] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) {
      setSelectedUnitId(assignedUnitId);
    } else if (initialFilterUnitId) {
      setSelectedUnitId(initialFilterUnitId);
    }
  }, [isAdmin, assignedUnitId, initialFilterUnitId]);

  const visibleUnits = useMemo(
    () => (isAdmin ? units : units.filter((u) => u.id === assignedUnitId)),
    [isAdmin, units, assignedUnitId]
  );

  const unitScopedPatients = useMemo(() => {
    const base = isAdmin
      ? patientRegistrations
      : patientRegistrations.filter((p) => p.unitId === assignedUnitId);

    return [...base].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [isAdmin, patientRegistrations, assignedUnitId]);

  const activeSessions = useMemo(
    () => dialysisSessions.filter((s) => s.status === 'In Progress'),
    [dialysisSessions]
  );

  const filteredPatients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unitScopedPatients.filter((patient) => {
      if (selectedUnitId !== 'ALL' && patient.unitId !== selectedUnitId) {
        return false;
      }
      if (statusFilter !== 'ALL' && patient.status !== statusFilter) {
        return false;
      }
      if (todayOnly && patient.registrationDate !== todayIso) {
        return false;
      }
      if (!q) return true;
      const unit = units.find((u) => u.id === patient.unitId);
      return (
        patient.fullName.toLowerCase().includes(q) ||
        patient.registrationCode.toLowerCase().includes(q) ||
        patient.phoneNumber.toLowerCase().includes(q) ||
        patient.bloodGroup.toLowerCase().includes(q) ||
        patient.accessType.toLowerCase().includes(q) ||
        (patient.nephrologistName || '').toLowerCase().includes(q) ||
        (unit?.unitCode || '').toLowerCase().includes(q) ||
        (unit?.unitName || '').toLowerCase().includes(q)
      );
    });
  }, [unitScopedPatients, selectedUnitId, statusFilter, todayOnly, todayIso, searchQuery, units]);

  const totalCount = unitScopedPatients.length;
  const todayIntakeCount = unitScopedPatients.filter(
    (p) => p.registrationDate === todayIso
  ).length;
  const activeSessionCount = activeSessions.length;
  const completedTodayCount = dialysisSessions.filter(
    (s) => s.sessionDate === todayIso && s.status === 'Completed'
  ).length;

  const startTargetUnit = startModalState
    ? units.find((u) => u.id === startModalState.unitId) || null
    : null;
  const startTargetHospital = startTargetUnit
    ? hospitals.find((h) => h.id === startTargetUnit.hospitalId)
    : undefined;
  const completingUnit = completingSession
    ? units.find((u) => u.id === completingSession.unitId)
    : undefined;

  const openCreateModal = (preselectedUnitId?: string) => {
    setEditingPatient(null);
    setModalDefaultUnitId(
      preselectedUnitId || (selectedUnitId !== 'ALL' ? selectedUnitId : visibleUnits[0]?.id)
    );
    setActionError('');
    setModalOpen(true);
  };

  const openEditModal = (patient: PatientRegistration) => {
    setEditingPatient(patient);
    setModalDefaultUnitId(patient.unitId);
    setActionError('');
    setModalOpen(true);
  };

  const handleCycleStatus = async (patient: PatientRegistration) => {
    const order: PatientRegistrationStatus[] = ['Active', 'Scheduled', 'On Hold', 'Discharged'];
    const nextStatus = order[(order.indexOf(patient.status) + 1) % order.length];
    setBusyPatientId(patient.id);
    setActionError('');
    try {
      await onUpdatePatientStatus(patient.id, nextStatus);
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Could not update patient status.'
      );
    } finally {
      setBusyPatientId(null);
    }
  };

  const handleDelete = async (patient: PatientRegistration) => {
    const runningSession = activeSessions.find((s) => s.patientId === patient.id);
    if (runningSession) {
      setActionError(
        `Complete or cancel ${patient.fullName}'s active dialysis session (${runningSession.sessionCode}) before removing.`
      );
      return;
    }
    setBusyPatientId(patient.id);
    setActionError('');
    try {
      await onRemovePatientRegistration(patient.id);
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : 'Could not delete patient registration.'
      );
    } finally {
      setBusyPatientId(null);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Reg Code',
      'Unit Code',
      'Unit Name',
      'Patient Name',
      'Age',
      'Gender',
      'Blood Group',
      'Phone',
      'Access Type',
      'Frequency',
      'Preferred Shift',
      'Bed Slot',
      'Nephrologist',
      'Status',
      'Registration Date',
    ];
    const escapeCsv = (val: string | number | undefined) => {
      const str = String(val ?? '');
      return `"${str.replace(/"/g, '""')}"`;
    };
    const rows = filteredPatients.map((p) => {
      const unit = units.find((u) => u.id === p.unitId);
      return [
        p.registrationCode,
        unit?.unitCode || p.unitId,
        unit?.unitName || '',
        p.fullName,
        p.age,
        p.gender,
        p.bloodGroup,
        p.phoneNumber,
        p.accessType,
        p.frequency,
        p.preferredShift,
        p.assignedBedCode || 'Waitlist',
        p.nephrologistName || '',
        p.status,
        p.registrationDate,
      ]
        .map(escapeCsv)
        .join(',');
    });
    const csv = [headers.map(escapeCsv).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `patient-registrations-${
      selectedUnitId === 'ALL' ? 'all-units' : selectedUnitId
    }.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-teal-200 bg-gradient-to-r from-teal-50/85 via-white to-rose-50/70 p-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-base font-bold text-stone-900">
            {isAdmin
              ? 'Unit-Wise Daily Patient Registration & Dialysis Desk'
              : 'Unit Patient Registration & Dialysis Start'}
          </h2>
          <p className="mt-0.5 text-xs text-stone-600">
            Register daily patients in their assigned dialysis unit first, then launch bed sessions
            directly from the unit roster.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {filteredPatients.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-orange-500 via-rose-500 to-teal-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:opacity-95 whitespace-nowrap"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>Register Patient</span>
          </button>
        </div>
      </div>

      {(patientSyncError || actionError) && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          <span>{actionError || patientSyncError}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-stone-500">Registered Patients</p>
          <p className="mt-1 font-mono text-2xl font-bold text-stone-900 tabular-nums">
            {totalCount}
          </p>
          <p className="mt-0.5 text-[11px] text-teal-700">
            Across {visibleUnits.length} {visibleUnits.length === 1 ? 'unit' : 'units'}
          </p>
        </div>
        <div className="rounded-xl border border-orange-200 bg-orange-50/40 p-4 shadow-xs">
          <p className="text-xs font-medium text-orange-800">Today&apos;s Intake</p>
          <p className="mt-1 font-mono text-2xl font-bold text-orange-700 tabular-nums">
            {todayIntakeCount}
          </p>
          <p className="mt-0.5 text-[11px] text-orange-700">Registered on {todayIso}</p>
        </div>
        <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-4 shadow-xs">
          <p className="text-xs font-medium text-sky-800">In Dialysis Now</p>
          <p className="mt-1 font-mono text-2xl font-bold text-sky-700 tabular-nums">
            {activeSessionCount}
          </p>
          <p className="mt-0.5 text-[11px] text-sky-700">Running bed sessions</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 shadow-xs">
          <p className="text-xs font-medium text-emerald-800">Completed Today</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {completedTodayCount}
          </p>
          <p className="mt-0.5 text-[11px] text-emerald-700">Finished unit sessions</p>
        </div>
      </div>

      {/* Per-Unit Quick Registration Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-stone-900">
            Units Overview — Register Daily Patients &amp; Start Dialysis
          </h3>
          {isAdmin && selectedUnitId !== 'ALL' && (
            <button
              type="button"
              onClick={() => {
                setSelectedUnitId('ALL');
                onClearInitialFilter?.();
              }}
              className="text-xs font-semibold text-teal-700 hover:underline whitespace-nowrap"
            >
              Show All Units
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visibleUnits.map((unit) => {
            const unitPatients = unitScopedPatients.filter((p) => p.unitId === unit.id);
            const unitToday = unitPatients.filter((p) => p.registrationDate === todayIso).length;
            const unitRunning = activeSessions.filter((s) => s.unitId === unit.id).length;
            const hospital = hospitals.find((h) => h.id === unit.hospitalId);
            const isSelected = selectedUnitId === unit.id;

            return (
              <div
                key={unit.id}
                className={`flex flex-col justify-between rounded-xl border bg-white p-4 transition-colors ${
                  isSelected
                    ? 'border-teal-500 ring-2 ring-teal-500/20'
                    : 'border-stone-200 hover:border-teal-300'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-teal-700">{unit.unitCode}</p>
                      <p className="mt-0.5 truncate text-sm font-bold text-stone-900">
                        {unit.unitName}
                      </p>
                      <p className="truncate text-[11px] text-stone-500">
                        {hospital ? `${hospital.name} · ${hospital.city}` : unit.floorWing}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md bg-stone-100 px-2 py-1 font-mono text-xs font-bold text-stone-800 tabular-nums">
                      {unitPatients.length} pts
                    </span>
                  </div>

                  <div className="mt-3 flex items-center gap-3 text-[11px] font-medium text-stone-600 tabular-nums">
                    <span className="text-orange-700">{unitToday} Today</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-sky-700">{unitRunning} In Dialysis</span>
                    <span aria-hidden="true">·</span>
                    <span>{unit.totalBeds} Beds</span>
                  </div>
                </div>

                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3">
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUnitId(isSelected ? 'ALL' : unit.id);
                        if (isSelected) onClearInitialFilter?.();
                      }}
                      className="text-xs font-semibold text-teal-700 hover:text-teal-900 whitespace-nowrap"
                    >
                      {isSelected ? 'Selected · Clear' : 'Filter Unit'}
                    </button>
                  ) : (
                    <span className="text-[11px] font-semibold text-teal-700">Assigned Unit</span>
                  )}

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openCreateModal(unit.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 whitespace-nowrap"
                    >
                      <ClipboardPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Register</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStartModalState({ unitId: unit.id })}
                      className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
                    >
                      <Play className="h-3 w-3" aria-hidden="true" />
                      <span>Start</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Search & Filter Controls */}
      <div className="flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-stone-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, reg code, phone, blood group, unit..."
            className="w-full rounded-lg border border-stone-300 bg-stone-50/50 py-2 pr-3 pl-9 text-xs text-stone-900 focus:border-teal-600 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTodayOnly((prev) => !prev)}
            className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              todayOnly
                ? 'border-orange-400 bg-orange-50 text-orange-800'
                : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
            }`}
          >
            Today&apos;s Intake ({todayIntakeCount})
          </button>

          {isAdmin && (
            <select
              aria-label="Filter by Dialysis Unit"
              value={selectedUnitId}
              onChange={(e) => {
                setSelectedUnitId(e.target.value);
                if (e.target.value === 'ALL') onClearInitialFilter?.();
              }}
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-800 focus:border-teal-600 focus:outline-none"
            >
              <option value="ALL">All Units ({unitScopedPatients.length})</option>
              {visibleUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.unitCode} · {u.unitName}
                </option>
              ))}
            </select>
          )}

          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 p-1">
            {STATUS_FILTERS.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-stone-600 hover:bg-white hover:text-stone-900'
                }`}
              >
                {st === 'ALL' ? 'All Status' : st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Patient Registry Table (Desktop) & Cards (Mobile) */}
      {filteredPatients.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center">
          <Users className="mx-auto h-9 w-9 text-teal-600" aria-hidden="true" />
          <p className="mt-3 text-sm font-bold text-stone-900">
            No registered patients match this filter
          </p>
          <p className="mt-1 text-xs text-stone-500">
            Register a daily patient into a dialysis unit first, then start their dialysis session
            on an available bed.
          </p>
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-orange-500 to-teal-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-95 whitespace-nowrap"
          >
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Register First Patient</span>
          </button>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-xs md:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50/90 text-[11px] font-semibold tracking-wide text-stone-600 uppercase">
                  <th className="px-4 py-3">Reg ID &amp; Date</th>
                  <th className="px-4 py-3">Patient</th>
                  <th className="px-4 py-3">Dialysis Unit</th>
                  <th className="px-4 py-3">Access &amp; Schedule</th>
                  <th className="px-4 py-3">Dialysis Today</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredPatients.map((patient) => {
                  const unit = units.find((u) => u.id === patient.unitId);
                  const isBusy = busyPatientId === patient.id;
                  const activeSession = activeSessions.find((s) => s.patientId === patient.id);
                  const completedToday = dialysisSessions.find(
                    (s) =>
                      s.patientId === patient.id &&
                      s.sessionDate === todayIso &&
                      s.status === 'Completed'
                  );
                  const canStartDialysis =
                    !activeSession &&
                    (patient.status === 'Active' || patient.status === 'Scheduled');

                  return (
                    <tr key={patient.id} className="hover:bg-teal-50/25">
                      <td className="px-4 py-3.5 align-top">
                        <p className="font-mono font-bold text-teal-800 tabular-nums">
                          {patient.registrationCode}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-stone-500 tabular-nums">
                          {patient.registrationDate}
                        </p>
                        {patient.registrationDate === todayIso && (
                          <p className="mt-0.5 text-[11px] font-semibold text-orange-700">
                            Today&apos;s Intake
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <p className="font-semibold text-stone-900">{patient.fullName}</p>
                        <p className="mt-0.5 text-[11px] text-stone-600 tabular-nums">
                          {patient.age} yrs · {patient.gender} ·{' '}
                          <span className="font-mono font-semibold text-rose-700">
                            {patient.bloodGroup}
                          </span>
                        </p>
                        <p className="mt-0.5 flex items-center gap-1 font-mono text-[11px] text-stone-500 tabular-nums">
                          <Phone className="h-3 w-3 text-teal-700" aria-hidden="true" />
                          <span>{patient.phoneNumber}</span>
                        </p>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <p className="font-mono font-semibold text-stone-900">
                          {unit?.unitCode || patient.unitId}
                        </p>
                        <p className="mt-0.5 text-[11px] text-stone-600">
                          {unit?.unitName || 'Dialysis Unit'}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] font-semibold text-indigo-700">
                          {patient.assignedBedCode || 'Waitlist'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <p className="font-semibold text-stone-800">{patient.accessType}</p>
                        <p className="mt-0.5 text-[11px] text-stone-600">
                          {patient.frequency} · {patient.preferredShift} Shift
                        </p>
                        {patient.nephrologistName && (
                          <p className="mt-0.5 text-[11px] text-stone-500">
                            {patient.nephrologistName}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        {activeSession ? (
                          <div className="space-y-1">
                            <p className="font-mono text-[11px] font-bold text-sky-700 tabular-nums">
                              {activeSession.sessionCode} · {activeSession.bedCode}
                            </p>
                            <p className="text-[11px] font-semibold text-sky-800">
                              In Progress ({activeSession.shift})
                            </p>
                          </div>
                        ) : completedToday ? (
                          <div className="space-y-0.5">
                            <p className="font-mono text-[11px] font-semibold text-emerald-700 tabular-nums">
                              Done · {completedToday.bedCode}
                            </p>
                            <p className="text-[11px] text-stone-500">
                              {completedToday.sessionCode}
                            </p>
                          </div>
                        ) : (
                          <span className="text-[11px] text-stone-500">
                            {canStartDialysis ? 'Ready for session' : 'Not eligible'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleCycleStatus(patient)}
                          title="Click to cycle status"
                          className="rounded-md transition-transform hover:scale-[1.02] disabled:opacity-60"
                        >
                          <StatusLabel
                            label={patient.status}
                            tone={getStatusTone(patient.status)}
                          />
                        </button>
                      </td>
                      <td className="px-4 py-3.5 text-right align-top">
                        <div className="inline-flex items-center gap-1.5">
                          {activeSession ? (
                            <button
                              type="button"
                              onClick={() => setCompletingSession(activeSession)}
                              className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-700 whitespace-nowrap"
                            >
                              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                              <span>End Session</span>
                            </button>
                          ) : (
                            canStartDialysis && (
                              <button
                                type="button"
                                onClick={() =>
                                  setStartModalState({
                                    unitId: patient.unitId,
                                    patientId: patient.id,
                                    bedCode: patient.assignedBedCode,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
                              >
                                <Play className="h-3 w-3" aria-hidden="true" />
                                <span>Start Dialysis</span>
                              </button>
                            )
                          )}
                          <button
                            type="button"
                            onClick={() => openEditModal(patient)}
                            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 hover:bg-stone-50 whitespace-nowrap"
                          >
                            <Edit3 className="h-3 w-3" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          {canDeletePatients && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDelete(patient)}
                              aria-label={`Remove ${patient.fullName}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="space-y-3 md:hidden">
            {filteredPatients.map((patient) => {
              const unit = units.find((u) => u.id === patient.unitId);
              const isBusy = busyPatientId === patient.id;
              const activeSession = activeSessions.find((s) => s.patientId === patient.id);
              const completedToday = dialysisSessions.find(
                (s) =>
                  s.patientId === patient.id &&
                  s.sessionDate === todayIso &&
                  s.status === 'Completed'
              );
              const canStartDialysis =
                !activeSession &&
                (patient.status === 'Active' || patient.status === 'Scheduled');

              return (
                <article
                  key={patient.id}
                  className="rounded-xl border border-stone-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs font-bold text-teal-800 tabular-nums">
                        {patient.registrationCode}
                        {patient.registrationDate === todayIso ? ' · Today' : ''}
                      </p>
                      <h4 className="mt-0.5 text-sm font-bold text-stone-900">
                        {patient.fullName}
                      </h4>
                      <p className="text-xs text-stone-600 tabular-nums">
                        {patient.age} yrs · {patient.gender} ·{' '}
                        <span className="font-mono font-semibold text-rose-700">
                          {patient.bloodGroup}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleCycleStatus(patient)}
                    >
                      <StatusLabel label={patient.status} tone={getStatusTone(patient.status)} />
                    </button>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-stone-100 bg-stone-50 p-2.5 text-xs">
                    <div>
                      <span className="text-[11px] text-stone-500">Unit &amp; Bed</span>
                      <p className="font-mono font-semibold text-stone-900">
                        {unit?.unitCode || patient.unitId} · {patient.assignedBedCode || 'Waitlist'}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-stone-500">Access &amp; Shift</span>
                      <p className="font-semibold text-stone-900">
                        {patient.accessType} · {patient.preferredShift}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-stone-500">Today&apos;s Session</span>
                      <p className="font-medium text-stone-800">
                        {activeSession
                          ? `Running (${activeSession.bedCode})`
                          : completedToday
                          ? `Done (${completedToday.bedCode})`
                          : 'Not started'}
                      </p>
                    </div>
                    <div>
                      <span className="text-[11px] text-stone-500">Mobile</span>
                      <p className="font-mono font-medium text-stone-800 tabular-nums">
                        {patient.phoneNumber}
                      </p>
                    </div>
                  </div>

                  {patient.notes && (
                    <p className="mt-2 text-xs text-stone-600">{patient.notes}</p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2.5">
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-stone-500 tabular-nums">
                      <Activity className="h-3 w-3 text-teal-600" aria-hidden="true" />
                      Reg: {patient.registrationDate}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {activeSession ? (
                        <button
                          type="button"
                          onClick={() => setCompletingSession(activeSession)}
                          className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>End Session</span>
                        </button>
                      ) : (
                        canStartDialysis && (
                          <button
                            type="button"
                            onClick={() =>
                              setStartModalState({
                                unitId: patient.unitId,
                                patientId: patient.id,
                                bedCode: patient.assignedBedCode,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                          >
                            <Play className="h-3 w-3" aria-hidden="true" />
                            <span>Start Dialysis</span>
                          </button>
                        )
                      )}
                      <button
                        type="button"
                        onClick={() => openEditModal(patient)}
                        className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                      >
                        Edit
                      </button>
                      {canDeletePatients && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(patient)}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}

      <PatientRegistrationModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingPatient(null);
        }}
        activeRole={activeRole}
        assignedUnitId={assignedUnitId}
        units={units}
        hospitals={hospitals}
        defaultUnitId={modalDefaultUnitId}
        editingPatient={editingPatient}
        onSubmit={onRegisterPatient}
        onRegisteredStartDialysis={(created) =>
          setStartModalState({
            unitId: created.unitId,
            patientId: created.id,
            bedCode: created.assignedBedCode,
          })
        }
      />

      <StartDialysisModal
        open={Boolean(startTargetUnit)}
        onClose={() => setStartModalState(null)}
        unit={startTargetUnit}
        hospital={startTargetHospital}
        patients={patientRegistrations}
        activeSessions={activeSessions}
        machines={machines}
        preselectedBedCode={startModalState?.bedCode}
        preselectedPatientId={startModalState?.patientId}
        onStartSession={async (input) => {
          await onStartDialysisSession(input);
        }}
        onRequestRegisterPatient={(unitId) => openCreateModal(unitId)}
      />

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
