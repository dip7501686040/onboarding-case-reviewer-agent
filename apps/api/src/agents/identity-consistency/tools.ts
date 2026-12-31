// Field comparisons, as LangChain tools. They are plain rules: no model involved.
import { tool } from '@langchain/core/tools';
import { AddressSchema, type Address } from '@ocr/contracts';
import { z } from 'zod';

/** Ignores capitals, accents and extra spaces. */
export const normalise = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

const addressKey = (a: Address): string =>
  [a.line1, a.city, a.postcode.replace(/\s/g, ''), a.country].map(normalise).join('|');

export const compareDateOfBirth = tool(({ profile, id }): boolean => profile === id, {
  name: 'compare_date_of_birth',
  description: 'True if the date of birth on the ID matches the profile.',
  schema: z.object({ profile: z.string(), id: z.string() }),
});

export const compareNames = tool(
  ({ expected, others }): boolean => {
    const allowed = new Set(expected.map(normalise));
    return others.every((name) => allowed.has(normalise(name)));
  },
  {
    name: 'compare_names',
    description: 'True if every name is one of the expected names.',
    schema: z.object({ expected: z.array(z.string()), others: z.array(z.string()) }),
  },
);

export const compareAddresses = tool(
  ({ stated, proofs }): boolean =>
    proofs.some((proof) => addressKey(proof as Address) === addressKey(stated as Address)),
  {
    name: 'compare_addresses',
    description: 'True if any proof of address shows the stated address.',
    schema: z.object({ stated: AddressSchema, proofs: z.array(AddressSchema) }),
  },
);
