"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Search, Paperclip, ArrowDownToLine, Upload, Truck } from "lucide-react";
import { AppShell, useAuth } from "@/components/AppShell";
import { Modal } from "@/components/Modal";
import { Pagination } from "@/components/Pagination";
import { useToast } from "@/components/ToastProvider";
import { hasPermission } from "@/lib/rbac";
import { formatCurrency, formatDate, todayInputDate } from "@/lib/format";

interface ItemOption {
  id: number;
  code: string;
  name: string;
  unit: string;
  quantity: number;
  category: { id: number; name: string };
}

interface SourceOption {
  id: number;
  code: string;
  name: string;
  sourceType: string;
  supplierName?: string | null;
  contactNumber?: string | null;
}

interface CategoryOption {
  id: number;
  name: string;
}

interface StockInRow {
  id: number;
  transactionNo: string;
  date: string;
  quantity: number;
  unit: string;
  sourceName?: string | null;
  supplierName?: string | null;
  invoiceNo?: string | null;
  unitPrice?: number | null;
  receiverName: string;
  notes?: string | null;
  attachmentPath?: string | null;
  item: { id: number; code: string; name: string; unit: string; category: { name: string } };
}

const SOURCE_TYPES = [
  "Pembelian supplier",
  "Pembelian toko sparepart",
  "Pengadaan perusahaan",
  "Pengembalian barang",
  "Pemindahan dari gudang lain",
  "Sumber lainnya",
];

