"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Factory, Loader2, MapPin, Save, Users } from "lucide-react";
import { Badge, Card, DocumentNoField, Field, InitialsAvatar, buttonClass, inputClass, textareaClass, useNextDocumentNo } from "@/components/form-ui";
import { ContactFields, FormError, type ContactPersonData } from "@/components/master-profile/ProfileParts";
import { createSupplierProfileWithDetails } from "../actions";

const BASE = "/dashboard/admin/master-profile/supplier";

export default function CreateSupplierPage() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [supplierName, setSupplierName] = useState("");
  const [remarks, setRemarks] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  // Supplier code: prefix | editable sequence | suffix (see Admin → Document Numbering).
  const docNo = useNextDocumentNo("SUPPLIER", null, true);
  const [contact, setContact] = useState<ContactPersonData>({
    contactPersonName: "",
    telNo: "",
    mobileNo: "",
    faxNo: "",
    email: "",
    designation: "",
  });
  const [addressText, setAddressText] = useState("");

  const contactOrphaned =
    !contact.contactPersonName.trim() &&
    [contact.telNo, contact.mobileNo, contact.faxNo, contact.email, contact.designation].some((v) => v.trim());

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    setFormError(null);
    const name = supplierName.trim();
    if (!name) return setFormError("Supplier Name is required.");
    const resolved = docNo.resolve();
    if (resolved.error) return setFormError(resolved.error);

    const contactData = contact.contactPersonName.trim()
      ? {
          contactPersonName: contact.contactPersonName.trim(),
          telNo: contact.telNo.trim() || undefined,
          mobileNo: contact.mobileNo.trim() || undefined,
          faxNo: contact.faxNo.trim() || undefined,
          email: contact.email.trim() || undefined,
          designation: contact.designation.trim() || undefined,
        }
      : undefined;
    const addressData = addressText.trim() ? { address: addressText.trim() } : undefined;

    startTransition(async () => {
      const res = await createSupplierProfileWithDetails(
        { supplierName: name, remarks: remarks.trim() || undefined, docSequence: resolved.docSequence },
        contactData,
        addressData
      );
      if (res.success) router.push(BASE);
      else setFormError(res.error || "Failed to create supplier profile.");
    });
  };

  return (
    <form onSubmit={handleSubmit} className="w-full space-y-4">
      {/* Document header / action bar */}
      <div className="sticky top-0 z-20 -mx-1 overflow-hidden rounded-xl border border-slate-200 bg-white/90 shadow-[0_1px_3px_rgba(15,23,42,0.06)] backdrop-blur-md">
        <div className="h-0.5 bg-gradient-to-r from-indigo-500 via-indigo-500 to-violet-500" />
        <div className="flex flex-col gap-2.5 px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            {supplierName.trim() ? (
              <InitialsAvatar name={supplierName} size="md" />
            ) : (
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-50 text-slate-400 ring-1 ring-inset ring-slate-500/15">
                <Factory size={14} />
              </span>
            )}
            <div className="min-w-0 space-y-1">
              <Link href={BASE} className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600">
                <ArrowLeft size={12} /> Supplier Profile
              </Link>
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
                <h1 className="truncate text-lg font-semibold leading-tight text-slate-900">{supplierName.trim() || "New Supplier"}</h1>
                <Badge tone="amber" dot size="md">New</Badge>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <Link href={BASE} className={buttonClass("ghost", "md")}>Cancel</Link>
            <button type="submit" disabled={isPending || !supplierName.trim()} className={buttonClass("primary", "md")}>
              {isPending ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              Create Supplier
            </button>
          </div>
        </div>
      </div>

      <FormError message={formError} />

      <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-3">
        <Card icon={Factory} tone="indigo" title="Supplier details" description="Basic information" className="xl:self-start">
          <div className="space-y-3">
            <Field label="Supplier Code" required>
              <DocumentNoField docNo={docNo} label="Supplier code" fallback={<input type="text" value="Loading..." disabled className={`${inputClass} italic`} />} />
            </Field>
            <Field label="Supplier Name" required help="Must be unique. Cannot be changed after saving.">
              <input
                type="text"
                required
                autoFocus
                placeholder="e.g. ABC Supplies Pte Ltd"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Remarks">
              <textarea
                rows={6}
                placeholder="Notes about this supplier..."
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className={`${textareaClass} resize-y`}
              />
            </Field>
          </div>
        </Card>

        <div className="min-w-0 space-y-4 xl:col-span-2">
          <Card
            icon={Users}
            tone="sky"
            title="Contact person"
            description="Saved as the default contact. More can be added later."
            actions={<Badge tone="slate">Optional</Badge>}
          >
            <ContactFields value={contact} onChange={setContact} faxLabel="GST No" />
            {contactOrphaned && (
              <p className="mt-2 text-[11px] font-medium text-amber-600">Enter a name, or the contact details will not be saved.</p>
            )}
          </Card>

          <Card
            icon={MapPin}
            tone="emerald"
            title="Address"
            description="Saved as the default address. More can be added later."
            actions={<Badge tone="slate">Optional</Badge>}
          >
            <textarea
              rows={4}
              placeholder="Full address..."
              value={addressText}
              onChange={(e) => setAddressText(e.target.value)}
              className={`${textareaClass} resize-y`}
            />
          </Card>
        </div>
      </div>
    </form>
  );
}
