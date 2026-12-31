// The onboarding case: what the agents review. All data is synthetic.
import { z } from 'zod';

const text = z.string().trim().min(1);
const isoDate = z.iso.date(); // YYYY-MM-DD
const countryCode = z.string().regex(/^[A-Z]{2}$/, 'Use a 2-letter country code, e.g. GB');

export const CustomerProfileSchema = z.object({
  fullName: text,
  dateOfBirth: isoDate,
  nationality: countryCode,
  email: z.email(),
});

export const AddressSchema = z.object({
  line1: text,
  city: text,
  postcode: text,
  country: countryCode,
});

/** Details as printed on the ID, so they can be compared with the profile. */
export const IdentitySchema = z.object({
  idType: z.enum(['PASSPORT', 'NATIONAL_ID', 'DRIVING_LICENCE']),
  idNumber: text,
  fullName: text,
  dateOfBirth: isoDate,
  expiryDate: isoDate,
});

export const EmploymentSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('EMPLOYED'),
    employerName: text,
    jobTitle: text,
    annualIncome: z.number().nonnegative(),
  }),
  z.object({
    type: z.literal('BUSINESS_OWNER'),
    companyName: text,
    registrationNumber: text,
    industry: text,
    annualIncome: z.number().nonnegative(),
  }),
]);

export const DocumentTypeSchema = z.enum([
  'ID_DOCUMENT',
  'PROOF_OF_ADDRESS',
  'PROOF_OF_INCOME',
  'COMPANY_REGISTRATION',
]);

/** Information about an uploaded document. No real files are stored. */
export const SupportingDocumentSchema = z.object({
  type: DocumentTypeSchema,
  fileName: text,
  issueDate: isoDate.optional(),
  expiryDate: isoDate.optional(),
  nameOnDocument: text.optional(),
  addressOnDocument: AddressSchema.optional(),
});

export const RiskIndicatorsSchema = z.object({
  politicallyExposed: z.boolean(),
  sanctionsMatch: z.boolean(),
  adverseMedia: z.boolean(),
  highRiskCountry: z.boolean(),
  expectedMonthlyTurnover: z.number().nonnegative(),
});

/** A case as submitted by the user. */
export const NewCaseSchema = z.object({
  profile: CustomerProfileSchema,
  identity: IdentitySchema,
  address: AddressSchema,
  employment: EmploymentSchema,
  // May be empty: a missing document is something the agents must detect.
  documents: z.array(SupportingDocumentSchema),
  riskIndicators: RiskIndicatorsSchema,
});

/** A case once saved. */
export const OnboardingCaseSchema = NewCaseSchema.extend({
  id: text,
  createdAt: z.iso.datetime(),
});

export type CustomerProfile = z.infer<typeof CustomerProfileSchema>;
export type Address = z.infer<typeof AddressSchema>;
export type Identity = z.infer<typeof IdentitySchema>;
export type Employment = z.infer<typeof EmploymentSchema>;
export type DocumentType = z.infer<typeof DocumentTypeSchema>;
export type SupportingDocument = z.infer<typeof SupportingDocumentSchema>;
export type RiskIndicators = z.infer<typeof RiskIndicatorsSchema>;
export type NewCase = z.infer<typeof NewCaseSchema>;
export type OnboardingCase = z.infer<typeof OnboardingCaseSchema>;