function makeKey() {
  return `in-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function BarangMasukPage() {
  return (
    <AppShell
      title="Transaksi Barang Masuk"
      subtitle="Catat penerimaan barang ke gudang beserta nota/surat jalan — stok otomatis bertambah"
    >
      <BarangMasukContent />
    </AppShell>
  );
}

function BarangMasukContent() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const canCreate = hasPermission(user?.role, "stock_in:create");

  const [records, setRecords] = useState<StockInRow[]>([]);
  const [items, setItems] = useState<ItemOption[]>([]);
  const [sources, setSources] = useState<SourceOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 15, total: 0, totalPages: 1 });

  // Form Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(makeKey());
  const [form, setForm] = useState({
    date: todayInputDate(),
    itemId: "",
    quantity: "1",
    sourceId: "",
    supplierName: "",
    invoiceNo: "",
    unitPrice: "",
    receiverName: "",
    notes: "",
    attachmentPath: "",
  });

  // Quick Register New Item Modal
  const [quickItemOpen, setQuickItemOpen] = useState(false);
  const [quickItemForm, setQuickItemForm] = useState({
    name: "",
    categoryId: "",
    brand: "",
    unit: "pcs",
    minStock: "5",
  });

  // Quick Register New Source/Supplier Modal
  const [quickSourceOpen, setQuickSourceOpen] = useState(false);
  const [quickSourceForm, setQuickSourceForm] = useState({
    name: "",
    sourceType: SOURCE_TYPES[0],
    supplierName: "",
    contactNumber: "",
  });

  const loadMasterData = useCallback(async () => {
    const [itemsRes, srcRes, catRes] = await Promise.all([
      fetch("/api/items?all=true", { cache: "no-store" }),
      fetch("/api/sources?status=active", { cache: "no-store" }),
      fetch("/api/categories", { cache: "no-store" }),
    ]);
    if (itemsRes.ok) setItems((await itemsRes.json()).items || []);
    if (srcRes.ok) setSources((await srcRes.json()).sources || []);
    if (catRes.ok) setCategories((await catRes.json()).categories || []);
  }, []);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        search,
        categoryId,
        startDate,
        endDate,
        page: String(page),
        pageSize: "15",
      });
      const res = await fetch(`/api/stock-in?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setRecords(d.records || []);
        setPagination(d.pagination);
      }
    } finally {
      setLoading(false);
    }
  }, [search, categoryId, startDate, endDate, page]);

  useEffect(() => {
    loadMasterData();
  }, [loadMasterData]);

  useEffect(() => {
    const t = setTimeout(loadRecords, 200);
    return () => clearTimeout(t);
  }, [loadRecords]);

  const selectedItem = items.find((i) => String(i.id) === form.itemId);
  const selectedSource = sources.find((s) => String(s.id) === form.sourceId);

  const openModal = () => {
    setIdempotencyKey(makeKey());
    setForm({
      date: todayInputDate(),
      itemId: "",
      quantity: "1",
      sourceId: "",
      supplierName: "",
      invoiceNo: "",
      unitPrice: "",
      receiverName: user?.fullName || "",
      notes: "",
      attachmentPath: "",
    });
    setModalOpen(true);
  };

  const handleSourceChange = (sid: string) => {
    const src = sources.find((s) => String(s.id) === sid);
    setForm((prev) => ({
      ...prev,
      sourceId: sid,
      supplierName: src?.supplierName || src?.name || "",
    }));
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "stock-in");
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Gagal mengunggah lampiran.", "error");
        return;
      }
      setForm((prev) => ({ ...prev, attachmentPath: data.url }));
      showToast("Foto nota / dokumen berhasil diunggah.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/stock-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, idempotencyKey }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Gagal menyimpan barang masuk.", "error");
        return;
      }
      showToast(
        `Transaksi masuk ${data.record.transactionNo} tersimpan! Stok otomatis diperbarui.`
      );
      setModalOpen(false);
      setIdempotencyKey(makeKey());
      loadRecords();
      loadMasterData();
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickRegisterItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...quickItemForm, initialStock: 0 }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Gagal mendaftarkan barang baru.", "error");
      return;
    }
    showToast(`Barang ${data.item.code} berhasil didaftarkan!`);
    await loadMasterData();
    setForm((prev) => ({ ...prev, itemId: String(data.item.id) }));
    setQuickItemOpen(false);
    setQuickItemForm({ name: "", categoryId: "", brand: "", unit: "pcs", minStock: "5" });
  };

  const handleQuickRegisterSource = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/sources", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...quickSourceForm,
        supplierName: quickSourceForm.supplierName || quickSourceForm.name,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Gagal menambahkan supplier.", "error");
      return;
    }
    showToast(`Supplier ${data.source.name} berhasil ditambahkan!`);
    await loadMasterData();
    setForm((prev) => ({
      ...prev,
      sourceId: String(data.source.id),
      supplierName: data.source.supplierName || data.source.name,
    }));
    setQuickSourceOpen(false);
    setQuickSourceForm({ name: "", sourceType: SOURCE_TYPES[0], supplierName: "", contactNumber: "" });
  };

  return (
    <div className="space-y-5">
      {/* Filters & Action */}
      <div className="card p-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C7561]" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari no transaksi, barang, nota..."
                className="input-field pl-9"
              />
            </div>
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
              title="Dari tanggal"
            />
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="input-field"
              title="Sampai tanggal"
            />
          </div>

          {canCreate && (
            <button onClick={openModal} className="btn-primary shrink-0">
              <Plus className="h-4 w-4" />
              Catat Barang Masuk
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
                <th className="px-4 py-3">Sumber / Supplier</th>
                <th className="px-4 py-3">No. Nota</th>
                <th className="px-4 py-3">Harga Satuan</th>
                <th className="px-4 py-3">Penerima</th>
                <th className="px-4 py-3 text-center">Lampiran</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2E9DF]">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-[#8C7561]">
                    Memuat riwayat barang masuk...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center">
                    <ArrowDownToLine className="mx-auto h-10 w-10 text-[#C6A98B]" />
                    <p className="mt-2 font-semibold text-[#3C2414]">Belum ada transaksi barang masuk</p>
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
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                        +{r.quantity} {r.unit}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium text-[#1B1714]">{r.sourceName || "-"}</p>
                      <p className="text-[#8C7561]">{r.supplierName || "-"}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5C4736]">
                      {r.invoiceNo || "-"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5C4736]">
                      {formatCurrency(r.unitPrice)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-[#5C4736]">
                      {r.receiverName}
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

      {/* Modal Input Barang Masuk */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Catat Transaksi Barang Masuk"
        subtitle="Pilih barang dan supplier yang sudah terdaftar. Stok otomatis bertambah."
        maxWidth="2xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-field">Tanggal Barang Masuk *</label>
              <input
                type="date"
                required
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="input-field"
              />
            </div>

            <div>
              <label className="label-field">Petugas Penerima *</label>
              <input
                type="text"
                required
                value={form.receiverName}
                onChange={(e) => setForm({ ...form, receiverName: e.target.value })}
                className="input-field"
              />
            </div>

            <div className="sm:col-span-2">
              <div className="mb-1 flex items-center justify-between">
                <label className="label-field mb-0">Pilih Barang *</label>
                <button
                  type="button"
                  onClick={() => {
                    setQuickItemForm({
                      name: "",
                      categoryId: categories[0] ? String(categories[0].id) : "",
                      brand: "",
                      unit: "pcs",
                      minStock: "5",
                    });
                    setQuickItemOpen(true);
                  }}
                  className="text-xs font-semibold text-[#8B572E] hover:underline"
                >
                  + Daftarkan Barang Baru
                </button>
              </div>
              <select
                required
                value={form.itemId}
                onChange={(e) => setForm({ ...form, itemId: e.target.value })}
                className="input-field"
              >
                <option value="">-- Pilih Barang dari Gudang --</option>
                {items.map((i) => (
                  <option key={i.id} value={i.id}>
                    [{i.code}] {i.name} — {i.category.name} (Stok: {i.quantity} {i.unit})
                  </option>
                ))}
              </select>
            </div>

            {selectedItem && (
              <div className="animate-fade-in sm:col-span-2 flex flex-wrap gap-4 rounded-xl border border-[#E4D0BC] bg-[#FAF6F2] px-4 py-2.5 text-xs">
                <span>
                  Kode: <strong>{selectedItem.code}</strong>
                </span>
                <span>
                  Kategori: <strong>{selectedItem.category.name}</strong>
                </span>
                <span>
                  Satuan: <strong>{selectedItem.unit}</strong>
                </span>
                <span>
                  Stok Saat Ini:{" "}
                  <strong>
                    {selectedItem.quantity} {selectedItem.unit}
                  </strong>
                </span>
              </div>
            )}

            <div>
              <label className="label-field">Jumlah Barang Masuk *</label>
              <input
                type="number"
                min={1}
                required
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                className="input-field"
              />
            </div>

            <div>
              <label className="label-field">Harga Satuan (Rp - Opsional)</label>
              <input
                type="number"
                min={0}
                value={form.unitPrice}
                onChange={(e) => setForm({ ...form, unitPrice: e.target.value })}
                placeholder="Opsional"
                className="input-field"
              />
            </div>

            {/* Sumber Barang / Supplier — Langsung pilih dari database */}
            <div className="sm:col-span-2">
              <div className="mb-1 flex items-center justify-between">
                <label className="label-field mb-0">Pilih Sumber Barang / Supplier *</label>
                <button
                  type="button"
                  onClick={() => {
                    setQuickSourceForm({
                      name: "",
                      sourceType: SOURCE_TYPES[0],
                      supplierName: "",
                      contactNumber: "",
                    });
                    setQuickSourceOpen(true);
                  }}
                  className="text-xs font-semibold text-[#8B572E] hover:underline"
                >
                  + Tambah Supplier Baru
                </button>
              </div>
              <select
                required
                value={form.sourceId}
                onChange={(e) => handleSourceChange(e.target.value)}
                className="input-field"
              >
                <option value="">-- Pilih Supplier / Sumber Barang Terdaftar --</option>
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>
                    [{s.code}] {s.name}
                    {s.supplierName && s.supplierName !== s.name ? ` — ${s.supplierName}` : ""} (
                    {s.sourceType})
                  </option>
                ))}
              </select>
              {sources.length === 0 && (
                <p className="mt-1 text-[11px] text-amber-800">
                  Belum ada data supplier. Klik &ldquo;+ Tambah Supplier Baru&rdquo; di kanan atas.
                </p>
              )}
            </div>

            {selectedSource && (
              <div className="animate-fade-in sm:col-span-2 flex flex-wrap items-center gap-3 rounded-xl border border-[#E4D0BC] bg-[#FAF6F2] px-4 py-2.5 text-xs text-[#3C2414]">
                <Truck className="h-4 w-4 shrink-0 text-[#8B572E]" />
                <span>
                  Supplier: <strong>{selectedSource.supplierName || selectedSource.name}</strong>
                </span>
                <span>•</span>
                <span>
                  Jenis: <strong>{selectedSource.sourceType}</strong>
                </span>
                {selectedSource.contactNumber && (
                  <>
                    <span>•</span>
                    <span>Kontak: {selectedSource.contactNumber}</span>
                  </>
                )}
              </div>
            )}

            <div>
              <label className="label-field">Nomor Nota / Surat Jalan</label>
              <input
                type="text"
                value={form.invoiceNo}
                onChange={(e) => setForm({ ...form, invoiceNo: e.target.value })}
                placeholder="Contoh: SJ-2026/12/001"
                className="input-field"
              />
            </div>

            <div>
              <label className="label-field">Upload Foto Nota / Dokumen</label>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#C6A98B] bg-[#FAF6F2] px-3 py-2 text-xs font-semibold text-[#6F4324] transition hover:bg-[#F2E9DF]">
                <Upload className="h-4 w-4" />
                {uploading
                  ? "Mengunggah..."
                  : form.attachmentPath
                  ? "Lampiran Terunggah (Ganti)"
                  : "Pilih JPG / PNG / PDF"}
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
                placeholder="Catatan kondisi barang, nomor PO, dll."
                className="input-field"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-[#EFE6DC] pt-4">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Batal
            </button>
            <button type="submit" disabled={submitting || uploading} className="btn-primary">
              {submitting ? "Menyimpan..." : "Simpan Barang Masuk"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Cepat Daftar Barang Baru */}
      <Modal
        open={quickItemOpen}
        onClose={() => setQuickItemOpen(false)}
        title="Pendaftaran Barang Baru Cepat"
        subtitle="Barang yang didaftarkan langsung dapat dipilih pada transaksi masuk."
        maxWidth="md"
      >
        <form onSubmit={handleQuickRegisterItem} className="space-y-3">
          <div>
            <label className="label-field">Nama Barang *</label>
            <input
              type="text"
              required
              value={quickItemForm.name}
              onChange={(e) => setQuickItemForm({ ...quickItemForm, name: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="label-field">Kategori *</label>
            <select
              required
              value={quickItemForm.categoryId}
              onChange={(e) => setQuickItemForm({ ...quickItemForm, categoryId: e.target.value })}
              className="input-field"
            >
              <option value="">-- Pilih Kategori --</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label-field">Satuan *</label>
              <input
                type="text"
                required
                value={quickItemForm.unit}
                onChange={(e) => setQuickItemForm({ ...quickItemForm, unit: e.target.value })}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-field">Stok Minimum</label>
              <input
                type="number"
                min={0}
                value={quickItemForm.minStock}
                onChange={(e) => setQuickItemForm({ ...quickItemForm, minStock: e.target.value })}
                className="input-field"
              />
            </div>
          </div>
          <div>
            <label className="label-field">Merek (Opsional)</label>
            <input
              type="text"
              value={quickItemForm.brand}
              onChange={(e) => setQuickItemForm({ ...quickItemForm, brand: e.target.value })}
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button type="button" onClick={() => setQuickItemOpen(false)} className="btn-secondary">
              Batal
            </button>
            <button type="submit" className="btn-primary">
              Daftarkan Barang
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Cepat Tambah Supplier / Sumber Barang */}
      <Modal
        open={quickSourceOpen}
        onClose={() => setQuickSourceOpen(false)}
        title="Tambah Supplier / Sumber Barang Baru"
        subtitle="Otomatis tersimpan ke Data Sumber Barang dan langsung terpilih."
        maxWidth="md"
      >
        <form onSubmit={handleQuickRegisterSource} className="space-y-3">
          <div>
            <label className="label-field">Nama Supplier / Toko *</label>
            <input
              type="text"
              required
              value={quickSourceForm.name}
              onChange={(e) => setQuickSourceForm({ ...quickSourceForm, name: e.target.value })}
              placeholder="Contoh: PT Sumber Part Nusantara"
              className="input-field"
            />
          </div>
          <div>
            <label className="label-field">Jenis Sumber *</label>
            <select
              required
              value={quickSourceForm.sourceType}
              onChange={(e) =>
                setQuickSourceForm({ ...quickSourceForm, sourceType: e.target.value })
              }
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
            <label className="label-field">Nomor Kontak (Opsional)</label>
            <input
              type="text"
              value={quickSourceForm.contactNumber}
              onChange={(e) =>
                setQuickSourceForm({ ...quickSourceForm, contactNumber: e.target.value })
              }
              placeholder="Telepon / WhatsApp"
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={() => setQuickSourceOpen(false)}
              className="btn-secondary"
            >
              Batal
            </button>
            <button type="submit" className="btn-primary">
              Simpan &amp; Pilih Supplier
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
