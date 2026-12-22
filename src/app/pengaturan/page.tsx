"use client";

import React, { useEffect, useState } from "react";
import { Download, Save, Database, Settings as SettingsIcon } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";

interface SystemStats {
  users: number;
  categories: number;
  items: number;
  stockIn: number;
  stockOut: number;
  opnames: number;
  logs: number;
}

export default function PengaturanPage() {
  return (
    <AppShell
      title="Pengaturan Sistem & Backup"
      subtitle="Konfigurasi kode otomatis, backup database berkala, dan informasi penyimpanan"
    >
      <PengaturanContent />
    </AppShell>
  );
}

function PengaturanContent() {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<Record<string, string>>({
    item_code_prefix: "TAM",
    default_min_stock: "5",
    low_stock_alert_enabled: "true",
    require_opname_approval: "true",
  });
  const [stats, setStats] = useState<SystemStats | null>(null);

  useEffect(() => {
    fetch("/api/settings", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.settings) setSettings((prev) => ({ ...prev, ...d.settings }));
        if (d.stats) setStats(d.stats);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings }),
      });
      if (!res.ok) {
        showToast("Gagal menyimpan pengaturan.", "error");
        return;
      }
      showToast("Pengaturan sistem berhasil disimpan.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="card p-8 text-center text-sm text-[#8C7561]">Memuat pengaturan...</div>;
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      {/* System Configuration */}
      <div className="card p-6 lg:col-span-2">
        <div className="mb-5 flex items-center gap-2">
          <SettingsIcon className="h-5 w-5 text-[#8B572E]" />
          <h3 className="text-base font-bold text-[#1B1714]">Konfigurasi Inventaris</h3>
        </div>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-field">Prefix Kode Barang Otomatis</label>
              <input
                type="text"
                maxLength={6}
                value={settings.item_code_prefix || "TAM"}
                onChange={(e) =>
                  setSettings({ ...settings, item_code_prefix: e.target.value.toUpperCase() })
                }
                className="input-field"
              />
              <p className="mt-1 text-[11px] text-[#8C7561]">
                Format kode: {settings.item_code_prefix || "TAM"}-[KATEGORI]-0001
              </p>
            </div>
            <div>
              <label className="label-field">Stok Minimum Bawaan</label>
              <input
                type="number"
                min={0}
                value={settings.default_min_stock || "5"}
                onChange={(e) => setSettings({ ...settings, default_min_stock: e.target.value })}
                className="input-field"
              />
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-[#EFE6DC] bg-[#FAF6F2] p-4 text-xs">
            <label className="flex items-center gap-2.5 font-semibold text-[#1B1714]">
              <input
                type="checkbox"
                checked={settings.low_stock_alert_enabled === "true"}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    low_stock_alert_enabled: e.target.checked ? "true" : "false",
                  })
                }
              />
              Aktifkan peringatan otomatis stok minimum &amp; stok habis di Dashboard
            </label>
            <label className="flex items-center gap-2.5 font-semibold text-[#1B1714]">
              <input
                type="checkbox"
                checked={settings.require_opname_approval === "true"}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    require_opname_approval: e.target.checked ? "true" : "false",
                  })
                }
              />
              Wajibkan persetujuan Management / Super Admin sebelum hasil opname mengubah stok
            </label>
          </div>

          <div className="flex justify-end border-t border-[#EFE6DC] pt-4">
            <button type="submit" disabled={saving} className="btn-primary">
              <Save className="h-4 w-4" />
              {saving ? "Menyimpan..." : "Simpan Pengaturan"}
            </button>
          </div>
        </form>
      </div>

      {/* Backup & Database Info */}
      <div className="space-y-5">
        <div className="card p-5">
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-[#8B572E]" />
            <h3 className="text-base font-bold text-[#1B1714]">Backup Data Gudang</h3>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#6E5A49]">
            Unduh salinan lengkap seluruh data barang, stok, transaksi masuk/keluar, opname,
            dan log aktivitas dalam format JSON sebagai arsip cadangan berkala.
          </p>
          <a
            href="/api/settings/backup"
            className="btn-bronze mt-4 w-full"
          >
            <Download className="h-4 w-4" />
            Unduh Backup Database (JSON)
          </a>

          {stats && (
            <div className="mt-5 grid grid-cols-2 gap-2 border-t border-[#EFE6DC] pt-4 text-xs">
              <StatRow label="Pengguna" value={stats.users} />
              <StatRow label="Kategori" value={stats.categories} />
              <StatRow label="Jenis Barang" value={stats.items} />
              <StatRow label="Barang Masuk" value={stats.stockIn} />
              <StatRow label="Barang Keluar" value={stats.stockOut} />
              <StatRow label="Opname Stok" value={stats.opnames} />
              <StatRow label="Activity Log" value={stats.logs} />
            </div>
          )}
        </div>

        <div className="card p-5 text-xs text-[#5C4736]">
          <p className="font-bold text-[#1B1714]">Koneksi Database Online (MySQL / PostgreSQL)</p>
          <p className="mt-1.5 leading-relaxed">
            Sistem menggunakan Prisma ORM. Untuk deployment multi-cabang/cloud, cukup ubah{" "}
            <code className="rounded bg-[#F2E9DF] px-1 py-0.5 font-mono">provider</code> di{" "}
            <code className="rounded bg-[#F2E9DF] px-1 py-0.5 font-mono">prisma/schema.prisma</code>{" "}
            ke MySQL/PostgreSQL dan arahkan{" "}
            <code className="rounded bg-[#F2E9DF] px-1 py-0.5 font-mono">DATABASE_URL</code> di{" "}
            <code className="rounded bg-[#F2E9DF] px-1 py-0.5 font-mono">.env</code> ke server
            database online Anda.
          </p>
        </div>
      </div>
    </div>
  );
}

function StatRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between rounded-lg bg-[#FAF6F2] px-2.5 py-1.5">
      <span className="text-[#6E5A49]">{label}</span>
      <strong className="text-[#1B1714]">{value}</strong>
    </div>
  );
}
