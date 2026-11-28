import React, { useEffect, useState } from 'react';
import { Activity, BedDouble, Check, Droplets, Plus, Trash2, UserCheck } from 'lucide-react';
import {
  BedOperationalStatus,
  DialysisMachine,
  DialysisUnit,
  PartnerHospital,
  StaffMember,
  UserRole,
} from '../types';
import { Modal } from '../components/Modal';
import { StatusLabel } from '../components/StatusLabel';

interface DialysisUnitsPageProps {
  activeRole: UserRole;
  assignedUnitId: string;
  hospitals: PartnerHospital[];
  units: DialysisUnit[];
  machines: DialysisMachine[];
  staff: StaffMember[];
  initialFilterHospitalId?: string;
  onClearInitialFilter: () => void;
  onUpdateBedStatus: (unitId: string, bedCode: string, nextStatus: BedOperationalStatus) => void;
  onLogSampleSession: (unitId: string) => void;
  onAddBedsToUnit: (
    unitId: string,
    count: number,
    shiftSchedule: 'Morning' | 'Afternoon' | 'Evening',
    initialStatus?: BedOperationalStatus
  ) => void;
  onRemoveBedFromUnit: (unitId: string, bedCode: string) => void;
}

const BED_STATUS_CYCLE: BedOperationalStatus[] = [
  'Available',
  'Occupied (Sample)',
  'Sanitization',
  'Maintenance',
];

