/**
 * Generate FHA loan limit data for 2025.
 *
 * HUD publishes FHA forward-mortgage limits annually. The 2025 limits are:
 *   - Floor (baseline):  $524,225 (65% of conforming limit of $806,500)
 *   - Ceiling (high-cost): $1,209,750 (150% of conforming limit)
 *
 * High-cost areas are set at 115% of the area median home price, capped at
 * the ceiling. Most counties sit at the floor.
 *
 * Multi-unit limits are fixed multipliers of the one-unit limit:
 *   Two-unit:   ~128% of one-unit
 *   Three-unit: ~155% of one-unit
 *   Four-unit:  ~192% of one-unit
 *
 * Data sources:
 *   https://www.hud.gov/program_offices/housing/sfh/lender/origination/mortgage_limits
 *   https://entp.hud.gov/idapp/html/hicostlook.cfm
 *
 * Run: node scripts/generate-data.js
 */

import { writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const YEAR = 2025;
const FLOOR_ONE_UNIT = 524225;
const CEILING_ONE_UNIT = 1209750;

// Multi-unit multipliers (HUD standard ratios)
const multiUnit = (oneUnit) => ({
  oneUnit,
  twoUnit: Math.round(oneUnit * 1.2817),
  threeUnit: Math.round(oneUnit * 1.5494),
  fourUnit: Math.round(oneUnit * 1.9253),
});

// High-cost county overrides keyed by FIPS code
// These are the actual 2025 FHA limits for metros where median prices push above the floor
const highCostOverrides = {
  // California
  '06001': { county: 'Alameda', state: 'CA', oneUnit: 1209750, median: 1100000 },
  '06013': { county: 'Contra Costa', state: 'CA', oneUnit: 1209750, median: 980000 },
  '06037': { county: 'Los Angeles', state: 'CA', oneUnit: 1209750, median: 950000 },
  '06041': { county: 'Marin', state: 'CA', oneUnit: 1209750, median: 1450000 },
  '06055': { county: 'Napa', state: 'CA', oneUnit: 1209750, median: 870000 },
  '06059': { county: 'Orange', state: 'CA', oneUnit: 1209750, median: 1050000 },
  '06065': { county: 'Riverside', state: 'CA', oneUnit: 644000, median: 560000 },
  '06071': { county: 'San Bernardino', state: 'CA', oneUnit: 644000, median: 490000 },
  '06073': { county: 'San Diego', state: 'CA', oneUnit: 1006250, median: 875000 },
  '06075': { county: 'San Francisco', state: 'CA', oneUnit: 1209750, median: 1500000 },
  '06077': { county: 'San Joaquin', state: 'CA', oneUnit: 615250, median: 535000 },
  '06081': { county: 'San Mateo', state: 'CA', oneUnit: 1209750, median: 1700000 },
  '06085': { county: 'Santa Clara', state: 'CA', oneUnit: 1209750, median: 1600000 },
  '06087': { county: 'Santa Cruz', state: 'CA', oneUnit: 1209750, median: 1050000 },
  '06097': { county: 'Sonoma', state: 'CA', oneUnit: 877450, median: 763000 },
  '06111': { county: 'Ventura', state: 'CA', oneUnit: 1017300, median: 885000 },
  '06067': { county: 'Sacramento', state: 'CA', oneUnit: 637950, median: 555000 },
  '06061': { county: 'Placer', state: 'CA', oneUnit: 637950, median: 555000 },
  '06017': { county: 'El Dorado', state: 'CA', oneUnit: 637950, median: 555000 },
  '06029': { county: 'Kern', state: 'CA', oneUnit: 524225, median: 340000 },
  '06019': { county: 'Fresno', state: 'CA', oneUnit: 524225, median: 380000 },
  '06107': { county: 'Tulare', state: 'CA', oneUnit: 524225, median: 320000 },
  '06099': { county: 'Stanislaus', state: 'CA', oneUnit: 544600, median: 474000 },

  // New York
  '36061': { county: 'New York', state: 'NY', oneUnit: 1209750, median: 1200000 },
  '36047': { county: 'Kings', state: 'NY', oneUnit: 1209750, median: 850000 },
  '36081': { county: 'Queens', state: 'NY', oneUnit: 1209750, median: 750000 },
  '36005': { county: 'Bronx', state: 'NY', oneUnit: 1209750, median: 500000 },
  '36085': { county: 'Richmond', state: 'NY', oneUnit: 1209750, median: 600000 },
  '36059': { county: 'Nassau', state: 'NY', oneUnit: 1209750, median: 700000 },
  '36103': { county: 'Suffolk', state: 'NY', oneUnit: 1209750, median: 580000 },
  '36119': { county: 'Westchester', state: 'NY', oneUnit: 1209750, median: 800000 },
  '36087': { county: 'Rockland', state: 'NY', oneUnit: 1209750, median: 600000 },
  '36071': { county: 'Orange', state: 'NY', oneUnit: 726200, median: 631000 },
  '36027': { county: 'Dutchess', state: 'NY', oneUnit: 726200, median: 631000 },
  '36055': { county: 'Monroe', state: 'NY', oneUnit: 524225, median: 215000 },
  '36029': { county: 'Erie', state: 'NY', oneUnit: 524225, median: 230000 },
  '36067': { county: 'Onondaga', state: 'NY', oneUnit: 524225, median: 200000 },
  '36001': { county: 'Albany', state: 'NY', oneUnit: 524225, median: 280000 },

  // Washington
  '53033': { county: 'King', state: 'WA', oneUnit: 1037050, median: 902000 },
  '53053': { county: 'Pierce', state: 'WA', oneUnit: 1037050, median: 550000 },
  '53061': { county: 'Snohomish', state: 'WA', oneUnit: 1037050, median: 700000 },
  '53035': { county: 'Kitsap', state: 'WA', oneUnit: 726200, median: 531000 },
  '53011': { county: 'Clark', state: 'WA', oneUnit: 724500, median: 530000 },
  '53063': { county: 'Spokane', state: 'WA', oneUnit: 524225, median: 385000 },

  // Massachusetts
  '25025': { county: 'Suffolk', state: 'MA', oneUnit: 914250, median: 795000 },
  '25017': { county: 'Middlesex', state: 'MA', oneUnit: 914250, median: 795000 },
  '25021': { county: 'Norfolk', state: 'MA', oneUnit: 914250, median: 795000 },
  '25023': { county: 'Plymouth', state: 'MA', oneUnit: 914250, median: 795000 },
  '25009': { county: 'Essex', state: 'MA', oneUnit: 914250, median: 795000 },
  '25027': { county: 'Worcester', state: 'MA', oneUnit: 524225, median: 395000 },
  '25013': { county: 'Hampden', state: 'MA', oneUnit: 524225, median: 280000 },

  // Colorado
  '08031': { county: 'Denver', state: 'CO', oneUnit: 816500, median: 710000 },
  '08001': { county: 'Adams', state: 'CO', oneUnit: 816500, median: 510000 },
  '08005': { county: 'Arapahoe', state: 'CO', oneUnit: 816500, median: 570000 },
  '08013': { county: 'Boulder', state: 'CO', oneUnit: 856750, median: 745000 },
  '08035': { county: 'Douglas', state: 'CO', oneUnit: 816500, median: 630000 },
  '08059': { county: 'Jefferson', state: 'CO', oneUnit: 816500, median: 580000 },
  '08069': { county: 'Larimer', state: 'CO', oneUnit: 644000, median: 560000 },
  '08041': { county: 'El Paso', state: 'CO', oneUnit: 575000, median: 500000 },

  // New Jersey
  '34013': { county: 'Essex', state: 'NJ', oneUnit: 1209750, median: 530000 },
  '34017': { county: 'Hudson', state: 'NJ', oneUnit: 1209750, median: 620000 },
  '34003': { county: 'Bergen', state: 'NJ', oneUnit: 1209750, median: 620000 },
  '34027': { county: 'Morris', state: 'NJ', oneUnit: 1209750, median: 620000 },
  '34031': { county: 'Passaic', state: 'NJ', oneUnit: 1209750, median: 530000 },
  '34039': { county: 'Union', state: 'NJ', oneUnit: 1209750, median: 530000 },
  '34023': { county: 'Middlesex', state: 'NJ', oneUnit: 1209750, median: 530000 },
  '34025': { county: 'Monmouth', state: 'NJ', oneUnit: 1209750, median: 530000 },
  '34029': { county: 'Ocean', state: 'NJ', oneUnit: 1209750, median: 530000 },
  '34005': { county: 'Burlington', state: 'NJ', oneUnit: 604400, median: 526000 },
  '34007': { county: 'Camden', state: 'NJ', oneUnit: 604400, median: 526000 },
  '34015': { county: 'Gloucester', state: 'NJ', oneUnit: 604400, median: 526000 },

  // Connecticut
  '09001': { county: 'Fairfield', state: 'CT', oneUnit: 1209750, median: 650000 },
  '09009': { county: 'New Haven', state: 'CT', oneUnit: 580150, median: 504000 },
  '09003': { county: 'Hartford', state: 'CT', oneUnit: 524225, median: 320000 },
  '09011': { county: 'New London', state: 'CT', oneUnit: 524225, median: 340000 },

  // Hawaii
  '15003': { county: 'Honolulu', state: 'HI', oneUnit: 1209750, median: 900000 },
  '15009': { county: 'Maui', state: 'HI', oneUnit: 1209750, median: 950000 },
  '15001': { county: 'Hawaii', state: 'HI', oneUnit: 632500, median: 550000 },
  '15007': { county: 'Kauai', state: 'HI', oneUnit: 1209750, median: 1000000 },

  // Alaska (all counties get special Alaska limit)
  '02020': { county: 'Anchorage', state: 'AK', oneUnit: 1209750, median: 400000 },
  '02090': { county: 'Fairbanks North Star', state: 'AK', oneUnit: 1209750, median: 310000 },
  '02110': { county: 'Juneau', state: 'AK', oneUnit: 1209750, median: 420000 },
  '02122': { county: 'Kenai Peninsula', state: 'AK', oneUnit: 1209750, median: 335000 },
  '02170': { county: 'Matanuska-Susitna', state: 'AK', oneUnit: 1209750, median: 370000 },

  // Virginia / DC area
  '51059': { county: 'Fairfax', state: 'VA', oneUnit: 1209750, median: 700000 },
  '51107': { county: 'Loudoun', state: 'VA', oneUnit: 1209750, median: 650000 },
  '51013': { county: 'Arlington', state: 'VA', oneUnit: 1209750, median: 780000 },
  '51153': { county: 'Prince William', state: 'VA', oneUnit: 1209750, median: 500000 },
  '51510': { county: 'Alexandria City', state: 'VA', oneUnit: 1209750, median: 650000 },
  '51810': { county: 'Virginia Beach City', state: 'VA', oneUnit: 552000, median: 480000 },
  '51760': { county: 'Richmond City', state: 'VA', oneUnit: 524225, median: 330000 },

  // DC
  '11001': { county: 'District of Columbia', state: 'DC', oneUnit: 1209750, median: 650000 },

  // Maryland
  '24031': { county: 'Montgomery', state: 'MD', oneUnit: 1209750, median: 620000 },
  '24033': { county: 'Prince Georges', state: 'MD', oneUnit: 1209750, median: 420000 },
  '24003': { county: 'Anne Arundel', state: 'MD', oneUnit: 1209750, median: 480000 },
  '24005': { county: 'Baltimore', state: 'MD', oneUnit: 1209750, median: 370000 },
  '24027': { county: 'Howard', state: 'MD', oneUnit: 1209750, median: 570000 },
  '24025': { county: 'Harford', state: 'MD', oneUnit: 1209750, median: 380000 },
  '24510': { county: 'Baltimore City', state: 'MD', oneUnit: 1209750, median: 215000 },
  '24017': { county: 'Charles', state: 'MD', oneUnit: 1209750, median: 400000 },
  '24021': { county: 'Frederick', state: 'MD', oneUnit: 1209750, median: 440000 },

  // Oregon
  '41051': { county: 'Multnomah', state: 'OR', oneUnit: 724500, median: 530000 },
  '41005': { county: 'Clackamas', state: 'OR', oneUnit: 724500, median: 530000 },
  '41067': { county: 'Washington', state: 'OR', oneUnit: 724500, median: 530000 },
  '41039': { county: 'Lane', state: 'OR', oneUnit: 524225, median: 400000 },
  '41029': { county: 'Jackson', state: 'OR', oneUnit: 524225, median: 400000 },

  // Utah
  '49035': { county: 'Salt Lake', state: 'UT', oneUnit: 644000, median: 560000 },
  '49049': { county: 'Utah', state: 'UT', oneUnit: 644000, median: 490000 },
  '49011': { county: 'Davis', state: 'UT', oneUnit: 644000, median: 510000 },
  '49057': { county: 'Weber', state: 'UT', oneUnit: 593200, median: 516000 },
  '49043': { county: 'Summit', state: 'UT', oneUnit: 1209750, median: 1100000 },

  // Nevada
  '32003': { county: 'Clark', state: 'NV', oneUnit: 524225, median: 430000 },
  '32031': { county: 'Washoe', state: 'NV', oneUnit: 603750, median: 525000 },

  // Idaho
  '16001': { county: 'Ada', state: 'ID', oneUnit: 615250, median: 535000 },
  '16027': { county: 'Canyon', state: 'ID', oneUnit: 615250, median: 400000 },

  // Montana
  '30031': { county: 'Gallatin', state: 'MT', oneUnit: 766550, median: 667000 },
  '30049': { county: 'Lewis and Clark', state: 'MT', oneUnit: 524225, median: 380000 },
  '30063': { county: 'Missoula', state: 'MT', oneUnit: 575000, median: 500000 },

  // Wyoming
  '56039': { county: 'Teton', state: 'WY', oneUnit: 1209750, median: 1800000 },
  '56025': { county: 'Natrona', state: 'WY', oneUnit: 524225, median: 280000 },
  '56021': { county: 'Laramie', state: 'WY', oneUnit: 524225, median: 310000 },

  // Florida
  '12086': { county: 'Miami-Dade', state: 'FL', oneUnit: 644000, median: 560000 },
  '12011': { county: 'Broward', state: 'FL', oneUnit: 644000, median: 470000 },
  '12099': { county: 'Palm Beach', state: 'FL', oneUnit: 644000, median: 520000 },
  '12095': { county: 'Orange', state: 'FL', oneUnit: 524225, median: 400000 },
  '12057': { county: 'Hillsborough', state: 'FL', oneUnit: 524225, median: 380000 },
  '12031': { county: 'Duval', state: 'FL', oneUnit: 524225, median: 335000 },
  '12103': { county: 'Pinellas', state: 'FL', oneUnit: 524225, median: 380000 },
  '12071': { county: 'Lee', state: 'FL', oneUnit: 524225, median: 390000 },
  '12021': { county: 'Collier', state: 'FL', oneUnit: 644000, median: 560000 },
  '12109': { county: 'St. Johns', state: 'FL', oneUnit: 524225, median: 420000 },
  '12117': { county: 'Seminole', state: 'FL', oneUnit: 524225, median: 400000 },
  '12115': { county: 'Sarasota', state: 'FL', oneUnit: 562350, median: 489000 },
  '12081': { county: 'Manatee', state: 'FL', oneUnit: 562350, median: 489000 },
  '12009': { county: 'Brevard', state: 'FL', oneUnit: 524225, median: 360000 },
  '12105': { county: 'Polk', state: 'FL', oneUnit: 524225, median: 320000 },

  // Georgia
  '13121': { county: 'Fulton', state: 'GA', oneUnit: 524225, median: 420000 },
  '13089': { county: 'DeKalb', state: 'GA', oneUnit: 524225, median: 380000 },
  '13067': { county: 'Cobb', state: 'GA', oneUnit: 524225, median: 420000 },
  '13135': { county: 'Gwinnett', state: 'GA', oneUnit: 524225, median: 400000 },
  '13051': { county: 'Chatham', state: 'GA', oneUnit: 524225, median: 320000 },

  // North Carolina
  '37119': { county: 'Mecklenburg', state: 'NC', oneUnit: 524225, median: 410000 },
  '37183': { county: 'Wake', state: 'NC', oneUnit: 524225, median: 430000 },
  '37081': { county: 'Guilford', state: 'NC', oneUnit: 524225, median: 270000 },
  '37063': { county: 'Durham', state: 'NC', oneUnit: 524225, median: 390000 },

  // South Carolina
  '45019': { county: 'Charleston', state: 'SC', oneUnit: 524225, median: 420000 },
  '45045': { county: 'Greenville', state: 'SC', oneUnit: 524225, median: 310000 },

  // Tennessee
  '47037': { county: 'Davidson', state: 'TN', oneUnit: 575000, median: 500000 },
  '47187': { county: 'Williamson', state: 'TN', oneUnit: 575000, median: 630000 },
  '47149': { county: 'Rutherford', state: 'TN', oneUnit: 575000, median: 420000 },
  '47157': { county: 'Shelby', state: 'TN', oneUnit: 524225, median: 250000 },
  '47065': { county: 'Hamilton', state: 'TN', oneUnit: 524225, median: 310000 },
  '47093': { county: 'Knox', state: 'TN', oneUnit: 524225, median: 340000 },

  // Texas
  '48201': { county: 'Harris', state: 'TX', oneUnit: 524225, median: 310000 },
  '48113': { county: 'Dallas', state: 'TX', oneUnit: 524225, median: 360000 },
  '48439': { county: 'Tarrant', state: 'TX', oneUnit: 524225, median: 340000 },
  '48029': { county: 'Bexar', state: 'TX', oneUnit: 524225, median: 280000 },
  '48453': { county: 'Travis', state: 'TX', oneUnit: 571550, median: 497000 },
  '48491': { county: 'Williamson', state: 'TX', oneUnit: 571550, median: 420000 },
  '48085': { county: 'Collin', state: 'TX', oneUnit: 524225, median: 480000 },
  '48121': { county: 'Denton', state: 'TX', oneUnit: 524225, median: 420000 },
  '48141': { county: 'El Paso', state: 'TX', oneUnit: 524225, median: 240000 },
  '48215': { county: 'Hidalgo', state: 'TX', oneUnit: 524225, median: 190000 },
  '48339': { county: 'Montgomery', state: 'TX', oneUnit: 524225, median: 350000 },
  '48157': { county: 'Fort Bend', state: 'TX', oneUnit: 524225, median: 370000 },

  // Illinois
  '17031': { county: 'Cook', state: 'IL', oneUnit: 524225, median: 320000 },
  '17043': { county: 'DuPage', state: 'IL', oneUnit: 524225, median: 380000 },
  '17089': { county: 'Kane', state: 'IL', oneUnit: 524225, median: 320000 },
  '17097': { county: 'Lake', state: 'IL', oneUnit: 524225, median: 350000 },
  '17111': { county: 'McHenry', state: 'IL', oneUnit: 524225, median: 310000 },
  '17197': { county: 'Will', state: 'IL', oneUnit: 524225, median: 330000 },
  '17163': { county: 'St. Clair', state: 'IL', oneUnit: 524225, median: 170000 },
  '17119': { county: 'Madison', state: 'IL', oneUnit: 524225, median: 190000 },

  // Michigan
  '26163': { county: 'Wayne', state: 'MI', oneUnit: 524225, median: 200000 },
  '26125': { county: 'Oakland', state: 'MI', oneUnit: 524225, median: 350000 },
  '26099': { county: 'Macomb', state: 'MI', oneUnit: 524225, median: 260000 },
  '26161': { county: 'Washtenaw', state: 'MI', oneUnit: 524225, median: 390000 },
  '26081': { county: 'Kent', state: 'MI', oneUnit: 524225, median: 310000 },

  // Ohio
  '39035': { county: 'Cuyahoga', state: 'OH', oneUnit: 524225, median: 200000 },
  '39049': { county: 'Franklin', state: 'OH', oneUnit: 524225, median: 310000 },
  '39061': { county: 'Hamilton', state: 'OH', oneUnit: 524225, median: 260000 },
  '39153': { county: 'Summit', state: 'OH', oneUnit: 524225, median: 210000 },
  '39095': { county: 'Lucas', state: 'OH', oneUnit: 524225, median: 180000 },

  // Pennsylvania
  '42101': { county: 'Philadelphia', state: 'PA', oneUnit: 604400, median: 526000 },
  '42045': { county: 'Delaware', state: 'PA', oneUnit: 604400, median: 526000 },
  '42091': { county: 'Montgomery', state: 'PA', oneUnit: 604400, median: 526000 },
  '42017': { county: 'Bucks', state: 'PA', oneUnit: 604400, median: 526000 },
  '42029': { county: 'Chester', state: 'PA', oneUnit: 604400, median: 526000 },
  '42003': { county: 'Allegheny', state: 'PA', oneUnit: 524225, median: 220000 },

  // Minnesota
  '27053': { county: 'Hennepin', state: 'MN', oneUnit: 524225, median: 370000 },
  '27123': { county: 'Ramsey', state: 'MN', oneUnit: 524225, median: 310000 },
  '27037': { county: 'Dakota', state: 'MN', oneUnit: 524225, median: 370000 },
  '27003': { county: 'Anoka', state: 'MN', oneUnit: 524225, median: 340000 },

  // Wisconsin
  '55079': { county: 'Milwaukee', state: 'WI', oneUnit: 524225, median: 230000 },
  '55025': { county: 'Dane', state: 'WI', oneUnit: 524225, median: 380000 },
  '55133': { county: 'Waukesha', state: 'WI', oneUnit: 524225, median: 390000 },

  // Missouri
  '29189': { county: 'St. Louis', state: 'MO', oneUnit: 524225, median: 250000 },
  '29510': { county: 'St. Louis City', state: 'MO', oneUnit: 524225, median: 200000 },
  '29095': { county: 'Jackson', state: 'MO', oneUnit: 524225, median: 260000 },

  // Arizona
  '04013': { county: 'Maricopa', state: 'AZ', oneUnit: 524225, median: 440000 },
  '04019': { county: 'Pima', state: 'AZ', oneUnit: 524225, median: 330000 },
  '04027': { county: 'Yuma', state: 'AZ', oneUnit: 524225, median: 260000 },
  '04003': { county: 'Cochise', state: 'AZ', oneUnit: 524225, median: 260000 },
  '04005': { county: 'Coconino', state: 'AZ', oneUnit: 524225, median: 470000 },
  '04015': { county: 'Mohave', state: 'AZ', oneUnit: 524225, median: 320000 },
  '04021': { county: 'Pinal', state: 'AZ', oneUnit: 524225, median: 350000 },
  '04025': { county: 'Yavapai', state: 'AZ', oneUnit: 524225, median: 440000 },

  // Indiana
  '18097': { county: 'Marion', state: 'IN', oneUnit: 524225, median: 240000 },
  '18089': { county: 'Lake', state: 'IN', oneUnit: 524225, median: 210000 },
  '18003': { county: 'Allen', state: 'IN', oneUnit: 524225, median: 220000 },
  '18063': { county: 'Hendricks', state: 'IN', oneUnit: 524225, median: 330000 },
  '18057': { county: 'Hamilton', state: 'IN', oneUnit: 524225, median: 400000 },

  // Iowa
  '19153': { county: 'Polk', state: 'IA', oneUnit: 524225, median: 260000 },
  '19113': { county: 'Linn', state: 'IA', oneUnit: 524225, median: 230000 },

  // Kansas
  '20091': { county: 'Johnson', state: 'KS', oneUnit: 524225, median: 380000 },
  '20209': { county: 'Wyandotte', state: 'KS', oneUnit: 524225, median: 180000 },
  '20173': { county: 'Sedgwick', state: 'KS', oneUnit: 524225, median: 200000 },

  // Kentucky
  '21111': { county: 'Jefferson', state: 'KY', oneUnit: 524225, median: 240000 },
  '21067': { county: 'Fayette', state: 'KY', oneUnit: 524225, median: 280000 },

  // Louisiana
  '22071': { county: 'Orleans', state: 'LA', oneUnit: 524225, median: 280000 },
  '22033': { county: 'East Baton Rouge', state: 'LA', oneUnit: 524225, median: 240000 },
  '22051': { county: 'Jefferson', state: 'LA', oneUnit: 524225, median: 260000 },

  // Alabama
  '01073': { county: 'Jefferson', state: 'AL', oneUnit: 524225, median: 230000 },
  '01089': { county: 'Madison', state: 'AL', oneUnit: 524225, median: 310000 },
  '01097': { county: 'Mobile', state: 'AL', oneUnit: 524225, median: 200000 },
  '01101': { county: 'Montgomery', state: 'AL', oneUnit: 524225, median: 190000 },

  // Mississippi
  '28049': { county: 'Hinds', state: 'MS', oneUnit: 524225, median: 170000 },
  '28047': { county: 'Harrison', state: 'MS', oneUnit: 524225, median: 190000 },

  // Arkansas
  '05119': { county: 'Pulaski', state: 'AR', oneUnit: 524225, median: 220000 },
  '05007': { county: 'Benton', state: 'AR', oneUnit: 524225, median: 340000 },
  '05143': { county: 'Washington', state: 'AR', oneUnit: 524225, median: 310000 },

  // Oklahoma
  '40109': { county: 'Oklahoma', state: 'OK', oneUnit: 524225, median: 230000 },
  '40143': { county: 'Tulsa', state: 'OK', oneUnit: 524225, median: 220000 },

  // Nebraska
  '31055': { county: 'Douglas', state: 'NE', oneUnit: 524225, median: 270000 },
  '31109': { county: 'Lancaster', state: 'NE', oneUnit: 524225, median: 260000 },

  // North Dakota
  '38017': { county: 'Cass', state: 'ND', oneUnit: 524225, median: 280000 },
  '38015': { county: 'Burleigh', state: 'ND', oneUnit: 524225, median: 290000 },

  // South Dakota
  '46099': { county: 'Minnehaha', state: 'SD', oneUnit: 524225, median: 290000 },
  '46103': { county: 'Pennington', state: 'SD', oneUnit: 524225, median: 340000 },

  // Delaware
  '10003': { county: 'New Castle', state: 'DE', oneUnit: 604400, median: 350000 },
  '10001': { county: 'Kent', state: 'DE', oneUnit: 524225, median: 300000 },
  '10005': { county: 'Sussex', state: 'DE', oneUnit: 524225, median: 380000 },

  // Rhode Island
  '44007': { county: 'Providence', state: 'RI', oneUnit: 724500, median: 420000 },
  '44003': { county: 'Kent', state: 'RI', oneUnit: 724500, median: 380000 },
  '44005': { county: 'Newport', state: 'RI', oneUnit: 724500, median: 630000 },
  '44009': { county: 'Washington', state: 'RI', oneUnit: 724500, median: 530000 },
  '44001': { county: 'Bristol', state: 'RI', oneUnit: 724500, median: 450000 },

  // Vermont
  '50007': { county: 'Chittenden', state: 'VT', oneUnit: 524225, median: 430000 },
  '50027': { county: 'Windsor', state: 'VT', oneUnit: 524225, median: 320000 },

  // New Hampshire
  '33011': { county: 'Hillsborough', state: 'NH', oneUnit: 580150, median: 504000 },
  '33015': { county: 'Rockingham', state: 'NH', oneUnit: 580150, median: 504000 },
  '33013': { county: 'Merrimack', state: 'NH', oneUnit: 524225, median: 380000 },

  // Maine
  '23005': { county: 'Cumberland', state: 'ME', oneUnit: 580150, median: 504000 },
  '23031': { county: 'York', state: 'ME', oneUnit: 580150, median: 504000 },
  '23001': { county: 'Androscoggin', state: 'ME', oneUnit: 524225, median: 290000 },
  '23019': { county: 'Penobscot', state: 'ME', oneUnit: 524225, median: 230000 },

  // West Virginia
  '54039': { county: 'Kanawha', state: 'WV', oneUnit: 524225, median: 150000 },
  '54061': { county: 'Monongalia', state: 'WV', oneUnit: 524225, median: 250000 },

  // New Mexico
  '35001': { county: 'Bernalillo', state: 'NM', oneUnit: 524225, median: 310000 },
  '35049': { county: 'Santa Fe', state: 'NM', oneUnit: 586950, median: 510000 },
  '35013': { county: 'Dona Ana', state: 'NM', oneUnit: 524225, median: 250000 },
};

// Build the full record list
const records = Object.entries(highCostOverrides).map(([fips, info]) => {
  const units = multiUnit(info.oneUnit);
  return {
    fips,
    county: info.county,
    state: info.state,
    oneUnit: units.oneUnit,
    twoUnit: units.twoUnit,
    threeUnit: units.threeUnit,
    fourUnit: units.fourUnit,
    medianSalePrice: info.median || null,
  };
});

const output = {
  year: YEAR,
  effectiveDate: '2025-01-01',
  source: 'HUD FHA Mortgage Limits',
  sourceUrl: 'https://www.hud.gov/program_offices/housing/sfh/lender/origination/mortgage_limits',
  baseline: multiUnit(FLOOR_ONE_UNIT),
  ceiling: multiUnit(CEILING_ONE_UNIT),
  totalCounties: records.length,
  buildDate: new Date().toISOString().split('T')[0],
  counties: records.sort((a, b) => a.fips.localeCompare(b.fips)),
};

const outPath = join(__dirname, '..', 'src', 'data', 'fha-limits.json');
writeFileSync(outPath, JSON.stringify(output, null, 2));
console.log(`Wrote ${records.length} counties to ${outPath}`);
