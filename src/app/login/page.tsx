"use client";

import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Lock, User, Eye, EyeOff, Warehouse, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

interface CompanyProfile {
  companyName: string;
  operationalName: string;
  logoPath?: string | null;
}

export default function LoginPage() {
  const navigate = useNavigate();
  const { refreshAuth } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [company, setCompany] = useState<CompanyProfile | null>(null);

  useEffect(() => {
    fetch("/api/company-profile")
      .then((r) => r.json())
      .then((d) => {
        if (d.profile) setCompany(d.profile);
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login gagal. Periksa kembali kredensial Anda.");
        return;
      }
      await refreshAuth();
      navigate("/dashboard", { replace: true });
    } catch {
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#12100E]">
      {/* Left Brand Panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#1B1714] via-[#2A211B] to-[#3C2414] p-12 text-white lg:flex lg:w-1/2">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-[#B07D4F]/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-96 w-96 rounded-full bg-[#8B572E]/20 blur-3xl" />

        <div className="relative z-10 flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white p-2 shadow-lg">
            <img
              src={company?.logoPath && company.logoPath !== "/logo-tam.svg" ? company.logoPath : "/logo-tam.png"}
              alt="Logo PO TAM"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D4A373]">
              {company?.operationalName || "PO TAM"}
            </p>
            <h2 className="text-lg font-extrabold tracking-tight text-white">
              {company?.companyName || "PT Tunas Antarnusa Muda"}
            </h2>
          </div>
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#B07D4F]/40 bg-[#B07D4F]/10 px-3.5 py-1.5 text-xs font-semibold text-[#D4A373]">
            <Warehouse className="h-4 w-4" />
            Sistem Inventaris &amp; Opname Gudang Terpadu
          </div>
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-white">
            TAM WAREHOUSE MANAGEMENT SYSTEM
          </h1>
          <p className="text-sm leading-relaxed text-[#D4C6B8]">
            Platform manajemen stok sparepart armada bus, pencatatan transaksi barang masuk
            dan keluar secara real-time, kontrol stok minimum, serta opname stok fisik dengan
            persetujuan berjenjang untuk bagian gudang, mekanik, foreman, dan management.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-2">
            {[
              "Akurasi Stok Real-Time",
              "Kontrol Stok Anti-Minus",
              "Opname & Persetujuan",
              "Laporan Excel & PDF",
            ].map((feat) => (
              <div
                key={feat}
                className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-xs font-medium text-[#EFE6DC]"
              >
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#D4A373]" />
                {feat}
              </div>
            ))}
          </div>
        </div>

        <p className="relative z-10 text-xs text-[#9C8B7A]">
          &copy; {new Date().getFullYear()} {company?.companyName || "PT Tunas Antarnusa Muda"} (
          {company?.operationalName || "PO TAM"}). Seluruh hak cipta dilindungi.
        </p>
      </div>

      {/* Right Login Form Panel */}
      <div className="tam-canvas flex flex-1 flex-col items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          {/* Mobile Brand Header */}
          <div className="mb-8 flex flex-col items-center text-center lg:hidden">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white p-2 shadow-md">
              <img
                src={company?.logoPath && company.logoPath !== "/logo-tam.svg" ? company.logoPath : "/logo-tam.png"}
                alt="Logo PO TAM"
                className="h-full w-full object-contain"
              />
            </div>
            <p className="mt-3 text-xs font-bold uppercase tracking-widest text-[#8B572E]">
              {company?.companyName || "PT Tunas Antarnusa Muda"} ({company?.operationalName || "PO TAM"})
            </p>
            <h1 className="mt-1 text-xl font-extrabold text-[#1B1714]">
              TAM WAREHOUSE MANAGEMENT SYSTEM
            </h1>
          </div>

          <div className="rounded-2xl border border-[#E6DACB] bg-white p-8 shadow-xl shadow-[#3C2414]/5">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-[#1B1714]">Masuk ke Sistem</h2>
              <p className="mt-1 text-sm text-[#6E5A49]">
                Silakan masukkan username atau email serta kata sandi akun Anda.
              </p>
            </div>

            {error && (
              <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="label-field">Username atau Email</label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C7561]" />
                  <input
                    type="text"
                    required
                    autoFocus
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Contoh: superadmin"
                    className="input-field pl-10"
                  />
                </div>
              </div>

              <div>
                <label className="label-field">Kata Sandi</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8C7561]" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    className="input-field pl-10 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8C7561] hover:text-[#3C2414]"
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-primary mt-2 w-full py-2.5 text-sm"
              >
                {loading ? "Memverifikasi..." : "Masuk ke Dashboard"}
              </button>
            </form>

            <div className="mt-6 rounded-xl border border-[#EFE6DC] bg-[#FAF6F2] p-3.5 text-xs text-[#6E5A49]">
              <p className="font-semibold text-[#3C2414]">Informasi Akses Awal:</p>
              <p className="mt-1">
                Hubungi Super Admin jika Anda belum memiliki akun atau lupa kata sandi.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
