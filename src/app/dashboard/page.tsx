"use client";

import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Package,
  Boxes,
  ArrowDownToLine,
  ArrowUpFromLine,
  AlertTriangle,
  XCircle,
  Tags,
  Bell,
  Clock,
  RefreshCw,
  ClipboardCheck,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { AppShell, useAuth } from "@/components/AppShell";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";

interface DashboardData {
  summary: {
    totalItemTypes: number;
    totalStock: number;
    monthStockIn: number;
    monthStockInCount: number;
    monthStockOut: number;
    monthStockOutCount: number;
    lowStockCount: number;
    outOfStockCount: number;
    totalCategories: number;
    pendingOpnames: number;
  };
  charts: {
    monthlyFlow: Array<{ month: string; masuk: number; keluar: number }>;
    topSpareparts: Array<{ name: string; code: string; unit: string; totalUsed: number }>;
    stockByCategory: Array<{ category: string; total: number }>;
  };
  notifications: {
    lowStockItems: Array<{
      id: number;
      code: string;
      name: string;
      category: string;
      stock: number;
      minStock: number;
      unit: string;
    }>;
    outOfStockItems: Array<{
      id: number;
      code: string;
      name: string;
      category: string;
      stock: number;
      minStock: number;
      unit: string;
    }>;
    recentStockIn: Array<{
      id: number;
      transactionNo: string;
      date: string;
      quantity: number;
      unit: string;
      receiverName: string;
      item: { code: string; name: string; unit: string };
    }>;
    recentStockOut: Array<{
      id: number;
      transactionNo: string;
      date: string;
      quantity: number;
      unit: string;
      takerName: string;
      busUnitNo?: string | null;
      item: { code: string; name: string; unit: string };
    }>;
  };
  recentActivities: Array<{
    id: number;
    userName: string;
    userRole: string;
    action: string;
    module: string;
    description: string;
    createdAt: string;
  }>;
}

function getGreeting(hour: number): string {
  if (hour >= 4 && hour < 11) return "Selamat Pagi";
  if (hour >= 11 && hour < 15) return "Selamat Siang";
  if (hour >= 15 && hour < 18) return "Selamat Sore";
  return "Selamat Malam";
}

