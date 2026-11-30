// Source-dated Singapore CPF reference rules used by the life timeline. Verified 13 Oct 2026
// against CPF Board pages (links below). Update this file, with sources, when CPF publishes changes.
// Contribution rates and allocation stay in planning.mjs (2026 rates, shared with the calculator).
export const SG_RULES_VERIFIED='2026-10-13';
export const SOURCES=Object.freeze({
 retirementSums:'https://www.cpf.gov.sg/service/article/what-are-the-retirement-sums-basic-retirement-sum-brs-full-retirement-sum-frs-and-enhanced-retirement-sum-ers',
 interest:'https://www.cpf.gov.sg/service/article/what-are-the-cpf-interest-rates',
 bhs:'https://www.cpf.gov.sg/service/article/what-is-the-basic-healthcare-sum',
 payoutEstimator:'https://www.cpf.gov.sg/service/article/what-is-the-monthly-payout-estimator'
});
// BRS/FRS by the year a member turns 55 (fixed for life once 55). FRS = 2 × BRS.
const COHORT_SUMS={2025:{brs:106500,frs:213000},2026:{brs:110200,frs:220400},2027:{brs:114100,frs:228200}};
// ERS is a yearly cap for everyone 55 and above (4 × BRS from 2025).
const ERS_BY_YEAR={2026:440800,2027:456400};
export const LATEST_PUBLISHED_COHORT=2027;

// Retirement sums for the cohort turning 55 in `year`. Unpublished future cohorts use the latest
// published figures and are flagged official:false; they are never presented as official.
export function retirementSums(year){
 const official=Object.hasOwn(COHORT_SUMS,year);
 const base=COHORT_SUMS[official?year:Math.min(Math.max(year,2025),LATEST_PUBLISHED_COHORT)];
 const ers=ERS_BY_YEAR[Math.min(Math.max(year,2026),2027)];
 const note=official?'Published by CPF Board':year<2025?`Fixed for the ${year} cohort; check the member's CPF statement (not in this table)`:`Not yet announced for ${year}; latest published (${LATEST_PUBLISHED_COHORT}) figures shown for reference`;
 return {...base,ers,cohortYear:year,official,note};
}
// Basic Healthcare Sum: S$79,000 in 2026 for members below 65; fixed for life in the year a member turns 65.
// Later years are not published, so the 2026 figure is held and flagged.
export function basicHealthcareSum(year){return {amount:79000,official:year===2026,note:year===2026?'Published by CPF Board':'Future BHS not announced; 2026 figure held'}}

// Annual interest. OA 2.5% (legislated minimum); SA, MA, RA 4% (floor). Extra interest:
// below 55: +1% on the first S$60,000 of combined balances (OA counted up to S$20,000);
// 55 and above: +2% on the first S$30,000 and +1% on the next S$30,000 (OA up to S$20,000).
// Approximated annually on opening balances; CPF computes monthly on the lowest balance.
export const CPF_INTEREST=Object.freeze({oa:.025,smra:.04});
export function cpfInterest({oa=0,sa=0,ma=0,ra=0},age){
 const base={oa:oa*CPF_INTEREST.oa,sa:sa*CPF_INTEREST.smra,ma:ma*CPF_INTEREST.smra,ra:ra*CPF_INTEREST.smra};
 const eligible=Math.min(oa,20000)+sa+ma+ra;
 const extra=age<55?Math.min(eligible,60000)*.01:Math.min(eligible,30000)*.02+Math.min(Math.max(eligible-30000,0),30000)*.01;
 // Extra interest is credited to SA (below 55) or RA (55+), never to OA.
 return {base,extra,creditTo:age<55?'sa':'ra'};
}
// CPF LIFE payouts depend on CPF Board pricing that is not public; the timeline uses the adviser-entered
// estimate from the CPF Payout Estimator. These published 2026-cohort reference points are context only.
export const CPF_LIFE_REFERENCE_2026=Object.freeze([{sum:'BRS',setAside:110200,monthlyFrom65:950},{sum:'FRS',setAside:220400,monthlyFrom65:1780},{sum:'ERS',setAside:440800,monthlyFrom65:3440}]);
export const CPF_LIFE_PAYOUT_AGE=65;
