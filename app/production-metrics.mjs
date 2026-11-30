export const PRODUCTION_SETTINGS_ID = '654ecb3c-a21e-45e4-9efb-7bcff6732d7e';
export const DEFAULT_PRODUCTION_SETTINGS = Object.freeze({totalTarget:0,ahTarget:0,lifeTarget:0,giTarget:0,ifastAumTarget:0,qualifyingStatuses:['ISSUED','ACTIVE']});
const nonnegative = value => Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : 0;

export function productionMetrics(records, month, settings = DEFAULT_PRODUCTION_SETTINGS) {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new Error('Reporting month must be YYYY-MM.');
  const eligible = new Set(settings.qualifyingStatuses || DEFAULT_PRODUCTION_SETTINGS.qualifyingStatuses);
  const seen = new Set();
  const cases = (records || []).filter(row => {
    if (row.kind !== 'production' || row.month !== month || !eligible.has(row.caseStatus)) return false;
    const key = String(row.policyReference || row.id || '').trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const ah = cases.filter(row => row.productClass === 'AH').length;
  const life = cases.filter(row => row.productClass === 'LIFE').length;
  const gi = cases.filter(row => row.productClass === 'GI').length;
  const investments = (records || []).filter(row => row.kind === 'client' || row.kind === 'lead').flatMap(row => row.investmentPositions || []);
  const ifast = investments.filter(row => row.platform === 'iFAST' && row.valuationStatus === 'actual' && row.valuationDate && row.valuationSource && nonnegative(row.currentValue) > 0);
  return {month,total:cases.length,ah,life,gi,unclassified:cases.length-ah-life-gi,
    targets:{total:nonnegative(settings.totalTarget),ah:nonnegative(settings.ahTarget),life:nonnegative(settings.lifeTarget),gi:nonnegative(settings.giTarget),ifastAum:nonnegative(settings.ifastAumTarget)},
    ifastAum:ifast.reduce((sum,row)=>sum+Number(row.currentValue),0),
    ifastValuationDate:ifast.length?ifast.map(row=>row.valuationDate).sort()[0]:null,
    ifastSources:[...new Set(ifast.map(row=>row.valuationSource))]};
}
