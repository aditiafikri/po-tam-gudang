import React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "@/components/AuthProvider";
import { ToastProvider } from "@/components/ToastProvider";
import LoginPage from "@/app/login/page";
import DashboardPage from "@/app/dashboard/page";
import StokBarangPage from "@/app/stok-barang/page";
import BarangMasukPage from "@/app/barang-masuk/page";
import BarangKeluarPage from "@/app/barang-keluar/page";
import DataPengambilPage from "@/app/data-pengambil/page";
import SumberBarangPage from "@/app/sumber-barang/page";
import OpnameStokPage from "@/app/opname-stok/page";
import LaporanPage from "@/app/laporan/page";
import ActivityLogPage from "@/app/activity-log/page";
import ProfilPerusahaanPage from "@/app/profil-perusahaan/page";
import ManajemenPenggunaPage from "@/app/manajemen-pengguna/page";
import PengaturanPage from "@/app/pengaturan/page";

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/stok-barang" element={<StokBarangPage />} />
          <Route path="/barang-masuk" element={<BarangMasukPage />} />
          <Route path="/barang-keluar" element={<BarangKeluarPage />} />
          <Route path="/data-armada" element={<DataPengambilPage />} />
          <Route path="/data-pengambil" element={<Navigate to="/data-armada" replace />} />
          <Route path="/sumber-barang" element={<SumberBarangPage />} />
          <Route path="/opname-stok" element={<OpnameStokPage />} />
          <Route path="/laporan" element={<LaporanPage />} />
          <Route path="/activity-log" element={<ActivityLogPage />} />
          <Route path="/profil-perusahaan" element={<ProfilPerusahaanPage />} />
          <Route path="/manajemen-pengguna" element={<ManajemenPenggunaPage />} />
          <Route path="/pengaturan" element={<PengaturanPage />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </ToastProvider>
    </AuthProvider>
  );
}
