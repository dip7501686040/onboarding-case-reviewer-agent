const daysAgo = (days: number): string =>
  new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

/** The sample files write recent dates as "@days-ago:30"; turn them into real dates. */
export const fillDates = (text: string): string =>
  text.replace(/@days-ago:(\d+)/g, (_, days: string) => daysAgo(Number(days)));

/** A complete synthetic case to edit. */
export const caseTemplate = (): string =>
  JSON.stringify(
    {
      profile: {
        fullName: 'Emily Carter',
        dateOfBirth: '1991-05-17',
        nationality: 'GB',
        email: 'emily.carter@mailbox.example',
      },
      identity: {
        idType: 'PASSPORT',
        idNumber: '540918276',
        fullName: 'Emily Carter',
        dateOfBirth: '1991-05-17',
        expiryDate: '2032-01-31',
      },
      address: { line1: '31 Maple Grove', city: 'Oxford', postcode: 'OX4 2QP', country: 'GB' },
      employment: {
        type: 'EMPLOYED',
        employerName: 'Fernleigh Systems Ltd',
        jobTitle: 'Software Engineer',
        annualIncome: 45000,
      },
      documents: [
        {
          type: 'ID_DOCUMENT',
          fileName: 'passport.pdf',
          expiryDate: '2032-01-31',
          nameOnDocument: 'Emily Carter',
        },
        {
          type: 'PROOF_OF_ADDRESS',
          fileName: 'utility-bill.pdf',
          issueDate: daysAgo(30),
          nameOnDocument: 'Emily Carter',
          addressOnDocument: {
            line1: '31 Maple Grove',
            city: 'Oxford',
            postcode: 'OX4 2QP',
            country: 'GB',
          },
        },
        {
          type: 'PROOF_OF_INCOME',
          fileName: 'payslip.pdf',
          issueDate: daysAgo(20),
          nameOnDocument: 'Emily Carter',
        },
      ],
      riskIndicators: {
        politicallyExposed: false,
        sanctionsMatch: false,
        adverseMedia: false,
        highRiskCountry: false,
        expectedMonthlyTurnover: 3000,
      },
    },
    null,
    2,
  );
