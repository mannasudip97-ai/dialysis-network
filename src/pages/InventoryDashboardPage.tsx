import React, { useState } from 'react';
import { AlertTriangle, Package, PackagePlus, Plus, Search } from 'lucide-react';
import {
  DialysisUnit,
  InventoryItem,
  PartnerHospital,
  StockHealthStatus,
  UserRole,
} from '../types';
import { Modal } from '../components/Modal';
import { StatusLabel } from '../components/StatusLabel';

interface InventoryDashboardPageProps {
  activeRole: UserRole;
  assignedUnitId: string;
  hospitals: PartnerHospital[];
  units: DialysisUnit[];
  inventory: InventoryItem[];
  onRestockItem: (itemId: string, addQty: number) => void;
  onAddInventoryItem: (payload: {
    sku: string;
    name: string;
    category: InventoryItem['category'];
    hospitalId: string;
    quantityOnHand: number;
    reorderThreshold: number;
    unitMeasure: string;
  }) => void;
}

export const InventoryDashboardPage: React.FC<InventoryDashboardPageProps> = ({
  activeRole,
  assignedUnitId,
  hospitals,
  units,
  inventory,
  onRestockItem,
  onAddInventoryItem,
}) => {
  const isAdmin = activeRole === 'Admin';
  const assignedUnit = units.find((u) => u.id === assignedUnitId) || units[0];

  const [search, setSearch] = useState('');
  const [alertFilter, setAlertFilter] = useState<'ALL' | 'ALERTS' | StockHealthStatus>('ALL');
  const [addOpen, setAddOpen] = useState(false);

  const [newSku, setNewSku] = useState({
    sku: 'CON-NEW-101',
    name: '',
    category: 'Dialyzers' as InventoryItem['category'],
    hospitalId: hospitals[0]?.id || 'CENTRAL',
    quantityOnHand: 30,
    reorderThreshold: 25,
    unitMeasure: 'Units',
  });

  const roleScopedInventory = isAdmin
    ? inventory
    : inventory.filter((item) => item.unitId === assignedUnit?.id);

  const criticalCount = roleScopedInventory.filter((i) => i.status === 'Critical').length;
  const lowCount = roleScopedInventory.filter((i) => i.status === 'Low Stock').length;
  const alertTotal = criticalCount + lowCount;

  const filteredItems = roleScopedInventory.filter((item) => {
    const matchesStatus =
      alertFilter === 'ALL'
        ? true
        : alertFilter === 'ALERTS'
        ? item.status !== 'Adequate'
        : item.status === alertFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      item.name.toLowerCase().includes(q) ||
      item.sku.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSku.name.trim()) return;
    onAddInventoryItem({
      ...newSku,
      hospitalId: isAdmin ? newSku.hospitalId : assignedUnit?.hospitalId || 'CENTRAL',
      name: newSku.name.trim(),
      sku: newSku.sku.trim(),
    });
    setNewSku({
      sku: `CON-NEW-${102 + inventory.length}`,
      name: '',
      category: 'Dialyzers',
      hospitalId: hospitals[0]?.id || 'CENTRAL',
      quantityOnHand: 30,
      reorderThreshold: 25,
      unitMeasure: 'Units',
    });
    setAddOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Stock Health Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-cyan-200 bg-gradient-to-br from-cyan-50 to-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-cyan-800">
              {isAdmin ? 'Tracked SKUs' : `Unit SKUs (${assignedUnit?.unitCode})`}
            </span>
            <Package className="h-4 w-4 text-cyan-600" aria-hidden="true" />
          </div>
          <p className="font-display mt-2 text-2xl font-bold text-stone-900 tabular-nums">
            {roleScopedInventory.length}
          </p>
          <p className="mt-1 text-xs text-stone-600">
            {isAdmin ? 'Central Store & unit buffer stocks' : 'Assigned unit stock entries'}
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 via-white to-rose-50/60 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-800">Active Stock Alerts</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
          </div>
          <p className="font-display mt-2 text-2xl font-bold text-amber-700 tabular-nums">
            {alertTotal}
          </p>
          <p className="mt-1 text-xs text-stone-600">
            {criticalCount} critical · {lowCount} low stock
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-800">Adequate Stock Items</span>
            <PackagePlus className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          </div>
          <p className="font-display mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
            {roleScopedInventory.filter((i) => i.status === 'Adequate').length}
          </p>
          <p className="mt-1 text-xs text-stone-600">Above minimum reorder threshold</p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-5 lg:flex-row lg:items-center">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-amber-600"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search consumable, SKU, category..."
              className="w-full rounded-lg border border-stone-300 bg-white py-2 pr-3 pl-9 text-sm focus:border-amber-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-100 p-1">
            {(['ALL', 'ALERTS', 'Critical', 'Low Stock', 'Adequate'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setAlertFilter(st)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  alertFilter === st
                    ? 'bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {st === 'ALL' ? 'All Items' : st === 'ALERTS' ? 'Alerts Only' : st}
              </button>
            ))}
          </div>

          {!isAdmin && (
            <span className="rounded-md border border-teal-200 bg-teal-50 px-3 py-1.5 font-mono text-xs font-semibold text-teal-800">
              Unit: {assignedUnit?.unitCode}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-orange-500 to-rose-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shadow-xs hover:opacity-95"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Stock SKU</span>
        </button>
      </div>

      {/* Inventory Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-amber-50/60 text-xs font-semibold text-slate-700">
                <th className="px-5 py-3">Consumable &amp; SKU</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Location / Unit</th>
                <th className="px-4 py-3 text-right">On Hand</th>
                <th className="px-4 py-3 text-right">Reorder Min</th>
                <th className="px-4 py-3">Stock State</th>
                <th className="px-5 py-3 text-right">Dispatch / Restock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredItems.map((item) => {
                const hospital = hospitals.find((h) => h.id === item.hospitalId);
                const unit = units.find((u) => u.id === item.unitId);
                const ratio = Math.min(
                  100,
                  Math.round((item.quantityOnHand / Math.max(item.reorderThreshold * 1.5, 1)) * 100)
                );
                const barColor =
                  item.status === 'Adequate'
                    ? 'bg-emerald-500'
                    : item.status === 'Low Stock'
                    ? 'bg-amber-500'
                    : 'bg-rose-500';

                return (
                  <tr key={item.id} className="hover:bg-amber-50/30">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900">{item.name}</p>
                      <p className="font-mono text-xs text-slate-500">
                        {item.sku} · Restocked {item.lastRestocked}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-medium text-indigo-700">
                      {item.category}
                    </td>
                    <td className="px-4 py-3.5">
                      {item.locationType === 'Central Store' ? (
                        <span className="text-xs font-semibold text-blue-700">
                          Central Warehouse (Bhubaneswar)
                        </span>
                      ) : (
                        <div>
                          {isAdmin && (
                            <p className="text-xs font-medium text-slate-900">{hospital?.name}</p>
                          )}
                          <p className="font-mono text-xs font-semibold text-teal-700">
                            {unit?.unitCode}
                          </p>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <p className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                        {item.quantityOnHand} {item.unitMeasure}
                      </p>
                      <div className="mt-1 ml-auto h-1.5 w-20 overflow-hidden rounded-full bg-slate-200">
                        <div style={{ width: `${ratio}%` }} className={`h-full ${barColor}`} />
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-500 tabular-nums">
                      {item.reorderThreshold} {item.unitMeasure}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusLabel
                        label={item.status}
                        tone={
                          item.status === 'Adequate'
                            ? 'success'
                            : item.status === 'Low Stock'
                            ? 'warning'
                            : 'danger'
                        }
                      />
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => onRestockItem(item.id, 25)}
                        className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-teal-600 to-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-95 whitespace-nowrap"
                      >
                        <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Restock +25</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filteredItems.length === 0 && (
          <div className="p-8 text-center">
            <Package className="mx-auto h-7 w-7 text-amber-500" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-slate-900">
              No inventory items logged for this filter
            </p>
          </div>
        )}
      </div>

      {/* Add Stock SKU Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Consumable Inventory SKU"
        subtitle={
          isAdmin
            ? 'Tracks sample consumable stock for central store or a hospital dialysis unit.'
            : `Tracks sample consumable stock for ${assignedUnit?.unitCode}.`
        }
      >
        <form onSubmit={handleAddSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">SKU Code *</label>
              <input
                type="text"
                required
                value={newSku.sku}
                onChange={(e) => setNewSku({ ...newSku, sku: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Category</label>
              <select
                value={newSku.category}
                onChange={(e) =>
                  setNewSku({ ...newSku, category: e.target.value as InventoryItem['category'] })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              >
                <option value="Dialyzers">Dialyzers</option>
                <option value="Tubing & Needles">Tubing &amp; Needles</option>
                <option value="Concentrates">Concentrates</option>
                <option value="Water & Sterilization">Water &amp; Sterilization</option>
                <option value="Medications">Medications</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Item Name *</label>
            <input
              type="text"
              required
              value={newSku.name}
              onChange={(e) => setNewSku({ ...newSku, name: e.target.value })}
              placeholder="e.g., Sterile Normal Saline 1000ml"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Location</label>
            {isAdmin ? (
              <select
                value={newSku.hospitalId}
                onChange={(e) => setNewSku({ ...newSku, hospitalId: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              >
                <option value="CENTRAL">Central Warehouse</option>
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

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Quantity</label>
              <input
                type="number"
                min={0}
                value={newSku.quantityOnHand}
                onChange={(e) =>
                  setNewSku({ ...newSku, quantityOnHand: Number(e.target.value) || 0 })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Reorder Min</label>
              <input
                type="number"
                min={1}
                value={newSku.reorderThreshold}
                onChange={(e) =>
                  setNewSku({ ...newSku, reorderThreshold: Number(e.target.value) || 1 })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Unit</label>
              <input
                type="text"
                value={newSku.unitMeasure}
                onChange={(e) => setNewSku({ ...newSku, unitMeasure: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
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
              className="rounded-lg bg-gradient-to-r from-orange-500 to-rose-500 px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
            >
              Save SKU
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
