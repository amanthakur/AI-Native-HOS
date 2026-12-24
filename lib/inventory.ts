import type { Product } from "@/types";
import { daysBetween, today } from "@/lib/utils/dates";

export type StockStatus = "In stock" | "Low stock" | "Out of stock";
export const EXPIRY_WINDOW = 60;

export const stockStatus = (p: Product): StockStatus => (p.quantity === 0 ? "Out of stock" : p.quantity < p.reorderLevel ? "Low stock" : "In stock");
export const daysToExpiry = (p: Product) => daysBetween(today(), p.expiry);
export const isExpiring = (p: Product) => p.quantity > 0 && daysToExpiry(p) <= EXPIRY_WINDOW;
export const stockValue = (p: Product) => p.quantity * p.purchasePrice;
