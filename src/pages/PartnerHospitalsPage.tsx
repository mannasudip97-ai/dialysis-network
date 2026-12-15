import React, { useState } from 'react';
import { AlertTriangle, Building2, ExternalLink, MapPin, Plus, Search, Trash2 } from 'lucide-react';
import { DialysisUnit, HospitalStatus, PartnerHospital } from '../types';
import { Modal } from '../components/Modal';
import { StatusLabel } from '../components/StatusLabel';

interface PartnerHospitalsPageProps {
  hospitals: PartnerHospital[];
  units: DialysisUnit[];
  initialFilterHospitalId?: string;
  onAddHospitalWithUnit: (payload: {
    name: string;
    city: string;
    district: string;
    address: string;
    directorName: string;
    contactEmail: string;
    revenueSharePct: number;
    unitManagerName: string;
    initialBedCount: number;
  }) => void;
  onRemoveHospital: (hospitalId: string) => void;
  onToggleHospitalStatus: (hospitalId: string) => void;
  onInspectUnit: (hospitalId: string) => void;
}

const CARD_TOP_ACCENTS = [
  'from-orange-500 to-rose-500',
  'from-teal-500 to-emerald-500',
  'from-fuchsia-500 to-purple-600',
  'from-amber-500 to-orange-500',
  'from-cyan-500 to-blue-600',
  'from-emerald-500 to-teal-600',
];

