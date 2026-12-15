import React, { useState } from 'react';
import { Download, FileBarChart2, Printer } from 'lucide-react';
import {
  BillingRecord,
  DialysisMachine,
  DialysisUnit,
  InventoryItem,
  PartnerHospital,
  UserRole,
} from '../types';
import { formatInr } from '../data/sampleData';

interface ReportsPageProps {
  activeRole: UserRole;
  assignedUnitId: string;
  hospitals: PartnerHospital[];
  units: DialysisUnit[];
  machines: DialysisMachine[];
  billing: BillingRecord[];
  inventory: InventoryItem[];
}

type ReportCategory = 'unit_utilization' | 'financial_settlement' | 'machine_pm' | 'stock_audit';

const REPORT_META: Record<
  ReportCategory,
  {
    title: string;
    subtitle: string;
    activeCard: string;
    idleCard: string;
    labelColor: string;
  }
> = {
  unit_utilization: {
    title: '2-Bed Unit Utilization Report',
    subtitle: 'Daily session utilization and RO plant status.',
    activeCard: 'border-teal-500 bg-gradient-to-br from-teal-50 to-cyan-50/80 shadow-xs',
    idleCard: 'border-stone-200 bg-white hover:border-teal-300',
    labelColor: 'text-teal-700',
  },
  financial_settlement: {
    title: 'Monthly Revenue & Settlement Ledger',
    subtitle: 'Anonymized session batch revenue split.',
    activeCard: 'border-emerald-500 bg-gradient-to-br from-emerald-50 to-lime-50/70 shadow-xs',
    idleCard: 'border-stone-200 bg-white hover:border-emerald-300',
    labelColor: 'text-emerald-700',
  },
  machine_pm: {
    title: 'Machine Preventive Maintenance Audit',
    subtitle: 'Simulated hemodialysis machine operating hours and next PM schedules.',
    activeCard: 'border-fuchsia-500 bg-gradient-to-br from-fuchsia-50 to-rose-50/70 shadow-xs',
    idleCard: 'border-stone-200 bg-white hover:border-fuchsia-300',
    labelColor: 'text-fuchsia-700',
  },
  stock_audit: {
    title: 'Consumable Inventory & Alert Summary',
    subtitle: 'Stock quantities versus reorder thresholds.',
    activeCard: 'border-amber-500 bg-gradient-to-br from-amber-50 to-orange-50/80 shadow-xs',
    idleCard: 'border-stone-200 bg-white hover:border-amber-300',
    labelColor: 'text-amber-700',
  },
};

