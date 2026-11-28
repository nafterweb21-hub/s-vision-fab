import { prisma } from "@/lib/prisma";

import { PROFILE_REGISTRY } from "./profiles-schema";
export { PROFILE_REGISTRY };

// Central helper to dynamically query the Prisma model
function getPrismaModel(modelName: string) {
  const model = (prisma as any)[modelName];
  if (!model) {
    throw new Error(`Prisma model '${modelName}' not found`);
  }
  return model;
}

export async function getProfileItems(type: string, search = "", activeOnly = false) {
  const meta = PROFILE_REGISTRY[type];
  if (!meta) throw new Error(`Invalid profile type: ${type}`);

  const model = getPrismaModel(meta.modelName);

  const where: any = {};

  if (activeOnly) {
    where.status = "Active";
  }

  if (search && meta.searchFields.length > 0) {
    where.OR = meta.searchFields.map((field) => ({
      [field]: {
        contains: search,
        mode: "insensitive",
      },
    }));
  }

  const queryOptions: any = {
    where,
    orderBy: {
      createdAt: "desc",
    },
  };

  if (meta.includes) {
    queryOptions.include = meta.includes;
  }

  return await model.findMany(queryOptions);
}

const STATUSES = ["Active", "Inactive", "Void"];

const isBlank = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");

const fieldLabel = (type: string, field: string) =>
  PROFILE_REGISTRY[type]?.fields.find((f) => f.name === field)?.label ?? field;

/** Trim string values so " ABC " and "ABC" are not two different unique keys. */
function trimStrings(data: Record<string, unknown> | null | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data ?? {})) out[k] = typeof v === "string" ? v.trim() : v;
  return out;
}

/** Fields declared with `options` in the registry only accept those values (or blank when optional). */
function checkChoices(type: string, data: Record<string, unknown>) {
  for (const f of PROFILE_REGISTRY[type].fields) {
    if (!f.options || isBlank(data[f.name])) continue;
    if (!f.options.some((o) => o.value === data[f.name])) {
      throw new Error(`${f.label} must be one of: ${f.options.map((o) => o.label).join(", ")}`);
    }
  }
}

/** Unique text fields compare case-insensitively ("MC-01" and "mc-01" are the same code). */
const uniqueWhere = (field: string, value: unknown) =>
  typeof value === "string" ? { [field]: { equals: value, mode: "insensitive" } } : { [field]: value };

function checkStatus(status: unknown) {
  if (status !== undefined && !STATUSES.includes(status as string)) {
    throw new Error(`Invalid status '${String(status)}'`);
  }
}

export async function createProfileItem(type: string, rawData: any) {
  const meta = PROFILE_REGISTRY[type];
  if (!meta) throw new Error(`Invalid profile type: ${type}`);

  const model = getPrismaModel(meta.modelName);
  const data = trimStrings(rawData);

  // Validate mandatory fields
  for (const field of meta.mandatoryFields) {
    if (isBlank(data[field])) {
      throw new Error(`${fieldLabel(type, field)} is mandatory`);
    }
  }
  checkStatus(data.status);
  if (data.status === "Void") throw new Error("A new record cannot be created as Void");
  checkChoices(type, data);

  // Validate unique fields
  for (const field of meta.uniqueFields) {
    if (data[field] !== undefined && data[field] !== null && data[field] !== "") {
      const existingItem = await model.findFirst({
        where: uniqueWhere(field, data[field]),
      });
      if (existingItem) {
        throw new Error(`${meta.displayName} with this ${fieldLabel(type, field)} already exists.`);
      }
    }
  }

  // Pre-process field types (parse float/decimal/boolean)
  const processedData = prepareDataForDB(type, data);

  // Currency specific rules
  if (type === "currency") {
    if (processedData.isDefault === true) {
      return await prisma.$transaction(async (tx: any) => {
        // 1. Unset existing defaults
        await tx.currency.updateMany({
          where: { isDefault: true },
          data: { isDefault: false },
        });
        // 2. Create the new currency with default: true
        return await tx.currency.create({
          data: processedData,
        });
      });
    } else {
      // Check if there are any currencies. If none, force this one to be default
      const count = await model.count();
      if (count === 0) {
        processedData.isDefault = true;
      }
    }
  }

  return await model.create({
    data: processedData,
  });
}

