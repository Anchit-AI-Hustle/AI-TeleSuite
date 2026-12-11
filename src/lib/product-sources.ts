// Only fixed, reviewed public URLs are fetched. User-provided URLs are not fetched.
export const PRODUCT_SOURCES: Record<string,string[]> = {
 ET:['https://economictimes.indiatimes.com/plans.cms','https://economictimes.indiatimes.com/prime/faq','https://economictimes.indiatimes.com/et_benefits.cms'],
 TOI:['https://timesofindia.indiatimes.com/toi-plus/faq'],
 timeshealth:['https://timeshealthplus.com/TH/plans','https://timeshealthplus.com/TH/diet-plans'],
 'timeshealth-yoga':['https://timeshealthplus.com/TH/plans'],
 'times-marathon':['https://timeshealthplus.com/times-events/marathon'],
};
export const LIVE_KB_PREFIX='official-live:';
export const LIVE_KB_TTL=6*60*60*1000;
