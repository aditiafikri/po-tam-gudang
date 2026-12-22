"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Plus,
  Search,
  Paperclip,
  ArrowUpFromLine,
  Upload,
  AlertCircle,
  Bus,
} from "lucide-react";
import { AppShell, useAuth } from "@/components/AppShell";
import { Modal } from "@/components/Modal";
import { Pagination } from "@/components/Pagination";
import { useToast } from "@/components/ToastProvider";
import { hasPermission } from "@/lib/rbac";
import { formatDate, todayInputDate } from "@/lib/format";

interface ItemOption {
  id: number;
  code: string;
  name: string;
  unit: string;
  quantity: number;
  category: { id: number; name: string };
}

interface ArmadaOption {
  id: number;
  code: string;
  fleetName: string;
  plateNo?: string | null;
  busType?: string | null;
  division?: string | null;
  picName?: string | null;
}

interface CategoryOption {
  id: number;
  name: string;
}

interface StockOutRow {
  id: number;
  transactionNo: string;
  date: string;
  quantity: number;
  unit: string;
  takerName: string;
  takerPosition?: string | null;
  division?: string | null;
  busUnitNo?: string | null;
  purpose: string;
  handoverOfficer: string;
  notes?: string | null;
  attachmentPath?: string | null;
  armada?: { id: number; code: string; fleetName: string; plateNo?: string | null; busType?: string | null } | null;
  item: { id: number; code: string; name: string; unit: string; category: { name: string } };
}

const PURPOSE_PRESETS = [
  "Perbaikan kendaraan",
  "Maintenance berkala",
  "Penggantian sparepart",
  "Perbaikan kerusakan",
  "Kebutuhan operasional lainnya",
];

const BUS_TYPES = ["Volvo", "Scania", "Hino", "Mercy", "Lainnya"];

