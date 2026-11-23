"use client";
import { useParams } from "next/navigation";
import { customConfirm } from "@/lib/customConfirm";
import { toast as hotToast } from "react-hot-toast";

import React, { useState, useEffect, useTransition } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Hash, Loader2, MapPin, Save, StickyNote, Users } from "lucide-react";
import { Card, InitialsAvatar, MetaChip, StatusBadge, buttonClass, textareaClass } from "@/components/form-ui";
import { ErrorBlock, LoadingBlock } from "@/components/purchasing/DocListParts";
import {
  AddressesCard,
  ContactPersonsCard,
  type AddressRow,
  type ContactPersonData,
  type ContactPersonRow,
  type SaveResult,
} from "@/components/master-profile/ProfileParts";
import {
  getSupplierDetail,
  updateSupplierRemarks,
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

interface SupplierFullDetail {
  id: string;
  supplierCode: string;
  supplierName: string;
  remarks: string | null;
  status: string;
  contactPersons: ContactPersonRow[];
  addresses: AddressRow[];
}

const BASE = "/dashboard/admin/master-profile/supplier";

export default function ManageSupplierPage() {
  const params = useParams();
  const supplierId = params?.id as string;

  const [detail, setDetail] = useState<SupplierFullDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [remarksEdit, setRemarksEdit] = useState("");
  const [remarksSaved, setRemarksSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  const reload = async () => {
    const res = await getSupplierDetail(supplierId);
    if (res.success && res.data) {
      setDetail(res.data as SupplierFullDetail);
      return res.data as SupplierFullDetail;
    }
    setErrorMsg(res.error || "Failed to load supplier details.");
    return null;
  };

  useEffect(() => {
    if (!supplierId) return;
    (async () => {
      setIsLoading(true);
      setErrorMsg(null);
      const data = await reload();
      if (data) setRemarksEdit(data.remarks || "");
      setIsLoading(false);
    })();
  }, [supplierId]);

  /** Run an action, then refresh the detail; toast on failure. */
  const run = (fn: () => Promise<SaveResult>, failMsg: string) =>
    startTransition(async () => {
      const res = await fn();
      if (res.success) await reload();
      else hotToast.error(res.error || failMsg);
    });

  const handleSaveRemarks = () => {
    setRemarksSaved(false);
    startTransition(async () => {
      const res = await updateSupplierRemarks(supplierId, remarksEdit);
      if (res.success) {
        setRemarksSaved(true);
        await reload();
      } else {
        hotToast.error(res.error || "Failed to update remarks.");
      }
    });
  };

  if (isLoading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white">
        <LoadingBlock label="Loading supplier..." />
      </div>
    );
  }

  if (errorMsg || !detail) {
    return (
      <div className="space-y-3">
        <Link href={BASE} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600">
          <ArrowLeft size={12} /> Supplier Profile
        </Link>
        <div className="rounded-xl border border-slate-200 bg-white">
          <ErrorBlock message={errorMsg || "Supplier not found."} />
        </div>
      </div>
    );
  }

  const remarksDirty = remarksEdit !== (detail.remarks || "");
  const activeContacts = detail.contactPersons.filter((c) => c.status === "Active").length;
  const activeAddresses = detail.addresses.filter((a) => a.status === "Active").length;

  const saveContact = async (data: ContactPersonData, editId: string | null, isDefault: boolean) => {
    const res = editId ? await updateContactPerson(editId, data) : await addContactPerson(supplierId, { ...data, isDefault });
    if (res.success) await reload();
    return res;
  };

  const saveAddress = async (address: string, editId: string | null, isDefault: boolean) => {
    const res = editId ? await updateAddress(editId, address) : await addAddress(supplierId, { address, isDefault });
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
            <InitialsAvatar name={detail.supplierName} size="md" />
            <div className="min-w-0 space-y-1">
              <Link href={BASE} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600">
                <ArrowLeft size={12} /> Supplier Profile
              </Link>
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="truncate text-lg font-semibold leading-tight text-slate-900">{detail.supplierName}</h1>
                <StatusBadge status={detail.status} size="md" />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <MetaChip icon={Hash} label="Code">{detail.supplierCode}</MetaChip>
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
          icon={StickyNote}
          tone="amber"
          title="Remarks"
          description="Internal notes about this supplier"
          actions={
            remarksSaved && !remarksDirty ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600">
                <Check size={12} /> Saved
              </span>
            ) : null
          }
        >
          <textarea
            rows={3}
            placeholder="Notes about this supplier..."
            value={remarksEdit}
            onChange={(e) => {
              setRemarksEdit(e.target.value);
              setRemarksSaved(false);
            }}
            className={`${textareaClass} resize-y`}
          />
          <div className="mt-3 flex justify-end">
            <button type="button" onClick={handleSaveRemarks} disabled={isPending || !remarksDirty} className={buttonClass("primary", "md")}>
              {isPending && remarksDirty ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              Save Remarks
            </button>
          </div>
        </Card>

        <div className="min-w-0 space-y-4">
          <ContactPersonsCard
            contacts={detail.contactPersons}
            faxLabel="GST No"
            busy={isPending}
            onSave={saveContact}
            onToggle={(id) => run(() => toggleContactPersonStatus(id), "Failed to toggle status.")}
            onSetDefault={(id) => run(() => setContactPersonDefault(id, supplierId), "Failed to set default contact.")}
            onRemove={async (id) => {
              if (await customConfirm("Void this contact person? Voided records are retained for audit."))
                run(() => deleteContactPerson(id), "Failed to void contact.");
            }}
            removeLabel="Void"
            emptyHint="Add a contact to use on purchase orders."
          />

          <AddressesCard
            addresses={detail.addresses}
            busy={isPending}
            onSave={saveAddress}
            onToggle={(id) => run(() => toggleAddressStatus(id), "Failed to toggle status.")}
            onSetDefault={(id) => run(() => setAddressDefault(id, supplierId), "Failed to set default address.")}
            onRemove={async (id) => {
              if (await customConfirm("Void this address? Voided records are retained for audit."))
                run(() => deleteAddress(id), "Failed to void address.");
            }}
            removeLabel="Void"
            emptyHint="Add a billing or shipping address for this supplier."
          />
        </div>
      </div>
    </div>
  );
}
