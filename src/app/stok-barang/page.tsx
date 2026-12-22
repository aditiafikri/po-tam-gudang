"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Eye,
  Tags,
  ArrowUpDown,
  Package,
  Calendar,
  ChevronDown,
  ChevronUp,
  Info,
} from "lucide-react";
import { AppShell, useAuth } from "@/components/AppShell";
import { Modal } from "@/components/Modal";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Pagination } from "@/components/Pagination";
import { useToast } from "@/components/ToastProvider";
import { hasPermission } from "@/lib/rbac";
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/format";

interface Category {
  id: number;
  name: string;
  codePrefix: string;
  description?: string | null;
  _count?: { items: number };
}

interface SourceOption {
  id: number;
  name: string;
}

interface ItemRow {
  id: number;
  code: string;
  name: string;
  categoryId: number;
  category: { id: number; name: string };
  brand?: string | null;
  specification?: string | null;
  unit: string;
  quantity: number;
  openingStock: number;
  monthIn: number;
  monthOut: number;
  closingStock: number;
  minStock: number;
  stockStatus: "tersedia" | "menipis" | "habis";
  lastSourceName?: string | null;
  unitPrice?: number | null;
  lastUpdatedAt: string;
}

interface ItemDetail extends ItemRow {
  stockIns: Array<{
    id: number;
    transactionNo: string;
    date: string;
    quantity: number;
    unit: string;
    supplierName?: string | null;
    receiverName: string;
  }>;
  stockOuts: Array<{
    id: number;
    transactionNo: string;
    date: string;
    quantity: number;
    unit: string;
    takerName: string;
    busUnitNo?: string | null;
    purpose: string;
  }>;
}

const UNIT_OPTIONS = ["pcs", "unit", "set", "liter", "box", "meter", "kg", "kaleng", "pasang", "roll"];

