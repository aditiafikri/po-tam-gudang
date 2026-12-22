"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Search, Edit2, History, Power, Bus } from "lucide-react";
import { AppShell, useAuth } from "@/components/AppShell";
import { Modal } from "@/components/Modal";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import { hasPermission } from "@/lib/rbac";
import { formatDate } from "@/lib/format";

const BUS_TYPES = ["Volvo", "Scania", "Hino", "Mercy", "Lainnya"];

interface ArmadaRow {
  id: number;
  code: string;
  fleetName: string;
  plateNo?: string | null;
  busType?: string | null;
  division?: string | null;
  picName?: string | null;
  phone?: string | null;
  notes?: string | null;
  isActive: boolean;
  _count?: { stockOuts: number };
}

interface ArmadaHistory extends ArmadaRow {
  stockOuts: Array<{
    id: number;
    transactionNo: string;
    date: string;
    quantity: number;
    unit: string;
    takerName: string;
    purpose: string;
    item: { code: string; name: string; unit: string; category: { name: string } };
  }>;
}

export default function DataArmadaPage() {
  return (
    <AppShell
      title="Data Armada PO TAM"
      subtitle="Database unit armada bus — otomatis terdeteksi saat transaksi Barang Keluar dan riwayat pemakaian sparepart"
    >
      <DataArmadaContent />
    </AppShell>
  );
}

