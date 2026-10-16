/** Single source for the FAQ accordion and its FAQPage structured data. */
export const FAQS: { question: string; answer: string }[] = [
  {
    question: 'What does “Sanad Verified” actually mean?',
    answer:
      'It means a person at Noor has looked at the scholar’s certificates and checked them against the issuing institution. The badge tooltip always states what was checked and on what date. It is a check on documents and identity — it is not Noor certifying anyone’s religious authority or fitness to give a ruling.',
  },
  {
    question: 'Is Noor free to use?',
    answer:
      'Searching, viewing profiles and sending enquiries are free for the community. Creating a scholar profile and being verified is free as well. We do not take a commission from what you agree to pay.',
  },
  {
    question: 'Does Noor handle the payment?',
    answer:
      'No. You settle payment directly with the scholar. Noor records the amount you agreed so that both sides have the same written record, but it does not hold funds, process payments, or arbitrate money disputes.',
  },
  {
    question: 'Can I find a female teacher for my daughter?',
    answer:
      'Yes. Every teaching profile states whether they teach girls, boys or both, and it is one of the main filters on the search page. It is stated by the scholar rather than inferred, so what you see is what they have committed to.',
  },
  {
    question: 'Does Noor favour any maslak or madhhab?',
    answer:
      'No. Scholars may optionally state their maslak and fiqh madhhab so that you can filter for what your community follows. Those fields are filters only — they are deliberately excluded from how results are ordered, and we have an automated test that fails the build if they ever creep into the ranking.',
  },
  {
    question: 'When does a scholar see my phone number?',
    answer:
      'Only after they accept your enquiry. Until then you communicate through Noor, and their details are hidden from you as well. This protects both sides from cold-calling and from having their number scraped.',
  },
  {
    question: 'How are reviews kept honest?',
    answer:
      'A review can only be attached to a booking that the platform saw reach completion, and there can be at most one review per booking. This is enforced by the database, not just the interface, so a review with no engagement behind it cannot exist.',
  },
  {
    question: 'I completed my hifz at a small madrasa nobody has heard of. Can I still join?',
    answer:
      'Yes. If your institution is not yet in our registry you can enter it by name and upload your certificate, and we will verify it directly. Being outside the well-known institutions is exactly the situation Noor is meant to help with.',
  },
];