function makeKey() {
  return `out-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function BarangKeluarPage() {
  return (
    <AppShell
      title="Transaksi Barang Keluar"
      subtitle="Catat pengeluaran sparepart per unit armada — nama armada terdeteksi otomatis & stok anti-minus"
    >
      <BarangKeluarContent />
    </AppShell>
  );
}

function BarangKeluarContent() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const canCreate = hasPermission(user?.role, "stock_out:create");

  const [records, setRecords] = useState<StockOutRow[]>([]);
  const [items, setItems] = useState<ItemOption[]>([]);
  const [armadas, setArmadas] = useState<ArmadaOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [armadaFilter, setArmadaFilter] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 15, total: 0, totalPages: 1 });

  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(makeKey());
  const [form, setForm] = useState({
    date: todayInputDate(),
    itemId: "",
    quantity: "1",
    armadaId: "",
    takerName: "",
    purpose: "Penggantian sparepart",
    handoverOfficer: "",
    notes: "",
    attachmentPath: "",
  });

  // Quick Register New Armada Modal
  const [quickArmadaOpen, setQuickArmadaOpen] = useState(false);
  const [quickArmadaForm, setQuickArmadaForm] = useState({
    fleetName: "",
    plateNo: "",
    busType: "Volvo",
    picName: "",
  });

  const loadMasterData = useCallback(async () => {
    const [itemsRes, armRes, catRes] = await Promise.all([
      fetch("/api/items?all=true", { cache: "no-store" }),
      fetch("/api/armada?status=active", { cache: "no-store" }),
      fetch("/api/categories", { cache: "no-store" }),
    ]);
    if (itemsRes.ok) setItems((await itemsRes.json()).items || []);
    if (armRes.ok) setArmadas((await armRes.json()).armadas || []);
    if (catRes.ok) setCategories((await catRes.json()).categories || []);
  }, []);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        search,
        categoryId,
        armadaId: armadaFilter,
        startDate,
        endDate,
        page: String(page),
        pageSize: "15",
      });
      const res = await fetch(`/api/stock-out?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setRecords(d.records || []);
        setPagination(d.pagination);
      }
    } finally {
      setLoading(false);
    }
  }, [search, categoryId, armadaFilter, startDate, endDate, page]);

  useEffect(() => {
    loadMasterData();
  }, [loadMasterData]);

  useEffect(() => {
    const t = setTimeout(loadRecords, 150);
    return () => clearTimeout(t);
  }, [loadRecords]);

  const selectedItem = items.find((i) => String(i.id) === form.itemId);
  const selectedArmada = armadas.find((a) => String(a.id) === form.armadaId);
  const qtyNum = parseInt(form.quantity, 10) || 0;
  const exceedsStock = Boolean(selectedItem && qtyNum > selectedItem.quantity);

  const openModal = () => {
    setIdempotencyKey(makeKey());
    setForm({
      date: todayInputDate(),
      itemId: "",
      quantity: "1",
      armadaId: "",
      takerName: "",
      purpose: "Penggantian sparepart",
      handoverOfficer: user?.fullName || "",
      notes: "",
      attachmentPath: "",
    });
    setModalOpen(true);
  };

  const handleArmadaChange = (aid: string) => {
    const arm = armadas.find((a) => String(a.id) === aid);
    setForm((prev) => ({
      ...prev,
      armadaId: aid,
      takerName: arm?.picName || prev.takerName,
    }));
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "stock-out");
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Gagal mengunggah bukti.", "error");
        return;
      }
      setForm((prev) => ({ ...prev, attachmentPath: data.url }));
      showToast("Foto bukti pengambilan berhasil diunggah.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || exceedsStock) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/stock-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, idempotencyKey }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Gagal mencatat barang keluar.", "error");
        return;
      }
      showToast(
        `Transaksi keluar ${data.record.transactionNo} tersimpan! Sisa stok: ${data.newBalance} ${data.record.unit}.`
      );
      setModalOpen(false);
      setIdempotencyKey(makeKey());
      loadRecords();
      loadMasterData();
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickRegisterArmada = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/armada", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(quickArmadaForm),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Gagal menambahkan armada.", "error");
      return;
    }
    showToast(`Armada ${data.armada.fleetName} berhasil ditambahkan!`);
    await loadMasterData();
    setForm((prev) => ({
      ...prev,
      armadaId: String(data.armada.id),
      takerName: data.armada.picName || prev.takerName,
    }));
    setQuickArmadaOpen(false);
    setQuickArmadaForm({ fleetName: "", plateNo: "", busType: "Volvo", picName: "" });
  };

  return (
    <div className="space-y-5">
      {/* Filters & Action */}
      <div className="card p-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C7561]" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari barang, armada, plat..."
                className="input-field pl-9"
              />
            </div>
            <select
              value={armadaFilter}
              onChange={(e) => {
                setArmadaFilter(e.target.value);
                setPage(1);
              }}
              className="input-field"
            >
              <option value="all">Semua Armada</option>
              {armadas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.fleetName} {a.plateNo ? `(${a.plateNo})` : ""}
                </option>
              ))}
            </select>
            <select
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setPage(1);
              }}
              className="input-field"
            >
              <option value="all">Semua Kategori</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="input-field"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="input-field"
            />
          </div>

          {canCreate && (
            <button onClick={openModal} className="btn-primary shrink-0">
              <Plus className="h-4 w-4" />
              Catat Barang Keluar
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#EAE0D5] bg-[#FAF6F2] text-xs font-bold uppercase tracking-wider text-[#5C4736]">
              <tr>
                <th className="px-4 py-3">No. Transaksi</th>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Barang</th>
                <th className="px-4 py-3">Jumlah</th>
                <th className="px-4 py-3">Nama Armada</th>
                <th className="px-4 py-3">Pengambil / PIC</th>
                <th className="px-4 py-3">Keperluan</th>
                <th className="px-4 py-3">Petugas</th>
                <th className="px-4 py-3 text-center">Bukti</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2E9DF]">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-[#8C7561]">
                    Memuat riwayat barang keluar...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center">
                    <ArrowUpFromLine className="mx-auto h-10 w-10 text-[#C6A98B]" />
                    <p className="mt-2 font-semibold text-[#3C2414]">
                      Belum ada transaksi barang keluar
                    </p>
                  </td>
                </tr>
              ) : (
                records.map((r) => (
                  <tr key={r.id} className="transition-colors hover:bg-[#FAF6F2]/80">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold text-[#6F4324]">
                      {r.transactionNo}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5C4736]">
                      {formatDate(r.date)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#1B1714]">{r.item.name}</p>
                      <p className="text-xs text-[#8C7561]">
                        {r.item.code} • {r.item.category.name}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                        -{r.quantity} {r.unit}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {r.armada ? (
                        <div>
                          <span className="inline-flex items-center gap-1 rounded bg-[#1B1714] px-2 py-0.5 text-xs font-bold text-[#D4A373]">
                            <Bus className="h-3 w-3" />
                            {r.armada.fleetName}
                          </span>
                          {(r.armada.plateNo || r.armada.busType) && (
                            <p className="mt-0.5 text-[11px] text-[#8C7561]">
                              {[r.armada.plateNo, r.armada.busType].filter(Boolean).join(" • ")}
                            </p>
                          )}
                        </div>
                      ) : r.busUnitNo ? (
                        <span className="rounded bg-[#1B1714] px-2 py-0.5 font-mono text-xs font-bold text-[#D4A373]">
                          {r.busUnitNo}
                        </span>
                      ) : (
                        <span className="text-xs text-[#8C7561]">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#5C4736]">{r.takerName}</td>
                    <td className="px-4 py-3 text-xs text-[#5C4736]">{r.purpose}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5C4736]">
                      {r.handoverOfficer}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {r.attachmentPath ? (
                        <a
                          href={r.attachmentPath}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-[#F2E9DF] px-2 py-1 text-xs font-semibold text-[#6F4324] hover:bg-[#E4D0BC]"
                        >
                          <Paperclip className="h-3.5 w-3.5" />
                          Lihat
                        </a>
                      ) : (
                        <span className="text-xs text-[#9B8978]">-</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          pageSize={pagination.pageSize}
          onPageChange={setPage}
        />
      </div>

      {/* Modal Input Barang Keluar */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Catat Transaksi Barang Keluar"
        subtitle="Pilih barang dan armada tujuan. Nama armada & plat nomor otomatis terdeteksi."
        maxWidth="2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-field">Tanggal Pengeluaran *</label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="input-field"
              />
            </div>

            <div>
              <label className="label-field">Petugas Gudang yang Menyerahkan *</label>
              <input
                type="text"
                required
                value={form.handoverOfficer}
                onChange={(e) => setForm({ ...form, handoverOfficer: e.target.value })}
                className="input-field"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="label-field">Pilih Barang *</label>
              <select
                required
                value={form.itemId}
                onChange={(e) => setForm({ ...form, itemId: e.target.value })}
                className="input-field"
              >
                <option value="">-- Pilih Barang --</option>
                {items.map((i) => (
                  <option key={i.id} value={i.id} disabled={i.quantity <= 0}>
                    [{i.code}] {i.name} — {i.category.name} (Tersedia: {i.quantity} {i.unit})
                  </option>
                ))}
              </select>
            </div>

            {selectedItem && (
              <div className="animate-fade-in sm:col-span-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E4D0BC] bg-[#FAF6F2] px-4 py-2.5 text-xs">
                <span>
                  Kategori: <strong>{selectedItem.category.name}</strong> • Satuan:{" "}
                  <strong>{selectedItem.unit}</strong>
                </span>
                <span className="font-bold text-[#6F4324]">
                  Stok Tersedia: {selectedItem.quantity} {selectedItem.unit}
                </span>
              </div>
            )}

            {/* Pilih Nama Armada — Otomatis Terdeteksi */}
            <div className="sm:col-span-2">
              <div className="mb-1 flex items-center justify-between">
                <label className="label-field mb-0">Pilih Armada Tujuan (Data Armada) *</label>
                <button
                  type="button"
                  onClick={() => {
                    setQuickArmadaForm({ fleetName: "", plateNo: "", busType: "Volvo", picName: "" });
                    setQuickArmadaOpen(true);
                  }}
                  className="text-xs font-semibold text-[#8B572E] hover:underline"
                >
                  + Tambah Armada Baru
                </button>
              </div>
              <select
                required
                value={form.armadaId}
                onChange={(e) => handleArmadaChange(e.target.value)}
                className="input-field"
              >
                <option value="">-- Pilih Nama Armada Terdaftar --</option>
                {armadas.map((a) => (
                  <option key={a.id} value={a.id}>
                    [{a.code}] {a.fleetName}
                    {a.plateNo ? ` — ${a.plateNo}` : ""}
                    {a.busType ? ` (${a.busType})` : ""}
                  </option>
                ))}
              </select>
              {armadas.length === 0 && (
                <p className="mt-1 text-[11px] text-amber-800">
                  Belum ada data armada. Klik &ldquo;+ Tambah Armada Baru&rdquo; di kanan atas.
                </p>
              )}
            </div>

            {selectedArmada && (
              <div className="animate-fade-in sm:col-span-2 flex flex-wrap items-center gap-3 rounded-xl border border-[#E4D0BC] bg-[#FAF6F2] px-4 py-2.5 text-xs text-[#3C2414]">
                <Bus className="h-4 w-4 shrink-0 text-[#8B572E]" />
                <span>
                  Armada: <strong>{selectedArmada.fleetName}</strong>
                </span>
                {selectedArmada.plateNo && (
                  <>
                    <span>•</span>
                    <span>
                      Plat: <strong>{selectedArmada.plateNo}</strong>
                    </span>
                  </>
                )}
                {selectedArmada.busType && (
                  <>
                    <span>•</span>
                    <span>
                      Tipe: <strong>{selectedArmada.busType}</strong>
                    </span>
                  </>
                )}
                {selectedArmada.division && (
                  <>
                    <span>•</span>
                    <span>Rute: {selectedArmada.division}</span>
                  </>
                )}
              </div>
            )}

            <div>
              <label className="label-field">Jumlah Barang Keluar *</label>
              <input
                type="number"
                min={1}
                max={selectedItem ? selectedItem.quantity : undefined}
                required
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                className={`input-field ${exceedsStock ? "border-red-500 ring-1 ring-red-400" : ""}`}
              />
              {exceedsStock && (
                <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-red-700">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Melebihi stok tersedia ({selectedItem?.quantity} {selectedItem?.unit})!
                </p>
              )}
            </div>

            <div>
              <label className="label-field">Nama Mekanik / Pengambil (Opsional)</label>
              <input
                type="text"
                value={form.takerName}
                onChange={(e) => setForm({ ...form, takerName: e.target.value })}
                placeholder="Otomatis dari PIC armada / ketik manual"
                className="input-field"
              />
            </div>

            <div>
              <label className="label-field">Keperluan Pengambilan *</label>
              <input
                type="text"
                list="purpose-presets"
                required
                value={form.purpose}
                onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                placeholder="Pilih atau ketik keperluan"
                className="input-field"
              />
              <datalist id="purpose-presets">
                {PURPOSE_PRESETS.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="label-field">Foto Bukti Pengambilan (Opsional)</label>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#C6A98B] bg-[#FAF6F2] px-3 py-2 text-xs font-semibold text-[#6F4324] transition hover:bg-[#F2E9DF]">
                <Upload className="h-4 w-4" />
                {uploading
                  ? "Mengunggah..."
                  : form.attachmentPath
                  ? "Bukti Terunggah (Ganti)"
                  : "Upload Foto Bukti"}
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.pdf"
                  onChange={handleUploadFile}
                  className="hidden"
                />
              </label>
            </div>

            <div className="sm:col-span-2">
              <label className="label-field">Keterangan Tambahan</label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Catatan tambahan pengeluaran barang..."
                className="input-field"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-[#EFE6DC] pt-4">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || uploading || exceedsStock}
              className="btn-primary"
            >
              {submitting ? "Menyimpan..." : "Simpan Barang Keluar"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Cepat Tambah Armada Baru */}
      <Modal
        open={quickArmadaOpen}
        onClose={() => setQuickArmadaOpen(false)}
        title="Tambah Armada Baru"
        subtitle="Otomatis tersimpan ke Data Armada dan langsung terpilih."
        maxWidth="md"
      >
        <form onSubmit={handleQuickRegisterArmada} className="space-y-3">
          <div>
            <label className="label-field">Nama Armada / No. Lambung *</label>
            <input
              type="text"
              required
              value={quickArmadaForm.fleetName}
              onChange={(e) => setQuickArmadaForm({ ...quickArmadaForm, fleetName: e.target.value })}
              placeholder="Contoh: TAM-01 / Executive 01"
              className="input-field"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-field">Nomor Polisi</label>
              <input
                type="text"
                value={quickArmadaForm.plateNo}
                onChange={(e) =>
                  setQuickArmadaForm({ ...quickArmadaForm, plateNo: e.target.value.toUpperCase() })
                }
                placeholder="BM 7788 TU"
                className="input-field"
              />
            </div>
            <div>
              <label className="label-field">Merek / Tipe Bus</label>
              <select
                value={quickArmadaForm.busType}
                onChange={(e) => setQuickArmadaForm({ ...quickArmadaForm, busType: e.target.value })}
                className="input-field"
              >
                {BUS_TYPES.map((bt) => (
                  <option key={bt} value={bt}>
                    {bt}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="label-field">PIC / Mekanik (Opsional)</label>
            <input
              type="text"
              value={quickArmadaForm.picName}
              onChange={(e) => setQuickArmadaForm({ ...quickArmadaForm, picName: e.target.value })}
              placeholder="Nama penanggung jawab"
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => setQuickArmadaOpen(false)}
              className="btn-secondary"
            >
              Batal
            </button>
            <button type="submit" className="btn-primary">
              Simpan &amp; Pilih Armada
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
