import { prisma } from "@/lib/prisma";

function getYearMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}${m}`;
}

export async function generateItemCode(categoryId: number): Promise<string> {
  const category = await prisma.category.findUnique({ where: { id: categoryId } });
  const prefixSetting = await prisma.systemSetting.findUnique({
    where: { key: "item_code_prefix" },
  });
  const basePrefix = (prefixSetting?.value || "TAM").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const catPrefix = (category?.codePrefix || "BRG").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const fullPrefix = `${basePrefix}-${catPrefix}-`;

  const lastItem = await prisma.item.findFirst({
    where: { code: { startsWith: fullPrefix } },
    orderBy: { code: "desc" },
    select: { code: true },
  });

  let nextNum = 1;
  if (lastItem) {
    const parts = lastItem.code.split("-");
    const num = parseInt(parts[parts.length - 1], 10);
    if (!isNaN(num)) nextNum = num + 1;
  }

  return `${fullPrefix}${String(nextNum).padStart(4, "0")}`;
}

export async function generateStockInNo(): Promise<string> {
  const ym = getYearMonth();
  const prefix = `MSK-${ym}-`;
  const last = await prisma.stockIn.findFirst({
    where: { transactionNo: { startsWith: prefix } },
    orderBy: { transactionNo: "desc" },
    select: { transactionNo: true },
  });
  let nextNum = 1;
  if (last) {
    const num = parseInt(last.transactionNo.slice(prefix.length), 10);
    if (!isNaN(num)) nextNum = num + 1;
  }
  return `${prefix}${String(nextNum).padStart(4, "0")}`;
}

export async function generateStockOutNo(): Promise<string> {
  const ym = getYearMonth();
  const prefix = `KLR-${ym}-`;
  const last = await prisma.stockOut.findFirst({
    where: { transactionNo: { startsWith: prefix } },
    orderBy: { transactionNo: "desc" },
    select: { transactionNo: true },
  });
  let nextNum = 1;
  if (last) {
    const num = parseInt(last.transactionNo.slice(prefix.length), 10);
    if (!isNaN(num)) nextNum = num + 1;
  }
  return `${prefix}${String(nextNum).padStart(4, "0")}`;
}

export async function generateOpnameNo(): Promise<string> {
  const ym = getYearMonth();
  const prefix = `OPN-${ym}-`;
  const last = await prisma.stockOpname.findFirst({
    where: { opnameNo: { startsWith: prefix } },
    orderBy: { opnameNo: "desc" },
    select: { opnameNo: true },
  });
  let nextNum = 1;
  if (last) {
    const num = parseInt(last.opnameNo.slice(prefix.length), 10);
    if (!isNaN(num)) nextNum = num + 1;
  }
  return `${prefix}${String(nextNum).padStart(4, "0")}`;
}

export async function generateArmadaCode(): Promise<string> {
  const prefix = "ARM-";
  const last = await prisma.armada.findFirst({
    where: { code: { startsWith: prefix } },
    orderBy: { code: "desc" },
    select: { code: true },
  });
  let nextNum = 1;
  if (last) {
    const num = parseInt(last.code.slice(prefix.length), 10);
    if (!isNaN(num)) nextNum = num + 1;
  }
  return `${prefix}${String(nextNum).padStart(4, "0")}`;
}

export async function generateEmployeeCode(): Promise<string> {
  const prefix = "PGM-";
  const last = await prisma.employee.findFirst({
    where: { code: { startsWith: prefix } },
    orderBy: { code: "desc" },
    select: { code: true },
  });
  let nextNum = 1;
  if (last) {
    const num = parseInt(last.code.slice(prefix.length), 10);
    if (!isNaN(num)) nextNum = num + 1;
  }
  return `${prefix}${String(nextNum).padStart(4, "0")}`;
}

export async function generateSourceCode(): Promise<string> {
  const prefix = "SMB-";
  const last = await prisma.stockSource.findFirst({
    where: { code: { startsWith: prefix } },
    orderBy: { code: "desc" },
    select: { code: true },
  });
  let nextNum = 1;
  if (last) {
    const num = parseInt(last.code.slice(prefix.length), 10);
    if (!isNaN(num)) nextNum = num + 1;
  }
  return `${prefix}${String(nextNum).padStart(4, "0")}`;
}