export async function updateProfileItem(type: string, id: string, rawData: any) {
  const meta = PROFILE_REGISTRY[type];
  if (!meta) throw new Error(`Invalid profile type: ${type}`);

  const model = getPrismaModel(meta.modelName);
  const data = trimStrings(rawData);

  // Fetch existing item to check immutability
  const existing = await model.findUnique({ where: { id } });
  if (!existing) throw new Error(`Item with id '${id}' not found`);
  if (existing.status === "Void") throw new Error("A voided record cannot be changed");

  // A mandatory field may be omitted from an update, but not blanked.
  for (const field of meta.mandatoryFields) {
    if (field in data && isBlank(data[field])) {
      throw new Error(`${fieldLabel(type, field)} is mandatory`);
    }
  }
  checkStatus(data.status);
  if (data.status === "Void") throw new Error("Use Void to void a record");
  checkChoices(type, data);

  // Verify immutability of immutableFields
  for (const field of meta.immutableFields) {
    if (data[field] !== undefined && data[field] !== existing[field]) {
      throw new Error(`Field '${field}' is immutable once saved`);
    }
  }

  // Validate unique fields
  for (const field of meta.uniqueFields) {
    if (data[field] !== undefined && data[field] !== null && data[field] !== "") {
      const duplicate = await model.findFirst({
        where: { ...uniqueWhere(field, data[field]), NOT: { id } },
      });
      if (duplicate) {
        throw new Error(`${meta.displayName} with this ${fieldLabel(type, field)} already exists.`);
      }
    }
  }

  const processedData = prepareDataForDB(type, data);

  // Currency specific rules
  if (type === "currency") {
    if (processedData.isDefault === true) {
      return await prisma.$transaction(async (tx: any) => {
        // 1. Unset existing defaults
        await tx.currency.updateMany({
          where: { isDefault: true, NOT: { id } },
          data: { isDefault: false },
        });
        // 2. Update this currency to be default
        return await tx.currency.update({
          where: { id },
          data: processedData,
        });
      });
    } else if (existing.isDefault === true && processedData.isDefault === false) {
      throw new Error("At least one currency must be set as default. Set another currency as default first.");
    }
    if (existing.isDefault === true && processedData.status === "Inactive") {
      throw new Error("Cannot deactivate the default currency. Please assign another currency as default first.");
    }
  }

  return await model.update({
    where: { id },
    data: processedData,
  });
}

export async function toggleProfileItemStatus(type: string, id: string) {
  const meta = PROFILE_REGISTRY[type];
  if (!meta) throw new Error(`Invalid profile type: ${type}`);

  const model = getPrismaModel(meta.modelName);

  const existing = await model.findUnique({ where: { id } });
  if (!existing) throw new Error(`Item with id '${id}' not found`);
  if (existing.status === "Void") throw new Error("A voided record cannot be re-activated");

  const nextStatus = existing.status === "Active" ? "Inactive" : "Active";

  // Prevent deactivating default currency
  if (type === "currency" && existing.isDefault === true && nextStatus === "Inactive") {
    throw new Error("Cannot deactivate the default currency. Please assign another currency as default first.");
  }

  // A deactivated bank account can't stay the invoice default.
  const clearDefault = type === "bank" && existing.isDefault === true && nextStatus === "Inactive";
  return await model.update({
    where: { id },
    data: { status: nextStatus, ...(clearDefault ? { isDefault: false } : {}) },
  });
}

/** Types whose `isDefault` is an optional "pre-select on new documents" flag (at most one true). */
const OPTIONAL_DEFAULT_TYPES = new Set(["bank"]);

/** Makes `id` the single default of its type, or clears it when `isDefault` is false. */
export async function setProfileItemDefault(type: string, id: string, isDefault: boolean) {
  const meta = PROFILE_REGISTRY[type];
  if (!meta) throw new Error(`Invalid profile type: ${type}`);
  if (!OPTIONAL_DEFAULT_TYPES.has(type)) throw new Error(`${meta.displayName} has no default setting`);

  const existing = await getPrismaModel(meta.modelName).findUnique({ where: { id } });
  if (!existing) throw new Error(`Item with id '${id}' not found`);
  if (isDefault && existing.status !== "Active") throw new Error("Only an active record can be the default");

  return await prisma.$transaction(async (tx: any) => {
    const m = tx[meta.modelName];
    if (isDefault) await m.updateMany({ where: { isDefault: true, NOT: { id } }, data: { isDefault: false } });
    return await m.update({ where: { id }, data: { isDefault } });
  });
}

/** Void a record (status "Void"). Kept for audit; cannot be undone. */
export async function voidProfileItem(type: string, id: string) {
  const meta = PROFILE_REGISTRY[type];
  if (!meta) throw new Error(`Invalid profile type: ${type}`);

  const model = getPrismaModel(meta.modelName);
  const existing = await model.findUnique({ where: { id } });
  if (!existing) throw new Error(`Item with id '${id}' not found`);
  if (existing.status === "Void") return existing;

  if (type === "currency" && existing.isDefault === true) {
    throw new Error("Cannot void the default currency. Please assign another currency as default first.");
  }

  return await model.update({
    where: { id },
    data: { status: "Void", ...(type === "bank" ? { isDefault: false } : {}) },
  });
}

export async function deleteProfileItem(type: string, id: string) {
  const meta = PROFILE_REGISTRY[type];
  if (!meta) throw new Error(`Invalid profile type: ${type}`);
  if (meta.voidOnly) throw new Error(`${meta.displayName} records cannot be deleted; void them instead.`);

  const model = getPrismaModel(meta.modelName);

  const existing = await model.findUnique({ where: { id } });
  if (!existing) throw new Error(`Item with id '${id}' not found`);

  if (type === "currency" && existing.isDefault === true) {
    throw new Error("Cannot delete the default currency. Please assign another currency as default first.");
  }

  return await model.delete({
    where: { id },
  });
}

// Convert numbers, decimals, and booleans correctly
function prepareDataForDB(type: string, data: any): any {
  const result = { ...data };

  if (type === "currency") {
    if (result.exchangeRate !== undefined) result.exchangeRate = parseFloat(result.exchangeRate);
    if (result.isDefault !== undefined) result.isDefault = Boolean(result.isDefault);
  }

  // Remove system audit fields if sent by client
  delete result.id;
  delete result.createdAt;
  delete result.updatedAt;

  return result;
}