export default function DashboardPage() {
  const { user, company } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => new Date());

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        if (json && json.summary && json.charts) {
          setData(json);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadDashboard();
    }
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const summary = data?.summary;
  const dateLabel = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);
  const timeLabel = now
    .toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
    .replace(/:/g, ".");
  const logoSrc =
    company?.logoPath && company.logoPath !== "/logo-tam.svg"
      ? company.logoPath
      : "/logo-tam.png";

  return (
    <AppShell
      title="Dashboard"
      actions={
        <button onClick={loadDashboard} className="btn-secondary py-1.5 text-xs">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          <span className="hidden sm:inline">Sinkron</span>
        </button>
      }
    >
      {loading && !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="card h-28 animate-pulse bg-[#F2E9DF]/60" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Welcome Hero Banner PO TAM */}
          <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#6B4A31] via-[#896141] to-[#BC9167] p-5 text-white shadow-lg shadow-[#4F3420]/20 sm:p-6">
            <img
              src={logoSrc}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute right-48 top-1/2 hidden h-36 w-36 -translate-y-1/2 opacity-10 brightness-200 sm:block"
            />
            <div className="relative z-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white p-2 shadow-md">
                  <img src={logoSrc} alt="Logo PO TAM" className="h-full w-full object-contain" />
                </div>
                <div>
                  <span className="inline-block rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-medium text-[#FBF2E8]">
                    {dateLabel}
                  </span>
                  <h2 className="mt-1.5 text-xl font-extrabold tracking-tight sm:text-2xl">
                    {getGreeting(now.getHours())}, {user?.fullName || "Admin PO TAM"}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#F2E3D3]">
                    TAM Warehouse Management System — {company?.companyName || "PT Tunas Antarnusa Muda"} ({company?.operationalName || "PO TAM"})
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-white/20 bg-black/20 px-4 py-3 text-right backdrop-blur-sm">
                <p className="flex items-center justify-end gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[#F0D9C0]">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  LIVE TIME
                </p>
                <p className="mt-0.5 font-mono text-2xl font-extrabold tracking-wider text-white">
                  {timeLabel}
                </p>
                <p className="text-[11px] text-[#EBD6C1]">
                  {formatNumber(summary?.totalItemTypes)} jenis barang • {formatNumber(summary?.totalStock)} total stok
                </p>
              </div>
            </div>
          </section>

          {/* Pending Opname Banner */}
          {summary && summary.pendingOpnames > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D4A373] bg-[#FAF3EB] px-4 py-3 text-sm text-[#3C2414]">
              <div className="flex items-center gap-2.5">
                <ClipboardCheck className="h-5 w-5 text-[#8B572E]" />
                <span>
                  Terdapat <strong>{summary.pendingOpnames}</strong> laporan opname stok yang
                  menunggu persetujuan Management / Super Admin.
                </span>
              </div>
              <Link to="/opname-stok" className="btn-bronze py-1.5 text-xs">
                Tinjau Opname
              </Link>
            </div>
          )}

          {/* A. Ringkasan Stok (7 Kartu KPI) */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              title="Total Jenis Barang"
              value={formatNumber(summary?.totalItemTypes)}
              sub="Item aktif terdaftar"
              icon={<Package className="h-5 w-5 text-white" />}
              accent="bg-white/20"
              featured
              href="/stok-barang"
            />
            <KpiCard
              title="Total Keseluruhan Stok"
              value={formatNumber(summary?.totalStock)}
              sub="Akumulasi seluruh unit stok"
              icon={<Boxes className="h-5 w-5 text-[#8B572E]" />}
              accent="bg-[#F6ECDF]"
              href="/stok-barang"
            />
            <KpiCard
              title="Barang Masuk Bulan Ini"
              value={formatNumber(summary?.monthStockIn)}
              sub={`${summary?.monthStockInCount ?? 0} transaksi masuk`}
              icon={<ArrowDownToLine className="h-5 w-5 text-emerald-700" />}
              accent="bg-emerald-50"
              href="/barang-masuk"
            />
            <KpiCard
              title="Barang Keluar Bulan Ini"
              value={formatNumber(summary?.monthStockOut)}
              sub={`${summary?.monthStockOutCount ?? 0} transaksi keluar`}
              icon={<ArrowUpFromLine className="h-5 w-5 text-amber-800" />}
              accent="bg-amber-50"
              href="/barang-keluar"
            />
            <KpiCard
              title="Stok Menipis"
              value={formatNumber(summary?.lowStockCount)}
              sub="Mencapai batas minimum"
              icon={<AlertTriangle className="h-5 w-5 text-amber-600" />}
              accent="bg-amber-50"
              highlight={Boolean(summary && summary.lowStockCount > 0)}
              href="/stok-barang?status=menipis"
            />
            <KpiCard
              title="Stok Habis"
              value={formatNumber(summary?.outOfStockCount)}
              sub="Perlu pengadaan segera"
              icon={<XCircle className="h-5 w-5 text-red-700" />}
              accent="bg-red-50"
              danger={Boolean(summary && summary.outOfStockCount > 0)}
              href="/stok-barang?status=habis"
            />
            <KpiCard
              title="Jumlah Kategori Barang"
              value={formatNumber(summary?.totalCategories)}
              sub="Kategori aktif di gudang"
              icon={<Tags className="h-5 w-5 text-[#1B1714]" />}
              accent="bg-[#EAE0D5]"
              href="/stok-barang"
            />
          </section>

          {/* B. Grafik dan Statistik */}
          <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            {/* Grafik 1: Barang Masuk & Keluar per Bulan */}
            <div className="card p-5">
              <div className="mb-4">
                <h2 className="text-base font-bold text-[#1B1714]">
                  Grafik Barang Masuk &amp; Keluar per Bulan
                </h2>
                <p className="text-xs text-[#6E5A49]">
                  Perbandingan volume transaksi 6 bulan terakhir
                </p>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.charts.monthlyFlow || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFE6DC" />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#5C4736" }} />
                    <YAxis tick={{ fontSize: 12, fill: "#5C4736" }} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 10,
                        borderColor: "#DFD2C3",
                        fontSize: 12,
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="masuk" name="Barang Masuk" fill="#6F4324" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="keluar" name="Barang Keluar" fill="#D4A373" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Grafik 2: Jumlah Stok Berdasarkan Kategori */}
            <div className="card p-5">
              <div className="mb-4">
                <h2 className="text-base font-bold text-[#1B1714]">
                  Jumlah Stok Berdasarkan Kategori
                </h2>
                <p className="text-xs text-[#6E5A49]">
                  Distribusi persediaan aktif pada setiap kategori sparepart
                </p>
              </div>
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.charts.stockByCategory || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EFE6DC" />
                    <XAxis
                      dataKey="category"
                      tick={{ fontSize: 11, fill: "#5C4736" }}
                      interval={0}
                      angle={-15}
                      textAnchor="end"
                      height={50}
                    />
                    <YAxis tick={{ fontSize: 12, fill: "#5C4736" }} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 10,
                        borderColor: "#DFD2C3",
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="total" name="Total Stok" fill="#B07D4F" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Grafik 3: Penggunaan Sparepart Terbanyak & C. Notifikasi */}
          <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <div className="card p-5">
              <div className="mb-4">
                <h2 className="text-base font-bold text-[#1B1714]">
                  Grafik Penggunaan Sparepart Terbanyak
                </h2>
                <p className="text-xs text-[#6E5A49]">
                  Top sparepart yang paling sering dikeluarkan dalam 6 bulan terakhir
                </p>
              </div>
              {data?.charts?.topSpareparts && data.charts.topSpareparts.length > 0 ? (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.charts.topSpareparts}
                      layout="vertical"
                      margin={{ left: 10, right: 20 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#EFE6DC" />
                      <XAxis type="number" tick={{ fontSize: 12, fill: "#5C4736" }} allowDecimals={false} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={140}
                        tick={{ fontSize: 11, fill: "#1B1714" }}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: 10,
                          borderColor: "#DFD2C3",
                          fontSize: 12,
                        }}
                      />
                      <Bar dataKey="totalUsed" name="Total Digunakan" fill="#3C2414" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-[#DFD2C3] bg-[#FAF6F2] text-sm text-[#8C7561]">
                  Belum ada data transaksi pengeluaran sparepart.
                </div>
              )}
            </div>

            {/* C. Panel Notifikasi */}
            <div className="card flex flex-col p-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold text-[#1B1714]">
                    <Bell className="h-4 w-4 text-[#B07D4F]" />
                    Notifikasi &amp; Peringatan Stok
                  </h2>
                  <p className="text-xs text-[#6E5A49]">
                    Peringatan stok minimum dan barang habis secara otomatis
                  </p>
                </div>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto pr-1">
                {data &&
                (data.notifications?.outOfStockItems?.length ?? 0) === 0 &&
                (data.notifications?.lowStockItems?.length ?? 0) === 0 ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                    Semua persediaan barang berada pada kondisi aman (tidak ada peringatan stok
                    minimum atau stok habis).
                  </div>
                ) : (
                  <>
                    {data?.notifications.outOfStockItems.map((item) => (
                      <div
                        key={`out-${item.id}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <span className="inline-block rounded bg-red-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            STOK HABIS
                          </span>
                          <p className="mt-1 font-bold text-red-950">
                            {item.code} — {item.name}
                          </p>
                          <p className="text-red-800">Kategori: {item.category}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-extrabold text-red-700">0 {item.unit}</p>
                          <p className="text-[11px] text-red-800">Min: {item.minStock}</p>
                        </div>
                      </div>
                    ))}
                    {data?.notifications.lowStockItems.map((item) => (
                      <div
                        key={`low-${item.id}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <span className="inline-block rounded bg-amber-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            STOK MENIPIS
                          </span>
                          <p className="mt-1 font-bold text-amber-950">
                            {item.code} — {item.name}
                          </p>
                          <p className="text-amber-800">Kategori: {item.category}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-extrabold text-amber-800">
                            {item.stock} {item.unit}
                          </p>
                          <p className="text-[11px] text-amber-800">Min: {item.minStock}</p>
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          </section>

          {/* Transaksi Terbaru (Masuk & Keluar) */}
          <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <div className="card overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#EFE6DC] px-5 py-3.5">
                <h3 className="text-sm font-bold text-[#1B1714]">Transaksi Barang Masuk Terbaru</h3>
                <Link to="/barang-masuk" className="text-xs font-semibold text-[#8B572E] hover:underline">
                  Lihat Semua
                </Link>
              </div>
              <div className="divide-y divide-[#F2E9DF]">
                {data?.notifications?.recentStockIn && data.notifications.recentStockIn.length > 0 ? (
                  data.notifications.recentStockIn.map((tx) => (
                    <div key={tx.id} className="flex items-center justify-between px-5 py-3 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#1B1714]">
                          {tx.item.name} <span className="text-[#8C7561]">({tx.item.code})</span>
                        </p>
                        <p className="mt-0.5 text-[#6E5A49]">
                          {tx.transactionNo} • {formatDate(tx.date)} • Penerima: {tx.receiverName}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 font-bold text-emerald-800">
                        +{tx.quantity} {tx.unit}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="px-5 py-8 text-center text-xs text-[#8C7561]">
                    Belum ada transaksi barang masuk.
                  </p>
                )}
              </div>
            </div>

            <div className="card overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#EFE6DC] px-5 py-3.5">
                <h3 className="text-sm font-bold text-[#1B1714]">Transaksi Barang Keluar Terbaru</h3>
                <Link to="/barang-keluar" className="text-xs font-semibold text-[#8B572E] hover:underline">
                  Lihat Semua
                </Link>
              </div>
              <div className="divide-y divide-[#F2E9DF]">
                {data?.notifications?.recentStockOut && data.notifications.recentStockOut.length > 0 ? (
                  data.notifications.recentStockOut.map((tx) => (
                    <div key={tx.id} className="flex items-center justify-between px-5 py-3 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#1B1714]">
                          {tx.item.name} <span className="text-[#8C7561]">({tx.item.code})</span>
                        </p>
                        <p className="mt-0.5 text-[#6E5A49]">
                          {tx.transactionNo} • {formatDate(tx.date)} • Pengambil: {tx.takerName}
                          {tx.busUnitNo ? ` • Unit ${tx.busUnitNo}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 font-bold text-amber-900">
                        -{tx.quantity} {tx.unit}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="px-5 py-8 text-center text-xs text-[#8C7561]">
                    Belum ada transaksi barang keluar.
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Riwayat Aktivitas Gudang Terbaru */}
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#EFE6DC] px-5 py-3.5">
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#1B1714]">
                <Clock className="h-4 w-4 text-[#B07D4F]" />
                Riwayat Aktivitas Gudang Terbaru
              </h3>
              <Link to="/activity-log" className="text-xs font-semibold text-[#8B572E] hover:underline">
                Lihat Activity Log
              </Link>
            </div>
            <div className="divide-y divide-[#F2E9DF]">
              {data?.recentActivities && data.recentActivities.length > 0 ? (
                data.recentActivities.map((act) => (
                  <div key={act.id} className="flex flex-col justify-between gap-1 px-5 py-3 text-xs sm:flex-row sm:items-center">
                    <div>
                      <span className="mr-2 inline-block rounded bg-[#F2E9DF] px-2 py-0.5 text-[10px] font-bold text-[#54331C]">
                        {act.module}
                      </span>
                      <span className="font-semibold text-[#1B1714]">{act.userName}</span>{" "}
                      <span className="text-[#5C4736]">— {act.description}</span>
                    </div>
                    <span className="shrink-0 text-[11px] text-[#8C7561]">
                      {formatDateTime(act.createdAt)}
                    </span>
                  </div>
                ))
              ) : (
                <p className="px-5 py-8 text-center text-xs text-[#8C7561]">
                  Belum ada aktivitas tercatat.
                </p>
              )}
            </div>
          </section>
        </div>
      )}
    </AppShell>
  );
}

function KpiCard({
  title,
  value,
  sub,
  icon,
  accent,
  highlight,
  danger,
  featured,
  href,
}: {
  title: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  accent: string;
  highlight?: boolean;
  danger?: boolean;
  featured?: boolean;
  href: string;
}) {
  return (
    <Link
      to={href}
      className={`group block rounded-2xl border p-4 transition-all duration-200 hover:-translate-y-1 hover:shadow-lg hover:shadow-[#4F3420]/15 ${
        featured
          ? "border-[#8C623E] bg-gradient-to-br from-[#7B5233] via-[#8E6240] to-[#B08359] text-white shadow-md"
          : danger
          ? "card border-red-300 bg-red-50/80"
          : highlight
          ? "card border-amber-300 bg-amber-50/80"
          : "card hover:border-[#CFA276]"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p
            className={`text-xs font-semibold uppercase tracking-wide ${
              featured ? "text-[#F3E2D0]" : "text-[#6E5A49]"
            }`}
          >
            {title}
          </p>
          <p className={`mt-2 text-2xl font-extrabold ${featured ? "text-white" : "text-[#2A1D13]"}`}>
            {value}
          </p>
          <p className={`mt-1 text-xs ${featured ? "text-[#EFE0D0]" : "text-[#8C7561]"}`}>{sub}</p>
        </div>
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-110 ${accent}`}
        >
          {icon}
        </div>
      </div>
      <div
        className={`mt-3 h-1 w-full overflow-hidden rounded-full ${
          featured ? "bg-white/25" : "bg-[#EFE4D7]"
        }`}
      >
        <div
          className={`h-full w-2/3 rounded-full ${
            featured ? "bg-[#F5D7B6]" : danger ? "bg-red-500" : highlight ? "bg-amber-500" : "bg-[#9E7048]"
          }`}
        />
      </div>
    </Link>
  );
}
