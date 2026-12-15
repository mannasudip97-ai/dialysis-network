export type UserRole = 'Admin' | 'Accountant' | 'Unit Manager';
export type LoginPortalType = UserRole;

export interface SignupRequestRecord {
  uid: string;
  email?: string;
  phoneNumber?: string;
  displayName: string;
  requestedRole?: LoginPortalType;
  requestedUnitId?: string;
  status: 'Pending' | 'Reviewed';
  requestedAt: string;
}

export interface PortalUserProfile {
  uid: string;
  email?: string;
  contactEmail?: string;
  phoneNumber?: string;
  loginId?: string;
  displayName: string;
  role: UserRole;
  unitId: string;
  unitApprovalStatus: 'Approved' | 'Pending' | 'Terminated';
  approvedBy?: string;
  terminatedBy?: string;
  terminatedAt?: string;
  inviteId?: string;
  updatedAt?: string;
}

export interface PreApprovedOperator {
  id: string;
  contactType: 'email' | 'phone';
  contactValue: string;
  displayName: string;
  role: 'Unit Manager' | 'Accountant';
  unitId: string;
  status: 'Active' | 'Revoked';
  createdBy: string;
  createdAt: string;
}

export type PageId =
  | 'login'
  | 'dashboard'
  | 'hospitals'
  | 'units'
  | 'patients'
  | 'machines'
  | 'staff'
  | 'billing'
  | 'inventory'
  | 'reports'
  | 'roles';

export type HospitalStatus = 'Active' | 'Onboarding' | 'Inactive';

export interface PartnerHospital {
  id: string;
  code: string;
  name: string;
  district: string;
  city: string;
  address: string;
  directorName: string;
  contactEmail: string;
  partnershipStart: string;
  revenueSharePct: number;
  status: HospitalStatus;
  linkedUnitId: string;
}

export type BedOperationalStatus = 'Occupied (Sample)' | 'Available' | 'Sanitization' | 'Maintenance';
export type UnitStatus = 'Operational' | 'Partial Capacity' | 'Maintenance';

export interface DialysisBedSlot {
  bedCode: string; // e.g., "BED-01", "BED-02"
  assignedMachineId: string;
  currentSlotRef: string; // Strictly anonymized batch/slot ref, no patient PII
  shiftSchedule: 'Morning' | 'Afternoon' | 'Evening';
  status: BedOperationalStatus;
}

export interface DialysisUnit {
  id: string;
  unitCode: string; // e.g., "ODN-UNIT-BBS-01"
  hospitalId: string; // Strict separation: links to PartnerHospital
  unitName: string;
  initialBedTier: string;
  totalBeds: number;
  floorWing: string;
  unitManagerName: string;
  roPlantState: 'Nominal' | 'Backwash Scheduled' | 'Attention Required';
  todaySessionsCount: number;
  dailyCapacitySessions: number;
  status: UnitStatus;
  beds: DialysisBedSlot[];
}

export type MachineStatus = 'Operational' | 'Maintenance Due' | 'Offline - Service';

export interface DialysisMachine {
  id: string;
  assetTag: string;
  model: string;
  manufacturer: string;
  serialNumber: string;
  hospitalId: string;
  unitId: string;
  bedCode: string; // e.g. "BED-01" or "Standby Pool"
  operatingHours: number;
  lastMaintenanceDate: string;
  nextServiceDue: string;
  status: MachineStatus;
}

export type StaffRoleType =
  | 'Unit Manager'
  | 'Dialysis Technician'
  | 'Staff Nurse'
  | 'Nephrologist (Visiting)'
  | 'Accountant'
  | 'Network Admin';

export interface StaffMember {
  id: string;
  staffCode: string;
  fullName: string;
  role: StaffRoleType;
  portalRole: UserRole;
  hospitalId: string; // "CENTRAL" for central network staff
  unitId: string; // "CENTRAL" or specific DialysisUnit id
  unitApprovalStatus: 'Approved' | 'Pending';
  shift: 'Morning' | 'Afternoon' | 'Evening' | 'Rotational' | 'Day Office';
  certification: string;
  status: 'On Duty' | 'Off Shift' | 'On Leave' | 'Terminated';
  portalUid?: string;
  loginId?: string;
  contactEmail?: string;
  contactPhone?: string;
  terminatedAt?: string;
}

export type InvoiceStatus = 'Settled' | 'Pending Review' | 'Overdue';

export interface BillingRecord {
  id: string;
  invoiceNumber: string;
  hospitalId: string;
  unitId: string;
  billingPeriod: string;
  sessionBatchRef: string; // Anonymized session count batch, zero patient PII
  sessionsBilled: number;
  ratePerSessionInr: number;
  grossAmountInr: number;
  partnerShareInr: number;
  networkNetInr: number;
  dueDate: string;
  status: InvoiceStatus;
}