function DataArmadaContent() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const canManage = hasPermission(user?.role, "employees:manage");

  const [armadas, setArmadas] = useState<ArmadaRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ArmadaRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    fleetName: "",
    plateNo: "",
    busType: "Volvo",
    division: "",
    picName: "",
    phone: "",
    notes: "",
  });

  const [toggleTarget, setToggleTarget] = useState<ArmadaRow | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyData, setHistoryData] = useState<ArmadaHistory | null>(null);

  const loadArmadas = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ search, status });
      const res = await fetch(`/api/armada?${params.toString()}`, { cache: "no-store" });
      if (res.ok) setArmadas((await res.json()).armadas || []);
    } finally {
      setLoading(false);
    }
  }, [search, status]);

  useEffect(() => {
    const t = setTimeout(loadArmadas, 150);
    return () => clearTimeout(t);
  }, [loadArmadas]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      fleetName: "",
      plateNo: "",
      busType: "Volvo",
      division: "",
      picName: "",
      phone: "",
      notes: "",
    });
    setModalOpen(true);
  };

  const openEdit = (arm: ArmadaRow) => {
    setEditing(arm);
    setForm({
      fleetName: arm.fleetName,
      plateNo: arm.plateNo || "",
      busType: arm.busType || "Volvo",
      division: arm.division || "",
      picName: arm.picName || "",
      phone: arm.phone || "",
      notes: arm.notes || "",
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(editing ? `/api/armada/${editing.id}` : "/api/armada", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Gagal menyimpan data armada.", "error");
        return;
      }
      showToast(editing ? "Data armada berhasil diperbarui." : "Armada baru berhasil ditambahkan.");
      setModalOpen(false);
      loadArmadas();
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async () => {
    if (!toggleTarget) return;
    const res = await fetch(`/api/armada/${toggleTarget.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !toggleTarget.isActive }),
    });
    if (res.ok) {
      showToast(
        toggleTarget.isActive
          ? `Armada ${toggleTarget.fleetName} dinonaktifkan.`
          : `Armada ${toggleTarget.fleetName} diaktifkan kembali.`
      );
      setToggleTarget(null);
      loadArmadas();
    }
  };

  const openHistory = async (arm: ArmadaRow) => {
    setHistoryData(null);
    setHistoryOpen(true);
    const res = await fetch(`/api/armada/${arm.id}`, { cache: "no-store" });
    if (res.ok) setHistoryData((await res.json()).armada);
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
                placeholder="Cari nama armada, plat nomor, merek bus, rute..."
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
              <option value="inactive">Tidak Aktif</option>
            </select>
          </div>
          {canManage && (
            <button onClick={openAdd} className="btn-primary shrink-0">
              <Plus className="h-4 w-4" />
              Tambah Armada Baru
            </button>
          )}
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#EAE0D5] bg-[#FAF6F2] text-xs font-bold uppercase tracking-wider text-[#5C4736]">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Nama Armada / No. Lambung</th>
                <th className="px-4 py-3">Nomor Polisi</th>
                <th className="px-4 py-3">Merek / Tipe Bus</th>
                <th className="px-4 py-3">Rute / Divisi</th>
                <th className="px-4 py-3">PIC / Mekanik</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2E9DF]">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-[#8C7561]">
                    Memuat data armada...
                  </td>
                </tr>
              ) : armadas.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center">
                    <Bus className="mx-auto h-10 w-10 text-[#C6A98B]" />
                    <p className="mt-2 font-semibold text-[#3C2414]">Belum ada data armada</p>
                    <p className="text-xs text-[#8C7561]">
                      Tambahkan daftar armada bus PO TAM agar langsung terdeteksi di Barang Keluar.
                    </p>
                  </td>
                </tr>
              ) : (
                armadas.map((arm) => (
                  <tr key={arm.id} className="transition-colors hover:bg-[#FAF6F2]/80">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold text-[#6F4324]">
                      {arm.code}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#1B1714]">{arm.fleetName}</p>
                      <span className="text-xs text-[#8C7561]">
                        {arm._count?.stockOuts ?? 0} pengambilan sparepart
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {arm.plateNo ? (
                        <span className="rounded bg-[#1B1714] px-2 py-0.5 font-mono text-xs font-bold text-[#D4A373]">
                          {arm.plateNo}
                        </span>
                      ) : (
                        <span className="text-xs text-[#8C7561]">-</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {arm.busType ? (
                        <span className="rounded-md bg-[#F2E9DF] px-2 py-0.5 text-xs font-semibold text-[#54331C]">
                          {arm.busType}
                        </span>
                      ) : (
                        <span className="text-xs text-[#8C7561]">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#5C4736]">{arm.division || "-"}</td>
                    <td className="px-4 py-3 text-xs text-[#5C4736]">
                      <p>{arm.picName || "-"}</p>
                      {arm.phone && <p className="text-[11px] text-[#8C7561]">{arm.phone}</p>}
                    </td>
                    <td className="px-4 py-3">
                      {arm.isActive ? (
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
                          onClick={() => openHistory(arm)}
                          title="Riwayat Pemakaian Sparepart Armada"
                          className="rounded-lg p-1.5 text-[#5C4736] hover:bg-[#EFE6DC]"
                        >
                          <History className="h-4 w-4" />
                        </button>
                        {canManage && (
                          <>
                            <button
                              onClick={() => openEdit(arm)}
                              title="Edit Armada"
                              className="rounded-lg p-1.5 text-[#8B572E] hover:bg-[#EFE6DC]"
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => setToggleTarget(arm)}
                              title={arm.isActive ? "Nonaktifkan" : "Aktifkan"}
                              className={`rounded-lg p-1.5 ${
                                arm.isActive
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

      {/* Modal Tambah / Edit Armada */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Armada (${editing.code})` : "Tambah Armada Baru"}
        subtitle="Nama armada akan muncul otomatis sebagai pilihan di halaman Barang Keluar."
        maxWidth="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label-field">Nama Armada / Nomor Lambung *</label>
              <input
                type="text"
                required
                autoFocus
                value={form.fleetName}
                onChange={(e) => setForm({ ...form, fleetName: e.target.value })}
                placeholder="Contoh: TAM-01 / Executive 01"
                className="input-field"
              />
            </div>

            <div>
              <label className="label-field">Nomor Polisi (Opsional)</label>
              <input
                type="text"
                value={form.plateNo}
                onChange={(e) => setForm({ ...form, plateNo: e.target.value.toUpperCase() })}
                placeholder="Contoh: BM 7788 TU"
                className="input-field"
              />
            </div>

            <div>
              <label className="label-field">Merek / Tipe Bus</label>
              <select
                value={form.busType}
                onChange={(e) => setForm({ ...form, busType: e.target.value })}
                className="input-field"
              >
                {BUS_TYPES.map((bt) => (
                  <option key={bt} value={bt}>
                    {bt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label-field">Rute / Divisi (Opsional)</label>
              <input
                type="text"
                value={form.division}
                onChange={(e) => setForm({ ...form, division: e.target.value })}
                placeholder="Contoh: AKAP / Pariwisata"
                className="input-field"
              />
            </div>

            <div>
              <label className="label-field">PIC / Supir / Mekanik (Opsional)</label>
              <input
                type="text"
                value={form.picName}
                onChange={(e) => setForm({ ...form, picName: e.target.value })}
                placeholder="Nama penanggung jawab unit"
                className="input-field"
              />
            </div>

            <div>
              <label className="label-field">No. Telepon (Opsional)</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="08xxxxxxxxxx"
                className="input-field"
              />
            </div>

            <div>
              <label className="label-field">Keterangan (Opsional)</label>
              <input
                type="text"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Catatan unit armada"
                className="input-field"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-[#EFE6DC] pt-4">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Batal
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? "Menyimpan..." : "Simpan Armada"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Riwayat Pemakaian Sparepart Armada */}
      <Modal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title={historyData ? `Riwayat Sparepart — ${historyData.fleetName}` : "Riwayat Sparepart Armada"}
        subtitle={
          historyData
            ? [historyData.code, historyData.plateNo, historyData.busType].filter(Boolean).join(" • ")
            : undefined
        }
        maxWidth="2xl"
      >
        {!historyData ? (
          <p className="py-6 text-center text-sm text-[#8C7561]">Memuat riwayat...</p>
        ) : historyData.stockOuts.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#8C7561]">
            Belum ada riwayat pengambilan sparepart untuk armada ini.
          </p>
        ) : (
          <div className="divide-y divide-[#F2E9DF] rounded-xl border border-[#EAE0D5]">
            {historyData.stockOuts.map((so) => (
              <div key={so.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                <div>
                  <p className="font-bold text-[#1B1714]">
                    {so.item.name} <span className="text-[#8C7561]">({so.item.code})</span>
                  </p>
                  <p className="mt-0.5 text-[#6E5A49]">
                    {so.transactionNo} • {formatDate(so.date)} • {so.purpose}
                    {so.takerName ? ` • Pengambil: ${so.takerName}` : ""}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 font-bold text-amber-900">
                  {so.quantity} {so.unit}
                </span>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={toggleTarget?.isActive ? "Nonaktifkan Armada?" : "Aktifkan Kembali Armada?"}
        message={
          toggleTarget?.isActive
            ? `Armada ${toggleTarget.fleetName} tidak akan muncul di pilihan Barang Keluar setelah dinonaktifkan.`
            : `Armada ${toggleTarget?.fleetName} akan aktif kembali di form Barang Keluar.`
        }
        confirmLabel={toggleTarget?.isActive ? "Nonaktifkan" : "Aktifkan"}
        variant={toggleTarget?.isActive ? "danger" : "primary"}
        onConfirm={handleToggleActive}
        onCancel={() => setToggleTarget(null)}
      />
    </div>
  );
}
