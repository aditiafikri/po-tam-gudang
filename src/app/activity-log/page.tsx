"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Search, Shield, History } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Pagination } from "@/components/Pagination";
import { formatDateTime } from "@/lib/format";
import { ROLE_LABELS, UserRole } from "@/lib/rbac";

interface LogRow {
  id: number;
  userName: string;
  userRole: string;
  action: string;
  module: string;
  description: string;
  createdAt: string;
}

const MODULES = [
  "all",
  "Autentikasi",
  "Stok Barang",
  "Kategori Barang",
  "Barang Masuk",
  "Barang Keluar",
  "Data Armada",
  "Data Sumber Barang",
  "Opname Stok",
  "Profil Perusahaan",
  "Manajemen Pengguna",
  "Pengaturan",
];

export default function ActivityLogPage() {
  return (
    <AppShell
      title="Activity Log (Riwayat Aktivitas)"
      subtitle="Audit trail permanen seluruh aktivitas pengguna — tidak dapat diubah atau dihapus"
    >
      <ActivityLogContent />
    </AppShell>
  );
}

function ActivityLogContent() {
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20, total: 0, totalPages: 1 });

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        search,
        module: moduleFilter,
        startDate,
        endDate,
        page: String(page),
        pageSize: "20",
      });
      const res = await fetch(`/api/activity-logs?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setLogs(d.logs || []);
        setPagination(d.pagination);
      }
    } finally {
      setLoading(false);
    }
  }, [search, moduleFilter, startDate, endDate, page]);

  useEffect(() => {
    const t = setTimeout(loadLogs, 200);
    return () => clearTimeout(t);
  }, [loadLogs]);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2.5 rounded-xl border border-[#D4A373] bg-[#FAF3EB] px-4 py-3 text-xs text-[#3C2414]">
        <Shield className="h-4 w-4 shrink-0 text-[#8B572E]" />
        <span>
          <strong>Log Audit Permanen:</strong> Seluruh catatan penambahan barang, transaksi masuk/keluar,
          opname, dan persetujuan tercatat otomatis beserta waktu dan pelakunya. Data ini bersifat
          read-only.
        </span>
      </div>

      <div className="card p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C7561]" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari pengguna, aksi, keterangan..."
              className="input-field pl-9"
            />
          </div>
          <select
            value={moduleFilter}
            onChange={(e) => {
              setModuleFilter(e.target.value);
              setPage(1);
            }}
            className="input-field"
          >
            {MODULES.map((m) => (
              <option key={m} value={m}>
                {m === "all" ? "Semua Modul" : m}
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
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#EAE0D5] bg-[#FAF6F2] font-bold uppercase tracking-wider text-[#5C4736]">
              <tr>
                <th className="px-4 py-3">Waktu</th>
                <th className="px-4 py-3">Pengguna</th>
                <th className="px-4 py-3">Modul</th>
                <th className="px-4 py-3">Aksi</th>
                <th className="px-4 py-3">Keterangan Aktivitas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2E9DF]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-[#8C7561]">
                    Memuat riwayat aktivitas...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center">
                    <History className="mx-auto h-10 w-10 text-[#C6A98B]" />
                    <p className="mt-2 font-semibold text-[#3C2414]">Belum ada catatan aktivitas</p>
                  </td>
                </tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id} className="hover:bg-[#FAF6F2]/70">
                    <td className="whitespace-nowrap px-4 py-3 text-[#6E5A49]">
                      {formatDateTime(l.createdAt)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <p className="font-bold text-[#1B1714]">{l.userName}</p>
                      <p className="text-[11px] text-[#8B572E]">
                        {ROLE_LABELS[l.userRole as UserRole] || l.userRole}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="rounded bg-[#F2E9DF] px-2 py-0.5 font-semibold text-[#54331C]">
                        {l.module}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-bold text-[#6F4324]">
                      {l.action}
                    </td>
                    <td className="px-4 py-3 text-[#1B1714]">{l.description}</td>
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
    </div>
  );
}
