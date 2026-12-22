"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Edit2, Power, ShieldCheck, UserCog } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Modal } from "@/components/Modal";
import { useToast } from "@/components/ToastProvider";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, UserRole } from "@/lib/rbac";
import { formatDateTime } from "@/lib/format";

interface UserRow {
  id: number;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt?: string | null;
  createdAt: string;
}

const ROLES: UserRole[] = ["SUPER_ADMIN", "ADMIN_GUDANG", "FOREMAN", "MANAGEMENT"];

export default function ManajemenPenggunaPage() {
  return (
    <AppShell
      title="Manajemen Pengguna & Hak Akses"
      subtitle="Kelola akun pengguna dan pembagian level wewenang Super Admin, Admin Gudang, Foreman, dan Management"
    >
      <ManajemenPenggunaContent />
    </AppShell>
  );
}

function ManajemenPenggunaContent() {
  const { showToast } = useToast();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    username: "",
    email: "",
    fullName: "",
    role: "ADMIN_GUDANG" as UserRole,
    password: "",
  });

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/users", { cache: "no-store" });
      if (res.ok) setUsers((await res.json()).users || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openAdd = () => {
    setEditing(null);
    setForm({ username: "", email: "", fullName: "", role: "ADMIN_GUDANG", password: "" });
    setModalOpen(true);
  };

  const openEdit = (u: UserRow) => {
    setEditing(u);
    setForm({
      username: u.username,
      email: u.email,
      fullName: u.fullName,
      role: u.role,
      password: "",
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(editing ? `/api/users/${editing.id}` : "/api/users", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Gagal menyimpan pengguna.", "error");
        return;
      }
      showToast(editing ? "Akun pengguna diperbarui." : "Pengguna baru berhasil ditambahkan.");
      setModalOpen(false);
      loadUsers();
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (u: UserRow) => {
    const res = await fetch(`/api/users/${u.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !u.isActive }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Gagal mengubah status akun.", "error");
      return;
    }
    showToast(`Status akun ${u.fullName} berhasil diperbarui.`);
    loadUsers();
  };

  return (
    <div className="space-y-5">
      {/* Role Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {ROLES.map((r) => (
          <div key={r} className="card p-4">
            <div className="flex items-center gap-2 text-xs font-bold text-[#6F4324]">
              <ShieldCheck className="h-4 w-4 text-[#B07D4F]" />
              {ROLE_LABELS[r]}
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6E5A49]">{ROLE_DESCRIPTIONS[r]}</p>
          </div>
        ))}
      </div>

      <div className="flex justify-end">
        <button onClick={openAdd} className="btn-primary">
          <Plus className="h-4 w-4" />
          Tambah Pengguna Baru
        </button>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#EAE0D5] bg-[#FAF6F2] text-xs font-bold uppercase tracking-wider text-[#5C4736]">
              <tr>
                <th className="px-4 py-3">Nama Lengkap</th>
                <th className="px-4 py-3">Username &amp; Email</th>
                <th className="px-4 py-3">Level Akses</th>
                <th className="px-4 py-3">Login Terakhir</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2E9DF]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-[#8C7561]">
                    Memuat data pengguna...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center">
                    <UserCog className="mx-auto h-10 w-10 text-[#C6A98B]" />
                    <p className="mt-2 font-semibold text-[#3C2414]">Tidak ada pengguna</p>
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#FAF6F2]/70">
                    <td className="px-4 py-3 font-semibold text-[#1B1714]">{u.fullName}</td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-mono font-bold text-[#6F4324]">{u.username}</p>
                      <p className="text-[#8C7561]">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-[#F2E9DF] px-2.5 py-0.5 text-xs font-bold text-[#54331C]">
                        {ROLE_LABELS[u.role]}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#6E5A49]">
                      {formatDateTime(u.lastLoginAt)}
                    </td>
                    <td className="px-4 py-3">
                      {u.isActive ? (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                          Aktif
                        </span>
                      ) : (
                        <span className="rounded-full bg-gray-200 px-2.5 py-0.5 text-xs font-bold text-gray-700">
                          Nonaktif
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => openEdit(u)}
                          title="Edit / Reset Password"
                          className="rounded-lg p-1.5 text-[#8B572E] hover:bg-[#EFE6DC]"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => toggleActive(u)}
                          title={u.isActive ? "Nonaktifkan Akun" : "Aktifkan Akun"}
                          className={`rounded-lg p-1.5 ${
                            u.isActive
                              ? "text-red-700 hover:bg-red-50"
                              : "text-emerald-700 hover:bg-emerald-50"
                          }`}
                        >
                          <Power className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Pengguna (${editing.username})` : "Tambah Pengguna Baru"}
        maxWidth="md"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="label-field">Nama Lengkap *</label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="input-field"
            />
          </div>
          {!editing && (
            <div>
              <label className="label-field">Username *</label>
              <input
                type="text"
                required
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                className="input-field"
              />
            </div>
          )}
          <div>
            <label className="label-field">Email *</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="input-field"
            />
          </div>
          <div>
            <label className="label-field">Level Hak Akses *</label>
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
              className="input-field"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-[#6E5A49]">{ROLE_DESCRIPTIONS[form.role]}</p>
          </div>
          <div>
            <label className="label-field">
              {editing ? "Kata Sandi Baru (Kosongkan jika tidak diubah)" : "Kata Sandi *"}
            </label>
            <input
              type="password"
              required={!editing}
              minLength={6}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="Minimal 6 karakter"
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-[#EFE6DC] pt-4">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Batal
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? "Menyimpan..." : "Simpan Pengguna"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