export const DialysisUnitsPage: React.FC<DialysisUnitsPageProps> = ({
  activeRole,
  assignedUnitId,
  hospitals,
  units,
  machines,
  staff,
  initialFilterHospitalId,
  onClearInitialFilter,
  onUpdateBedStatus,
  onLogSampleSession,
  onAddBedsToUnit,
  onRemoveBedFromUnit,
}) => {
  const isAdmin = activeRole === 'Admin';
  const [hospitalFilter, setHospitalFilter] = useState<string>(initialFilterHospitalId || 'ALL');
  const [addBedsUnitId, setAddBedsUnitId] = useState<string | null>(null);
  const [bedsToAddInput, setBedsToAddInput] = useState<string>('2');
  const [newBedShift, setNewBedShift] = useState<'Morning' | 'Afternoon' | 'Evening'>('Morning');
  const [newBedStatus, setNewBedStatus] = useState<BedOperationalStatus>('Available');

  const parsedBedsToAdd = Math.max(1, parseInt(bedsToAddInput, 10) || 1);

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

  const handleConfirmAddBeds = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addBedsUnitId) return;
    const count = Math.max(1, parseInt(bedsToAddInput, 10) || 1);
    onAddBedsToUnit(addBedsUnitId, count, newBedShift, newBedStatus);
    setAddBedsUnitId(null);
    setBedsToAddInput('2');
    setNewBedStatus('Available');
  };

  return (
    <div className="space-y-6">
      {/* Header & Filter Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-teal-200 bg-gradient-to-r from-teal-50/70 via-white to-sky-50/70 p-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            {isAdmin ? 'Dialysis Units (Variable Bed Capacity)' : 'Assigned Dialysis Unit Details'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-600">
            Units can be configured with 2, 4, 10, or more beds · Anonymized shift slots only
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!isAdmin ? (
            <span className="rounded-md border border-teal-200 bg-teal-50 px-3 py-1.5 font-mono text-xs font-semibold text-teal-800">
              Scoped to {filteredUnits[0]?.unitCode || 'Assigned Unit'}
            </span>
          ) : (
            <div className="flex items-center gap-2">
              <label htmlFor="unit-hospital-filter" className="text-xs font-medium text-slate-600">
                Partner Hospital:
              </label>
              <select
                id="unit-hospital-filter"
                value={hospitalFilter}
                onChange={(e) => {
                  setHospitalFilter(e.target.value);
                  onClearInitialFilter();
                }}
                className="rounded-lg border border-teal-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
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

          return (
            <section
              key={unit.id}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white"
            >
              <div className="h-1.5 w-full bg-gradient-to-r from-teal-500 via-cyan-500 to-blue-600" />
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
                      <span>RO Plant (Sample)</span>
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
                      Unit Bed Slots ({unit.totalBeds} beds · {unit.floorWing})
                    </span>
                    <span className="text-blue-700">Click status to cycle</span>
                  </div>

                  <div
                    className={`grid gap-2.5 ${
                      useTwoColGrid ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
                    }`}
                  >
                    {unit.beds.map((bed) => {
                      const machine = machines.find((m) => m.id === bed.assignedMachineId);
                      const currentIdx = BED_STATUS_CYCLE.indexOf(bed.status);
                      const nextStatus =
                        BED_STATUS_CYCLE[(currentIdx + 1) % BED_STATUS_CYCLE.length];

                      return (
                        <div
                          key={bed.bedCode}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition-colors ${getBedSurface(
                            bed.status
                          )}`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <div
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${getBedIconColor(
                                bed.status
                              )}`}
                            >
                              <BedDouble className="h-3.5 w-3.5" aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-xs font-bold text-slate-900">
                                  {bed.bedCode}
                                </span>
                                <span className="text-xs text-slate-400">·</span>
                                <span className="truncate font-mono text-[11px] font-medium text-indigo-700">
                                  {machine ? machine.assetTag : 'Standby'}
                                </span>
                              </div>
                              <p className="truncate text-[11px] text-slate-600">
                                {bed.shiftSchedule} · {bed.currentSlotRef}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onUpdateBedStatus(unit.id, bed.bedCode, nextStatus)}
                              title={`Cycle status to ${nextStatus}`}
                              className="rounded-md transition-transform hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-blue-600"
                            >
                              <StatusLabel label={bed.status} tone={getBedTone(bed.status)} />
                            </button>
                            {unit.beds.length > 1 && bed.status === 'Available' && (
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

                {/* Unit Actions */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
                  <button
                    type="button"
                    onClick={() => onLogSampleSession(unit.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-teal-600 to-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-95 whitespace-nowrap"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Log Sample Session (+1)</span>
                  </button>

                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onAddBedsToUnit(unit.id, 1, 'Morning')}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>+1 Bed</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddBedsUnitId(unit.id);
                        setBedsToAddInput('2');
                        setNewBedStatus('Available');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add Beds</span>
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

      {/* Add Multiple Beds Modal */}
      <Modal
        open={Boolean(modalUnit)}
        onClose={() => setAddBedsUnitId(null)}
        title={`Add Beds to ${modalUnit?.unitCode || 'Unit'}`}
        subtitle={
          modalUnit
            ? `Currently ${modalUnit.totalBeds} beds configured. Expand this unit to 4, 6, 10, or more beds.`
            : undefined
        }
      >
        {modalUnit && (
          <form onSubmit={handleConfirmAddBeds} className="space-y-4">
            <div>
              <span className="block text-xs font-medium text-slate-700">
                Quick Add Presets (or enter any count below — no limit)
              </span>
              <div className="mt-2 grid grid-cols-5 gap-2">
                {[1, 2, 4, 8, 12].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setBedsToAddInput(String(preset))}
                    className={`rounded-lg border py-2 font-mono text-xs font-semibold transition-colors ${
                      parsedBedsToAdd === preset && bedsToAddInput !== ''
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    +{preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Beds to Add (Unlimited)
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={bedsToAddInput}
                  onChange={(e) => setBedsToAddInput(e.target.value)}
                  onBlur={() => {
                    if (!bedsToAddInput || parseInt(bedsToAddInput, 10) < 1) {
                      setBedsToAddInput('1');
                    }
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-indigo-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Default Shift Schedule
                </label>
                <select
                  value={newBedShift}
                  onChange={(e) =>
                    setNewBedShift(e.target.value as 'Morning' | 'Afternoon' | 'Evening')
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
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
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
                >
                  <option value="Available">Available</option>
                  <option value="Occupied (Sample)">Occupied (Sample)</option>
                  <option value="Sanitization">Sanitization</option>
                  <option value="Maintenance">Maintenance</option>
                </select>
              </div>
            </div>

            <div className="rounded-lg border border-teal-200 bg-teal-50/70 p-3 text-xs text-teal-900">
              New Unit Capacity:{' '}
              <strong className="font-mono">
                {modalUnit.totalBeds} → {modalUnit.totalBeds + parsedBedsToAdd} Beds
              </strong>{' '}
              ({(modalUnit.totalBeds + parsedBedsToAdd) * 3} daily shift capacity)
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
                className="rounded-lg bg-gradient-to-r from-indigo-600 to-teal-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
              >
                Add {parsedBedsToAdd} {parsedBedsToAdd === 1 ? 'Bed' : 'Beds'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
