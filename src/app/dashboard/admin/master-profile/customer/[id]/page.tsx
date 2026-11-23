"use client";
import { useParams } from "next/navigation";
import { customConfirm } from "@/lib/customConfirm";
import { toast as hotToast } from "react-hot-toast";

import React, { useState, useEffect, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, Check, FileText, Hash, Loader2, MapPin, Save, Users } from "lucide-react";
import { Badge, Card, Field, InitialsAvatar, MetaChip, StatusBadge, buttonClass, readOnlyClass } from "@/components/form-ui";
import { ErrorBlock, LoadingBlock } from "@/components/purchasing/DocListParts";
import {
  AddressesCard,
  ContactPersonsCard,
  type AddressRow,
  type ContactPersonData,
  type ContactPersonRow,
  type SaveResult,
} from "@/components/master-profile/ProfileParts";
import { EMPTY_INFO, InfoFields, type InfoForm } from "../InfoFields";
import {
  getCustomerDetail,
  updateCustomerInfo,
  addContactPerson,
  updateContactPerson,
  toggleContactPersonStatus,
  setContactPersonDefault,
  deleteContactPerson,
  addAddress,
  updateAddress,
  toggleAddressStatus,
  setAddressDefault,
  deleteAddress,
} from "../actions";

interface CustomerFullDetail {
  id: string;
  customerCode: string;
  customerName: string;
  remarks: string | null;
  gstin?: string | null;
  roNumber?: string | null;
  pan?: string | null;
  placeOfSupply?: string | null;
  status: string;
  isSez: boolean;
  contactPersons: ContactPersonRow[];
  addresses: AddressRow[];
}

const BASE = "/dashboard/admin/master-profile/customer";

const toInfo = (d: CustomerFullDetail): InfoForm => ({
  gstin: d.gstin || "",
  roNumber: d.roNumber || "",
  pan: d.pan || "",
  placeOfSupply: d.placeOfSupply || "",
  remarks: d.remarks || "",
  isSez: d.isSez || false,
});

