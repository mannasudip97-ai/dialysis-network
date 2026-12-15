import React, { useState } from 'react';
import { Cpu, Plus, Search, ShieldAlert, Wrench } from 'lucide-react';
import {
  DialysisMachine,
  DialysisUnit,
  MachineStatus,
  PartnerHospital,
  UserRole,
} from '../types';
import { Modal } from '../components/Modal';
import { StatusLabel } from '../components/StatusLabel';

interface MachineManagementPageProps {
  activeRole: UserRole;
  assignedUnitId: string;
  hospitals: PartnerHospital[];
  units: DialysisUnit[];
  machines: DialysisMachine[];
  onLogMaintenance: (machineId: string) => void;
  onAddMachine: (payload: {
    assetTag: string;
    model: string;
    manufacturer: string;
    serialNumber: string;
    hospitalId: string;
    unitId: string;
    bedCode: string;
  }) => void;
  onToggleMachineStatus: (machineId: string, status: MachineStatus) => void;
}

export const MachineManagementPage: React.FC<MachineManagementPageProps> = ({
  activeRole,
  assignedUnitId,
  hospitals,
  units,
  machines,
  onLogMaintenance,
  onAddMachine,
  onToggleMachineStatus,
}) => {
  const isAdmin = activeRole === 'Admin';
  const assignedUnit = units.find((u) => u.id === assignedUnitId) || units[0];

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | MachineStatus>('ALL');
  const [hospitalFilter, setHospitalFilter] = useState<string>('ALL');
  const [addOpen, setAddOpen] = useState(false);

  const [newMachine, setNewMachine] = useState({
    assetTag: `ODN-HD-0${machines.length + 1}`,
    model: 'Series 4008S NG (Sample)',
    manufacturer: 'Fresenius Medical Care',
    serialNumber: `SIM-FMC-${48200 + machines.length}`,
    hospitalId: hospitals[0]?.id || '',
    bedCode: 'Standby Pool',
  });

  // Base machine list scoped by role
  const roleScopedMachines = isAdmin
    ? machines
    : machines.filter((m) => m.unitId === assignedUnit?.id);

  const filteredMachines = roleScopedMachines.filter((m) => {
    const matchesStatus = statusFilter === 'ALL' || m.status === statusFilter;
    const matchesHospital = !isAdmin || hospitalFilter === 'ALL' || m.hospitalId === hospitalFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      m.assetTag.toLowerCase().includes(q) ||
      m.serialNumber.toLowerCase().includes(q) ||
      m.model.toLowerCase().includes(q) ||
      m.manufacturer.toLowerCase().includes(q);
    return matchesStatus && matchesHospital && matchesSearch;
  });

  const operationalCount = roleScopedMachines.filter((m) => m.status === 'Operational').length;
  const dueCount = roleScopedMachines.filter((m) => m.status === 'Maintenance Due').length;
  const offlineCount = roleScopedMachines.filter((m) => m.status === 'Offline - Service').length;

  const modalTargetUnit = isAdmin
    ? units.find((u) => u.hospitalId === newMachine.hospitalId) || units[0]
    : assignedUnit;

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMachine.assetTag.trim() || !modalTargetUnit) return;
    onAddMachine({
      ...newMachine,
      assetTag: newMachine.assetTag.trim(),
      hospitalId: modalTargetUnit.hospitalId,
      unitId: modalTargetUnit.id,
    });
    setAddOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Simulated Device Disclaimer */}
      <div className="flex items-start gap-3 rounded-2xl border border-cyan-200 bg-gradient-to-r from-cyan-50 via-teal-50/70 to-amber-50/50 p-4 text-xs text-cyan-950">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-cyan-700" aria-hidden="true" />
        <div>
          <p className="font-semibold">
            Simulated Asset Registry Only
            {!isAdmin && assignedUnit ? ` · Scoped to ${assignedUnit.unitCode}` : ''}
          </p>
          <p className="mt-0.5 text-cyan-900/80">
            This prototype tracks sample hemodialysis equipment inventory and preventive maintenance
            logs. It does not connect to or read telemetry from real medical devices.
          </p>
        </div>
      </div>

      {/* Fleet Summary Strip */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-cyan-200 bg-gradient-to-br from-cyan-50 to-white p-4">
          <p className="text-xs font-semibold text-cyan-800">
            {isAdmin ? 'Total Machines' : 'Unit Machines'}
          </p>
          <p className="font-display mt-1.5 text-2xl font-bold text-stone-900 tabular-nums">
            {roleScopedMachines.length}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-4">
          <p className="text-xs font-semibold text-emerald-800">Operational</p>
          <p className="font-display mt-1.5 text-2xl font-bold text-emerald-700 tabular-nums">
            {operationalCount}
          </p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-4">
          <p className="text-xs font-semibold text-amber-800">Maintenance Due</p>
          <p className="font-display mt-1.5 text-2xl font-bold text-amber-700 tabular-nums">
            {dueCount}
          </p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-gradient-to-br from-rose-50 to-white p-4">
          <p className="text-xs font-semibold text-rose-800">Offline - Service</p>
          <p className="font-display mt-1.5 text-2xl font-bold text-rose-700 tabular-nums">
            {offlineCount}
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-indigo-500"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search asset tag, model, serial..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-indigo-600 focus:outline-none"
            />
          </div>

          {isAdmin ? (
            <select
              value={hospitalFilter}
              onChange={(e) => setHospitalFilter(e.target.value)}
              aria-label="Filter machines by partner hospital"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-indigo-600 focus:outline-none"
            >
              <option value="ALL">All Hospitals</option>
              {hospitals.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          ) : (
            <span className="rounded-md border border-teal-200 bg-teal-50 px-3 py-2 font-mono text-xs font-semibold text-teal-800">
              Unit: {assignedUnit?.unitCode}
            </span>
          )}

          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
            {(['ALL', 'Operational', 'Maintenance Due', 'Offline - Service'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  statusFilter === st
                    ? 'bg-gradient-to-r from-teal-600 to-cyan-600 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {st === 'ALL' ? 'All' : st}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-orange-500 to-rose-500 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shadow-xs hover:opacity-95"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Register Machine</span>
        </button>
      </div>

      {/* Machine Table */}
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-left">
            <thead>
              <tr className="border-b border-stone-200 bg-gradient-to-r from-teal-50/80 via-cyan-50/50 to-orange-50/40 text-xs font-semibold text-stone-700">
                <th className="px-5 py-3">Asset &amp; Serial</th>
                <th className="px-4 py-3">Model (Sample)</th>
                <th className="px-4 py-3">Assigned Unit &amp; Bed</th>
                <th className="px-4 py-3 text-right">Run Hours</th>
                <th className="px-4 py-3">Next PM Due</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-sm">
              {filteredMachines.map((machine) => {
                const hospital = hospitals.find((h) => h.id === machine.hospitalId);
                const unit = units.find((u) => u.id === machine.unitId);
                return (
                  <tr key={machine.id} className="hover:bg-teal-50/30">
                    <td className="px-5 py-3.5">
                      <p className="font-mono text-xs font-semibold text-teal-700">
                        {machine.assetTag}
                      </p>
                      <p className="font-mono text-xs text-slate-500">{machine.serialNumber}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-medium text-slate-900">{machine.model}</p>
                      <p className="text-xs text-slate-500">{machine.manufacturer}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      {isAdmin && (
                        <p className="text-xs font-medium text-slate-900">
                          {hospital?.name || 'Central'}
                        </p>
                      )}
                      <p className="font-mono text-xs font-medium text-teal-700">
                        {unit?.unitCode} · {machine.bedCode}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-slate-800 tabular-nums">
                      {machine.operatingHours.toLocaleString()} hrs
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-700 tabular-nums">
                      {machine.nextServiceDue}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusLabel
                        label={machine.status}
                        tone={
                          machine.status === 'Operational'
                            ? 'success'
                            : machine.status === 'Maintenance Due'
                            ? 'warning'
                            : 'danger'
                        }
                      />
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-3 text-xs font-semibold">
                        {machine.status !== 'Operational' ? (
                          <button
                            type="button"
                            onClick={() => onLogMaintenance(machine.id)}
                            className="inline-flex items-center gap-1 text-emerald-700 hover:underline whitespace-nowrap"
                          >
                            <Wrench className="h-3 w-3" aria-hidden="true" />
                            <span>Log PM Complete</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onToggleMachineStatus(machine.id, 'Maintenance Due')}
                            className="text-amber-700 hover:text-amber-900 hover:underline whitespace-nowrap"
                          >
                            Flag PM Due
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

        {filteredMachines.length === 0 && (
          <div className="p-8 text-center">
            <Cpu className="mx-auto h-7 w-7 text-indigo-400" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-slate-900">No machines match your filter</p>
          </div>
        )}
      </div>

      {/* Add Machine Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Register Simulated Dialysis Machine"
        subtitle={
          isAdmin
            ? 'Adds a sample machine entry to a partner unit.'
            : `Adds a sample machine entry to ${assignedUnit?.unitCode}.`
        }
      >
        <form onSubmit={handleRegisterSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Asset Tag *</label>
              <input
                type="text"
                required
                value={newMachine.assetTag}
                onChange={(e) => setNewMachine({ ...newMachine, assetTag: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-indigo-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Serial Number *</label>
              <input
                type="text"
                required
                value={newMachine.serialNumber}
                onChange={(e) => setNewMachine({ ...newMachine, serialNumber: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-indigo-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Model</label>
              <input
                type="text"
                value={newMachine.model}
                onChange={(e) => setNewMachine({ ...newMachine, model: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Manufacturer</label>
              <input
                type="text"
                value={newMachine.manufacturer}
                onChange={(e) => setNewMachine({ ...newMachine, manufacturer: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Assign to Dialysis Unit
              </label>
              {isAdmin ? (
                <select
                  value={newMachine.hospitalId}
                  onChange={(e) => setNewMachine({ ...newMachine, hospitalId: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
                >
                  {hospitals.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="mt-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs font-semibold text-teal-700">
                  {assignedUnit?.unitCode}
                </div>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Bed Assignment</label>
              <select
                value={newMachine.bedCode}
                onChange={(e) => setNewMachine({ ...newMachine, bedCode: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-600 focus:outline-none"
              >
                {(modalTargetUnit?.beds || []).map((bed) => (
                  <option key={bed.bedCode} value={bed.bedCode}>
                    {bed.bedCode}
                  </option>
                ))}
                <option value="Standby Pool">Standby Pool</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-gradient-to-r from-teal-600 to-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
            >
              Add Machine Entry
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
