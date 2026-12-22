"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Search, Edit2, History, Power, Truck } from "lucide-react";
import { AppShell, useAuth } from "@/components/AppShell";
import { Modal } from "@/components/Modal";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import { hasPermission } from "@/lib/rbac";
import { formatDate } from "@/lib/format";

const SOURCE_TYPES = [
  "Pembelian supplier",
  "Pembelian toko sparepart",
  "Pengadaan perusahaan",
  "Pengembalian barang",
  "Pemindahan dari gudang lain",
  "Sumber lainnya",
];

interface SourceRow {
  id: number;
  code: string;
  name: string;
  sourceType: string;
  supplierName?: string | null;
  address?: string | null;
  contactNumber?: string | null;
  notes?: string | null;
  isActive: boolean;
  _count?: { stockIns: number };
}

interface SourceHistory extends SourceRow {
  stockIns: Array<{
    id: number;
    transactionNo: string;
    date: string;
    quantity: number;
    unit: string;
    invoiceNo?: string | null;
    item: { code: string; name: string; unit: string; category: { name: string } };
  }>;
}

export default function SumberBarangPage() {
  return (
    <AppShell
      title="Data Sumber Barang"
      subtitle="Database pemasok, toko sparepart, dan asal perolehan barang masuk gudang"
    >
      <SumberBarangContent />
    </AppShell>
  );
}

