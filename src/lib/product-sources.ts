// Only fixed, reviewed public URLs are fetched. User-provided URLs are not fetched.
export const PRODUCT_SOURCES: Record<string, string[]> = {
  ET: [
    'https://buy.indiatimes.com/ET/plans',
    'https://economictimes.indiatimes.com/prime/faq',
    'https://economictimes.indiatimes.com/et_benefits.cms',
  ],
  TOI: [
    'https://buy.indiatimes.com/TOI/plans',
    'https://timesofindia.indiatimes.com/toi-plus/faq',
  ],
  timeshealth: [
    'https://timeshealthplus.com/TH/plans',
    'https://timeshealthplus.com/TH/diet-plans',
    'https://timeshealthplus.com/TH/mindful-monday-yoga',
  ],
  'times-marathon': ['https://timeshealthplus.com/times-events/marathon'],
};

export const LIVE_KB_PREFIX = 'official-live:';
export const LIVE_KB_TTL = 6 * 60 * 60 * 1000;
