import type { Address, NewCase } from '@ocr/contracts';

// Field names as a person would say them.
const LABELS: Record<string, string> = {
  fullName: 'Full name',
  dateOfBirth: 'Date of birth',
  nationality: 'Nationality',
  email: 'Email',
  idType: 'ID type',
  idNumber: 'ID number',
  expiryDate: 'Expiry date',
  issueDate: 'Issue date',
  line1: 'Street',
  city: 'City',
  postcode: 'Postcode',
  country: 'Country',
  type: 'Type',
  employerName: 'Employer',
  jobTitle: 'Job title',
  companyName: 'Company',
  registrationNumber: 'Registration number',
  industry: 'Industry',
  annualIncome: 'Annual income',
  politicallyExposed: 'Politically exposed',
  sanctionsMatch: 'Sanctions match',
  adverseMedia: 'Adverse media',
  highRiskCountry: 'High-risk country',
  expectedMonthlyTurnover: 'Expected monthly turnover',
  fileName: 'File',
  nameOnDocument: 'Name on document',
  addressOnDocument: 'Address on document',
};

/** DRIVING_LICENCE -> Driving licence */
const words = (code: string) => code.charAt(0) + code.slice(1).toLowerCase().replaceAll('_', ' ');

const formatAddress = (a: Address) => `${a.line1}\n${a.city} ${a.postcode}\n${a.country}`;

const show = (key: string, value: unknown) => {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (key === 'type' || key === 'idType') return words(String(value));
  return String(value);
};

function Details({ title, values }: { title: string; values: object }) {
  return (
    <section className="card">
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        {Object.entries(values).map(([key, value]) => (
          <div key={key} className="contents">
            <dt className="text-slate-500">{LABELS[key] ?? key}</dt>
            <dd className="whitespace-pre-line break-words">{show(key, value)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** The whole case as cards, for the case page and for what a past review checked. */
export function CaseDetails({ data }: { data: NewCase }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <Details title="Customer profile" values={data.profile} />
        <Details title="Identity" values={data.identity} />
        <Details title="Address" values={data.address} />
        <Details title="Employment or company" values={data.employment} />
        <Details title="Risk indicators" values={data.riskIndicators} />
      </div>

      <h2 className="font-semibold">Supporting documents</h2>
      {data.documents.length === 0 && <p className="card text-sm">None provided.</p>}
      <div className="grid gap-4 md:grid-cols-3">
        {data.documents.map(({ type, addressOnDocument: a, ...fields }, i) => (
          <Details
            key={i}
            title={words(type)}
            values={{ ...fields, ...(a && { addressOnDocument: formatAddress(a) }) }}
          />
        ))}
      </div>
    </div>
  );
}
