"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Plus,
  ClipboardCheck,
  Eye,
  CheckCircle2,
  XCircle,
  Clock,
  Search,
} from "lucide-react";
import { AppShell, useAuth } from "@/components/AppShell";
import { Modal } from "@/components/Modal";
import { useToast } from "@/components/ToastProvider";
import { hasPermission } from "@/lib/rbac";
import { formatDate, formatDateTime, todayInputDate } from "@/lib/format";

interface OpnameListItem {
  id: number;
  opnameNo: string;
  periodName: string;
  opnameDate: string;
  inspectorName: string;
  status: "DRAFT" | "MENUNGGU_PERSETUJUAN" | "DISETUJUI" | "DITOLAK";
  notes?: string | null;
  approvedAt?: string | null;
  createdBy: { fullName: string };
  approvedBy?: { fullName: string } | null;
  summary: { totalItems: number; sesuai: number; kurang: number; lebih: number };
}

interface OpnameDetailRow {
  id: number;
  itemId: number;
  systemStock: number;
  physicalStock: number;
  difference: number;
  status: "SESUAI" | "KURANG" | "LEBIH";
  notes?: string | null;
  item: {
    id: number;
    code: string;
    name: string;
    unit: string;
    rackLocation?: string | null;
    category: { name: string };
  };
}

interface OpnameFull extends OpnameListItem {
  approvalNotes?: string | null;
  details: OpnameDetailRow[];
}

interface DraftRow {
  itemId: number;
  code: string;
  name: string;
  categoryName: string;
  unit: string;
  rackLocation: string;
  systemStock: number;
  physicalStock: number;
  notes: string;
}

export default function OpnameStokPage() {
  return (
    <AppShell
      title="Opname Stok Gudang"
      subtitle="Pemeriksaan dan pencocokan stok fisik dengan stok sistem beserta persetujuan berjenjang"
    >
      <OpnameStokContent />
    </AppShell>
  );
}

