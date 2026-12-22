"use client";

import React from "react";
import { X } from "lucide-react";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: "sm" | "md" | "lg" | "xl" | "2xl" | "4xl";
  children: React.ReactNode;
}

const WIDTH_CLASS: Record<NonNullable<ModalProps["maxWidth"]>, string> = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-xl",
  "2xl": "max-w-2xl",
  "4xl": "max-w-4xl",
};

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = "lg",
  children,
}: ModalProps) {
  if (!open) return null;

  return (
    <div className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]">
      <div
        className={`animate-modal-pop flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-[#DFD2C3] bg-white shadow-2xl shadow-black/25 ${WIDTH_CLASS[maxWidth]}`}
      >
        <div className="flex items-start justify-between border-b border-[#EFE6DC] bg-[#FAF6F2] px-6 py-4">
          <div>
            <h3 className="text-lg font-bold text-[#1B1714]">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-[#6E5A49]">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#6E5A49] transition hover:bg-[#EFE6DC] hover:text-[#1B1714]"
            aria-label="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}