function SumberBarangContent() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const canManage = hasPermission(user?.role, "sources:manage");

  const [sources, setSources] = useState<SourceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SourceRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "",
    sourceType: SOURCE_TYPES[0],
    supplierName: "",
    address: "",
    contactNumber: "",
    notes: "",
  });

  const [toggleTarget, setToggleTarget] = useState<SourceRow | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyData, setHistoryData] = useState<SourceHistory | null>(null);

  const loadSources = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ search, status });
      const res = await fetch(`/api/sources?${params.toString()}`, { cache: "no-store" });
      if (res.ok) setSources((await res.json()).sources || []);
    } finally {
      setLoading(false);
    }
  }, [search, status]);

  useEffect(() => {
    const t = setTimeout(loadSources, 200);
    return () => clearTimeout(t);
  }, [loadSources]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      name: "",
      sourceType: SOURCE_TYPES[0],
      supplierName: "",
      address: "",
      contactNumber: "",
      notes: "",
    });
    setModalOpen(true);
  };

  const openEdit = (src: SourceRow) => {
    setEditing(src);
    setForm({
      name: src.name,
      sourceType: src.sourceType,
      supplierName: src.supplierName || "",
      address: src.address || "",
      contactNumber: src.contactNumber || "",
      notes: src.notes || "",
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(editing ? `/api/sources/${editing.id}` : "/api/sources", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Gagal menyimpan sumber barang.", "error");
        return;
      }
      showToast(editing ? "Sumber barang berhasil diperbarui." : "Sumber barang baru berhasil ditambahkan.");
      setModalOpen(false);
      loadSources();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async () => {
    if (!toggleTarget) return;
    const res = await fetch(`/api/sources/${toggleTarget.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !toggleTarget.isActive }),
    });
    if (res.ok) {
      showToast(
        toggleTarget.isActive
          ? `${toggleTarget.name} berhasil dinonaktifkan.`
          : `${toggleTarget.name} berhasil diaktifkan kembali.`
      );
      setToggleTarget(null);
      loadSources();
    }
  };

  const openHistory = async (src: SourceRow) => {
    setHistoryData(null);
    setHistoryOpen(true);
    const res = await fetch(`/api/sources/${src.id}`, { cache: "no-store" });
    if (res.ok) setHistoryData((await res.json()).source);
  };

  return (
    <div className="space-y-5">
      <div className="card p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C7561]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama sumber, jenis, atau supplier..."
                className="input-field pl-9"
              />
            </div>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="input-field sm:w-44"
            >
              <option value="all">Semua Status</option>
              <option value="active">Aktif</option>
              <option value="inactive">Nonaktif</option>
            </select>
          </div>
          {canManage && (
            <button onClick={openAdd} className="btn-primary shrink-0">
              <Plus className="h-4 w-4" />
              Tambah Sumber Barang
            </button>
          )}
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#EAE0D5] bg-[#FAF6F2] text-xs font-bold uppercase tracking-wider text-[#5C4736]">
              <tr>
                <th className="px-4 py-3">ID Sumber</th>
                <th className="px-4 py-3">Nama Sumber</th>
                <th className="px-4 py-3">Jenis Sumber</th>
                <th className="px-4 py-3">Supplier / Perusahaan</th>
                <th className="px-4 py-3">Kontak &amp; Alamat</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2E9DF]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#8C7561]">
                    Memuat data sumber barang...
                  </td>
                </tr>
              ) : sources.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center">
                    <Truck className="mx-auto h-10 w-10 text-[#C6A98B]" />
                    <p className="mt-2 font-semibold text-[#3C2414]">Belum ada data sumber barang</p>
                  </td>
                </tr>
              ) : (
                sources.map((src) => (
                  <tr key={src.id} className="hover:bg-[#FAF6F2]/70">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold text-[#6F4324]">
                      {src.code}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#1B1714]">
                      {src.name}
                      <span className="ml-2 text-xs font-normal text-[#8C7561]">
                        ({src._count?.stockIns ?? 0} transaksi)
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="rounded bg-[#F2E9DF] px-2 py-0.5 text-xs font-semibold text-[#54331C]">
                        {src.sourceType}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#5C4736]">{src.supplierName || "-"}</td>
                    <td className="px-4 py-3 text-xs text-[#5C4736]">
                      <p>{src.contactNumber || "-"}</p>
                      {src.address && <p className="line-clamp-1 text-[#8C7561]">{src.address}</p>}
                    </td>
                    <td className="px-4 py-3">
                      {src.isActive ? (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                          Aktif
                        </span>
                      ) : (
                        <span className="rounded-full bg-gray-200 px-2.5 py-0.5 text-xs font-bold text-gray-700">
                          Nonaktif
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => openHistory(src)}
                          title="Riwayat Barang Masuk"
                          className="rounded-lg p-1.5 text-[#5C4736] hover:bg-[#EFE6DC]"
                        >
                          <History className="h-4 w-4" />
                        </button>
                        {canManage && (
                          <>
                            <button
                              onClick={() => openEdit(src)}
                              title="Edit Sumber"
                              className="rounded-lg p-1.5 text-[#8B572E] hover:bg-[#EFE6DC]"
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => setToggleTarget(src)}
                              title={src.isActive ? "Nonaktifkan" : "Aktifkan"}
                              className={`rounded-lg p-1.5 ${
                                src.isActive
                                  ? "text-red-700 hover:bg-red-50"
                                  : "text-emerald-700 hover:bg-emerald-50"
                              }`}
                            >
                              <Power className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Add/Edit */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Sumber Barang (${editing.code})` : "Tambah Sumber Barang"}
        maxWidth="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-field">Nama Sumber Barang *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Contoh: PT Sumber Part Nusantara"
                className="input-field"
              />
            </div>
            <div>
              <label className="label-field">Jenis Sumber *</label>
              <select
                required
                value={form.sourceType}
                onChange={(e) => setForm({ ...form, sourceType: e.target.value })}
                className="input-field"
              >
                {SOURCE_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label-field">Nama Supplier / Perusahaan</label>
              <input
                type="text"
                value={form.supplierName}
                onChange={(e) => setForm({ ...form, supplierName: e.target.value })}
                placeholder="Nama resmi supplier"
                className="input-field"
              />
            </div>
            <div>
              <label className="label-field">Nomor Kontak</label>
              <input
                type="text"
                value={form.contactNumber}
                onChange={(e) => setForm({ ...form, contactNumber: e.target.value })}
                placeholder="Telepon / WhatsApp"
                className="input-field"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="label-field">Alamat</label>
              <textarea
                rows={2}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="input-field"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="label-field">Keterangan</label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="input-field"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 border-t border-[#EFE6DC] pt-4">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Batal
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? "Menyimpan..." : "Simpan Sumber"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Riwayat */}
      <Modal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title={historyData ? `Riwayat Barang Masuk — ${historyData.name}` : "Riwayat Sumber Barang"}
        subtitle={historyData ? `${historyData.code} • ${historyData.sourceType}` : undefined}
        maxWidth="2xl"
      >
        {!historyData ? (
          <p className="py-6 text-center text-sm text-[#8C7561]">Memuat riwayat...</p>
        ) : historyData.stockIns.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#8C7561]">
            Belum ada barang masuk yang tercatat dari sumber ini.
          </p>
        ) : (
          <div className="divide-y divide-[#F2E9DF] rounded-xl border border-[#EAE0D5]">
            {historyData.stockIns.map((si) => (
              <div key={si.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                <div>
                  <p className="font-bold text-[#1B1714]">
                    {si.item.name} <span className="text-[#8C7561]">({si.item.code})</span>
                  </p>
                  <p className="mt-0.5 text-[#6E5A49]">
                    {si.transactionNo} • {formatDate(si.date)}
                    {si.invoiceNo ? ` • Nota: ${si.invoiceNo}` : ""}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-800">
                  +{si.quantity} {si.unit}
                </span>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={toggleTarget?.isActive ? "Nonaktifkan Sumber Barang?" : "Aktifkan Sumber Barang?"}
        message={
          toggleTarget?.isActive
            ? `${toggleTarget.name} tidak akan muncul di pilihan Barang Masuk setelah dinonaktifkan.`
            : `${toggleTarget?.name} akan kembali aktif di form Barang Masuk.`
        }
        confirmLabel={toggleTarget?.isActive ? "Nonaktifkan" : "Aktifkan"}
        variant={toggleTarget?.isActive ? "danger" : "primary"}
        onConfirm={handleToggleActive}
        onCancel={() => setToggleTarget(null)}
      />
    </div>
  );
}
