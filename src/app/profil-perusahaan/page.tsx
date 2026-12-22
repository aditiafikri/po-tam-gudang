"use client";

import React, { useEffect, useState } from "react";
import { Building2, Upload, Save, Phone, Mail, Globe, MapPin } from "lucide-react";
import { AppShell, useAuth } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";
import { hasPermission } from "@/lib/rbac";

export default function ProfilPerusahaanPage() {
  return (
    <AppShell
      title="Profil Perusahaan"
      subtitle="Identitas resmi PT Tunas Antarnusa Muda (PO TAM) untuk tampilan sistem dan kop laporan"
    >
      <ProfilPerusahaanContent />
    </AppShell>
  );
}

function ProfilPerusahaanContent() {
  const { user, refreshAuth } = useAuth();
  const { showToast } = useToast();
  const canManage = hasPermission(user?.role, "company_profile:manage");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    companyName: "PT Tunas Antarnusa Muda",
    operationalName: "PO TAM",
    logoPath: "/logo-tam.svg",
    address: "",
    phone: "",
    email: "",
    website: "",
    additionalInfo: "",
  });

  useEffect(() => {
    fetch("/api/company-profile", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.profile) {
          setForm({
            companyName: d.profile.companyName || "",
            operationalName: d.profile.operationalName || "",
            logoPath: d.profile.logoPath || "/logo-tam.svg",
            address: d.profile.address || "",
            phone: d.profile.phone || "",
            email: d.profile.email || "",
            website: d.profile.website || "",
            additionalInfo: d.profile.additionalInfo || "",
          });
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "company");
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Gagal mengunggah logo.", "error");
        return;
      }
      setForm((prev) => ({ ...prev, logoPath: data.url }));
      showToast("Logo perusahaan berhasil diunggah. Klik Simpan untuk menerapkan.");
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/company-profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Gagal memperbarui profil perusahaan.", "error");
        return;
      }
      showToast("Profil perusahaan berhasil diperbarui!");
      await refreshAuth();
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="card p-8 text-center text-sm text-[#8C7561]">Memuat profil perusahaan...</div>;
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      {/* Preview Card */}
      <div className="card overflow-hidden">
        <div className="bg-gradient-to-br from-[#1B1714] via-[#2A211B] to-[#54331C] p-6 text-center text-white">
          <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-2xl bg-white p-2.5 shadow-lg">
            <img
              src={form.logoPath && form.logoPath !== "/logo-tam.svg" ? form.logoPath : "/logo-tam.png"}
              alt="Logo PO TAM"
              className="h-full w-full object-contain"
            />
          </div>
          <p className="mt-4 text-xs font-bold uppercase tracking-[0.2em] text-[#D4A373]">
            {form.operationalName}
          </p>
          <h2 className="mt-1 text-lg font-extrabold">{form.companyName}</h2>
        </div>

        <div className="space-y-3 p-5 text-xs text-[#5C4736]">
          <div className="flex items-start gap-2.5">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#B07D4F]" />
            <span>{form.address || "Alamat belum diisi"}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Phone className="h-4 w-4 shrink-0 text-[#B07D4F]" />
            <span>{form.phone || "-"}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Mail className="h-4 w-4 shrink-0 text-[#B07D4F]" />
            <span>{form.email || "-"}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Globe className="h-4 w-4 shrink-0 text-[#B07D4F]" />
            <span>{form.website || "-"}</span>
          </div>
          {form.additionalInfo && (
            <div className="rounded-xl border border-[#EFE6DC] bg-[#FAF6F2] p-3 text-[#3C2414]">
              {form.additionalInfo}
            </div>
          )}
        </div>
      </div>

      {/* Edit Form */}
      <div className="card p-6 lg:col-span-2">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-[#8B572E]" />
            <h3 className="text-base font-bold text-[#1B1714]">Informasi Profil Perusahaan</h3>
          </div>
          {!canManage && (
            <span className="rounded-full bg-[#F2E9DF] px-3 py-1 text-xs font-semibold text-[#6F4324]">
              Hanya Super Admin yang dapat mengubah
            </span>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label-field">Nama Perusahaan *</label>
              <input
                type="text"
                required
                disabled={!canManage}
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                className="input-field disabled:bg-[#FAF6F2]"
              />
            </div>
            <div>
              <label className="label-field">Nama Operasional *</label>
              <input
                type="text"
                required
                disabled={!canManage}
                value={form.operationalName}
                onChange={(e) => setForm({ ...form, operationalName: e.target.value })}
                className="input-field disabled:bg-[#FAF6F2]"
              />
            </div>

            {canManage && (
              <div className="sm:col-span-2">
                <label className="label-field">Logo Resmi Perusahaan</label>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-[#C6A98B] bg-[#FAF6F2] px-4 py-3 text-xs font-semibold text-[#6F4324] hover:bg-[#F2E9DF]">
                  <Upload className="h-4 w-4" />
                  {uploading ? "Mengunggah Logo..." : "Upload Logo Resmi PO TAM (PNG / JPG / SVG)"}
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,.svg"
                    onChange={handleUploadLogo}
                    className="hidden"
                  />
                </label>
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="label-field">Alamat Perusahaan</label>
              <textarea
                rows={2}
                disabled={!canManage}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="input-field disabled:bg-[#FAF6F2]"
              />
            </div>

            <div>
              <label className="label-field">Nomor Telepon</label>
              <input
                type="text"
                disabled={!canManage}
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="input-field disabled:bg-[#FAF6F2]"
              />
            </div>
            <div>
              <label className="label-field">Email Perusahaan</label>
              <input
                type="email"
                disabled={!canManage}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="input-field disabled:bg-[#FAF6F2]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="label-field">Website Perusahaan (Opsional)</label>
              <input
                type="text"
                disabled={!canManage}
                value={form.website}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
                className="input-field disabled:bg-[#FAF6F2]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="label-field">Informasi Tambahan Perusahaan</label>
              <textarea
                rows={3}
                disabled={!canManage}
                value={form.additionalInfo}
                onChange={(e) => setForm({ ...form, additionalInfo: e.target.value })}
                className="input-field disabled:bg-[#FAF6F2]"
              />
            </div>
          </div>

          {canManage && (
            <div className="flex justify-end border-t border-[#EFE6DC] pt-4">
              <button type="submit" disabled={saving || uploading} className="btn-primary">
                <Save className="h-4 w-4" />
                {saving ? "Menyimpan..." : "Simpan Profil Perusahaan"}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
