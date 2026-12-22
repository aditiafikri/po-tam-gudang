"use client";

import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Lock, Mail, Eye, EyeOff, LogIn } from "lucide-react";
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

  const logoSrc =
    company?.logoPath && company.logoPath !== "/logo-tam.svg"
      ? company.logoPath
      : "/logo-tam.png";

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
        setError(data.error || "Login gagal. Periksa kembali akun Anda.");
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
    <div className="tam-canvas relative flex min-h-screen items-center justify-center overflow-hidden p-4 sm:p-6">
      {/* Watermark Logo PO TAM di pojok kiri atas & kanan bawah */}
      <img
        src={logoSrc}
        alt=""
        aria-hidden="true"
        className="pointer-events-none fixed -left-6 -top-6 h-48 w-48 select-none object-contain opacity-[0.12] grayscale"
      />
      <img
        src={logoSrc}
        alt=""
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-10 -right-8 h-64 w-64 select-none object-contain opacity-[0.14] grayscale"
      />

      {/* Centered Modern Split Card */}
      <div className="animate-modal-pop relative z-10 flex w-full max-w-[780px] flex-col overflow-hidden rounded-3xl bg-white shadow-2xl shadow-[#4F3420]/20 md:flex-row">
        {/* Left Brown-Bronze Brand Panel */}
        <div className="relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#6B472B] via-[#8B613F] to-[#C2966C] p-8 text-white md:w-[44%] md:p-9">
          {/* Subtle decorative wave curves */}
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full opacity-15"
            viewBox="0 0 400 400"
            fill="none"
            preserveAspectRatio="none"
          >
            <path d="M-20 110 C 120 70, 240 160, 420 100" stroke="white" strokeWidth="1.2" />
            <path d="M-20 260 C 140 210, 260 310, 420 250" stroke="white" strokeWidth="1.2" />
          </svg>

          {/* Subtle Watermark inside brown card */}
          <img
            src={logoSrc}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-8 -right-6 h-44 w-44 select-none object-contain opacity-[0.12] brightness-0"
          />

          {/* Top Official Label */}
          <div className="relative z-10 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em] text-[#F5E4D3]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#F5D7B6]" />
            {company?.operationalName || "PO TAM"} OFFICIAL
          </div>

          {/* Center Logo & System Title */}
          <div className="relative z-10 my-8 md:my-10">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white p-2 shadow-lg shadow-black/15">
              <img src={logoSrc} alt="Logo PO TAM" className="h-full w-full object-contain" />
            </div>

            <h1 className="mt-5 text-2xl font-extrabold leading-tight tracking-tight text-white">
              WAREHOUSE
              <span className="block text-[#F5D7B6]">SYSTEM</span>
            </h1>

            <div className="mt-3 h-0.5 w-9 rounded-full bg-white/60" />

            <p className="mt-3 text-xs font-medium text-[#F3E2D0]">
              {company?.companyName || "PT Tunas Antarnusa Muda"}
            </p>
          </div>

          {/* Bottom Copyright */}
          <p className="relative z-10 text-[11px] text-[#EFE0D0]/85">
            &copy; {new Date().getFullYear()} {company?.companyName || "PO Tunas Antarnusa Muda"}
          </p>
        </div>

        {/* Right Minimalist White Form Panel */}
        <div className="flex flex-1 flex-col justify-center bg-white p-8 sm:p-10 md:w-[56%]">
          <div className="mb-6">
            <h2 className="text-2xl font-extrabold tracking-tight text-[#2A1D13]">
              Selamat Datang
            </h2>
            <p className="mt-1 text-xs text-[#7E6854]">
              Masuk menggunakan akun Anda untuk melanjutkan.
            </p>
          </div>

          {error && (
            <div className="animate-fade-in mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.12em] text-[#6B503B]">
                Username atau Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9B8773]" />
                <input
                  type="text"
                  required
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="superadmin atau email@potam.co.id"
                  className="w-full rounded-xl border border-[#DFCEBC] bg-[#F7F3EE]/70 py-2.5 pl-10 pr-3.5 text-sm text-[#2A1D13] placeholder-[#A4907C] transition focus:border-[#8B572E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D5A87C]/40"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.12em] text-[#6B503B]">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9B8773]" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="w-full rounded-xl border border-[#DFCEBC] bg-[#F7F3EE]/70 py-2.5 pl-10 pr-10 text-sm text-[#2A1D13] placeholder-[#A4907C] transition focus:border-[#8B572E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#D5A87C]/40"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#9B8773] transition hover:text-[#4A311D]"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#785032] via-[#986B46] to-[#BE9166] py-2.5 text-sm font-bold text-white shadow-md shadow-[#5E3B21]/20 transition-all duration-150 hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" />
              {loading ? "Memproses..." : "Masuk"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