function getCurrentMonthValue(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function formatMonthLabel(monthVal: string): string {
  if (!/^\d{4}-\d{2}$/.test(monthVal)) return monthVal;
  const [y, m] = monthVal.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(
    new Date(y, m - 1, 1)
  );
}

export default function StokBarangPage() {
  return (
    <AppShell
      title="Stok Barang Gudang"
      subtitle="Rekap persediaan barang dari awal bulan sampai akhir bulan — otomatis terhubung dengan Barang Masuk & Keluar"
    >
      <StokBarangContent />
    </AppShell>
  );
}

function StokBarangContent() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const canManage = hasPermission(user?.role, "items:manage");
  const canManageCat = hasPermission(user?.role, "categories:manage");

  const [items, setItems] = useState<ItemRow[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [sources, setSources] = useState<SourceOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [status, setStatus] = useState("all");
  const [month, setMonth] = useState(getCurrentMonthValue());
  const [sortBy, setSortBy] = useState<"name" | "stock">("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 15, total: 0, totalPages: 1 });

  // Item Modal
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ItemRow | null>(null);
  const [showOptional, setShowOptional] = useState(false);
  const [savingItem, setSavingItem] = useState(false);
  const [form, setForm] = useState({
    name: "",
    categoryId: "",
    brand: "",
    specification: "",
    unit: "pcs",
    initialStock: "0",
    minStock: "5",
    lastSourceName: "",
    unitPrice: "",
    directStockAdjustment: "",
  });

  // Detail Modal
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<ItemDetail | null>(null);

  // Delete Confirm
  const [deleteTarget, setDeleteTarget] = useState<ItemRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Category Modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catForm, setCatForm] = useState({ id: 0, name: "", codePrefix: "", description: "" });
  const [savingCat, setSavingCat] = useState(false);

  const loadMasterData = useCallback(async () => {
    const [catRes, srcRes] = await Promise.all([
      fetch("/api/categories", { cache: "no-store" }),
      fetch("/api/sources?status=active", { cache: "no-store" }),
    ]);
    if (catRes.ok) setCategories((await catRes.json()).categories || []);
    if (srcRes.ok) setSources((await srcRes.json()).sources || []);
  }, []);

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        search,
        categoryId,
        status,
        month,
        sortBy,
        sortDir,
        page: String(page),
        pageSize: "15",
      });
      const res = await fetch(`/api/items?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setItems(d.items || []);
        setPagination(d.pagination);
      }
    } finally {
      setLoading(false);
    }
  }, [search, categoryId, status, month, sortBy, sortDir, page]);

  useEffect(() => {
    loadMasterData();
  }, [loadMasterData]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadItems();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadItems]);

  const openAddModal = () => {
    setEditingItem(null);
    setShowOptional(false);
    setForm({
      name: "",
      categoryId: categories[0] ? String(categories[0].id) : "",
      brand: "",
      specification: "",
      unit: "pcs",
      initialStock: "0",
      minStock: "5",
      lastSourceName: "",
      unitPrice: "",
      directStockAdjustment: "",
    });
    setItemModalOpen(true);
  };

  const openEditModal = (item: ItemRow) => {
    setEditingItem(item);
    setShowOptional(Boolean(item.brand || item.specification || item.lastSourceName || item.unitPrice));
    setForm({
      name: item.name,
      categoryId: String(item.categoryId),
      brand: item.brand || "",
      specification: item.specification || "",
      unit: item.unit,
      initialStock: String(item.quantity),
      minStock: String(item.minStock),
      lastSourceName: item.lastSourceName || "",
      unitPrice: item.unitPrice !== null && item.unitPrice !== undefined ? String(item.unitPrice) : "",
      directStockAdjustment: "",
    });
    setItemModalOpen(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingItem(true);
    try {
      const url = editingItem ? `/api/items/${editingItem.id}` : "/api/items";
      const method = editingItem ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Gagal menyimpan barang.", "error");
        return;
      }
      showToast(editingItem ? "Data barang berhasil diperbarui." : "Barang baru berhasil ditambahkan.");
      setItemModalOpen(false);
      loadItems();
      loadMasterData();
    } finally {
      setSavingItem(false);
    }
  };

  const handleDeleteItem = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/items/${deleteTarget.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Gagal menghapus barang.", "error");
        return;
      }
      showToast("Barang berhasil dihapus.");
      setDeleteTarget(null);
      loadItems();
    } finally {
      setDeleting(false);
    }
  };

  const openDetailModal = async (item: ItemRow) => {
    setDetailItem(null);
    setDetailModalOpen(true);
    const res = await fetch(`/api/items/${item.id}`, { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setDetailItem(d.item);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCat(true);
    try {
      const isEdit = catForm.id > 0;
      const res = await fetch(isEdit ? `/api/categories/${catForm.id}` : "/api/categories", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(catForm),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Gagal menyimpan kategori.", "error");
        return;
      }
      showToast(isEdit ? "Kategori berhasil diperbarui." : "Kategori baru berhasil ditambahkan.");
      setCatForm({ id: 0, name: "", codePrefix: "", description: "" });
      loadMasterData();
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = async (cat: Category) => {
    const res = await fetch(`/api/categories/${cat.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Gagal menghapus kategori.", "error");
      return;
    }
    showToast(`Kategori ${cat.name} berhasil dihapus.`);
    loadMasterData();
  };

  const toggleSort = (field: "name" | "stock") => {
    if (sortBy === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortDir("asc");
    }
  };

  // Ringkasan bulanan dari baris yang tampil
  const monthSummary = items.reduce(
    (acc, item) => ({
      opening: acc.opening + item.openingStock,
      masuk: acc.masuk + item.monthIn,
      keluar: acc.keluar + item.monthOut,
      closing: acc.closing + item.closingStock,
    }),
    { opening: 0, masuk: 0, keluar: 0, closing: 0 }
  );

  return (
    <div className="space-y-5">
      {/* Ringkasan Rekap Bulanan (Awal Bulan -> Akhir Bulan) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card p-4">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#8C7561]">
            Stok Awal ({formatMonthLabel(month)})
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#1B1714]">
            {formatNumber(monthSummary.opening)}
          </p>
          <p className="text-[11px] text-[#8C7561]">Saldo awal periode</p>
        </div>
        <div className="card border-emerald-200/80 bg-emerald-50/30 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
            Total Masuk Bulan Ini
          </p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-700">
            +{formatNumber(monthSummary.masuk)}
          </p>
          <p className="text-[11px] text-emerald-800/80">Otomatis dari Barang Masuk</p>
        </div>
        <div className="card border-amber-200/80 bg-amber-50/30 p-4">
          <p className="text-[11px] font-bold uppercase tracking-wide text-amber-900">
            Total Keluar Bulan Ini
          </p>
          <p className="mt-1 text-2xl font-extrabold text-amber-800">
            -{formatNumber(monthSummary.keluar)}
          </p>
          <p className="text-[11px] text-amber-900/80">Otomatis dari Barang Keluar</p>
        </div>
        <div className="card border-[#D4A373] bg-[#FAF3EB] p-4">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#6F4324]">
            Stok Akhir / Tersedia
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#3C2414]">
            {formatNumber(monthSummary.closing)}
          </p>
          <p className="text-[11px] text-[#6E5A49]">Awal + Masuk − Keluar</p>
        </div>
      </div>

      {/* Action & Filter Bar */}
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
                placeholder="Cari nama barang, kode, atau merek..."
                className="input-field pl-9"
              />
            </div>

            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C7561]" />
              <input
                type="month"
                value={month}
                onChange={(e) => {
                  setMonth(e.target.value);
                  setPage(1);
                }}
                title="Pilih periode bulan rekap stok"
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
              <option value="all">Semua Kategori ({categories.length})</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c._count?.items ?? 0})
                </option>
              ))}
            </select>

            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="input-field"
            >
              <option value="all">Semua Status Stok</option>
              <option value="tersedia">Stok Tersedia</option>
              <option value="menipis">Stok Menipis</option>
              <option value="habis">Stok Habis</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManageCat && (
              <button onClick={() => setCatModalOpen(true)} className="btn-secondary">
                <Tags className="h-4 w-4 text-[#8B572E]" />
                Kelola Kategori
              </button>
            )}
            {canManage && (
              <button onClick={openAddModal} className="btn-primary">
                <Plus className="h-4 w-4" />
                Tambah Barang Baru
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#EAE0D5] bg-[#FAF6F2] text-xs font-bold uppercase tracking-wider text-[#5C4736]">
              <tr>
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">
                  <button
                    onClick={() => toggleSort("name")}
                    className="inline-flex items-center gap-1 hover:text-[#1B1714]"
                  >
                    Nama Barang
                    <ArrowUpDown className="h-3.5 w-3.5" />
                  </button>
                </th>
                <th className="px-4 py-3">Kategori</th>
                <th className="px-4 py-3 text-right">Stok Awal</th>
                <th className="px-4 py-3 text-right text-emerald-800">+ Masuk</th>
                <th className="px-4 py-3 text-right text-amber-900">− Keluar</th>
                <th className="px-4 py-3 text-right">
                  <button
                    onClick={() => toggleSort("stock")}
                    className="inline-flex items-center gap-1 hover:text-[#1B1714]"
                  >
                    Stok Akhir
                    <ArrowUpDown className="h-3.5 w-3.5" />
                  </button>
                </th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2E9DF]">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-sm text-[#8C7561]">
                    Memuat data persediaan barang...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-12 text-center">
                    <Package className="mx-auto h-10 w-10 text-[#C6A98B]" />
                    <p className="mt-2 font-semibold text-[#3C2414]">Belum ada data barang</p>
                    <p className="text-xs text-[#8C7561]">
                      Klik &ldquo;Tambah Barang Baru&rdquo; untuk mendaftarkan stok awal barang gudang.
                    </p>
                  </td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.id} className="transition hover:bg-[#FAF6F2]/70">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold text-[#6F4324]">
                      {item.code}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#1B1714]">{item.name}</p>
                      {(item.brand || item.specification) && (
                        <p className="line-clamp-1 text-xs text-[#8C7561]">
                          {[item.brand, item.specification].filter(Boolean).join(" • ")}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="rounded-md bg-[#F2E9DF] px-2 py-0.5 text-xs font-semibold text-[#54331C]">
                        {item.category.name}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold text-[#5C4736]">
                      {formatNumber(item.openingStock)} {item.unit}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-xs font-bold text-emerald-700">
                      {item.monthIn > 0 ? `+${formatNumber(item.monthIn)}` : "0"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-xs font-bold text-amber-800">
                      {item.monthOut > 0 ? `-${formatNumber(item.monthOut)}` : "0"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <span className="font-extrabold text-[#1B1714]">
                        {formatNumber(item.closingStock)} {item.unit}
                      </span>
                      <span className="block text-[11px] text-[#8C7561]">
                        Min: {item.minStock} {item.unit}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {item.stockStatus === "habis" ? (
                        <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-800">
                          Stok Habis
                        </span>
                      ) : item.stockStatus === "menipis" ? (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                          Menipis
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                          Tersedia
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => openDetailModal(item)}
                          title="Lihat Detail & Riwayat"
                          className="rounded-lg p-1.5 text-[#5C4736] hover:bg-[#EFE6DC] hover:text-[#1B1714]"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {canManage && (
                          <>
                            <button
                              onClick={() => openEditModal(item)}
                              title="Edit Barang"
                              className="rounded-lg p-1.5 text-[#8B572E] hover:bg-[#EFE6DC]"
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => setDeleteTarget(item)}
                              title="Hapus Barang"
                              className="rounded-lg p-1.5 text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" />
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
        <Pagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          total={pagination.total}
          pageSize={pagination.pageSize}
          onPageChange={setPage}
        />
      </div>

      {/* Modal Tambah / Edit Barang — Sederhana & Mudah Dipahami Petugas Gudang */}
      <Modal
        open={itemModalOpen}
        onClose={() => setItemModalOpen(false)}
        title={editingItem ? `Edit Barang (${editingItem.code})` : "Tambah Barang Baru ke Gudang"}
        subtitle="Cukup isi data utama di bawah ini. Kode barang akan dibuat otomatis oleh sistem."
        maxWidth="xl"
      >
        <form onSubmit={handleSaveItem} className="space-y-5">
          {!editingItem && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#E4D0BC] bg-[#FAF6F2] p-3 text-xs text-[#54331C]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#8B572E]" />
              <span>
                <strong>Panduan Cepat:</strong> Daftarkan nama barang &amp; jumlah stok awal di sini.
                Untuk penambahan atau pengambilan stok harian, gunakan menu{" "}
                <strong>Barang Masuk</strong> dan <strong>Barang Keluar</strong> agar riwayat
                bulanan tercatat otomatis.
              </span>
            </div>
          )}

          {/* Bagian 1: Data Utama (Wajib) */}
          <div className="space-y-4">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#6F4324]">
              1. Data Utama Barang (Wajib Diisi)
            </p>

            <div>
              <label className="label-field">Nama Barang *</label>
              <input
                type="text"
                required
                autoFocus
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Contoh: Filter Solar Volvo B11R / Ban Luar 11R22.5"
                className="input-field"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="label-field">Kategori Barang *</label>
                <select
                  required
                  value={form.categoryId}
                  onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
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

              <div>
                <label className="label-field">Satuan *</label>
                <select
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  className="input-field"
                >
                  {UNIT_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {!editingItem ? (
                <div>
                  <label className="label-field">Jumlah Stok Awal Bulan *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={form.initialStock}
                    onChange={(e) => setForm({ ...form, initialStock: e.target.value })}
                    className="input-field"
                  />
                  <p className="mt-1 text-[11px] text-[#8C7561]">
                    Isi jumlah barang yang ada di gudang saat ini (isi 0 jika belum ada stok).
                  </p>
                </div>
              ) : user?.role === "SUPER_ADMIN" ? (
                <div>
                  <label className="label-field">Koreksi Stok Saat Ini (Super Admin)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.directStockAdjustment}
                    onChange={(e) => setForm({ ...form, directStockAdjustment: e.target.value })}
                    placeholder={`Stok saat ini: ${editingItem.quantity} ${editingItem.unit}`}
                    className="input-field"
                  />
                  <p className="mt-1 text-[11px] text-[#8C7561]">
                    Kosongkan jika tidak ingin mengubah jumlah stok.
                  </p>
                </div>
              ) : null}

              <div>
                <label className="label-field">Batas Peringatan Stok Menipis *</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={form.minStock}
                  onChange={(e) => setForm({ ...form, minStock: e.target.value })}
                  className="input-field"
                />
                <p className="mt-1 text-[11px] text-[#8C7561]">
                  Sistem memberi peringatan otomatis jika stok ≤ angka ini.
                </p>
              </div>
            </div>
          </div>

          {/* Bagian 2: Info Tambahan (Opsional - Bisa Dibuka/Tutup) */}
          <div className="rounded-xl border border-[#EFE6DC] bg-[#FAF6F2]/60">
            <button
              type="button"
              onClick={() => setShowOptional((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-bold text-[#5C4736] hover:text-[#1B1714]"
            >
              <span>2. Informasi Tambahan (Opsional — boleh dikosongkan)</span>
              {showOptional ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {showOptional && (
              <div className="grid grid-cols-1 gap-4 border-t border-[#EFE6DC] p-4 sm:grid-cols-2">
                <div>
                  <label className="label-field">Merek / Tipe Barang</label>
                  <input
                    type="text"
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    placeholder="Contoh: Donaldson / Original"
                    className="input-field"
                  />
                </div>

                <div>
                  <label className="label-field">Harga Satuan (Rp)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.unitPrice}
                    onChange={(e) => setForm({ ...form, unitPrice: e.target.value })}
                    placeholder="Contoh: 250000"
                    className="input-field"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="label-field">Sumber / Pemasok Awal</label>
                  <input
                    type="text"
                    list="source-suggestions"
                    value={form.lastSourceName}
                    onChange={(e) => setForm({ ...form, lastSourceName: e.target.value })}
                    placeholder="Pilih atau ketik nama pemasok / toko sparepart"
                    className="input-field"
                  />
                  <datalist id="source-suggestions">
                    {sources.map((s) => (
                      <option key={s.id} value={s.name} />
                    ))}
                  </datalist>
                </div>

                <div className="sm:col-span-2">
                  <label className="label-field">Spesifikasi / Catatan Barang</label>
                  <textarea
                    rows={2}
                    value={form.specification}
                    onChange={(e) => setForm({ ...form, specification: e.target.value })}
                    placeholder="Nomor part, ukuran, atau kecocokan tipe armada..."
                    className="input-field"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-[#EFE6DC] pt-4">
            <button type="button" onClick={() => setItemModalOpen(false)} className="btn-secondary">
              Batal
            </button>
            <button type="submit" disabled={savingItem} className="btn-primary">
              {savingItem ? "Menyimpan..." : editingItem ? "Simpan Perubahan" : "Simpan Barang"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Detail Barang & Riwayat Transaksi */}
      <Modal
        open={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        title={detailItem ? `${detailItem.code} — ${detailItem.name}` : "Detail Barang"}
        subtitle={detailItem ? `Kategori: ${detailItem.category.name}` : undefined}
        maxWidth="4xl"
      >
        {!detailItem ? (
          <p className="py-8 text-center text-sm text-[#8C7561]">Memuat detail barang...</p>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#EFE6DC] bg-[#FAF6F2] p-4 text-xs sm:grid-cols-4">
              <div>
                <p className="text-[#8C7561]">Stok Tersedia</p>
                <p className="mt-0.5 text-lg font-extrabold text-[#1B1714]">
                  {detailItem.quantity} {detailItem.unit}
                </p>
              </div>
              <div>
                <p className="text-[#8C7561]">Batas Stok Menipis</p>
                <p className="mt-0.5 font-bold text-[#3C2414]">
                  {detailItem.minStock} {detailItem.unit}
                </p>
              </div>
              <div>
                <p className="text-[#8C7561]">Merek / Tipe</p>
                <p className="mt-0.5 font-semibold text-[#1B1714]">{detailItem.brand || "-"}</p>
              </div>
              <div>
                <p className="text-[#8C7561]">Harga Satuan</p>
                <p className="mt-0.5 font-bold text-[#3C2414]">
                  {formatCurrency(detailItem.unitPrice)}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-[#8C7561]">Sumber Terakhir</p>
                <p className="mt-0.5 font-semibold text-[#1B1714]">
                  {detailItem.lastSourceName || "-"}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-[#8C7561]">Spesifikasi / Catatan</p>
                <p className="mt-0.5 font-medium text-[#1B1714]">
                  {detailItem.specification || "-"}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-[#EAE0D5]">
                <div className="border-b border-[#EFE6DC] bg-emerald-50/60 px-4 py-2.5 text-xs font-bold text-emerald-900">
                  Riwayat Barang Masuk ({detailItem.stockIns.length})
                </div>
                <div className="max-h-64 divide-y divide-[#F2E9DF] overflow-y-auto text-xs">
                  {detailItem.stockIns.length === 0 ? (
                    <p className="p-4 text-center text-[#8C7561]">Belum ada barang masuk.</p>
                  ) : (
                    detailItem.stockIns.map((si) => (
                      <div key={si.id} className="flex items-center justify-between px-4 py-2.5">
                        <div>
                          <p className="font-bold text-[#1B1714]">{si.transactionNo}</p>
                          <p className="text-[#6E5A49]">
                            {formatDateTime(si.date)} • {si.supplierName || si.receiverName}
                          </p>
                        </div>
                        <span className="font-bold text-emerald-700">
                          +{si.quantity} {si.unit}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-[#EAE0D5]">
                <div className="border-b border-[#EFE6DC] bg-amber-50/70 px-4 py-2.5 text-xs font-bold text-amber-950">
                  Riwayat Barang Keluar ({detailItem.stockOuts.length})
                </div>
                <div className="max-h-64 divide-y divide-[#F2E9DF] overflow-y-auto text-xs">
                  {detailItem.stockOuts.length === 0 ? (
                    <p className="p-4 text-center text-[#8C7561]">Belum ada barang keluar.</p>
                  ) : (
                    detailItem.stockOuts.map((so) => (
                      <div key={so.id} className="flex items-center justify-between px-4 py-2.5">
                        <div>
                          <p className="font-bold text-[#1B1714]">{so.transactionNo}</p>
                          <p className="text-[#6E5A49]">
                            {formatDateTime(so.date)} • {so.takerName}
                            {so.busUnitNo ? ` (Unit ${so.busUnitNo})` : ""}
                          </p>
                          <p className="text-[11px] text-[#8C7561]">{so.purpose}</p>
                        </div>
                        <span className="font-bold text-amber-800">
                          -{so.quantity} {so.unit}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Kelola Kategori */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title="Kelola Kategori Barang"
        subtitle="8 kategori bawaan PO TAM sudah tersedia. Anda dapat menambah atau mengedit kategori."
        maxWidth="2xl"
      >
        <div className="space-y-5">
          <form onSubmit={handleSaveCategory} className="rounded-xl border border-[#EFE6DC] bg-[#FAF6F2] p-4">
            <p className="mb-3 text-xs font-bold uppercase text-[#54331C]">
              {catForm.id ? "Edit Kategori" : "Tambah Kategori Baru"}
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                required
                placeholder="Nama kategori (mis. Elektrikal)"
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                className="input-field"
              />
              <input
                type="text"
                placeholder="Prefix kode (mis. ELK)"
                maxLength={5}
                value={catForm.codePrefix}
                onChange={(e) => setCatForm({ ...catForm, codePrefix: e.target.value.toUpperCase() })}
                className="input-field"
              />
              <input
                type="text"
                placeholder="Keterangan singkat"
                value={catForm.description}
                onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
                className="input-field"
              />
            </div>
            <div className="mt-3 flex justify-end gap-2">
              {catForm.id > 0 && (
                <button
                  type="button"
                  onClick={() => setCatForm({ id: 0, name: "", codePrefix: "", description: "" })}
                  className="btn-secondary py-1.5 text-xs"
                >
                  Batal Edit
                </button>
              )}
              <button type="submit" disabled={savingCat} className="btn-primary py-1.5 text-xs">
                {savingCat ? "Menyimpan..." : catForm.id ? "Perbarui Kategori" : "Tambah Kategori"}
              </button>
            </div>
          </form>

          <div className="divide-y divide-[#F2E9DF] rounded-xl border border-[#EAE0D5]">
            {categories.map((cat) => (
              <div key={cat.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <div>
                  <span className="font-bold text-[#1B1714]">{cat.name}</span>
                  <span className="ml-2 rounded bg-[#F2E9DF] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#6F4324]">
                    {cat.codePrefix}
                  </span>
                  <span className="ml-2 text-xs text-[#8C7561]">
                    ({cat._count?.items ?? 0} barang)
                  </span>
                  {cat.description && (
                    <p className="text-xs text-[#6E5A49]">{cat.description}</p>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() =>
                      setCatForm({
                        id: cat.id,
                        name: cat.name,
                        codePrefix: cat.codePrefix,
                        description: cat.description || "",
                      })
                    }
                    className="rounded p-1.5 text-[#8B572E] hover:bg-[#EFE6DC]"
                  >
                    <Edit2 className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteCategory(cat)}
                    className="rounded p-1.5 text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Barang?"
        message={`Anda yakin ingin menghapus "${deleteTarget?.name}" (${deleteTarget?.code})? Riwayat transaksi historis tetap terjaga.`}
        confirmLabel="Ya, Hapus Barang"
        loading={deleting}
        onConfirm={handleDeleteItem}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
