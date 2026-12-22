"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  FileSpreadsheet,
  FileText,
  Printer,
  Search,
  Download,
  Calendar,
  CheckSquare,
  RotateCcw,
  Eye,
} from "lucide-react";
import { AppShell, useAuth } from "@/components/AppShell";
import { Modal } from "@/components/Modal";
import { formatCurrency, formatDate } from "@/lib/format";

type ReportType = "stock" | "stock_in" | "stock_out" | "opname";

interface CategoryOption {
  id: number;
  name: string;
}
interface SourceOption {
  id: number;
  name: string;
}
interface ArmadaOption {
  id: number;
  fleetName: string;
  plateNo?: string | null;
}

interface ColumnDef {
  key: string;
  label: string;
  getValue: (r: Record<string, unknown>) => string | number;
}

const COLUMNS_BY_TYPE: Record<ReportType, ColumnDef[]> = {
  stock: [
    { key: "code", label: "Kode", getValue: (r) => String(r.code || "-") },
    { key: "name", label: "Nama Barang", getValue: (r) => String(r.name || "-") },
    { key: "category", label: "Kategori", getValue: (r) => String(r.category || "-") },
    { key: "quantity", label: "Stok", getValue: (r) => Number(r.quantity ?? 0) },
    { key: "minStock", label: "Stok Min", getValue: (r) => Number(r.minStock ?? 0) },
    { key: "unit", label: "Satuan", getValue: (r) => String(r.unit || "-") },
    { key: "status", label: "Status", getValue: (r) => String(r.status || "-") },
    { key: "lastSourceName", label: "Sumber Terakhir", getValue: (r) => String(r.lastSourceName || "-") },
    { key: "unitPrice", label: "Harga Satuan", getValue: (r) => formatCurrency(Number(r.unitPrice || 0)) },
  ],
  stock_in: [
    { key: "transactionNo", label: "No. Transaksi", getValue: (r) => String(r.transactionNo || "-") },
    { key: "date", label: "Tanggal", getValue: (r) => formatDate(String(r.date)) },
    { key: "itemCode", label: "Kode Barang", getValue: (r) => String(r.itemCode || "-") },
    { key: "itemName", label: "Nama Barang", getValue: (r) => String(r.itemName || "-") },
    { key: "category", label: "Kategori", getValue: (r) => String(r.category || "-") },
    { key: "quantity", label: "Jumlah", getValue: (r) => `${r.quantity} ${r.unit}` },
    { key: "sourceName", label: "Sumber", getValue: (r) => String(r.sourceName || "-") },
    { key: "supplierName", label: "Supplier", getValue: (r) => String(r.supplierName || "-") },
    { key: "invoiceNo", label: "No. Nota", getValue: (r) => String(r.invoiceNo || "-") },
    { key: "unitPrice", label: "Harga Satuan", getValue: (r) => formatCurrency(Number(r.unitPrice || 0)) },
    { key: "receiverName", label: "Penerima", getValue: (r) => String(r.receiverName || "-") },
    { key: "notes", label: "Keterangan", getValue: (r) => String(r.notes || "-") },
  ],
  stock_out: [
    { key: "transactionNo", label: "No. Transaksi", getValue: (r) => String(r.transactionNo || "-") },
    { key: "date", label: "Tanggal", getValue: (r) => formatDate(String(r.date)) },
    { key: "itemCode", label: "Kode Barang", getValue: (r) => String(r.itemCode || "-") },
    { key: "itemName", label: "Nama Barang", getValue: (r) => String(r.itemName || "-") },
    { key: "category", label: "Kategori", getValue: (r) => String(r.category || "-") },
    { key: "quantity", label: "Jumlah", getValue: (r) => `${r.quantity} ${r.unit}` },
    { key: "busUnitNo", label: "Nama Armada", getValue: (r) => String(r.busUnitNo || "-") },
    { key: "takerName", label: "Pengambil / PIC", getValue: (r) => String(r.takerName || "-") },
    { key: "purpose", label: "Keperluan", getValue: (r) => String(r.purpose || "-") },
    { key: "handoverOfficer", label: "Petugas Gudang", getValue: (r) => String(r.handoverOfficer || "-") },
    { key: "notes", label: "Keterangan", getValue: (r) => String(r.notes || "-") },
  ],
  opname: [
    { key: "opnameNo", label: "No. Opname", getValue: (r) => String(r.opnameNo || "-") },
    { key: "periodName", label: "Periode", getValue: (r) => String(r.periodName || "-") },
    { key: "opnameDate", label: "Tanggal", getValue: (r) => formatDate(String(r.opnameDate)) },
    { key: "item", label: "Barang", getValue: (r) => `${r.itemCode} - ${r.itemName}` },
    { key: "category", label: "Kategori", getValue: (r) => String(r.category || "-") },
    { key: "systemStock", label: "Stok Sistem", getValue: (r) => `${r.systemStock} ${r.unit}` },
    { key: "physicalStock", label: "Stok Fisik", getValue: (r) => `${r.physicalStock} ${r.unit}` },
    {
      key: "difference",
      label: "Selisih",
      getValue: (r) => `${Number(r.difference) > 0 ? "+" : ""}${r.difference}`,
    },
    { key: "resultStatus", label: "Status Fisik", getValue: (r) => String(r.resultStatus || "-") },
    { key: "approvalStatus", label: "Persetujuan", getValue: (r) => String(r.approvalStatus || "-") },
    { key: "notes", label: "Keterangan", getValue: (r) => String(r.notes || "-") },
  ],
};

