import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, ClipboardPlus, Loader2 } from 'lucide-react';
import {
  BloodGroup,
  DialysisAccessType,
  DialysisFrequency,
  DialysisUnit,
  PartnerHospital,
  PatientGender,
  PatientRegistration,
  PatientRegistrationInput,
  PatientRegistrationStatus,
  UserRole,
} from '../types';
import { Modal } from './Modal';

interface PatientRegistrationModalProps {
  open: boolean;
  onClose: () => void;
  activeRole: UserRole;
  assignedUnitId: string;
  units: DialysisUnit[];
  hospitals: PartnerHospital[];
  defaultUnitId?: string;
  editingPatient?: PatientRegistration | null;
  onSubmit: (
    payload: PatientRegistrationInput,
    existingId?: string
  ) => Promise<PatientRegistration | void>;
  onRegisteredStartDialysis?: (patient: PatientRegistration) => void;
}

const BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'];
const ACCESS_TYPES: DialysisAccessType[] = [
  'AV Fistula',
  'AV Graft',
  'Tunneled Catheter',
  'Temporary Catheter',
];
const FREQUENCIES: DialysisFrequency[] = ['3x / Week', '2x / Week', '1x / Week', 'SOS / Acute'];
const STATUSES: PatientRegistrationStatus[] = ['Active', 'Scheduled', 'On Hold', 'Discharged'];

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export const PatientRegistrationModal: React.FC<PatientRegistrationModalProps> = ({
  open,
  onClose,
  activeRole,
  assignedUnitId,
  units,
  hospitals,
  defaultUnitId,
  editingPatient,
  onSubmit,
  onRegisteredStartDialysis,
}) => {
  const isAdmin = activeRole === 'Admin';
  const selectableUnits = isAdmin ? units : units.filter((u) => u.id === assignedUnitId);
  const initialUnitId =
    editingPatient?.unitId ||
    (isAdmin
      ? defaultUnitId || units[0]?.id || ''
      : assignedUnitId || units[0]?.id || '');

  const [unitId, setUnitId] = useState<string>(initialUnitId);
  const [fullName, setFullName] = useState<string>('');
  const [ageInput, setAgeInput] = useState<string>('48');
  const [gender, setGender] = useState<PatientGender>('Male');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('O+');
  const [phoneNumber, setPhoneNumber] = useState<string>('');
  const [emergencyContact, setEmergencyContact] = useState<string>('');
  const [accessType, setAccessType] = useState<DialysisAccessType>('AV Fistula');
  const [frequency, setFrequency] = useState<DialysisFrequency>('3x / Week');
  const [preferredShift, setPreferredShift] = useState<'Morning' | 'Afternoon' | 'Evening'>('Morning');
  const [assignedBedCode, setAssignedBedCode] = useState<string>('');
  const [nephrologistName, setNephrologistName] = useState<string>('');
  const [status, setStatus] = useState<PatientRegistrationStatus>('Active');
  const [registrationDate, setRegistrationDate] = useState<string>(getTodayIsoDate());
  const [notes, setNotes] = useState<string>('');
  const [startDialysisAfterSave, setStartDialysisAfterSave] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    setSaving(false);
    if (editingPatient) {
      setUnitId(editingPatient.unitId);
      setFullName(editingPatient.fullName);
      setAgeInput(String(editingPatient.age));
      setGender(editingPatient.gender);
      setBloodGroup(editingPatient.bloodGroup);
      setPhoneNumber(editingPatient.phoneNumber);
      setEmergencyContact(editingPatient.emergencyContact || '');
      setAccessType(editingPatient.accessType);
      setFrequency(editingPatient.frequency);
      setPreferredShift(editingPatient.preferredShift);
      setAssignedBedCode(editingPatient.assignedBedCode || '');
      setNephrologistName(editingPatient.nephrologistName || '');
      setStatus(editingPatient.status);
      setRegistrationDate(editingPatient.registrationDate || getTodayIsoDate());
      setNotes(editingPatient.notes || '');
    } else {
      const targetUnit =
        selectableUnits.find((u) => u.id === (defaultUnitId || initialUnitId)) ||
        selectableUnits[0];
      setUnitId(targetUnit?.id || '');
      setFullName('');
      setAgeInput('48');
      setGender('Male');
      setBloodGroup('O+');
      setPhoneNumber('');
      setEmergencyContact('');
      setAccessType('AV Fistula');
      setFrequency('3x / Week');
      setPreferredShift('Morning');
      setAssignedBedCode(targetUnit?.beds.find((b) => b.status === 'Available')?.bedCode || '');
      setNephrologistName('');
      setStatus('Active');
      setRegistrationDate(getTodayIsoDate());
      setNotes('');
      setStartDialysisAfterSave(false);
    }
  }, [open, editingPatient, defaultUnitId]);

  const selectedUnit = units.find((u) => u.id === unitId);
  const selectedHospital = hospitals.find((h) => h.id === selectedUnit?.hospitalId);
  const unitLocked = Boolean(editingPatient) || !isAdmin || Boolean(defaultUnitId);

  const handleUnitChange = (nextUnitId: string) => {
    setUnitId(nextUnitId);
    const nextUnit = units.find((u) => u.id === nextUnitId);
    setAssignedBedCode(nextUnit?.beds.find((b) => b.status === 'Available')?.bedCode || '');
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = fullName.trim();
    const parsedAge = Number(ageInput);
    const cleanPhone = phoneNumber.trim();

    if (!unitId) {
      setErrorMsg('Please select a dialysis unit.');
      return;
    }
    if (!cleanName) {
      setErrorMsg('Patient full name is required.');
      return;
    }
    if (Number.isNaN(parsedAge) || parsedAge < 0 || parsedAge > 120) {
      setErrorMsg('Enter a valid patient age between 0 and 120.');
      return;
    }
    if (!cleanPhone || cleanPhone.length < 7) {
      setErrorMsg('Enter a valid patient contact mobile number.');
      return;
    }

    setSaving(true);
    try {
      const saved = await onSubmit(
        {
          unitId,
          fullName: cleanName.slice(0, 120),
          age: Math.round(parsedAge),
          gender,
          bloodGroup,
          phoneNumber: cleanPhone.slice(0, 24),
          emergencyContact: emergencyContact.trim().slice(0, 120) || undefined,
          accessType,
          frequency,
          preferredShift,
          assignedBedCode: assignedBedCode.trim().slice(0, 32) || undefined,
          nephrologistName: nephrologistName.trim().slice(0, 120) || undefined,
          status,
          registrationDate: registrationDate || getTodayIsoDate(),
          notes: notes.trim().slice(0, 500) || undefined,
        },
        editingPatient?.id
      );
      onClose();
      if (
        !editingPatient &&
        startDialysisAfterSave &&
        saved &&
        (saved.status === 'Active' || saved.status === 'Scheduled') &&
        onRegisteredStartDialysis
      ) {
        onRegisteredStartDialysis(saved);
      }
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Unable to save patient registration.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        editingPatient
          ? `Edit Patient · ${editingPatient.registrationCode}`
          : 'Register Patient in Dialysis Unit'
      }
      subtitle={
        selectedUnit
          ? `${selectedUnit.unitCode} · ${selectedUnit.unitName}${
              selectedHospital ? ` (${selectedHospital.name})` : ''
            }`
          : 'Assign patient details, vascular access, and shift slot'
      }
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleFormSubmit} className="space-y-4">
        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Unit & Registration Date */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-teal-200 bg-teal-50/50 p-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="patient-unit-select" className="block text-xs font-semibold text-stone-700">
              Assigned Dialysis Unit
            </label>
            {unitLocked ? (
              <div className="mt-1 rounded-lg border border-teal-200 bg-white px-3 py-2 text-xs font-semibold text-teal-900">
                <span className="font-mono">{selectedUnit?.unitCode || unitId}</span>
                {selectedUnit ? ` · ${selectedUnit.unitName}` : ''}
              </div>
            ) : (
              <select
                id="patient-unit-select"
                value={unitId}
                onChange={(e) => handleUnitChange(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-900 focus:border-teal-600 focus:outline-none"
              >
                {selectableUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.unitCode} · {u.unitName} ({u.totalBeds} beds)
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label htmlFor="patient-reg-date" className="block text-xs font-semibold text-stone-700">
              Registration Date
            </label>
            <input
              id="patient-reg-date"
              type="date"
              value={registrationDate}
              disabled={Boolean(editingPatient) && !isAdmin}
              onChange={(e) => setRegistrationDate(e.target.value)}
              required
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-xs text-stone-900 focus:border-teal-600 focus:outline-none disabled:bg-stone-100"
            />
          </div>
        </div>

        {/* Patient Demographics */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
          <div className="sm:col-span-3">
            <label htmlFor="patient-full-name" className="block text-xs font-semibold text-stone-700">
              Patient Full Name *
            </label>
            <input
              id="patient-full-name"
              type="text"
              required
              maxLength={120}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Ramesh Chandra Swain"
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-1">
            <label htmlFor="patient-age" className="block text-xs font-semibold text-stone-700">
              Age *
            </label>
            <input
              id="patient-age"
              type="number"
              min={0}
              max={120}
              required
              value={ageInput}
              onChange={(e) => setAgeInput(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-sm text-stone-900 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-1">
            <label htmlFor="patient-gender" className="block text-xs font-semibold text-stone-700">
              Gender *
            </label>
            <select
              id="patient-gender"
              value={gender}
              onChange={(e) => setGender(e.target.value as PatientGender)}
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900 focus:border-teal-600 focus:outline-none"
            >
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div className="sm:col-span-1">
            <label htmlFor="patient-blood-group" className="block text-xs font-semibold text-stone-700">
              Blood Grp
            </label>
            <select
              id="patient-blood-group"
              value={bloodGroup}
              onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 font-mono text-sm text-stone-900 focus:border-teal-600 focus:outline-none"
            >
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Contact & Attending Nephrologist */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="patient-phone" className="block text-xs font-semibold text-stone-700">
              Mobile Number *
            </label>
            <input
              id="patient-phone"
              type="tel"
              required
              maxLength={24}
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="+91 98765 43210"
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-sm text-stone-900 focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="patient-emergency" className="block text-xs font-semibold text-stone-700">
              Emergency Contact
            </label>
            <input
              id="patient-emergency"
              type="text"
              maxLength={120}
              value={emergencyContact}
              onChange={(e) => setEmergencyContact(e.target.value)}
              placeholder="Attendant name & phone"
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="patient-nephrologist" className="block text-xs font-semibold text-stone-700">
              Consulting Nephrologist
            </label>
            <input
              id="patient-nephrologist"
              type="text"
              maxLength={120}
              value={nephrologistName}
              onChange={(e) => setNephrologistName(e.target.value)}
              placeholder="e.g. Dr. Subrat Mohanty"
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Dialysis Plan & Unit Slot */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
          <div className="sm:col-span-2">
            <label htmlFor="patient-access" className="block text-xs font-semibold text-stone-700">
              Vascular Access Type *
            </label>
            <select
              id="patient-access"
              value={accessType}
              onChange={(e) => setAccessType(e.target.value as DialysisAccessType)}
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-teal-600 focus:outline-none"
            >
              {ACCESS_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="patient-frequency" className="block text-xs font-semibold text-stone-700">
              Frequency *
            </label>
            <select
              id="patient-frequency"
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as DialysisFrequency)}
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900 focus:border-teal-600 focus:outline-none"
            >
              {FREQUENCIES.map((freq) => (
                <option key={freq} value={freq}>
                  {freq}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="patient-shift" className="block text-xs font-semibold text-stone-700">
              Preferred Shift *
            </label>
            <select
              id="patient-shift"
              value={preferredShift}
              onChange={(e) =>
                setPreferredShift(e.target.value as 'Morning' | 'Afternoon' | 'Evening')
              }
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900 focus:border-teal-600 focus:outline-none"
            >
              <option value="Morning">Morning</option>
              <option value="Afternoon">Afternoon</option>
              <option value="Evening">Evening</option>
            </select>
          </div>

          <div>
            <label htmlFor="patient-bed" className="block text-xs font-semibold text-stone-700">
              Unit Bed Slot
            </label>
            <select
              id="patient-bed"
              value={assignedBedCode}
              onChange={(e) => setAssignedBedCode(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 font-mono text-sm text-stone-900 focus:border-teal-600 focus:outline-none"
            >
              <option value="">Waitlist / Flexible</option>
              {selectedUnit?.beds.map((bed) => (
                <option key={bed.bedCode} value={bed.bedCode}>
                  {bed.bedCode} ({bed.status === 'Available' ? 'Available' : bed.shiftSchedule})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Status & Clinical Notes */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="patient-status" className="block text-xs font-semibold text-stone-700">
              Registration Status *
            </label>
            <select
              id="patient-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as PatientRegistrationStatus)}
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-900 focus:border-teal-600 focus:outline-none"
            >
              {STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="patient-notes" className="block text-xs font-semibold text-stone-700">
              Unit Care Notes (Optional)
            </label>
            <input
              id="patient-notes"
              type="text"
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Dry weight target, heparin protocol, isolation bay needs, or remarks"
              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>

        {!editingPatient &&
          onRegisteredStartDialysis &&
          (status === 'Active' || status === 'Scheduled') && (
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-teal-200 bg-teal-50/60 px-3.5 py-2.5 text-xs font-medium text-teal-950">
              <input
                type="checkbox"
                checked={startDialysisAfterSave}
                onChange={(e) => setStartDialysisAfterSave(e.target.checked)}
                className="h-4 w-4 rounded border-teal-400 text-teal-700 focus:ring-teal-600"
              />
              <span>Proceed to Start Dialysis for this patient right after registration</span>
            </label>
          )}

        <div className="flex items-center justify-between gap-3 border-t border-stone-200 pt-4">
          <p className="flex items-center gap-1.5 text-[11px] text-stone-500">
            <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
            <span>Saved locally for {selectedUnit?.unitCode || 'this unit'}</span>
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-teal-600 via-emerald-600 to-orange-500 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:opacity-95 disabled:opacity-60 whitespace-nowrap"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <ClipboardPlus className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{editingPatient ? 'Save Changes' : 'Complete Registration'}</span>
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
