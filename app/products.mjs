// Product catalogue (owner request, 28 Oct 2026): every Great Eastern product the adviser can sell, so typing a product
// name fills in the insurer, category and how it is paid. Names from greateasternlife.com/sg "Our products" and
// "Corporate & Commercial" (checked 28 Oct 2026), plus Great Eastern group and business covers and the products in the
// owner's book. Categories match advisory-rules.mjs POLICY_CATEGORIES.
// Fields: [name, category, payment] where payment is 'annual' (general insurance and yearly-renewable covers),
// 'single' (one-off, e.g. a single trip) or null (life plans: the adviser chooses).
const GE='Great Eastern';
export const GE_PRODUCTS=[
 // Life
 ['GREAT Life Advantage 4 Plus','death',null],['GREAT Life Advantage 4','death',null],['GREAT Term 2','death',null],['GREAT Life Multiplier','death',null],
 ['Prestige Legacy Index','death',null],['Prestige Life Gold','death',null],['GoGreat Term Life','death',null],['DIRECT - GREAT Term','death',null],
 ['DIRECT - GREAT Life II','death',null],['Great Eastern Cares Term Plan','death',null],['My Protector','death',null],
 ['Dependants\' Protection Scheme (DPS)','death','annual'],['Great Legacy Programme','death',null],
 // Health
 ['Great Supreme Health P Plus','hospital','annual'],['Great Supreme Health P Prime','hospital','annual'],['Great Supreme Health A Plus','hospital','annual'],
 ['Great Supreme Health B Plus','hospital','annual'],['Great Supreme Health Standard','hospital','annual'],['GREAT Hospital Cash','hospital','annual'],
 ['Prestige Global Health Options','hospital','annual'],['Great CareShield Supreme','long_term_care',null],['Great CareShield Enhanced','long_term_care',null],
 ['Great CareShield Advantage','long_term_care',null],['Pay Assure','income_protection',null],['LifeSecure','income_protection',null],
 ['Cancer Guard','ci',null],['Maternity Protect Series','hospital','single'],['GREAT Critical Cover Series','ci',null],
 // Personal accident (yearly renewable)
 ['Great Protector Active Basic','accident','annual'],['Great Protector Active Classic','accident','annual'],['Great Protector Active Elite','accident','annual'],
 ['GREAT Junior Protector','accident','annual'],['Great Golden Protector','accident','annual'],['Prestige PACare','accident','annual'],
 ['PA Supreme','accident','annual'],['Great Accident Care II','accident','annual'],['AccidentCare Plus II','accident','annual'],
 // Retirement and wealth
 ['Lifetime Boost','savings',null],['GREAT Lifetime Payout 3','savings',null],['GREAT Prime Rewards 3','savings',null],['GREAT Retire Income','savings',null],
 ['GREAT Flexi Advantage','savings',null],['Legacy Income','savings',null],['Index Income (USD)','savings',null],['Prestige Life Rewards Series','savings',null],
 ['Prestige Wealth Legacy','savings',null],['GREAT Index Income','savings',null],['GREAT Wealth Multiplier 3','savings',null],['GREAT SP','savings','single'],
 ['GREAT SP USD','savings','single'],['GREAT SP Special','savings','single'],['GREAT Flexi Cashback','savings',null],['GREAT Flexi Goal','savings',null],
 ['GREAT Flexi Saver','savings',null],['GREAT Wealth Advantage 4','investment',null],['Great Invest Advantage','investment','single'],['Prestige Portfolio','investment',null],
 // Personal general insurance
 ['GREAT TravelCare','travel','single'],['TravelSmart Premier','travel','single'],['GREAT EV Protect','motor','annual'],['Drive and Save Plus','motor','annual'],
 ['GREAT Home Protect','home','annual'],['GREAT Maid Protect','maid','annual'],
 // Business and group
 ['BizSupreme','business','annual'],['BizSupreme Eateries Package','business','annual'],['BizSupreme Education Package','business','annual'],
 ['BizSupreme Office Package','business','annual'],['BizSupreme Retail Package','business','annual'],['BizSupreme Wholesale / Light Industrial Package','business','annual'],
 ['Work Injury Compensation','wica','annual'],['Public Liability','liability','annual'],['Group Term Life','group_life','annual'],
 ['Group Hospital & Surgical','group_health','annual'],['Group Major Medical','group_health','annual'],['Group Outpatient','group_health','annual'],
 ['Group Dental','group_health','annual'],['Group Personal Accident','group_accident','annual'],['Group Critical Illness','group_life','annual'],
 ['Group Disability Income','group_life','annual']].map(([name,category,payment])=>({name,insurer:GE,category,payment}));

const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
// Exact or near-exact catalogue match ("great supreme health a plus" = "Great Supreme Health A Plus").
export function catalogueProduct(name){const t=norm(name);if(!t)return null;return GE_PRODUCTS.find(p=>norm(p.name)===t)||GE_PRODUCTS.filter(p=>t.startsWith(norm(p.name))).sort((a,b)=>b.name.length-a.name.length)[0]||null}

// General insurance and group covers: renewed yearly, not part of the personal protection gap figures.
export const GENERAL_CATEGORIES=['travel','pet','home','motor','maid','business','wica','liability','group_life','group_health','group_accident',
 'product_liability','marine_cargo','fire_property','professional_indemnity','directors_officers','cyber','contractors_all_risks','foreign_worker_medical','foreign_worker_bond','commercial_motor','other_general'];
// Business (commercial) lines: renewals of these are flagged earlier so there is time to get comparison quotes (owner, 18 Nov 2026).
export const COMMERCIAL_CATEGORIES=new Set(['business','wica','liability','group_life','group_health','group_accident','product_liability','marine_cargo','fire_property',
 'professional_indemnity','directors_officers','cyber','contractors_all_risks','foreign_worker_medical','foreign_worker_bond','commercial_motor']);
export const isGeneral=category=>GENERAL_CATEGORIES.includes(category);
export const CATEGORY_NAMES={death:'Death / TPD',ci:'Critical illness',eci:'Early critical illness',long_term_care:'Long-term care',income_protection:'Income protection',
 hospital:'Hospital / Shield',accident:'Accident',savings:'Savings',investment:'Investment',travel:'Travel',pet:'Pet',home:'Home',motor:'Car / motor',maid:'Maid / helper',
 business:'Business / property',wica:'Work injury (WICA)',liability:'Public liability',group_life:'Group term / CI',group_health:'Group hospital & medical',group_accident:'Group personal accident',
 product_liability:'Product liability',marine_cargo:'Marine cargo',fire_property:'Fire / property',professional_indemnity:'Professional indemnity',directors_officers:'Directors & officers',
 cyber:'Cyber',contractors_all_risks:'Contractor\'s all risks',foreign_worker_medical:'Foreign worker medical',foreign_worker_bond:'Foreign worker bond',commercial_motor:'Commercial vehicle',
 other_general:'Other general insurance'};