export default function ManageCustomerPage() {
  const params = useParams();
  const customerId = params?.id as string;

  const [detail, setDetail] = useState<CustomerFullDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoEdit, setInfoEdit] = useState<InfoForm>(EMPTY_INFO);
  const [infoSaved, setInfoSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  const reload = async () => {
    const res = await getCustomerDetail(customerId);
    if (res.success && res.data && res.data.status !== "Void") {
      const d = res.data as unknown as CustomerFullDetail;
      setDetail(d);
      return d;
    }
    setErrorMsg(res.success ? "Customer not found." : res.error || "Failed to load customer details.");
    return null;
  };

  useEffect(() => {
    if (!customerId) return;
    (async () => {
      setIsLoading(true);
      setErrorMsg(null);
      const d = await reload();
      if (d) setInfoEdit(toInfo(d));
      setIsLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId]);

  /** Run an action, then refresh the detail; toast on failure. */
  const run = (fn: () => Promise<SaveResult>, failMsg: string) =>
    startTransition(async () => {
      const res = await fn();
      if (res.success) await reload();
      else hotToast.error(res.error || failMsg);
    });

  if (isLoading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white">
        <LoadingBlock label="Loading customer..." />
      </div>
    );
  }

  if (errorMsg || !detail) {
    return (
      <div className="space-y-3">
        <Link href={BASE} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600">
          <ArrowLeft size={12} /> Customer Profile
        </Link>
        <div className="rounded-xl border border-slate-200 bg-white">
          <ErrorBlock message={errorMsg || "Customer not found."} />
        </div>
      </div>
    );
  }

  const saved = toInfo(detail);
  const infoDirty = (Object.keys(saved) as (keyof InfoForm)[]).some((k) => saved[k] !== infoEdit[k]);
  const activeContacts = detail.contactPersons.filter((c) => c.status === "Active").length;
  const activeAddresses = detail.addresses.filter((a) => a.status === "Active").length;

  const handleSaveInfo = () => {
    setInfoSaved(false);
    if (!infoEdit.gstin.trim()) {
      hotToast.error("GSTIN is required.");
      return;
    }
    startTransition(async () => {
      const res = await updateCustomerInfo(customerId, infoEdit);
      if (res.success) {
        setInfoSaved(true);
        const d = await reload();
        if (d) setInfoEdit(toInfo(d));
      } else {
        hotToast.error(res.error || "Failed to update info.");
      }
    });
  };

  const saveContact = async (data: ContactPersonData, editId: string | null, isDefault: boolean): Promise<SaveResult> => {
    const res = editId ? await updateContactPerson(editId, data) : await addContactPerson(customerId, { ...data, isDefault });
    if (res.success) await reload();
    return res;
  };

  const saveAddress = async (address: string, editId: string | null, isDefault: boolean): Promise<SaveResult> => {
    const res = editId ? await updateAddress(editId, address) : await addAddress(customerId, { address, isDefault });
    if (res.success) await reload();
    return res;
  };

  return (
    <div className="w-full space-y-4">
      {/* Document header */}
      <div className="sticky top-0 z-20 -mx-1 overflow-hidden rounded-xl border border-slate-200 bg-white/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)] backdrop-blur-md">
        <div className="h-0.5 bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500" />
        <div className="flex flex-col gap-2.5 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <InitialsAvatar name={detail.customerName} size="md" />
            <div className="min-w-0 space-y-1">
              <Link href={BASE} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600">
                <ArrowLeft size={12} /> Customer Profile
              </Link>
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="truncate text-lg font-semibold leading-tight text-slate-900">{detail.customerName}</h1>
                <StatusBadge status={detail.status} size="md" />
                {detail.isSez && <Badge tone="violet" size="md">SEZ</Badge>}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <MetaChip icon={Hash} label="Code">{detail.customerCode}</MetaChip>
                <MetaChip icon={FileText} label="GSTIN">{detail.gstin || "—"}</MetaChip>
                <MetaChip icon={Users} label="Contacts">
                  {activeContacts} / {detail.contactPersons.length} active
                </MetaChip>
                <MetaChip icon={MapPin} label="Addresses">
                  {activeAddresses} / {detail.addresses.length} active
                </MetaChip>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <Link href={BASE} className={buttonClass("ghost", "md")}>Back</Link>
          </div>
        </div>
      </div>

      <div className="min-w-0 space-y-4">
        <Card
          icon={FileText}
          tone="indigo"
          title="Tax & registration"
          description="Used on invoices and e-invoicing"
          actions={
            infoSaved && !infoDirty ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600">
                <Check size={12} /> Saved
              </span>
            ) : null
          }
        >
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
              <Field label="Customer Code">
                <div className={`${readOnlyClass} flex items-center font-mono`}>{detail.customerCode}</div>
              </Field>
              <Field label="Customer Name">
                <div className={`${readOnlyClass} flex items-center`}>{detail.customerName}</div>
              </Field>
            </div>
            <InfoFields
              value={infoEdit}
              onChange={(v) => {
                setInfoEdit(v);
                setInfoSaved(false);
              }}
            />
            <div className="flex justify-end">
              <button type="button" onClick={handleSaveInfo} disabled={isPending || !infoDirty} className={buttonClass("primary", "md")}>
                {isPending && infoDirty ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                Save Changes
              </button>
            </div>
          </div>
        </Card>

        <ContactPersonsCard
          contacts={detail.contactPersons}
          faxLabel="Fax No"
          busy={isPending}
          onSave={saveContact}
          onToggle={(id) => run(() => toggleContactPersonStatus(id), "Failed to toggle contact status.")}
          onSetDefault={(id) => run(() => setContactPersonDefault(id, customerId), "Failed to set default contact.")}
          onRemove={async (id) => {
            if (await customConfirm("Void this contact person? Voided records are retained for audit."))
              run(() => deleteContactPerson(id), "Failed to void contact.");
          }}
          removeLabel="Void"
          emptyHint="Add a contact to use on quotations and sales orders."
        />

        <AddressesCard
          addresses={detail.addresses}
          busy={isPending}
          onSave={saveAddress}
          onToggle={(id) => run(() => toggleAddressStatus(id), "Failed to toggle address status.")}
          onSetDefault={(id) => run(() => setAddressDefault(id, customerId), "Failed to set default address.")}
          onRemove={async (id) => {
            if (await customConfirm("Void this address? Voided records are retained for audit."))
              run(() => deleteAddress(id), "Failed to void address.");
          }}
          removeLabel="Void"
          emptyHint="Add a billing or delivery address for this customer."
        />
      </div>
    </div>
  );
}
