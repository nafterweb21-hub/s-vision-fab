"use client";
import { customConfirm } from "@/lib/customConfirm";
import { toast as hotToast } from "react-hot-toast";

import React, { useState, useEffect, useTransition } from "react";
import { Handshake, Loader2, Plus, Save, X } from "lucide-react";
import { Badge, DocumentNoField, Field, buttonClass, inputClass, useNextDocumentNo } from "@/components/form-ui";
import { FormError, ProfileList, ProfilePageHeader, type ProfileRow } from "@/components/master-profile/ProfileParts";
import { EMPTY_INFO, InfoFields, type InfoForm } from "./InfoFields";
import {
  getCustomerProfiles,
  createCustomerProfile,
  toggleCustomerStatus,
  deleteCustomerProfile,
} from "./actions";

interface CustomerSummary {
  id: string;
  customerCode: string;
  customerName: string;
  remarks: string | null;
  gstin?: string | null;
  status: string;
  isSez: boolean;
  _count: { contactPersons: number; addresses: number };
}

type CustomerRow = ProfileRow & { gstin: string | null; isSez: boolean };

const BASE = "/dashboard/admin/master-profile/customer";

export default function CustomerProfilePage() {
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Create modal
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newInfo, setNewInfo] = useState<InfoForm>(EMPTY_INFO);
  const [formError, setFormError] = useState<string | null>(null);
  // Customer code: prefix | editable sequence | suffix (see Admin → Document Numbering).
  const docNo = useNextDocumentNo("CUSTOMER", null, isCreateOpen);

  const loadCustomers = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    const result = await getCustomerProfiles();
    if (result.success && result.data) setCustomers(result.data as CustomerSummary[]);
    else setErrorMsg(result.error || "Failed to load customer profiles.");
    setIsLoading(false);
  };

  useEffect(() => {
    void Promise.resolve().then(loadCustomers);
  }, []);

  const openCreate = () => {
    setNewName("");
    setNewInfo(EMPTY_INFO);
    setFormError(null);
    setIsCreateOpen(true);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const name = newName.trim();
    if (!name) return setFormError("Customer Name is required.");
    if (!newInfo.gstin.trim()) return setFormError("GSTIN is required.");
    const resolved = docNo.resolve();
    if (resolved.error) return setFormError(resolved.error);

    startTransition(async () => {
      const res = await createCustomerProfile({ customerName: name, ...newInfo, docSequence: resolved.docSequence });
      if (res.success) {
        setIsCreateOpen(false);
        loadCustomers();
      } else {
        setFormError(res.error || "Failed to create customer.");
      }
    });
  };

  const handleToggleCustomer = (row: CustomerRow) =>
    startTransition(async () => {
      const res = await toggleCustomerStatus(row.id);
      if (res.success) loadCustomers();
      else hotToast.error(res.error || "Failed to change status.");
    });

  const handleVoidCustomer = async (row: CustomerRow) => {
    if (!(await customConfirm(`Void customer ${row.name}? Voided records are retained for audit and cannot be restored.`))) return;
    startTransition(async () => {
      const res = await deleteCustomerProfile(row.id);
      if (res.success) loadCustomers();
      else hotToast.error(res.error || "Failed to void customer.");
    });
  };

  const rows: CustomerRow[] = customers.map((c) => ({
    id: c.id,
    code: c.customerCode,
    name: c.customerName,
    status: c.status,
    contacts: c._count.contactPersons,
    addresses: c._count.addresses,
    gstin: c.gstin ?? null,
    isSez: c.isSez,
  }));

  const addButton = (
    <button type="button" onClick={openCreate} className={buttonClass("primary", "md")}>
      <Plus size={14} /> New Customer
    </button>
  );

  return (
    <div className="relative space-y-4">
      <ProfilePageHeader
        icon={Handshake}
        title="Customer Profile"
        description="Master list of customers with their contact persons and addresses."
        action={addButton}
      />

      <ProfileList
        rows={rows}
        loading={isLoading}
        error={errorMsg}
        noun="customer"
        searchPlaceholder="Search by code, name or GSTIN..."
        matches={(r, q) => (r.gstin || "").toLowerCase().includes(q)}
        extraColumns={[
          {
            header: "GSTIN",
            className: "hidden md:table-cell",
            render: (r) => (
              <span className="inline-flex items-center gap-1.5">
                <span className="font-mono text-xs">{r.gstin || <span className="text-slate-300">—</span>}</span>
                {r.isSez && <Badge tone="violet">SEZ</Badge>}
              </span>
            ),
          },
        ]}
        manageHref={(r) => `${BASE}/${r.id}`}
        onToggleStatus={handleToggleCustomer}
        onRemove={handleVoidCustomer}
        removeLabel="Void"
        busy={isPending}
        emptyIcon={Handshake}
        emptyAction={addButton}
      />

      {isCreateOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm"
          onClick={() => setIsCreateOpen(false)}
        >
          <form
            onSubmit={handleCreate}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <h3 className="text-[13px] font-semibold text-slate-800">New Customer</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateOpen(false)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-indigo-50 hover:text-indigo-600"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
              <FormError message={formError} />
              <Field label="Customer Code" required>
                <DocumentNoField docNo={docNo} label="Customer code" fallback={<input type="text" value="Loading..." disabled className={`${inputClass} italic`} />} />
              </Field>
              <Field label="Customer Name" required help="Must be unique. Cannot be changed after saving.">
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="e.g. Acme Corporation"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className={inputClass}
                />
              </Field>
              <InfoFields value={newInfo} onChange={setNewInfo} />
            </div>
            <div className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/50 px-4 py-2.5">
              <button type="button" onClick={() => setIsCreateOpen(false)} className={buttonClass("ghost", "md")}>
                Cancel
              </button>
              <button type="submit" disabled={isPending} className={buttonClass("primary", "md")}>
                {isPending ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                Create Customer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
