import React, { useState } from 'react';
import { CheckCircle2, Download, Plus, ReceiptIndianRupee, ShieldCheck } from 'lucide-react';
import {
  BillingRecord,
  DialysisUnit,
  InvoiceStatus,
  PartnerHospital,
  UserRole,
} from '../types';
import { formatInr } from '../data/sampleData';
import { Modal } from '../components/Modal';
import { StatusLabel } from '../components/StatusLabel';

interface BillingDashboardPageProps {
  activeRole: UserRole;
  assignedUnitId: string;
  hospitals: PartnerHospital[];
  units: DialysisUnit[];
  billing: BillingRecord[];
  onMarkSettled: (recordId: string) => void;
  onAddBatchInvoice: (payload: {
    hospitalId: string;
    sessionsBilled: number;
    ratePerSessionInr: number;
    billingPeriod: string;
  }) => void;
}

export const BillingDashboardPage: React.FC<BillingDashboardPageProps> = ({
  activeRole,
  assignedUnitId,
  hospitals,
  units,
  billing,
  onMarkSettled,
  onAddBatchInvoice,
}) => {
  const isAdmin = activeRole === 'Admin';
  const assignedUnit = units.find((u) => u.id === assignedUnitId) || units[0];

  const [statusFilter, setStatusFilter] = useState<'ALL' | InvoiceStatus>('ALL');
  const [createOpen, setCreateOpen] = useState(false);

  const [invoiceForm, setInvoiceForm] = useState({
    hospitalId: hospitals[0]?.id || '',
    sessionsBilled: 40,
    ratePerSessionInr: 1850,
    billingPeriod: 'Nov 2026',
  });

  const roleScopedBilling = isAdmin
    ? billing
    : billing.filter((r) => r.unitId === assignedUnit?.id);

  const grossTotal = roleScopedBilling.reduce((s, r) => s + r.grossAmountInr, 0);
  const partnerShareTotal = roleScopedBilling.reduce((s, r) => s + r.partnerShareInr, 0);
  const networkNetTotal = roleScopedBilling.reduce((s, r) => s + r.networkNetInr, 0);
  const pendingAmount = roleScopedBilling
    .filter((r) => r.status !== 'Settled')
    .reduce((s, r) => s + r.grossAmountInr, 0);

  const filteredRecords =
    statusFilter === 'ALL'
      ? roleScopedBilling
      : roleScopedBilling.filter((r) => r.status === statusFilter);

  const handleExportCsv = () => {
    const headers = [
      'Invoice Number',
      'Unit Code',
      'Batch Ref',
      'Sessions Billed',
      'Gross INR',
      'Partner Share INR',
      'Network Net INR',
      'Status',
    ];
    const rows = filteredRecords.map((r) => {
      const u = units.find((item) => item.id === r.unitId);
      return [
        r.invoiceNumber,
        u?.unitCode || r.unitId,
        r.sessionBatchRef,
        String(r.sessionsBilled),
        String(r.grossAmountInr),
        String(r.partnerShareInr),
        String(r.networkNetInr),
        r.status,
      ];
    });
    const csv = [headers, ...rows].map((row) => row.map((v) => `"${v}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = isAdmin
      ? 'odisha-dialysis-sample-billing.csv'
      : `odn-${assignedUnit?.unitCode || 'unit'}-billing.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    const targetHospitalId = isAdmin ? invoiceForm.hospitalId : assignedUnit?.hospitalId || '';
    if (!targetHospitalId || invoiceForm.sessionsBilled <= 0) return;
    onAddBatchInvoice({
      ...invoiceForm,
      hospitalId: targetHospitalId,
    });
    setCreateOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Role Permission Placeholder Notice */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#065F46] via-[#0F766E] to-[#0E7490] p-5 text-white shadow-sm sm:flex-row sm:items-center">
        <div className="flex items-start gap-2.5 text-xs">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              {activeRole === 'Accountant'
                ? `Accountant Settlement Workspace · ${assignedUnit?.unitCode}`
                : activeRole === 'Unit Manager'
                ? `Unit Billing View · ${assignedUnit?.unitCode}`
                : 'Admin Financial Oversight (All Units)'}
            </p>
            <p className="mt-0.5 text-emerald-50/90">
              {isAdmin
                ? 'All billing entries use anonymized session batch counts—no patient identifiers are stored.'
                : `Showing billing batches strictly for ${assignedUnit?.unitCode}. Other units and partner hospital records are hidden.`}
            </p>
          </div>
        </div>
        <span className="font-mono text-xs font-semibold text-amber-200 whitespace-nowrap">
          Cycle: Nov 2026 (Sample)
        </span>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-5">
          <p className="text-xs font-semibold text-emerald-800">
            {isAdmin ? 'Monthly Gross Revenue' : 'Unit Gross Revenue'}
          </p>
          <p className="font-display mt-2 text-2xl font-bold text-stone-900 tabular-nums">
            {formatInr(grossTotal)}
          </p>
          <p className="mt-1 text-xs text-stone-600">
            {roleScopedBilling.reduce((s, r) => s + r.sessionsBilled, 0)} sample sessions billed
          </p>
        </div>

        <div className="rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-50 to-white p-5">
          <p className="text-xs font-semibold text-teal-800">Partner Share</p>
          <p className="font-display mt-2 text-2xl font-bold text-stone-900 tabular-nums">
            {formatInr(partnerShareTotal)}
          </p>
          <p className="mt-1 text-xs text-stone-600">MoU revenue split</p>
        </div>

        <div className="rounded-2xl border border-fuchsia-200 bg-gradient-to-br from-fuchsia-50 to-white p-5">
          <p className="text-xs font-semibold text-fuchsia-800">Network Operating Net</p>
          <p className="font-display mt-2 text-2xl font-bold text-fuchsia-700 tabular-nums">
            {formatInr(networkNetTotal)}
          </p>
          <p className="mt-1 text-xs text-stone-600">Covers machines, staff &amp; consumables</p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-5">
          <p className="text-xs font-semibold text-amber-800">Pending / Overdue Balance</p>
          <p className="font-display mt-2 text-2xl font-bold text-amber-700 tabular-nums">
            {formatInr(pendingAmount)}
          </p>
          <p className="mt-1 text-xs text-stone-600">
            {roleScopedBilling.filter((r) => r.status !== 'Settled').length} open settlement batches
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1">
            {(['ALL', 'Settled', 'Pending Review', 'Overdue'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  statusFilter === status
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status === 'ALL' ? 'All Invoices' : status}
              </button>
            ))}
          </div>

          {!isAdmin && (
            <span className="rounded-md border border-teal-200 bg-teal-50 px-3 py-1.5 font-mono text-xs font-semibold text-teal-800">
              Unit: {assignedUnit?.unitCode}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 whitespace-nowrap hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shadow-xs hover:opacity-95"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Batch Invoice</span>
          </button>
        </div>
      </div>

      {/* Billing Ledger Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-emerald-50/60 text-xs font-semibold text-slate-700">
                <th className="px-5 py-3">Invoice &amp; Batch Ref</th>
                <th className="px-4 py-3">{isAdmin ? 'Partner Hospital & Unit' : 'Dialysis Unit'}</th>
                <th className="px-4 py-3 text-right">Sessions</th>
                <th className="px-4 py-3 text-right">Gross Amount</th>
                <th className="px-4 py-3 text-right">Partner Share</th>
                <th className="px-4 py-3 text-right">Network Net</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Settlement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredRecords.map((rec) => {
                const hospital = hospitals.find((h) => h.id === rec.hospitalId);
                const unit = units.find((u) => u.id === rec.unitId);

                return (
                  <tr key={rec.id} className="hover:bg-emerald-50/30">
                    <td className="px-5 py-3.5">
                      <p className="font-mono text-xs font-semibold text-emerald-800">
                        {rec.invoiceNumber}
                      </p>
                      <p className="text-xs text-slate-500">{rec.sessionBatchRef}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      {isAdmin && (
                        <p className="text-xs font-medium text-slate-900">{hospital?.name}</p>
                      )}
                      <p className="font-mono text-xs font-semibold text-teal-700">
                        {unit?.unitCode}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-800 tabular-nums">
                      {rec.sessionsBilled}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {formatInr(rec.grossAmountInr)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs text-sky-700 tabular-nums">
                      {formatInr(rec.partnerShareInr)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold text-indigo-700 tabular-nums">
                      {formatInr(rec.networkNetInr)}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusLabel
                        label={rec.status}
                        tone={
                          rec.status === 'Settled'
                            ? 'success'
                            : rec.status === 'Pending Review'
                            ? 'warning'
                            : 'danger'
                        }
                      />
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {rec.status !== 'Settled' ? (
                        <button
                          type="button"
                          onClick={() => onMarkSettled(rec.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline whitespace-nowrap"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Mark Settled</span>
                        </button>
                      ) : (
                        <span className="text-xs font-medium text-emerald-600">Cleared</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filteredRecords.length === 0 && (
          <div className="p-8 text-center">
            <ReceiptIndianRupee className="mx-auto h-7 w-7 text-emerald-500" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-slate-900">No invoices match filter</p>
          </div>
        )}
      </div>

      {/* Create Batch Invoice Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Generate Anonymized Batch Invoice"
        subtitle="Creates a sample billing batch without any patient information."
      >
        <form onSubmit={handleCreateInvoice} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              {isAdmin ? 'Partner Hospital' : 'Assigned Dialysis Unit'}
            </label>
            {isAdmin ? (
              <select
                value={invoiceForm.hospitalId}
                onChange={(e) => setInvoiceForm({ ...invoiceForm, hospitalId: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              >
                {hospitals.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} ({h.revenueSharePct}% Partner Share)
                  </option>
                ))}
              </select>
            ) : (
              <div className="mt-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs font-semibold text-teal-700">
                {assignedUnit?.unitCode} · {assignedUnit?.unitName}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Sessions Billed (Batch Count)
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={invoiceForm.sessionsBilled}
                onChange={(e) =>
                  setInvoiceForm({ ...invoiceForm, sessionsBilled: Number(e.target.value) || 1 })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Rate per Session (INR)
              </label>
              <input
                type="number"
                min={500}
                max={10000}
                step={50}
                value={invoiceForm.ratePerSessionInr}
                onChange={(e) =>
                  setInvoiceForm({
                    ...invoiceForm,
                    ratePerSessionInr: Number(e.target.value) || 1800,
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Billing Period</label>
            <input
              type="text"
              value={invoiceForm.billingPeriod}
              onChange={(e) => setInvoiceForm({ ...invoiceForm, billingPeriod: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>

          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
            Estimated Gross:{' '}
            <span className="font-mono font-bold">
              {formatInr(invoiceForm.sessionsBilled * invoiceForm.ratePerSessionInr)}
            </span>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
            >
              Create Sample Invoice
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
