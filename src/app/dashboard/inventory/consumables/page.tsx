"use client";

import { Droplet } from "lucide-react";
import { StockItemsPage, type StockItemsPageConfig } from "@/components/StockItemsPage";

const CONFIG: StockItemsPageConfig = {
  itemType: "CONSUMABLE",
  noun: "Consumable",
  nounPlural: "Consumables",
  apiPath: "/api/inventory/consumables",
  idPrefix: "consumable",
  icon: Droplet,
  subtitle: "Manage consumable stock items, reorder levels, and unit costs.",
  costLabel: "Unit Cost",
  showMaterialTypeAndGrade: false,
  codeLabel: "Consumable Code",
  nameLabel: "Consumable Name",
  tone: "sky",
};

export default function ConsumablesPage() {
  return <StockItemsPage config={CONFIG} />;
}
