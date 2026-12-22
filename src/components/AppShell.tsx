"use client";

import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Package,
  ArrowDownToLine,
  ArrowUpFromLine,
  Bus,
  Truck,
  ClipboardCheck,
  FileBarChart2,
  History,
  Building2,
  UserCog,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { hasPermission, Permission, ROLE_LABELS } from "@/lib/rbac";
import { useAuth, AuthUser, CompanyInfo } from "@/components/AuthProvider";

export { useAuth };
export type { AuthUser, CompanyInfo };

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  permission: Permission;
  children?: NavItem[];
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: "MENU UTAMA",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, permission: "dashboard:view" },
    ],
  },
  {
    title: "OPERASIONAL GUDANG",
    items: [
      {
        label: "Stok Barang",
        href: "/stok-barang",
        icon: Package,
        permission: "items:view",
        children: [
          { label: "Barang Masuk", href: "/barang-masuk", icon: ArrowDownToLine, permission: "stock_in:view" },
          { label: "Barang Keluar", href: "/barang-keluar", icon: ArrowUpFromLine, permission: "stock_out:view" },
        ],
      },
      { label: "Data Armada", href: "/data-armada", icon: Bus, permission: "employees:view" },
      { label: "Sumber Barang", href: "/sumber-barang", icon: Truck, permission: "sources:view" },
      { label: "Opname Stok", href: "/opname-stok", icon: ClipboardCheck, permission: "opname:view" },
    ],
  },
  {
    title: "LAPORAN & AUDIT",
    items: [
      { label: "Laporan", href: "/laporan", icon: FileBarChart2, permission: "reports:view" },
      { label: "Riwayat Aktivitas", href: "/activity-log", icon: History, permission: "activity_logs:view" },
    ],
  },
  {
    title: "ADMINISTRASI",
    items: [
      { label: "Profil Perusahaan", href: "/profil-perusahaan", icon: Building2, permission: "company_profile:view" },
      { label: "Manajemen Pengguna", href: "/manajemen-pengguna", icon: UserCog, permission: "users:manage" },
      { label: "Pengaturan", href: "/pengaturan", icon: Settings, permission: "settings:manage" },
    ],
  },
];

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, company, loading, clearAuth } = useAuth();
  const isStockRoute =
    pathname.startsWith("/stok-barang") ||
    pathname.startsWith("/barang-masuk") ||
    pathname.startsWith("/barang-keluar");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [stockMenuOpen, setStockMenuOpen] = useState(isStockRoute);

  useEffect(() => {
    setStockMenuOpen(isStockRoute);
  }, [isStockRoute]);

  useEffect(() => {
    if (!loading && !user) {
      navigate("/login", { replace: true });
    }
  }, [loading, user, navigate]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    clearAuth();
    navigate("/login", { replace: true });
  };

  if (loading || !user) {
    return (
      <div className="tam-canvas flex min-h-screen items-center justify-center">
        <div className="text-center">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-[#7B5233] border-t-transparent" />
          <p className="mt-3 text-xs font-semibold text-[#5C4330]">Memuat TAM WMS...</p>
        </div>
      </div>
    );
  }

  const logoSrc =
    company?.logoPath && company.logoPath !== "/logo-tam.svg"
      ? company.logoPath
      : "/logo-tam.png";

  const renderSidebar = (isMobile = false) => {
    const isMini = !isMobile && collapsed;
    return (
      <div className="relative flex h-full flex-col overflow-hidden bg-gradient-to-b from-[#745136] via-[#68472E] to-[#5A3C26] text-[#F5ECE2] shadow-xl shadow-[#3B2514]/25">
        {/* Watermark Logo PO TAM transparan di background sidebar */}
        {!isMini && (
          <img
            src={logoSrc}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-24 z-0 h-56 w-56 -translate-x-1/2 select-none object-contain opacity-[0.11] brightness-0"
          />
        )}

        {/* Brand Header */}
        <div className="relative z-10 flex items-center gap-3 border-b border-white/10 px-4 py-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white p-1.5 shadow-md ring-2 ring-[#D8A979]/35 transition-transform duration-200 hover:scale-105">
            <img src={logoSrc} alt="Logo PO TAM" className="h-full w-full object-contain" />
          </div>
          {!isMini && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-extrabold tracking-wide text-white">
                {company?.operationalName || "PO TAM"}
              </p>
              <p className="truncate text-[11px] font-medium text-[#E5CFAF]">
                {company?.companyName || "Tunas Antarnusa Muda"}
              </p>
            </div>
          )}
          {isMobile && (
            <button
              onClick={() => setMobileOpen(false)}
              className="rounded-lg p-1 text-[#E6D4C2] hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Grouped Navigation with Smooth Animations */}
        <nav className="relative z-10 flex-1 space-y-4 overflow-y-auto px-3 py-4">
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter((item) =>
              hasPermission(user.role, item.permission)
            );
            if (visibleItems.length === 0) return null;
            return (
              <div key={group.title}>
                {!isMini && (
                  <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-[#D9B896]/85">
                    {group.title}
                  </p>
                )}
                <div className="space-y-1">
                  {visibleItems.map((item) => {
                    const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                    const Icon = item.icon;
                    const visibleChildren = (item.children || []).filter((c) =>
                      hasPermission(user.role, c.permission)
                    );
                    const hasChildren = visibleChildren.length > 0;
                    const childActive = visibleChildren.some(
                      (c) => pathname === c.href || pathname.startsWith(`${c.href}/`)
                    );

                    return (
                      <div key={item.href}>
                        <Link
                          to={item.href}
                          title={isMini ? item.label : undefined}
                          onClick={() => {
                            setMobileOpen(false);
                            if (hasChildren) {
                              setStockMenuOpen((v) => (active ? !v : true));
                            }
                          }}
                          className={`group flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition-all duration-200 active:scale-[0.98] ${
                            isMini ? "justify-center px-2" : ""
                          } ${
                            active
                              ? "bg-[#D8A979] text-[#2A180B] shadow-md shadow-black/20"
                              : childActive
                              ? "bg-white/15 text-white"
                              : "text-[#F3E6D8] hover:translate-x-1 hover:bg-white/10 hover:text-white"
                          }`}
                        >
                          <Icon
                            className={`h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                              active ? "text-[#2A180B]" : "text-[#E5B77E] group-hover:text-[#F4D0A0]"
                            }`}
                          />
                          {!isMini && <span className="truncate">{item.label}</span>}
                        </Link>

                        {hasChildren && !isMini && (
                          <div
                            className={`grid transition-all duration-300 ease-out ${
                              stockMenuOpen
                                ? "mt-1.5 grid-rows-[1fr] opacity-100"
                                : "grid-rows-[0fr] opacity-0"
                            }`}
                          >
                            <div className="overflow-hidden">
                              <div className="ml-5 space-y-1 border-l border-[#E5B77E]/30 pl-3 py-0.5">
                                {visibleChildren.map((child) => {
                                  const cActive =
                                    pathname === child.href || pathname.startsWith(`${child.href}/`);
                                  const ChildIcon = child.icon;
                                  return (
                                    <Link
                                      key={child.href}
                                      to={child.href}
                                      onClick={() => setMobileOpen(false)}
                                      className={`group flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all duration-200 active:scale-[0.98] ${
                                        cActive
                                          ? "bg-[#D8A979] text-[#2A180B] shadow-sm"
                                          : "text-[#EADACA] hover:translate-x-1 hover:bg-white/10 hover:text-white"
                                      }`}
                                    >
                                      <ChildIcon
                                        className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                                          cActive
                                            ? "text-[#2A180B]"
                                            : "text-[#E5B77E] group-hover:text-[#F4D0A0]"
                                        }`}
                                      />
                                      <span className="truncate">{child.label}</span>
                                    </Link>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Bottom User Card + Logout + Ciutkan Menu */}
        <div className="relative z-10 space-y-2 border-t border-white/10 p-3">
          {!isMini && (
            <div className="rounded-xl border border-white/15 bg-black/10 px-3.5 py-2.5 transition-colors hover:bg-black/15">
              <p className="truncate text-xs font-bold text-white">{user.fullName}</p>
              <p className="truncate text-[11px] text-[#E2C6A6]">{ROLE_LABELS[user.role]}</p>
            </div>
          )}

          <button
            onClick={handleLogout}
            title="Logout"
            className={`group flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#F4B4AE] transition-all duration-150 hover:translate-x-1 hover:bg-red-950/35 hover:text-red-200 ${
              isMini ? "justify-center px-2" : ""
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-110" />
            {!isMini && <span>Logout</span>}
          </button>

          {!isMobile && (
            <button
              onClick={() => setCollapsed((v) => !v)}
              className={`flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-black/10 px-3 py-2 text-xs font-semibold text-[#E8D2BA] transition-all duration-150 hover:bg-white/10 hover:text-white active:scale-[0.98] ${
                isMini ? "px-2" : ""
              }`}
            >
              {isMini ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <>
                  <ChevronLeft className="h-4 w-4" />
                  <span>Ciutkan Menu</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="tam-canvas relative flex min-h-screen overflow-x-hidden">
      {/* Subtle PO TAM Watermark on bottom-right */}
      <img
        src={logoSrc}
        alt=""
        aria-hidden="true"
        className="no-print pointer-events-none fixed bottom-[-30px] right-[-20px] z-0 h-80 w-80 select-none opacity-[0.05] grayscale"
      />

      {/* Desktop Sidebar */}
      <aside
        className={`no-print hidden shrink-0 transition-all duration-200 lg:fixed lg:inset-y-0 lg:z-40 lg:block ${
          collapsed ? "w-[76px]" : "w-60"
        }`}
      >
        {renderSidebar(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-64 max-w-[82vw]">{renderSidebar(true)}</div>
        </div>
      )}

      {/* Main Content */}
      <div
        className={`relative z-10 flex min-w-0 flex-1 flex-col transition-all duration-200 ${
          collapsed ? "lg:pl-[76px]" : "lg:pl-60"
        }`}
      >
        {/* Top Header — Full Width Running Text */}
        <header className="no-print sticky top-0 z-30 flex items-center gap-3 border-b border-[#DFCEBC] bg-[#FAF6F0]/95 px-4 py-3 shadow-sm shadow-[#523520]/[0.04] sm:px-6">
          <button
            onClick={() => setMobileOpen(true)}
            className="shrink-0 rounded-lg border border-[#DECBB7] bg-white p-1.5 text-[#4A311D] hover:bg-[#FAF6F2] lg:hidden"
            aria-label="Buka menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0 flex-1 overflow-hidden">
            <div className="animate-marquee text-sm font-bold tracking-wide text-[#5C3B22]">
              Selamat Datang di Sistem Warehouse {company?.companyName || "PT Tunas Antarnusa Muda"} (
              {company?.operationalName || "PO TAM"}) &nbsp;&nbsp;•&nbsp;&nbsp; Sistem Manajemen
              Inventaris, Transaksi Gudang &amp; Opname Stok Armada Terpadu
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="animate-fade-in-up flex-1 p-4 sm:p-6">
          {(title || actions) && (
            <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                {title && (
                  <h1 className="text-2xl font-extrabold tracking-tight text-[#2A1D13] sm:text-3xl">
                    {title}
                  </h1>
                )}
                {subtitle && (
                  <p className="mt-0.5 text-xs font-medium text-[#6B503B] sm:text-sm">
                    {subtitle}
                  </p>
                )}
              </div>
              {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
