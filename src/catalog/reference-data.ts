// National reference lists served with the public lookups. The legacy portal
// pulled these from ERP setup tables (Academics Central Setups categories 5
// and 7, Marketing Stategies); they are fixed national data, so this platform
// ships them as code rather than org-editable rows.

export interface ReferenceOption {
  code: string;
  name: string;
}

// Kenya's 47 counties, alphabetical.
export const KENYA_COUNTIES: ReferenceOption[] = [
  'Baringo', 'Bomet', 'Bungoma', 'Busia', 'Elgeyo-Marakwet', 'Embu',
  'Garissa', 'Homa Bay', 'Isiolo', 'Kajiado', 'Kakamega', 'Kericho',
  'Kiambu', 'Kilifi', 'Kirinyaga', 'Kisii', 'Kisumu', 'Kitui', 'Kwale',
  'Laikipia', 'Lamu', 'Machakos', 'Makueni', 'Mandera', 'Marsabit', 'Meru',
  'Migori', 'Mombasa', "Murang'a", 'Nairobi', 'Nakuru', 'Nandi', 'Narok',
  'Nyamira', 'Nyandarua', 'Nyeri', 'Samburu', 'Siaya', 'Taita-Taveta',
  'Tana River', 'Tharaka-Nithi', 'Trans Nzoia', 'Turkana', 'Uasin Gishu',
  'Vihiga', 'Wajir', 'West Pokot',
].map((name) => ({ code: name.toUpperCase().replace(/[^A-Z]+/g, '_'), name }));

// East-Africa-first nationality list plus the mandatory "Other" option.
export const NATIONALITIES: ReferenceOption[] = [
  { code: 'KE', name: 'Kenyan' },
  { code: 'UG', name: 'Ugandan' },
  { code: 'TZ', name: 'Tanzanian' },
  { code: 'RW', name: 'Rwandan' },
  { code: 'BI', name: 'Burundian' },
  { code: 'SS', name: 'South Sudanese' },
  { code: 'ET', name: 'Ethiopian' },
  { code: 'SO', name: 'Somali' },
  { code: 'CD', name: 'Congolese' },
  { code: 'OTHER', name: 'Other' },
];

// How-did-you-hear-about-us options plus the mandatory "Other".
export const MARKETING_SOURCES: ReferenceOption[] = [
  { code: 'SOCIAL_MEDIA', name: 'Social Media' },
  { code: 'SEARCH', name: 'Internet Search' },
  { code: 'REFERRAL', name: 'Friend or Family Referral' },
  { code: 'RADIO_TV', name: 'Radio / TV' },
  { code: 'BRANCH', name: 'Visited a Branch' },
  { code: 'OTHER', name: 'Other' },
];
