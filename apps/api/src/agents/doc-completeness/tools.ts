// The document checks, as LangChain tools. They are plain rules: no model involved.
import { tool } from '@langchain/core/tools';
import {
  DocumentTypeSchema,
  EmploymentSchema,
  SupportingDocumentSchema,
  type DocumentType,
  type SupportingDocument,
} from '@ocr/contracts';
import { z } from 'zod';

export const PROOF_OF_ADDRESS_MAX_AGE_MONTHS = 3;

const documents = z.array(SupportingDocumentSchema);

/** The date a number of calendar months before `date` (both YYYY-MM-DD). */
export function monthsBefore(date: string, months: number): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const lastDay = new Date(Date.UTC(year, month - months, 0)).getUTCDate();
  const result = new Date(Date.UTC(year, month - 1 - months, Math.min(day, lastDay)));
  return result.toISOString().slice(0, 10);
}

export const getRequiredDocuments = tool(
  ({ employmentType }): DocumentType[] => {
    const required: DocumentType[] = ['ID_DOCUMENT', 'PROOF_OF_ADDRESS', 'PROOF_OF_INCOME'];
    if (employmentType === 'BUSINESS_OWNER') required.push('COMPANY_REGISTRATION');
    return required;
  },
  {
    name: 'get_required_documents',
    description: 'Lists the documents required for this kind of applicant.',
    schema: z.object({ employmentType: z.enum(EmploymentSchema.options.map((o) => o.shape.type.value)) }),
  },
);

export const findMissingDocuments = tool(
  ({ required, provided }): DocumentType[] => {
    const have = new Set((provided as SupportingDocument[]).map((d) => d.type));
    return required.filter((type) => !have.has(type));
  },
  {
    name: 'find_missing_documents',
    description: 'Required document types that were not provided.',
    schema: z.object({ required: z.array(DocumentTypeSchema), provided: documents }),
  },
);

export const findExpiredDocuments = tool(
  ({ provided, idExpiryDate, reviewDate }): DocumentType[] => {
    const list = provided as SupportingDocument[];
    const expired = (d: SupportingDocument) => !!d.expiryDate && d.expiryDate < reviewDate;
    // A type is expired only if no document of that type is still valid.
    const types = new Set(
      list.map((d) => d.type).filter((type) => list.filter((d) => d.type === type).every(expired)),
    );
    // The expiry date on the identity record counts even if the upload has none.
    if (idExpiryDate < reviewDate) types.add('ID_DOCUMENT');
    return [...types];
  },
  {
    name: 'find_expired_documents',
    description: 'Document types that have expired on the review date.',
    schema: z.object({ provided: documents, idExpiryDate: z.string(), reviewDate: z.string() }),
  },
);

export const checkProofOfAddressAge = tool(
  ({ provided, reviewDate }): boolean => {
    const proofs = (provided as SupportingDocument[]).filter((d) => d.type === 'PROOF_OF_ADDRESS');
    const oldest = monthsBefore(reviewDate, PROOF_OF_ADDRESS_MAX_AGE_MONTHS);
    // No proof at all is reported as "missing", not as "too old".
    return proofs.length === 0 || proofs.some((d) => !!d.issueDate && d.issueDate >= oldest);
  },
  {
    name: 'check_proof_of_address_age',
    description: 'True if a proof of address is recent enough, or none was provided.',
    schema: z.object({ provided: documents, reviewDate: z.string() }),
  },
);