export const PartnerHospitalsPage: React.FC<PartnerHospitalsPageProps> = ({
  hospitals,
  units,
  initialFilterHospitalId,
  onAddHospitalWithUnit,
  onRemoveHospital,
  onToggleHospitalStatus,
  onInspectUnit,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | HospitalStatus>('ALL');
  const [selectedHospitalId, setSelectedHospitalId] = useState<string | null>(
    initialFilterHospitalId || null
  );
  const [hospitalToRemove, setHospitalToRemove] = useState<PartnerHospital | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);

  const [formState, setFormState] = useState({
    name: '',
    city: '',
    district: 'Balasore',
    address: '',
    directorName: '',
    contactEmail: '',
    revenueSharePct: 35,
    unitManagerName: '',
    initialBedInput: '2',
  });

  const parsedInitialBeds = Math.min(20, Math.max(1, parseInt(formState.initialBedInput, 10) || 1));

  const filteredHospitals = hospitals.filter((h) => {
    const matchesStatus = statusFilter === 'ALL' || h.status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      h.name.toLowerCase().includes(q) ||
      h.city.toLowerCase().includes(q) ||
      h.district.toLowerCase().includes(q) ||
      h.code.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const selectedHospital = hospitals.find((h) => h.id === selectedHospitalId) || null;
  const selectedUnit = selectedHospital
    ? units.find((u) => u.hospitalId === selectedHospital.id) || null
    : null;

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.name.trim() || !formState.city.trim() || !formState.directorName.trim()) return;
    onAddHospitalWithUnit({
      ...formState,
      name: formState.name.trim(),
      city: formState.city.trim(),
      address: formState.address.trim() || `${formState.city.trim()}, ${formState.district}, Odisha`,
      directorName: formState.directorName.trim(),
      contactEmail: formState.contactEmail.trim() || 'partner-desk@sample-odn.org',
      unitManagerName: formState.unitManagerName.trim() || 'Assigned Unit Lead',
      initialBedCount: parsedInitialBeds,
    });
    setFormState({
      name: '',
      city: '',
      district: 'Balasore',
      address: '',
      directorName: '',
      contactEmail: '',
      revenueSharePct: 35,
      unitManagerName: '',
      initialBedInput: '2',
    });
    setAddModalOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-orange-200/80 bg-white p-5 sm:flex-row sm:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-orange-500"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search nursing home, city, or code..."
              className="w-full rounded-lg border border-stone-300 bg-white py-2 pr-3 pl-9 text-sm text-stone-900 focus:border-orange-500 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-100 p-1">
            {(['ALL', 'Active', 'Onboarding', 'Inactive'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  statusFilter === status
                    ? 'bg-gradient-to-r from-orange-500 to-rose-500 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {status === 'ALL' ? 'All' : status}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setAddModalOpen(true)}
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-teal-600 to-emerald-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-teal-600"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Partner Hospital</span>
        </button>
      </div>

      {/* Hospital Cards Grid */}
      {filteredHospitals.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <Building2 className="mx-auto h-8 w-8 text-blue-500" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-slate-900">
            No partner hospitals match filter
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Clear your search or add a new sample nursing home.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredHospitals.map((hospital, idx) => {
            const linkedUnit = units.find((u) => u.hospitalId === hospital.id);
            const topGradient = CARD_TOP_ACCENTS[idx % CARD_TOP_ACCENTS.length];
            return (
              <article
                key={hospital.id}
                className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white transition-all hover:border-blue-300"
              >
                <div>
                  <div className={`h-1.5 w-full bg-gradient-to-r ${topGradient}`} />
                  <div className="p-5 pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold text-indigo-700">
                          {hospital.code}
                        </p>
                        <h2 className="font-display mt-0.5 truncate text-base font-bold text-slate-900">
                          {hospital.name}
                        </h2>
                      </div>
                      <StatusLabel
                        label={hospital.status}
                        tone={
                          hospital.status === 'Active'
                            ? 'success'
                            : hospital.status === 'Onboarding'
                            ? 'info'
                            : 'neutral'
                        }
                      />
                    </div>

                    <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-600">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-teal-600" aria-hidden="true" />
                      <span className="truncate">
                        {hospital.city}, {hospital.district} District
                      </span>
                    </p>

                    <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-xs">
                      <div>
                        <dt className="text-slate-500">Hospital Director</dt>
                        <dd className="mt-0.5 truncate font-medium text-slate-900">
                          {hospital.directorName}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Revenue Share</dt>
                        <dd className="mt-0.5 font-mono font-semibold text-emerald-700 tabular-nums">
                          {hospital.revenueSharePct}% Partner
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Linked Dialysis Unit</dt>
                        <dd className="mt-0.5 font-mono font-semibold text-teal-700">
                          {linkedUnit ? linkedUnit.unitCode : 'Not Linked'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Unit Bed Setup</dt>
                        <dd className="mt-0.5 font-semibold text-blue-700">
                          {linkedUnit ? `${linkedUnit.totalBeds}-Bed Unit` : '—'}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedHospitalId(hospital.id)}
                      className="text-xs font-semibold text-slate-700 hover:text-blue-700 hover:underline whitespace-nowrap"
                    >
                      Hospital Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => setHospitalToRemove(hospital)}
                      aria-label={`Remove ${hospital.name}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-800 hover:underline whitespace-nowrap"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onInspectUnit(hospital.id)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900 hover:underline whitespace-nowrap"
                  >
                    <span>Open Dialysis Unit</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Hospital Detail Modal */}
      <Modal
        open={Boolean(selectedHospital)}
        onClose={() => setSelectedHospitalId(null)}
        title={selectedHospital?.name || 'Hospital Profile'}
        subtitle={
          selectedHospital
            ? `${selectedHospital.code} · Partner Nursing Home Record (Separate from Dialysis Unit)`
            : undefined
        }
      >
        {selectedHospital && (
          <div className="space-y-5 text-sm">
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-slate-500">District &amp; City</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {selectedHospital.city}, {selectedHospital.district}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Partnership Start</dt>
                <dd className="mt-0.5 font-mono text-slate-900">
                  {selectedHospital.partnershipStart}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-500">Nursing Home Address</dt>
                <dd className="mt-0.5 text-slate-800">{selectedHospital.address}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Medical Director</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {selectedHospital.directorName}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Partner Contact (Sample)</dt>
                <dd className="mt-0.5 truncate text-slate-700">
                  {selectedHospital.contactEmail}
                </dd>
              </div>
            </dl>

            <div className="rounded-lg border border-teal-200 bg-teal-50/70 p-4">
              <p className="text-xs font-semibold text-teal-900">Separated Dialysis Unit Link</p>
              <div className="mt-2 flex items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-semibold text-teal-700">
                    {selectedUnit?.unitCode || 'Pending'}
                  </p>
                  <p className="text-xs text-slate-700">
                    {selectedUnit?.unitName} · {selectedUnit?.totalBeds} Beds
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const id = selectedHospital.id;
                    setSelectedHospitalId(null);
                    onInspectUnit(id);
                  }}
                  className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
                >
                  Inspect Unit
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onToggleHospitalStatus(selectedHospital.id)}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {selectedHospital.status === 'Active' ? 'Mark Onboarding' : 'Mark Active'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedHospital;
                    setSelectedHospitalId(null);
                    setHospitalToRemove(target);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Remove Hospital</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setSelectedHospitalId(null)}
                className="rounded-lg bg-gradient-to-r from-teal-600 to-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Confirm Remove Partner Hospital Modal */}
      <Modal
        open={Boolean(hospitalToRemove)}
        onClose={() => setHospitalToRemove(null)}
        title="Remove Partner Hospital"
        subtitle={
          hospitalToRemove ? `${hospitalToRemove.code} · ${hospitalToRemove.name}` : undefined
        }
      >
        {hospitalToRemove && (
          <div className="space-y-4 text-sm">
            <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-950">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              <div className="space-y-1 leading-relaxed">
                <p className="font-semibold">
                  Removing this partner nursing home will also remove its linked operational records:
                </p>
                <ul className="list-disc space-y-0.5 pl-4 text-rose-900">
                  <li>
                    Linked dialysis unit (
                    {units.find((u) => u.hospitalId === hospitalToRemove.id)?.unitCode ||
                      hospitalToRemove.linkedUnitId}
                    ) and its bed configuration
                  </li>
                  <li>Assigned machines, unit-level inventory items, and billing batch records</li>
                  <li>Unit staff will be moved to Pending approval under Central pool</li>
                </ul>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setHospitalToRemove(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = hospitalToRemove.id;
                  if (selectedHospitalId === id) {
                    setSelectedHospitalId(null);
                  }
                  onRemoveHospital(id);
                  setHospitalToRemove(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Remove Partner Hospital</span>
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Add Partner Hospital + Flexible Bed Count Unit Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Register Partner Nursing Home"
        subtitle="Creates a partner hospital record and provisions its separate dialysis unit with custom bed count."
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Nursing Home Name *
            </label>
            <input
              type="text"
              required
              value={formState.name}
              onChange={(e) => setFormState({ ...formState, name: e.target.value })}
              placeholder="e.g., Balasore Seva Nursing Home"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">City / Town *</label>
              <input
                type="text"
                required
                value={formState.city}
                onChange={(e) => setFormState({ ...formState, city: e.target.value })}
                placeholder="e.g., Balasore"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">District</label>
              <input
                type="text"
                value={formState.district}
                onChange={(e) => setFormState({ ...formState, district: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Nursing Home Address</label>
              <input
                type="text"
                value={formState.address}
                onChange={(e) => setFormState({ ...formState, address: e.target.value })}
                placeholder="Plot / Road, City"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Contact Email (Sample)
              </label>
              <input
                type="email"
                value={formState.contactEmail}
                onChange={(e) => setFormState({ ...formState, contactEmail: e.target.value })}
                placeholder="desk@hospital-sample.org"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Medical Director *</label>
              <input
                type="text"
                required
                value={formState.directorName}
                onChange={(e) => setFormState({ ...formState, directorName: e.target.value })}
                placeholder="e.g., Dr. S. K. Jena"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Partner Share (%)</label>
              <input
                type="number"
                min={20}
                max={60}
                value={formState.revenueSharePct}
                onChange={(e) =>
                  setFormState({ ...formState, revenueSharePct: Number(e.target.value) || 35 })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Unit Manager Name
              </label>
              <input
                type="text"
                value={formState.unitManagerName}
                onChange={(e) => setFormState({ ...formState, unitManagerName: e.target.value })}
                placeholder="e.g., Rakesh Mohapatra"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Initial Dialysis Beds (1–20)
              </label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={20}
                  required
                  value={formState.initialBedInput}
                  onChange={(e) =>
                    setFormState({
                      ...formState,
                      initialBedInput: e.target.value,
                    })
                  }
                  onBlur={() => {
                    const parsed = parseInt(formState.initialBedInput, 10);
                    if (Number.isNaN(parsed) || parsed < 1) {
                      setFormState({ ...formState, initialBedInput: '1' });
                    } else if (parsed > 20) {
                      setFormState({ ...formState, initialBedInput: '20' });
                    }
                  }}
                  className="w-20 rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                />
                <div className="flex flex-wrap gap-1">
                  {[2, 4, 10, 16, 20].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() =>
                        setFormState({ ...formState, initialBedInput: String(preset) })
                      }
                      className={`rounded-md border px-2 py-1.5 font-mono text-xs font-semibold ${
                        parsedInitialBeds === preset && formState.initialBedInput !== ''
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-gradient-to-r from-orange-500 to-rose-500 px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
            >
              Create Hospital &amp; {parsedInitialBeds}-Bed Unit
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