export type StockHealthStatus = 'Adequate' | 'Low Stock' | 'Critical';

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  category: 'Dialyzers' | 'Tubing & Needles' | 'Concentrates' | 'Water & Sterilization' | 'Medications';
  locationType: 'Central Store' | 'Hospital Unit';
  hospitalId: string; // "CENTRAL" or PartnerHospital id
  unitId: string; // "CENTRAL" or DialysisUnit id
  quantityOnHand: number;
  reorderThreshold: number;
  unitMeasure: string;
  lastRestocked: string;
  status: StockHealthStatus;
}

export interface DailySessionTrend {
  dayLabel: string;
  sessions: number;
  revenueInr: number;
}

export type RosterDayKey = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export type RosterShiftValue = 'Morning' | 'Afternoon' | 'Evening' | 'Day Office' | 'Off' | 'Leave';

export interface WeeklyStaffRosterEntry {
  staffId: string;
  unitId: string;
  weekStartDate: string;
  days: Record<RosterDayKey, RosterShiftValue>;
}

export type DemoManagedRole =
  | 'Super Admin'
  | 'Unit Manager'
  | 'Accountant'
  | 'Clinical Staff';

export type DemoAssignableRole = Exclude<DemoManagedRole, 'Super Admin'>;

export interface DemoRoleUser {
  id: string;
  staffCode: string;
  fullName: string;
  workEmail: string;
  role: DemoManagedRole;
  hospitalId: string;
  unitId: string;
  status: 'Active' | 'Pending Review' | 'Demo Preview';
  lastActiveLabel: string;
}

export interface DemoRolePermissionSpec {
  role: DemoManagedRole;
  scopeLabel: string;
  summary: string;
  selfGrantAllowed: boolean;
  allowedModules: {
    pageId: PageId;
    label: string;
    access: 'Full Control' | 'Unit Scoped' | 'Read Only' | 'Restricted';
  }[];
  permissions: {
    capability: string;
    granted: boolean;
    note: string;
  }[];
}

export type PatientGender = 'Male' | 'Female' | 'Other';

export type BloodGroup =
  | 'A+'
  | 'A-'
  | 'B+'
  | 'B-'
  | 'AB+'
  | 'AB-'
  | 'O+'
  | 'O-'
  | 'Unknown';

export type DialysisAccessType =
  | 'AV Fistula'
  | 'AV Graft'
  | 'Tunneled Catheter'
  | 'Temporary Catheter';

export type DialysisFrequency = '3x / Week' | '2x / Week' | '1x / Week' | 'SOS / Acute';

export type PatientRegistrationStatus = 'Active' | 'Scheduled' | 'On Hold' | 'Discharged';

export interface PatientRegistration {
  id: string;
  registrationCode: string;
  unitId: string;
  hospitalId: string;
  fullName: string;
  age: number;
  gender: PatientGender;
  bloodGroup: BloodGroup;
  phoneNumber: string;
  emergencyContact?: string;
  accessType: DialysisAccessType;
  frequency: DialysisFrequency;
  preferredShift: 'Morning' | 'Afternoon' | 'Evening';
  assignedBedCode?: string;
  nephrologistName?: string;
  status: PatientRegistrationStatus;
  registrationDate: string;
  notes?: string;
  registeredBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface PatientRegistrationInput {
  unitId: string;
  fullName: string;
  age: number;
  gender: PatientGender;
  bloodGroup: BloodGroup;
  phoneNumber: string;
  emergencyContact?: string;
  accessType: DialysisAccessType;
  frequency: DialysisFrequency;
  preferredShift: 'Morning' | 'Afternoon' | 'Evening';
  assignedBedCode?: string;
  nephrologistName?: string;
  status: PatientRegistrationStatus;
  registrationDate: string;
  notes?: string;
}

export type DialysisSessionStatus = 'In Progress' | 'Completed' | 'Cancelled';

export interface DialysisSessionRecord {
  id: string;
  sessionCode: string;
  unitId: string;
  hospitalId: string;
  patientId: string;
  patientRegCode: string;
  patientName: string;
  bedCode: string;
  machineAssetTag?: string;
  shift: 'Morning' | 'Afternoon' | 'Evening';
  sessionDate: string;
  startedAt: string;
  completedAt?: string;
  preWeightKg?: number;
  postWeightKg?: number;
  bpReading?: string;
  notes?: string;
  startedBy: string;
  status: DialysisSessionStatus;
}

export interface StartDialysisSessionInput {
  unitId: string;
  patientId: string;
  bedCode: string;
  shift: 'Morning' | 'Afternoon' | 'Evening';
  preWeightKg?: number;
  bpReading?: string;
  notes?: string;
}

