// Validation + normalisation for Company Profile create / update (docs/spec/profiles.md §1).

export const COMPANY_REQUIRED = {
  companyName: "Company Name",
  address: "Address",
  phoneNo: "Phone No",
  faxNo: "Fax No",
  gstRegistrationNo: "GST Registration No",
  uploadUrl: "Company Logo",
  logoName: "Logo Name",
  footerName: "Footer Name",
} as const;

const TEXT_FIELDS = [...Object.keys(COMPANY_REQUIRED), "email", "website", "rocNo", "msmeNo"] as const;
const OPTIONAL_TEXT = new Set(["email", "website", "rocNo", "msmeNo"]);

export type CompanyInput = Partial<{
  companyName: string;
  address: string;
  phoneNo: string;
  faxNo: string;
  email: string | null;
  website: string | null;
  rocNo: string | null;
  msmeNo: string | null;
  gstRegistrationNo: string;
  uploadUrl: string;
  logoName: string;
  footerName: string;
  allowPoForWo: boolean;
  as9100RequirementNote: boolean;
  sezTaxRate: number;
}>;

/**
 * Picks the editable fields out of a request body. With `partial` (PATCH) only the
 * fields present are returned, but a present mandatory field may not be blank.
 */
export function parseCompanyInput(body: Record<string, unknown>, partial: boolean): { data: CompanyInput } | { error: string } {
  const data: Record<string, unknown> = {};

  for (const key of TEXT_FIELDS) {
    if (body[key] === undefined) {
      if (!partial && key in COMPANY_REQUIRED) return { error: `${COMPANY_REQUIRED[key as keyof typeof COMPANY_REQUIRED]} is mandatory` };
      continue;
    }
    const v = body[key] === null ? "" : String(body[key]).trim();
    if (!v && !OPTIONAL_TEXT.has(key)) return { error: `${COMPANY_REQUIRED[key as keyof typeof COMPANY_REQUIRED]} is mandatory` };
    data[key] = v || null;
  }

  if (typeof data.email === "string" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    return { error: "Email is not a valid address" };
  }

  for (const key of ["allowPoForWo", "as9100RequirementNote"] as const) {
    if (body[key] !== undefined) data[key] = body[key] === true || body[key] === "true";
    else if (!partial) data[key] = false;
  }

  if (body.sezTaxRate !== undefined || !partial) {
    const raw = body.sezTaxRate;
    const n = raw === undefined || raw === null || raw === "" ? 0 : Number(raw);
    if (!Number.isFinite(n) || n < 0 || n > 100) return { error: "SEZ Tax Rate must be between 0 and 100" };
    data.sezTaxRate = n;
  }

  return { data: data as CompanyInput };
}
