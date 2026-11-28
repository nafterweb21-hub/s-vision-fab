"use server";

import { getNextDocumentNoParts, type DocumentNoParts } from "@/lib/document-numbering";
import { docTypeDef, isDocType } from "@/lib/document-numbering.config";

/**
 * The next number for a document type, split as head | sequence | tail so a
 * create form can let the user edit just the sequence. Does not consume it.
 * Null when the type is unknown or a company-scoped type has no company yet.
 */
export async function getNextDocumentNoPartsAction(
  docType: string,
  companyId?: string | null,
): Promise<DocumentNoParts | null> {
  if (!isDocType(docType)) return null;
  if (docTypeDef(docType).scope === "COMPANY" && !companyId) return null;
  try {
    return await getNextDocumentNoParts(docType, companyId);
  } catch {
    return null;
  }
}