function OpnameStokContent() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const canCreate = hasPermission(user?.role, "opname:create");
  const canApprove = hasPermission(user?.role, "opname:approve");

  const [opnames, setOpnames] = useState<OpnameListItem[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  // Create Opname Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [periodName, setPeriodName] = useState("");
  const [opnameDate, setOpnameDate] = useState(todayInputDate());
  const [inspectorName, setInspectorName] = useState("");
  const [opnameNotes, setOpnameNotes] = useState("");
  const [draftRows, setDraftRows] = useState<DraftRow[]>([]);
  const [draftSearch, setDraftSearch] = useState("");
  const [saving, setSaving] = useState(false);

  // Detail & Approval Modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailData, setDetailData] = useState<OpnameFull | null>(null);
  const [approvalNotes, setApprovalNotes] = useState("");
  const [processingApproval, setProcessingApproval] = useState(false);

  const loadOpnames = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/opname?status=${statusFilter}`, { cache: "no-store" });
      if (res.ok) setOpnames((await res.json()).opnames || []);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadOpnames();
  }, [loadOpnames]);

  const openCreateModal = async () => {
    const now = new Date();
    const monthLabel = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" }).format(
      now
    );
    setPeriodName(`Opname Stok ${monthLabel}`);
    setOpnameDate(todayInputDate());
    setInspectorName(user?.fullName || "");
    setOpnameNotes("");
    setDraftSearch("");

    const res = await fetch("/api/items?all=true", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      const rows: DraftRow[] = (d.items || []).map(
        (i: {
          id: number;
          code: string;
          name: string;
          unit: string;
          quantity: number;
          rackLocation?: string;
          category: { name: string };
        }) => ({
          itemId: i.id,
          code: i.code,
          name: i.name,
          categoryName: i.category.name,
          unit: i.unit,
          rackLocation: i.rackLocation || "-",
          systemStock: i.quantity,
          physicalStock: i.quantity,
          notes: "",
        })
      );
      setDraftRows(rows);
    }
    setCreateOpen(true);
  };

  const updateDraftRow = (itemId: number, patch: Partial<DraftRow>) => {
    setDraftRows((prev) => prev.map((r) => (r.itemId === itemId ? { ...r, ...patch } : r)));
  };

  const handleSaveOpname = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draftRows.length === 0) {
      showToast("Belum ada barang terdaftar untuk diopname.", "error");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/opname", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          periodName,
          opnameDate,
          inspectorName,
          notes: opnameNotes,
          submitForApproval: true,
          details: draftRows.map((r) => ({
            itemId: r.itemId,
            physicalStock: r.physicalStock,
            notes: r.notes,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Gagal menyimpan opname.", "error");
        return;
      }
      showToast(
        `Opname ${data.opname.opnameNo} tersimpan (Menunggu Persetujuan). Stok sistem belum berubah.`
      );
      setCreateOpen(false);
      loadOpnames();
    } finally {
      setSaving(false);
    }
  };

  const openDetail = async (id: number) => {
    setDetailData(null);
    setApprovalNotes("");
    setDetailOpen(true);
    const res = await fetch(`/api/opname/${id}`, { cache: "no-store" });
    if (res.ok) setDetailData((await res.json()).opname);
  };

  const handleDecision = async (decision: "APPROVE" | "REJECT") => {
    if (!detailData) return;
    setProcessingApproval(true);
    try {
      const res = await fetch(`/api/opname/${detailData.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, approvalNotes }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Gagal memproses persetujuan.", "error");
        return;
      }
      showToast(data.message);
      setDetailOpen(false);
      loadOpnames();
    } finally {
      setProcessingApproval(false);
    }
  };

  const filteredDraft = draftSearch
    ? draftRows.filter(
        (r) =>
          r.name.toLowerCase().includes(draftSearch.toLowerCase()) ||
          r.code.toLowerCase().includes(draftSearch.toLowerCase()) ||
          r.categoryName.toLowerCase().includes(draftSearch.toLowerCase())
      )
    : draftRows;

  const draftSummary = {
    sesuai: draftRows.filter((r) => r.physicalStock === r.systemStock).length,
    kurang: draftRows.filter((r) => r.physicalStock < r.systemStock).length,
    lebih: draftRows.filter((r) => r.physicalStock > r.systemStock).length,
  };

  return (
    <div className="space-y-5">
      <div className="card p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-field sm:w-56"
            >
              <option value="all">Semua Status Opname</option>
              <option value="MENUNGGU_PERSETUJUAN">Menunggu Persetujuan</option>
              <option value="DISETUJUI">Disetujui</option>
              <option value="DITOLAK">Ditolak</option>
            </select>
          </div>

          {canCreate && (
            <button onClick={openCreateModal} className="btn-primary">
              <Plus className="h-4 w-4" />
              Buat Periode Opname Baru
            </button>
          )}
        </div>
      </div>

      {/* Daftar Riwayat Opname */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#EAE0D5] bg-[#FAF6F2] text-xs font-bold uppercase tracking-wider text-[#5C4736]">
              <tr>
                <th className="px-4 py-3">No. Opname</th>
                <th className="px-4 py-3">Periode &amp; Tanggal</th>
                <th className="px-4 py-3">Petugas Pemeriksa</th>
                <th className="px-4 py-3">Ringkasan Hasil</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Persetujuan</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2E9DF]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#8C7561]">
                    Memuat data opname stok...
                  </td>
                </tr>
              ) : opnames.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center">
                    <ClipboardCheck className="mx-auto h-10 w-10 text-[#C6A98B]" />
                    <p className="mt-2 font-semibold text-[#3C2414]">Belum ada riwayat opname stok</p>
                  </td>
                </tr>
              ) : (
                opnames.map((op) => (
                  <tr key={op.id} className="hover:bg-[#FAF6F2]/70">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold text-[#6F4324]">
                      {op.opnameNo}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#1B1714]">{op.periodName}</p>
                      <p className="text-xs text-[#8C7561]">{formatDate(op.opnameDate)}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#5C4736]">{op.inspectorName}</td>
                    <td className="px-4 py-3 text-xs">
                      <div className="flex flex-wrap gap-1.5">
                        <span className="rounded bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">
                          Sesuai: {op.summary.sesuai}
                        </span>
                        <span className="rounded bg-red-100 px-2 py-0.5 font-semibold text-red-800">
                          Kurang: {op.summary.kurang}
                        </span>
                        <span className="rounded bg-blue-100 px-2 py-0.5 font-semibold text-blue-800">
                          Lebih: {op.summary.lebih}
                        </span>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <StatusBadge status={op.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-[#5C4736]">
                      {op.approvedBy ? (
                        <>
                          <p className="font-semibold text-[#1B1714]">{op.approvedBy.fullName}</p>
                          <p className="text-[11px] text-[#8C7561]">{formatDateTime(op.approvedAt)}</p>
                        </>
                      ) : (
                        <span className="text-[#9B8978]">Menunggu</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        onClick={() => openDetail(op.id)}
                        className="btn-secondary py-1.5 text-xs"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        {canApprove && op.status === "MENUNGGU_PERSETUJUAN"
                          ? "Tinjau / Setujui"
                          : "Detail"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Buat Periode Opname Baru */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Buat Periode Opname Stok Baru"
        subtitle="Hasil opname disimpan sebagai laporan historis dan TIDAK mengubah stok sebelum disetujui Management / Super Admin."
        maxWidth="4xl"
      >
        <form onSubmit={handleSaveOpname} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="label-field">Nama Periode Opname *</label>
              <input
                type="text"
                required
                value={periodName}
                onChange={(e) => setPeriodName(e.target.value)}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-field">Tanggal Opname *</label>
              <input
                type="date"
                required
                value={opnameDate}
                onChange={(e) => setOpnameDate(e.target.value)}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-field">Nama Petugas Pemeriksa *</label>
              <input
                type="text"
                required
                value={inspectorName}
                onChange={(e) => setInspectorName(e.target.value)}
                className="input-field"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EFE6DC] bg-[#FAF6F2] px-4 py-2.5 text-xs">
            <div className="flex flex-wrap gap-3 font-semibold">
              <span>Total Barang: {draftRows.length}</span>
              <span className="text-emerald-700">Sesuai: {draftSummary.sesuai}</span>
              <span className="text-red-700">Kurang: {draftSummary.kurang}</span>
              <span className="text-blue-700">Lebih: {draftSummary.lebih}</span>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8C7561]" />
              <input
                type="text"
                value={draftSearch}
                onChange={(e) => setDraftSearch(e.target.value)}
                placeholder="Filter barang..."
                className="input-field py-1 pl-8 text-xs"
              />
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto rounded-xl border border-[#EAE0D5]">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[#FAF6F2] font-bold uppercase text-[#5C4736]">
                <tr>
                  <th className="px-3 py-2.5">Barang</th>
                  <th className="px-3 py-2.5">Stok Sistem</th>
                  <th className="px-3 py-2.5 w-28">Stok Fisik</th>
                  <th className="px-3 py-2.5">Selisih</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Keterangan Selisih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2E9DF]">
                {filteredDraft.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[#8C7561]">
                      Belum ada barang aktif di gudang. Tambahkan barang terlebih dahulu di menu Stok Barang.
                    </td>
                  </tr>
                ) : (
                  filteredDraft.map((row) => {
                    const diff = row.physicalStock - row.systemStock;
                    const st = diff === 0 ? "SESUAI" : diff < 0 ? "KURANG" : "LEBIH";
                    return (
                      <tr key={row.itemId}>
                        <td className="px-3 py-2">
                          <p className="font-semibold text-[#1B1714]">{row.name}</p>
                          <p className="text-[11px] text-[#8C7561]">
                            {row.code} • {row.categoryName}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 font-bold text-[#3C2414]">
                          {row.systemStock} {row.unit}
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min={0}
                            value={row.physicalStock}
                            onChange={(e) =>
                              updateDraftRow(row.itemId, {
                                physicalStock: Math.max(0, parseInt(e.target.value, 10) || 0),
                              })
                            }
                            className="input-field py-1 text-xs"
                          />
                        </td>
                        <td
                          className={`whitespace-nowrap px-3 py-2 font-bold ${
                            diff === 0
                              ? "text-emerald-700"
                              : diff < 0
                              ? "text-red-700"
                              : "text-blue-700"
                          }`}
                        >
                          {diff > 0 ? `+${diff}` : diff} {row.unit}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">
                          <DiffBadge status={st} />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="text"
                            value={row.notes}
                            onChange={(e) => updateDraftRow(row.itemId, { notes: e.target.value })}
                            placeholder="Alasan selisih (jika ada)"
                            className="input-field py-1 text-xs"
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div>
            <label className="label-field">Catatan Umum Opname</label>
            <textarea
              rows={2}
              value={opnameNotes}
              onChange={(e) => setOpnameNotes(e.target.value)}
              className="input-field"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[#EFE6DC] pt-4">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">
              Batal
            </button>
            <button type="submit" disabled={saving || draftRows.length === 0} className="btn-primary">
              {saving ? "Menyimpan..." : "Simpan & Ajukan Persetujuan"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Detail & Persetujuan Opname */}
      <Modal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={detailData ? `${detailData.opnameNo} — ${detailData.periodName}` : "Detail Opname"}
        subtitle={
          detailData
            ? `Tanggal: ${formatDate(detailData.opnameDate)} • Pemeriksa: ${detailData.inspectorName}`
            : undefined
        }
        maxWidth="4xl"
      >
        {!detailData ? (
          <p className="py-8 text-center text-sm text-[#8C7561]">Memuat detail opname...</p>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EFE6DC] bg-[#FAF6F2] p-3.5 text-xs">
              <div className="flex items-center gap-3">
                <StatusBadge status={detailData.status} />
                <span className="text-[#5C4736]">
                  Dibuat oleh: <strong>{detailData.createdBy.fullName}</strong>
                </span>
              </div>
              {detailData.approvedBy && (
                <span className="text-[#5C4736]">
                  Diproses oleh: <strong>{detailData.approvedBy.fullName}</strong> (
                  {formatDateTime(detailData.approvedAt)})
                </span>
              )}
            </div>

            <div className="max-h-96 overflow-y-auto rounded-xl border border-[#EAE0D5]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[#FAF6F2] font-bold uppercase text-[#5C4736]">
                  <tr>
                    <th className="px-3 py-2.5">Kode &amp; Nama Barang</th>
                    <th className="px-3 py-2.5">Kategori</th>
                    <th className="px-3 py-2.5">Stok Sistem</th>
                    <th className="px-3 py-2.5">Stok Fisik</th>
                    <th className="px-3 py-2.5">Selisih</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2E9DF]">
                  {detailData.details.map((d) => (
                    <tr key={d.id}>
                      <td className="px-3 py-2">
                        <p className="font-semibold text-[#1B1714]">{d.item.name}</p>
                        <p className="text-[11px] text-[#8C7561]">{d.item.code}</p>
                      </td>
                      <td className="px-3 py-2">{d.item.category.name}</td>
                      <td className="px-3 py-2 font-semibold">
                        {d.systemStock} {d.item.unit}
                      </td>
                      <td className="px-3 py-2 font-semibold">
                        {d.physicalStock} {d.item.unit}
                      </td>
                      <td
                        className={`px-3 py-2 font-bold ${
                          d.difference === 0
                            ? "text-emerald-700"
                            : d.difference < 0
                            ? "text-red-700"
                            : "text-blue-700"
                        }`}
                      >
                        {d.difference > 0 ? `+${d.difference}` : d.difference} {d.item.unit}
                      </td>
                      <td className="px-3 py-2">
                        <DiffBadge status={d.status} />
                      </td>
                      <td className="px-3 py-2 text-[#5C4736]">{d.notes || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {detailData.approvalNotes && (
              <div className="rounded-xl border border-[#EAE0D5] bg-[#FAF6F2] p-3 text-xs">
                <p className="font-bold text-[#3C2414]">Catatan Persetujuan:</p>
                <p className="mt-0.5 text-[#5C4736]">{detailData.approvalNotes}</p>
              </div>
            )}

            {/* Approval Panel for Management / Super Admin */}
            {canApprove && detailData.status === "MENUNGGU_PERSETUJUAN" && (
              <div className="rounded-xl border border-[#D4A373] bg-[#FAF3EB] p-4">
                <p className="text-xs font-bold uppercase text-[#54331C]">
                  Proses Persetujuan Hasil Opname (Management / Super Admin)
                </p>
                <p className="mt-1 text-xs text-[#6E5A49]">
                  Menyetujui opname akan menyesuaikan seluruh stok sistem yang memiliki selisih agar
                  sesuai dengan hasil penghitungan fisik.
                </p>
                <textarea
                  rows={2}
                  value={approvalNotes}
                  onChange={(e) => setApprovalNotes(e.target.value)}
                  placeholder="Catatan persetujuan / alasan penolakan (opsional)..."
                  className="input-field mt-3"
                />
                <div className="mt-3 flex flex-wrap justify-end gap-2">
                  <button
                    disabled={processingApproval}
                    onClick={() => handleDecision("REJECT")}
                    className="btn-danger text-xs"
                  >
                    <XCircle className="h-4 w-4" />
                    Tolak Opname
                  </button>
                  <button
                    disabled={processingApproval}
                    onClick={() => handleDecision("APPROVE")}
                    className="btn-primary text-xs"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {processingApproval ? "Memproses..." : "Setujui & Sesuaikan Stok"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  if (status === "DISETUJUI") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Disetujui
      </span>
    );
  }
  if (status === "DITOLAK") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-800">
        <XCircle className="h-3.5 w-3.5" />
        Ditolak
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
      <Clock className="h-3.5 w-3.5" />
      Menunggu Persetujuan
    </span>
  );
}

function DiffBadge({ status }: { status: string }) {
  if (status === "SESUAI") {
    return <span className="rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">Sesuai</span>;
  }
  if (status === "KURANG") {
    return <span className="rounded bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-800">Kurang</span>;
  }
  return <span className="rounded bg-blue-100 px-2 py-0.5 text-[11px] font-bold text-blue-800">Lebih</span>;
}
