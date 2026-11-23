"use client";
import { customConfirm } from "@/lib/customConfirm";
import { toast as hotToast } from "react-hot-toast";

import React, { useState, useEffect, useTransition } from "react";
import Link from "next/link";
import { Factory, Plus } from "lucide-react";
import { buttonClass } from "@/components/form-ui";
import { ProfileList, ProfilePageHeader, type ProfileRow } from "@/components/master-profile/ProfileParts";
import { getSupplierProfiles, toggleSupplierStatus, deleteSupplierProfile } from "./actions";

interface SupplierSummary {
  id: string;
  supplierCode: string;
  supplierName: string;
  remarks: string | null;
  status: string;
  _count: { contactPersons: number; addresses: number };
}

type SupplierRow = ProfileRow & { remarks: string | null };

const BASE = "/dashboard/admin/master-profile/supplier";

export default function SupplierProfilePage() {
  const [suppliers, setSuppliers] = useState<SupplierSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const loadSuppliers = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    const result = await getSupplierProfiles();
    if (result.success && result.data) {
      setSuppliers(result.data as SupplierSummary[]);
    } else {
      setErrorMsg(result.error || "Failed to load supplier profiles.");
    }
    setIsLoading(false);
  };

  useEffect(() => {
    void Promise.resolve().then(loadSuppliers);
  }, []);

  const handleToggle = (row: SupplierRow) =>
    startTransition(async () => {
      const res = await toggleSupplierStatus(row.id);
      if (res.success) loadSuppliers();
      else hotToast.error(res.error || "Failed to change status.");
    });

  const handleVoid = async (row: SupplierRow) => {
    if (
      !(await customConfirm(
        `Void supplier ${row.name}? Voided records are retained for audit and cannot be restored.`
      ))
    )
      return;
    startTransition(async () => {
      const res = await deleteSupplierProfile(row.id);
      if (res.success) loadSuppliers();
      else hotToast.error(res.error || "Failed to void supplier.");
    });
  };

  const rows: SupplierRow[] = suppliers.map((s) => ({
    id: s.id,
    code: s.supplierCode,
    name: s.supplierName,
    status: s.status,
    contacts: s._count.contactPersons,
    addresses: s._count.addresses,
    remarks: s.remarks,
  }));

  const addButton = (
    <Link href={`${BASE}/create`} className={buttonClass("primary", "md")}>
      <Plus size={14} /> New Supplier
    </Link>
  );

  return (
    <div className="relative space-y-4">
      <ProfilePageHeader
        icon={Factory}
        title="Supplier Profile"
        description="Master list of suppliers with their contact persons and addresses."
        action={addButton}
      />

      <ProfileList
        rows={rows}
        loading={isLoading}
        error={errorMsg}
        noun="supplier"
        searchPlaceholder="Search by code, name or remarks..."
        matches={(r, q) => (r.remarks || "").toLowerCase().includes(q)}
        extraColumns={[
          {
            header: "Remarks",
            className: "hidden lg:table-cell",
            render: (r) => (
              <span className="block max-w-[260px] truncate text-xs" title={r.remarks || ""}>
                {r.remarks || <span className="text-slate-300">—</span>}
              </span>
            ),
          },
        ]}
        manageHref={(r) => `${BASE}/${r.id}`}
        onToggleStatus={handleToggle}
        onRemove={handleVoid}
        removeLabel="Void"
        busy={isPending}
        emptyIcon={Factory}
        emptyAction={addButton}
      />
    </div>
  );
}