export const ReportsPage: React.FC<ReportsPageProps> = ({
  activeRole,
  assignedUnitId,
  hospitals,
  units,
  machines,
  billing,
  inventory,
}) => {
  const isAdmin = activeRole === 'Admin';
  const assignedUnit = units.find((u) => u.id === assignedUnitId) || units[0];

  const [selectedReport, setSelectedReport] = useState<ReportCategory>('unit_utilization');
  const [hospitalFilter, setHospitalFilter] = useState<string>('ALL');

  const effectiveBilling = isAdmin
    ? billing
    : billing.filter((b) => b.unitId === assignedUnit?.id);

  const getCsvPayload = (): { filename: string; headers: string[]; rows: string[][] } => {
    if (selectedReport === 'unit_utilization') {
      const list = !isAdmin
        ? units.filter((u) => u.id === assignedUnit?.id)
        : hospitalFilter === 'ALL'
        ? units
        : units.filter((u) => u.hospitalId === hospitalFilter);
      return {
        filename: 'odn-unit-utilization-sample.csv',
        headers: isAdmin
          ? ['Partner Hospital', 'Unit Code', 'Beds', 'Today Sessions', 'Daily Capacity', 'RO State', 'Unit Status']
          : ['Unit Code', 'Beds', 'Today Sessions', 'Daily Capacity', 'RO State', 'Unit Status'],
        rows: list.map((u) => {
          const h = hospitals.find((item) => item.id === u.hospitalId);
          return isAdmin
            ? [
                h?.name || u.hospitalId,
                u.unitCode,
                String(u.totalBeds),
                String(u.todaySessionsCount),
                String(u.dailyCapacitySessions),
                u.roPlantState,
                u.status,
              ]
            : [
                u.unitCode,
                String(u.totalBeds),
                String(u.todaySessionsCount),
                String(u.dailyCapacitySessions),
                u.roPlantState,
                u.status,
              ];
        }),
      };
    }

    if (selectedReport === 'financial_settlement') {
      const list = !isAdmin
        ? effectiveBilling
        : hospitalFilter === 'ALL'
        ? billing
        : billing.filter((b) => b.hospitalId === hospitalFilter);
      return {
        filename: 'odn-financial-settlement-sample.csv',
        headers: isAdmin
          ? ['Invoice', 'Hospital', 'Unit', 'Sessions', 'Gross INR', 'Partner Share INR', 'Network Net INR', 'Status']
          : ['Invoice', 'Unit', 'Sessions', 'Gross INR', 'Partner Share INR', 'Network Net INR', 'Status'],
        rows: list.map((b) => {
          const h = hospitals.find((item) => item.id === b.hospitalId);
          const u = units.find((item) => item.id === b.unitId);
          return isAdmin
            ? [
                b.invoiceNumber,
                h?.name || b.hospitalId,
                u?.unitCode || b.unitId,
                String(b.sessionsBilled),
                String(b.grossAmountInr),
                String(b.partnerShareInr),
                String(b.networkNetInr),
                b.status,
              ]
            : [
                b.invoiceNumber,
                u?.unitCode || b.unitId,
                String(b.sessionsBilled),
                String(b.grossAmountInr),
                String(b.partnerShareInr),
                String(b.networkNetInr),
                b.status,
              ];
        }),
      };
    }

    if (selectedReport === 'machine_pm') {
      const list = !isAdmin
        ? machines.filter((m) => m.unitId === assignedUnit?.id)
        : hospitalFilter === 'ALL'
        ? machines
        : machines.filter((m) => m.hospitalId === hospitalFilter);
      return {
        filename: 'odn-machine-pm-sample.csv',
        headers: isAdmin
          ? ['Asset Tag', 'Model', 'Hospital', 'Bed', 'Run Hours', 'Last PM', 'Next PM Due', 'Status']
          : ['Asset Tag', 'Model', 'Bed', 'Run Hours', 'Last PM', 'Next PM Due', 'Status'],
        rows: list.map((m) => {
          const h = hospitals.find((item) => item.id === m.hospitalId);
          return isAdmin
            ? [
                m.assetTag,
                m.model,
                h?.name || m.hospitalId,
                m.bedCode,
                String(m.operatingHours),
                m.lastMaintenanceDate,
                m.nextServiceDue,
                m.status,
              ]
            : [
                m.assetTag,
                m.model,
                m.bedCode,
                String(m.operatingHours),
                m.lastMaintenanceDate,
                m.nextServiceDue,
                m.status,
              ];
        }),
      };
    }

    const list = !isAdmin
      ? inventory.filter((i) => i.unitId === assignedUnit?.id)
      : hospitalFilter === 'ALL'
      ? inventory
      : inventory.filter((i) => i.hospitalId === hospitalFilter);
    return {
      filename: 'odn-stock-audit-sample.csv',
      headers: ['SKU', 'Item Name', 'Category', 'Unit / Location', 'On Hand', 'Reorder Min', 'Status'],
      rows: list.map((i) => {
        const u = units.find((item) => item.id === i.unitId);
        return [
          i.sku,
          i.name,
          i.category,
          u ? u.unitCode : 'Central Store',
          `${i.quantityOnHand} ${i.unitMeasure}`,
          `${i.reorderThreshold} ${i.unitMeasure}`,
          i.status,
        ];
      }),
    };
  };

  const handleDownloadCsv = () => {
    const payload = getCsvPayload();
    const csv = [payload.headers, ...payload.rows]
      .map((row) => row.map((v) => `"${v}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = payload.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const payload = getCsvPayload();

  return (
    <div className="space-y-6">
      {/* Report Type Selector Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {(Object.keys(REPORT_META) as ReportCategory[]).map((key) => {
          const active = selectedReport === key;
          const meta = REPORT_META[key];
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedReport(key)}
              className={`rounded-xl border p-4 text-left transition-all focus-visible:outline-2 focus-visible:outline-blue-600 ${
                active ? meta.activeCard : meta.idleCard
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-semibold ${meta.labelColor}`}>Sample Report</span>
                <FileBarChart2 className={`h-4 w-4 ${meta.labelColor}`} aria-hidden="true" />
              </div>
              <p className="font-display mt-2 text-sm font-bold text-slate-900">{meta.title}</p>
            </button>
          );
        })}
      </div>

      {/* Report Action Bar */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-base font-bold text-stone-900">
            {REPORT_META[selectedReport].title}
          </h2>
          <p className="mt-0.5 text-xs text-stone-500">{REPORT_META[selectedReport].subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin ? (
            <select
              value={hospitalFilter}
              onChange={(e) => setHospitalFilter(e.target.value)}
              aria-label="Filter report by partner hospital"
              className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-800 focus:border-teal-600 focus:outline-none"
            >
              <option value="ALL">All Partner Hospitals</option>
              {hospitals.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          ) : (
            <span className="rounded-md border border-teal-200 bg-teal-50 px-3 py-2 font-mono text-xs font-semibold text-teal-800">
              Scoped: {assignedUnit?.unitCode}
            </span>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 whitespace-nowrap hover:bg-stone-50"
          >
            <Printer className="h-3.5 w-3.5 text-fuchsia-600" aria-hidden="true" />
            <span>Print Summary</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-gradient-to-r from-teal-600 to-emerald-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shadow-xs hover:opacity-95"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download CSV</span>
          </button>
        </div>
      </div>

      {/* Preview Table */}
      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-stone-200 bg-gradient-to-r from-orange-50/70 via-white to-teal-50/70 px-5 py-3 text-xs text-stone-600">
          <span>
            Showing <strong className="font-mono text-orange-700">{payload.rows.length}</strong> sample
            rows · Non-clinical aggregate export
          </span>
          <span>
            {isAdmin ? 'Network Gross' : 'Unit Gross'} (Nov 2026):{' '}
            <strong className="font-mono text-emerald-700 tabular-nums">
              {formatInr(effectiveBilling.reduce((s, b) => s + b.grossAmountInr, 0))}
            </strong>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50/90 text-xs font-semibold text-stone-700">
                {payload.headers.map((header) => (
                  <th key={header} className="px-4 py-3 first:px-5 last:px-5">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
              {payload.rows.map((row, idx) => (
                <tr key={idx} className="hover:bg-sky-50/40">
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`px-4 py-3.5 first:px-5 first:font-semibold first:text-slate-900 last:px-5 ${
                        /^\d+$/.test(cell) ? 'font-mono tabular-nums' : ''
                      }`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
