"use client";

import { Layers } from "lucide-react";
import { StockItemsPage, type StockItemsPageConfig } from "@/components/StockItemsPage";

const CONFIG: StockItemsPageConfig = {
  itemType: "RAW_MATERIAL",
  noun: "Raw Material",
  nounPlural: "Raw Materials",
  apiPath: "/api/inventory/raw-materials",
  idPrefix: "raw-material",
  icon: Layers,
  subtitle: "Manage raw material stock items, reorder levels, and standard costs.",
  costLabel: "Standard Cost",
  showMaterialTypeAndGrade: true,
  codeLabel: "Material Code",
  nameLabel: "Material Name",
  tone: "amber",
};

export default function RawMaterialsPage() {
  return <StockItemsPage config={CONFIG} />;
}