const REPORT_TITLES: Record<ReportType, string> = {
  stock: "Laporan Stok Barang Gudang",
  stock_in: "Laporan Barang Masuk",
  stock_out: "Laporan Barang Keluar",
  opname: "Laporan Opname Stok Fisik",
};

function fmtIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function LaporanPage() {
  return (
    <AppShell
      title="Laporan Gudang & Inventaris"
      subtitle="Pantau data gudang dan export laporan resmi PT Tunas Antarnusa Muda (PO TAM)"
    >
      <LaporanContent />
    </AppShell>
  );
}

function LaporanContent() {
  const { company } = useAuth();
  const [type, setType] = useState<ReportType>("stock");
  const [categoryId, setCategoryId] = useState("all");
  const [stockStatus, setStockStatus] = useState("all");
  const [sourceId, setSourceId] = useState("all");
  const [armadaId, setArmadaId] = useState("all");
  const [search, setSearch] = useState("");

  // Master filter options
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [sources, setSources] = useState<SourceOption[]>([]);
  const [armadas, setArmadas] = useState<ArmadaOption[]>([]);

  // Main table data
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [totals, setTotals] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  // Export & Preview Modal states
  const [exportOpen, setExportOpen] = useState(false);
  const [expMonth, setExpMonth] = useState("");
  const [expStartDate, setExpStartDate] = useState("");
  const [expEndDate, setExpEndDate] = useState("");
  const [expCategoryId, setExpCategoryId] = useState("all");
  const [expCols, setExpCols] = useState<string[]>(COLUMNS_BY_TYPE.stock.map((c) => c.key));
  const [expRows, setExpRows] = useState<Array<Record<string, unknown>>>([]);
  const [expLoading, setExpLoading] = useState(false);
  const [expSelectedRows, setExpSelectedRows] = useState<number[]>([]);

  useEffect(() => {
    Promise.all([
      fetch("/api/categories").then((r) => r.json()),
      fetch("/api/sources").then((r) => r.json()),
      fetch("/api/armada").then((r) => r.json()),
    ]).then(([c, s, a]) => {
      setCategories(c.categories || []);
      setSources(s.sources || []);
      setArmadas(a.armadas || []);
    });
  }, []);

  // Load main clean table
  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        type,
        categoryId,
        stockStatus,
        sourceId,
        armadaId,
        search,
      });
      const res = await fetch(`/api/reports?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setRows(d.rows || []);
        setTotals(d.totals || {});
      }
    } finally {
      setLoading(false);
    }
  }, [type, categoryId, stockStatus, sourceId, armadaId, search]);

  useEffect(() => {
    const t = setTimeout(loadReport, 150);
    return () => clearTimeout(t);
  }, [loadReport]);

  // Open Export Modal synced with current tab & filters
  const openExportModal = () => {
    setExpCols(COLUMNS_BY_TYPE[type].map((c) => c.key));
    setExpCategoryId(categoryId);
    setExpMonth("");
    setExpStartDate("");
    setExpEndDate("");
    setExpSelectedRows([]);
    setExportOpen(true);
  };

  // Fetch preview data inside Export Modal whenever its filters change
  const loadExportPreview = useCallback(async () => {
    if (!exportOpen) return;
    setExpLoading(true);
    try {
      const params = new URLSearchParams({
        type,
        startDate: expStartDate,
        endDate: expEndDate,
        categoryId: expCategoryId,
        stockStatus,
        sourceId,
        armadaId,
        search,
      });
      const res = await fetch(`/api/reports?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setExpRows(d.rows || []);
        setExpSelectedRows([]);
      }
    } finally {
      setExpLoading(false);
    }
  }, [exportOpen, type, expStartDate, expEndDate, expCategoryId, stockStatus, sourceId, armadaId, search]);

  useEffect(() => {
    loadExportPreview();
  }, [loadExportPreview]);

  const handleExpMonthChange = (monthVal: string) => {
    setExpMonth(monthVal);
    if (!monthVal) {
      setExpStartDate("");
      setExpEndDate("");
      return;
    }
    const [y, m] = monthVal.split("-").map(Number);
    setExpStartDate(fmtIso(new Date(y, m - 1, 1)));
    setExpEndDate(fmtIso(new Date(y, m, 0)));
  };

  const applyQuickRange = (range: "today" | "week" | "month" | "prev_month" | "all") => {
    const now = new Date();
    if (range === "all") {
      setExpMonth("");
      setExpStartDate("");
      setExpEndDate("");
    } else if (range === "today") {
      const s = fmtIso(now);
      setExpMonth("");
      setExpStartDate(s);
      setExpEndDate(s);
    } else if (range === "week") {
      const prev = new Date(now);
      prev.setDate(now.getDate() - 6);
      setExpMonth("");
      setExpStartDate(fmtIso(prev));
      setExpEndDate(fmtIso(now));
    } else if (range === "month") {
      handleExpMonthChange(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
    } else {
      const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      handleExpMonthChange(`${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, "0")}`);
    }
  };

  const allCols = COLUMNS_BY_TYPE[type];
  const activeExpCols = useMemo(
    () => allCols.filter((c) => expCols.includes(c.key)),
    [allCols, expCols]
  );

  const finalExportRows = useMemo(() => {
    if (expSelectedRows.length === 0) return expRows;
    return expRows.filter((_, idx) => expSelectedRows.includes(idx));
  }, [expRows, expSelectedRows]);

  const periodDescription = useMemo(() => {
    if (expMonth) {
      const [y, m] = expMonth.split("-").map(Number);
      const label = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(
        new Date(y, m - 1, 1)
      );
      return `Bulan ${label} (${formatDate(expStartDate)} s/d ${formatDate(expEndDate)})`;
    }
    if (expStartDate || expEndDate) {
      return `${expStartDate ? formatDate(expStartDate) : "Awal"} s/d ${
        expEndDate ? formatDate(expEndDate) : "Sekarang"
      }`;
    }
    return "Semua Periode";
  }, [expMonth, expStartDate, expEndDate]);

  const toggleCol = (key: string) => {
    setExpCols((prev) => {
      if (prev.includes(key)) {
        if (prev.length <= 1) return prev;
        return prev.filter((k) => k !== key);
      }
      return [...prev, key];
    });
  };

  const toggleRow = (idx: number) => {
    setExpSelectedRows((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleExportExcel = async () => {
    const XLSX = await import("xlsx");
    const head = activeExpCols.map((c) => c.label);
    const body = finalExportRows.map((r) => activeExpCols.map((c) => c.getValue(r)));
    const ws = XLSX.utils.aoa_to_sheet([
      [`${company?.companyName || "PT Tunas Antarnusa Muda"} (${company?.operationalName || "PO TAM"})`],
      [REPORT_TITLES[type]],
      [`Periode: ${periodDescription}`],
      [`Dicetak: ${new Date().toLocaleString("id-ID")} | Jumlah Data: ${body.length} baris`],
      [],
      head,
      ...body,
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Laporan");
    XLSX.writeFile(wb, `TAM-WMS-${type}-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleExportPdf = async () => {
    const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
      import("jspdf"),
      import("jspdf-autotable"),
    ]);
    const head = activeExpCols.map((c) => c.label);
    const body = finalExportRows.map((r) => activeExpCols.map((c) => c.getValue(r)));
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    doc.setFontSize(14);
    doc.setTextColor(60, 36, 20);
    doc.text(
      `${company?.companyName || "PT TUNAS ANTARNUSA MUDA"} (${company?.operationalName || "PO TAM"})`,
      14,
      14
    );
    doc.setFontSize(11);
    doc.setTextColor(27, 23, 20);
    doc.text(REPORT_TITLES[type], 14, 21);
    doc.setFontSize(8.5);
    doc.setTextColor(110, 90, 73);
    doc.text(
      `Periode: ${periodDescription} | Total Data: ${body.length} baris | Dicetak: ${new Date().toLocaleString("id-ID")}`,
      14,
      26.5
    );
    autoTable(doc, {
      head: [head],
      body,
      startY: 31,
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: [111, 67, 36], textColor: 255 },
      alternateRowStyles: { fillColor: [250, 246, 242] },
    });
    doc.save(`TAM-WMS-${type}-${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  const handlePrintPreview = () => {
    const head = activeExpCols.map((c) => `<th>${c.label}</th>`).join("");
    const body = finalExportRows
      .map(
        (r) =>
          `<tr>${activeExpCols
            .map((c) => `<td>${String(c.getValue(r)).replace(/</g, "&lt;")}</td>`)
            .join("")}</tr>`
      )
      .join("");
    const win = window.open("", "_blank", "width=1050,height=720");
    if (!win) return;
    win.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"/><title>${REPORT_TITLES[type]}</title>
      <style>
        body{font-family:Inter,Arial,sans-serif;padding:24px;color:#1b1714;}
        .kop{display:flex;align-items:center;gap:14px;border-bottom:2px solid #6f4324;padding-bottom:12px;margin-bottom:16px;}
        .kop img{width:48px;height:48px;object-fit:contain;}
        h1{margin:0;font-size:18px;color:#3c2414;}
        h2{margin:2px 0 0;font-size:13px;color:#6f4324;}
        p{margin:2px 0 0;font-size:11px;color:#6e5a49;}
        table{width:100%;border-collapse:collapse;font-size:11px;}
        th{background:#6f4324;color:#fff;text-align:left;padding:7px 8px;border:1px solid #6f4324;}
        td{padding:6px 8px;border:1px solid #dfd2c3;}
        tr:nth-child(even) td{background:#faf6f2;}
      </style></head><body>
      <div class="kop">
        <img src="${window.location.origin}${logoSrc}" />
        <div>
          <h1>${company?.companyName || "PT Tunas Antarnusa Muda"} (${company?.operationalName || "PO TAM"})</h1>
          <h2>${REPORT_TITLES[type]}</h2>
          <p>Periode: ${periodDescription} • Total: ${finalExportRows.length} data • Dicetak: ${new Date().toLocaleString("id-ID")}</p>
        </div>
      </div>
      <table><thead><tr>${head}</tr></thead><tbody>${body || `<tr><td colspan="${activeExpCols.length}" style="text-align:center;">Tidak ada data</td></tr>`}</tbody></table>
      <script>window.onload=function(){window.print();}</script>
    </body></html>`);
    win.document.close();
  };

  const logoSrc =
    company?.logoPath && company.logoPath !== "/logo-tam.svg"
      ? company.logoPath
      : "/logo-tam.png";

  return (
    <div className="space-y-5">
      {/* Bar Utama yang Bersih & Ringkas */}
      <div className="card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["stock", "Stok Barang"],
                ["stock_in", "Barang Masuk"],
                ["stock_out", "Barang Keluar"],
                ["opname", "Opname Stok"],
              ] as Array<[ReportType, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setType(key)}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  type === key
                    ? "bg-[#6F4324] text-white shadow-sm"
                    : "bg-[#F2E9DF] text-[#54331C] hover:bg-[#E4D0BC]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button onClick={openExportModal} className="btn-primary text-xs">
            <Download className="h-4 w-4" />
            Export / Cetak Laporan
          </button>
        </div>

        {/* 1 Baris Filter Ringkas */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C7561]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama barang, kode, transaksi..."
              className="input-field pl-9"
            />
          </div>

          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="input-field"
          >
            <option value="all">Semua Kategori</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          {type === "stock" && (
            <select
              value={stockStatus}
              onChange={(e) => setStockStatus(e.target.value)}
              className="input-field"
            >
              <option value="all">Semua Kondisi Stok</option>
              <option value="tersedia">Stok Tersedia</option>
              <option value="menipis">Stok Menipis</option>
              <option value="habis">Stok Habis</option>
            </select>
          )}

          {type === "stock_in" && (
            <select
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
              className="input-field"
            >
              <option value="all">Semua Sumber / Supplier</option>
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}

          {type === "stock_out" && (
            <select
              value={armadaId}
              onChange={(e) => setArmadaId(e.target.value)}
              className="input-field"
            >
              <option value="all">Semua Armada</option>
              {armadas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.fleetName} {a.plateNo ? `(${a.plateNo})` : ""}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Tabel Data Utama yang Bersih */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#EAE0D5] bg-[#FAF6F2] px-5 py-3">
          <h2 className="text-sm font-bold text-[#2A1D13]">{REPORT_TITLES[type]}</h2>
          <span className="text-xs text-[#6E5A49]">
            Total: <strong className="text-[#1B1714]">{rows.length}</strong> data
            {totals.totalQuantity !== undefined ? ` • Kuantitas: ${totals.totalQuantity}` : ""}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#EAE0D5] bg-[#F6EFE7] font-bold uppercase text-[#5C4736]">
              <tr>
                {allCols.map((c) => (
                  <th key={c.key} className="whitespace-nowrap px-3 py-2.5">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2E9DF]">
              {loading ? (
                <tr>
                  <td colSpan={allCols.length} className="px-4 py-10 text-center text-[#8C7561]">
                    Memuat data laporan...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={allCols.length} className="px-4 py-10 text-center text-[#8C7561]">
                    Tidak ada data untuk filter yang dipilih.
                  </td>
                </tr>
              ) : (
                rows.map((row, idx) => (
                  <tr key={idx} className="transition-colors hover:bg-[#FAF6F2]/80">
                    {allCols.map((c) => (
                      <td key={c.key} className="whitespace-nowrap px-3 py-2.5 text-[#1B1714]">
                        {String(c.getValue(row))}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Export, Filter Periode & Live Preview */}
      <Modal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title={`Export & Preview — ${REPORT_TITLES[type]}`}
        subtitle="Atur periode bulan/tanggal dan pilih data yang ingin di-export ke Excel, PDF, atau dicetak."
        maxWidth="4xl"
      >
        <div className="space-y-4">
          {/* 1. Filter Periode (Bulan & Dari-Sampai Tanggal) */}
          <div className="rounded-xl border border-[#E5D5C3] bg-[#FAF6F2] p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#5C3B22]">
                <Calendar className="h-3.5 w-3.5 text-[#8B572E]" />
                1. Pilih Periode Tanggal / Bulan
              </p>
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <button onClick={() => applyQuickRange("today")} className="rounded-lg border border-[#DECBB7] bg-white px-2 py-0.5 font-medium text-[#4A311D] hover:bg-[#F2E9DF]">
                  Hari Ini
                </button>
                <button onClick={() => applyQuickRange("week")} className="rounded-lg border border-[#DECBB7] bg-white px-2 py-0.5 font-medium text-[#4A311D] hover:bg-[#F2E9DF]">
                  7 Hari
                </button>
                <button onClick={() => applyQuickRange("month")} className="rounded-lg border border-[#DECBB7] bg-white px-2 py-0.5 font-medium text-[#4A311D] hover:bg-[#F2E9DF]">
                  Bulan Ini
                </button>
                <button onClick={() => applyQuickRange("prev_month")} className="rounded-lg border border-[#DECBB7] bg-white px-2 py-0.5 font-medium text-[#4A311D] hover:bg-[#F2E9DF]">
                  Bulan Lalu
                </button>
                <button onClick={() => applyQuickRange("all")} className="rounded-lg border border-[#DECBB7] bg-white px-2 py-0.5 font-medium text-[#4A311D] hover:bg-[#F2E9DF]">
                  Semua
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div>
                <label className="label-field">Pilih Bulan</label>
                <input
                  type="month"
                  value={expMonth}
                  onChange={(e) => handleExpMonthChange(e.target.value)}
                  className="input-field py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="label-field">Dari Tanggal</label>
                <input
                  type="date"
                  value={expStartDate}
                  onChange={(e) => {
                    setExpMonth("");
                    setExpStartDate(e.target.value);
                  }}
                  className="input-field py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="label-field">Sampai Tanggal</label>
                <input
                  type="date"
                  value={expEndDate}
                  onChange={(e) => {
                    setExpMonth("");
                    setExpEndDate(e.target.value);
                  }}
                  className="input-field py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="label-field">Kategori</label>
                <select
                  value={expCategoryId}
                  onChange={(e) => setExpCategoryId(e.target.value)}
                  className="input-field py-1.5 text-xs"
                >
                  <option value="all">Semua Kategori</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* 2. Pilih Kolom yang Mau Diambil & Dicetak */}
          <div className="rounded-xl border border-[#E5D5C3] bg-[#FAF6F2] p-3.5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#5C3B22]">
                <CheckSquare className="h-3.5 w-3.5 text-[#8B572E]" />
                2. Pilih Kolom Data ({activeExpCols.length}/{allCols.length})
              </p>
              <button
                type="button"
                onClick={() => setExpCols(allCols.map((c) => c.key))}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8B572E] hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                Pilih Semua
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {allCols.map((col) => {
                const checked = expCols.includes(col.key);
                return (
                  <label
                    key={col.key}
                    className={`inline-flex cursor-pointer items-center rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                      checked
                        ? "border-[#6F4324] bg-[#6F4324] text-white"
                        : "border-[#DFCEBC] bg-white text-[#5C4330] hover:bg-[#F2E9DF]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCol(col.key)}
                      className="sr-only"
                    />
                    {col.label}
                  </label>
                );
              })}
            </div>
          </div>

          {/* 3. Live Preview Dokumen */}
          <div className="overflow-hidden rounded-xl border border-[#DFCEBC] bg-white">
            <div className="flex items-center justify-between border-b border-[#EFE6DC] bg-[#F7F1EA] px-4 py-2.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white p-1 shadow-sm">
                  <img src={logoSrc} alt="Logo" className="h-full w-full object-contain" />
                </div>
                <div>
                  <p className="flex items-center gap-1.5 text-xs font-extrabold text-[#2A1D13]">
                    <Eye className="h-3.5 w-3.5 text-[#8B572E]" />
                    Preview Dokumen — {REPORT_TITLES[type]}
                  </p>
                  <p className="text-[11px] text-[#6E5A49]">
                    {company?.companyName || "PT Tunas Antarnusa Muda"} • Periode: {periodDescription}
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-[#EFE3D4] px-2.5 py-0.5 text-[11px] font-bold text-[#5C3B22]">
                {finalExportRows.length} baris siap export
              </span>
            </div>

            <div className="max-h-64 overflow-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="sticky top-0 bg-[#6F4324] text-white">
                  <tr>
                    <th className="w-9 px-2.5 py-2 text-center">
                      <input
                        type="checkbox"
                        checked={expRows.length > 0 && expSelectedRows.length === expRows.length}
                        onChange={() =>
                          setExpSelectedRows(
                            expSelectedRows.length === expRows.length ? [] : expRows.map((_, i) => i)
                          )
                        }
                        title="Pilih baris tertentu (opsional)"
                      />
                    </th>
                    {activeExpCols.map((c) => (
                      <th key={c.key} className="whitespace-nowrap px-2.5 py-2 font-bold">
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2E9DF]">
                  {expLoading ? (
                    <tr>
                      <td colSpan={activeExpCols.length + 1} className="px-4 py-8 text-center text-[#8C7561]">
                        Memuat preview...
                      </td>
                    </tr>
                  ) : expRows.length === 0 ? (
                    <tr>
                      <td colSpan={activeExpCols.length + 1} className="px-4 py-8 text-center text-[#8C7561]">
                        Tidak ada data pada periode yang dipilih.
                      </td>
                    </tr>
                  ) : (
                    expRows.map((r, idx) => {
                      const isSel = expSelectedRows.includes(idx);
                      return (
                        <tr key={idx} className={isSel ? "bg-[#FAF0E4]" : "hover:bg-[#FAF6F2]"}>
                          <td className="px-2.5 py-1.5 text-center">
                            <input
                              type="checkbox"
                              checked={isSel}
                              onChange={() => toggleRow(idx)}
                            />
                          </td>
                          {activeExpCols.map((c) => (
                            <td key={c.key} className="whitespace-nowrap px-2.5 py-1.5 text-[#1B1714]">
                              {String(c.getValue(r))}
                            </td>
                          ))}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Tombol Aksi Export & Cetak */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE6DC] pt-3">
            <p className="text-[11px] text-[#7B624D]">
              {expSelectedRows.length > 0
                ? `${expSelectedRows.length} baris dicentang akan di-export.`
                : "Seluruh baris pada preview akan di-export."}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setExportOpen(false)} className="btn-secondary text-xs">
                Tutup
              </button>
              <button
                type="button"
                disabled={finalExportRows.length === 0}
                onClick={handleExportExcel}
                className="btn-secondary text-xs"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                Export Excel
              </button>
              <button
                type="button"
                disabled={finalExportRows.length === 0}
                onClick={handleExportPdf}
                className="btn-secondary text-xs"
              >
                <FileText className="h-4 w-4 text-red-700" />
                Export PDF
              </button>
              <button
                type="button"
                disabled={finalExportRows.length === 0}
                onClick={handlePrintPreview}
                className="btn-primary text-xs"
              >
                <Printer className="h-4 w-4" />
                Cetak Sekarang
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
