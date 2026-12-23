export interface ImageAttributionRecord {
  path: string;
  webpPath: string;
  subject: string;
  altText: string;
  sourcePlatform: 'Wikimedia Commons';
  sourceUrl: string;
  creator: string;
  license: string;
  licenseUrl: string;
  attributionRequired: boolean;
  shareAlikeRequired: boolean;
  modificationNotice?: string;
}

const SA_MODIFICATION_NOTICE =
  'Adapted (cropped, resized, format-converted); redistributed under the same license.';
const BY_MODIFICATION_NOTICE = 'Adapted (cropped, resized, format-converted).';

export const EDITORIAL_IMAGE_ATTRIBUTIONS: readonly ImageAttributionRecord[] = [
  {
    path: '/images/articles/us-affordable-places-to-buy-2027.jpg',
    webpPath: '/images/articles/us-affordable-places-to-buy-2027.webp',
    subject: 'Historic residential home in Buffalo, New York',
    altText:
      'Historic two-story brick and clapboard single-family residential home (Anthony Walkowiak House) in Buffalo, New York',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Anthony_Walkowiak_House,_Buffalo,_New_York_-_20210627.jpg',
    creator: 'Andre Carrotflower',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    attributionRequired: true,
    shareAlikeRequired: true,
    modificationNotice: SA_MODIFICATION_NOTICE,
  },
  {
    path: '/images/articles/pestana-cr7-paris-hotel-2027.jpg',
    webpPath: '/images/articles/pestana-cr7-paris-hotel-2027.webp',
    subject: "Paris Rive Gauche near Gare d'Austerlitz, Paris",
    altText:
      "Contemporary commercial and mixed-use buildings along the Paris Rive Gauche district near Gare d'Austerlitz, Paris",
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Nouveau-Quartier-Paris-Rive-Gauche.JPG',
    creator: 'Hypersite',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
    attributionRequired: true,
    shareAlikeRequired: true,
    modificationNotice: SA_MODIFICATION_NOTICE,
  },
  {
    path: '/images/articles/somali-region-cluster-development.jpg',
    webpPath: '/images/articles/somali-region-cluster-development.webp',
    subject: 'Urban streetscape and low-rise buildings in Jijiga, Somali Region, Ethiopia',
    altText:
      'Dhismayaal ganacsi iyo waddooyin magaalo oo ku yaalla Jigjiga, Deegaanka Soomaalida ee Itoobiya',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:ET-Jijiga_Somali_Region_(1).JPG',
    creator: 'Soman',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
    attributionRequired: true,
    shareAlikeRequired: true,
    modificationNotice: SA_MODIFICATION_NOTICE,
  },
  {
    path: '/images/articles/us-housing-market-2026-slowdown.jpg',
    webpPath: '/images/articles/us-housing-market-2026-slowdown.webp',
    subject: 'Aerial view of U.S. suburban residential neighborhood',
    altText:
      'Aerial view of suburban single-family tract housing developments along curved residential streets near Cincinnati, Ohio',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Cincinnati-suburbs-tract-housing.jpg',
    creator: 'Derek Jensen (Tysto)',
    license: 'Public domain',
    licenseUrl:
      'https://commons.wikimedia.org/wiki/Commons:Licensing#Material_in_the_public_domain',
    attributionRequired: false,
    shareAlikeRequired: false,
  },
  {
    path: '/images/articles/us-cheapest-states-to-live-2026.jpg',
    webpPath: '/images/articles/us-cheapest-states-to-live-2026.webp',
    subject: 'Single-family residential home in Scotland, South Dakota',
    altText:
      'Single-family frame residential house with a front porch and lawn in Scotland, South Dakota',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Scotland,_South_Dakota,_231_4th_Street_from_WNW_1.JPG',
    creator: 'Ammodramus',
    license: 'CC0 1.0 Public Domain Dedication',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/deed.en',
    attributionRequired: false,
    shareAlikeRequired: false,
  },
  {
    path: '/images/articles/us-cheapest-states-gallery-west-virginia.jpg',
    webpPath: '/images/articles/us-cheapest-states-gallery-west-virginia.webp',
    subject: 'Brick and Craftsman single-family homes in East End, Charleston, West Virginia',
    altText:
      'Row of brick and Craftsman single-family residential homes with front porches along a tree-lined street in Charleston, West Virginia',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:East_End_Homes_Apr_09.JPG',
    creator: 'Pubdog',
    license: 'Public domain',
    licenseUrl:
      'https://commons.wikimedia.org/wiki/Commons:Licensing#Material_in_the_public_domain',
    attributionRequired: false,
    shareAlikeRequired: false,
  },
  {
    path: '/images/articles/us-cheapest-states-gallery-arkansas.jpg',
    webpPath: '/images/articles/us-cheapest-states-gallery-arkansas.webp',
    subject: 'Historic residence (Villa Marre) in Little Rock, Arkansas',
    altText:
      'Historic Second Empire style residential house (Villa Marre) with mansard roof and landscaped lawn in Little Rock, Arkansas',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Villa_Marre,_Little_Rock,_Arkansas.jpg',
    creator: 'L. Allen Brewer',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0',
    attributionRequired: true,
    shareAlikeRequired: false,
    modificationNotice: BY_MODIFICATION_NOTICE,
  },
  {
    path: '/images/articles/amaanestate-global-research-platform.jpg',
    webpPath: '/images/articles/amaanestate-global-research-platform.webp',
    subject: 'Singapore Marina Bay skyline and commercial district at dusk',
    altText:
      'Singapore Marina Bay waterfront and commercial skyline illuminated at dusk',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Marina_Bay_and_the_Singapore_skyline_at_dusk_-_20110311.jpg',
    creator: 'William Cho',
    license: 'CC BY-SA 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0',
    attributionRequired: true,
    shareAlikeRequired: true,
    modificationNotice: SA_MODIFICATION_NOTICE,
  },
  {
    path: '/images/articles/oklahoma-affordable-rental-market-2026.jpg',
    webpPath: '/images/articles/oklahoma-affordable-rental-market-2026.webp',
    subject: 'Historic residence in Heritage Hills, Oklahoma City, Oklahoma',
    altText:
      'Historic brick-and-stone Overholser Mansion residence in the Heritage Hills neighborhood of Oklahoma City, Oklahoma',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Overholser_Mansion_OKC.jpg',
    creator: 'Urbanative',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    attributionRequired: true,
    shareAlikeRequired: true,
    modificationNotice: SA_MODIFICATION_NOTICE,
  },
  {
    path: '/images/articles/ethiopia-regional-rental-cities-2026.jpg',
    webpPath: '/images/articles/ethiopia-regional-rental-cities-2026.webp',
    subject: 'Panoramic view of residential neighborhoods in Mekelle, Ethiopia',
    altText:
      'Panoramic hillside view across low-rise residential neighborhoods in Mekelle, Ethiopia',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:ET_Mekele_asv2018-01_img12_view_from_university_side.jpg',
    creator: 'A.Savin',
    license: 'Free Art License 1.3',
    licenseUrl: 'https://artlibre.org/licence/lal/en/',
    attributionRequired: true,
    shareAlikeRequired: true,
    modificationNotice: SA_MODIFICATION_NOTICE,
  },
  {
    path: '/images/articles/london-zone1-luxury-flat-oversupply-2026.jpg',
    webpPath: '/images/articles/london-zone1-luxury-flat-oversupply-2026.webp',
    subject: 'Battersea and Nine Elms development corridor along the Thames, London',
    altText:
      'High-rise residential apartment towers and regenerated Battersea Power Station corridor in Nine Elms along the River Thames, London',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Battersea_Power_Station,_Nine_Elms,_London.jpg',
    creator: 'David Samuel (Hellodavey1902)',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
    attributionRequired: true,
    shareAlikeRequired: true,
    modificationNotice: SA_MODIFICATION_NOTICE,
  },
  {
    path: '/images/articles/london-luxury-flats-gallery-vauxhall.jpg',
    webpPath: '/images/articles/london-luxury-flats-gallery-vauxhall.webp',
    subject: 'St George Wharf residential development and tower, Vauxhall, London',
    altText:
      'High-rise residential apartment towers of the St George Wharf development in Vauxhall along the River Thames at dusk, London',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:St_George_Wharf_development,_Vauxhall_-_2023-07-29.jpg',
    creator: 'The wub',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    attributionRequired: true,
    shareAlikeRequired: true,
    modificationNotice: SA_MODIFICATION_NOTICE,
  },
  {
    path: '/images/articles/london-luxury-flats-gallery-south-quay.jpg',
    webpPath: '/images/articles/london-luxury-flats-gallery-south-quay.webp',
    subject: 'Thames Quay, Pan Peninsula, and South Quay Plaza residential towers, London',
    altText:
      'High-rise luxury residential apartment towers at Thames Quay, Pan Peninsula, and South Quay Plaza near Canary Wharf, London',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:London_MMB_%C2%BB2H1_Thames_Quay,_Pan_Peninsula_and_South_Quay_Plaza.jpg',
    creator: 'mattbuck',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    attributionRequired: true,
    shareAlikeRequired: true,
    modificationNotice: SA_MODIFICATION_NOTICE,
  },
  {
    path: '/images/articles/toronto-vs-washington-dc-detached-homes-2026.jpg',
    webpPath: '/images/articles/toronto-vs-washington-dc-detached-homes-2026.webp',
    subject: 'Historic residential rowhouses in Washington, D.C.',
    altText:
      'Historic brick residential rowhouses along 22nd Street NW in Washington, D.C.',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:1305_-_1317_22nd_Street,_N.W..JPG',
    creator: 'AgnosticPreachersKid',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
    attributionRequired: true,
    shareAlikeRequired: true,
    modificationNotice: SA_MODIFICATION_NOTICE,
  },
  {
    path: '/images/articles/toronto-dc-gallery-cabbagetown-toronto.jpg',
    webpPath: '/images/articles/toronto-dc-gallery-cabbagetown-toronto.webp',
    subject: 'Victorian brick houses in Cabbagetown, Toronto, Ontario',
    altText:
      'Row of historic red-brick Bay-and-Gable Victorian houses framed by mature trees in Cabbagetown, Toronto, Ontario',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Cabbagetown_houses.jpg',
    creator: 'Jay Woodworth',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0',
    attributionRequired: true,
    shareAlikeRequired: false,
    modificationNotice: BY_MODIFICATION_NOTICE,
  },
  {
    path: '/images/articles/toronto-dc-gallery-washington-dc.jpg',
    webpPath: '/images/articles/toronto-dc-gallery-washington-dc.webp',
    subject: 'Detached brick single-family residence (The Causeway), Washington, D.C.',
    altText:
      'Classic detached brick Georgian-style single-family residence with dormer windows and lawn in Washington, D.C.',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:THE_CAUSEWAY,_DISTRICT_OF_COLUMBIA.jpg',
    creator: 'JERRYE & ROY KLOTZ, M.D.',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    attributionRequired: true,
    shareAlikeRequired: true,
    modificationNotice: SA_MODIFICATION_NOTICE,
  },
  {
    path: '/images/articles/dubai-downtown-burj-khalifa-night.jpg',
    webpPath: '/images/articles/dubai-downtown-burj-khalifa-night.webp',
    subject: 'Downtown Dubai skyline and Burj Khalifa at night',
    altText:
      'Long-exposure night view of the Burj Khalifa and surrounding residential and commercial towers in Downtown Dubai',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Long_exposure_photo_of_Burj_Khalifa_in_Dubai_at_night_by_Robert_Bock,_2016_(Unsplash).jpg',
    creator: 'Robert Bock (robertbock)',
    license: 'CC0 1.0 Public Domain Dedication',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/deed.en',
    attributionRequired: false,
    shareAlikeRequired: false,
    modificationNotice: 'Adapted (cropped, resized, format-converted).',
  },
  {
    path: '/images/articles/dubai-al-barari-villa.jpg',
    webpPath: '/images/articles/dubai-al-barari-villa.webp',
    subject: 'Waterfront residential villa in Al Barari, Dubai',
    altText:
      'Modern white waterfront residential villa surrounded by palms and landscaped gardens in Al Barari, Dubai',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Villa_in_Al_Barrari.jpg',
    creator: 'Omaralgh',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    attributionRequired: true,
    shareAlikeRequired: true,
    modificationNotice: SA_MODIFICATION_NOTICE,
  },
  {
    path: '/images/markets/china-urban-residential-skyline.jpg',
    webpPath: '/images/markets/china-urban-residential-skyline.webp',
    subject: 'Shanghai Lujiazui skyline at sunset across the Huangpu River',
    altText:
      'Shanghai Lujiazui high-rise urban skyline at sunset across the Huangpu River in China',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Shanghai_-_Skyline_Sunset_0036.jpg',
    creator: 'Stefan Fussan',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
    attributionRequired: true,
    shareAlikeRequired: true,
    modificationNotice: SA_MODIFICATION_NOTICE,
  },
  {
    path: '/images/markets/addis-ababa-urban-skyline.jpg',
    webpPath: '/images/markets/addis-ababa-urban-skyline.webp',
    subject: 'Addis Ababa urban skyline and high-rise construction',
    altText:
      'Addis Ababa urban skyline with mid-rise and high-rise residential and commercial buildings in Ethiopia',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Addis_Ababa_skyline.jpg',
    creator: 'Simfan34',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
    attributionRequired: true,
    shareAlikeRequired: true,
    modificationNotice: SA_MODIFICATION_NOTICE,
  },
  {
    path: '/images/markets/tokyo-residential-skyline.jpg',
    webpPath: '/images/markets/tokyo-residential-skyline.webp',
    subject: 'Central Tokyo urban and residential skyline from Shinjuku',
    altText:
      'Central Tokyo urban and residential skyline viewed from the Tokyo Metropolitan Government Building in Shinjuku, Japan',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Tokio_skyline_from_Tokyo_Metropolitan_Government_Building.jpg',
    creator: 'Max221B',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    attributionRequired: true,
    shareAlikeRequired: true,
    modificationNotice: SA_MODIFICATION_NOTICE,
  },
  {
    path: '/images/markets/uk-residential-housing.jpg',
    webpPath: '/images/markets/uk-residential-housing.webp',
    subject: 'Traditional stone row houses in Edinburgh, United Kingdom',
    altText:
      'Traditional stone residential row houses along a street in Edinburgh, United Kingdom',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Stone_row_houses_in_Edinburgh,_2006.jpg',
    creator: 'Thomas Roessler',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
    attributionRequired: true,
    shareAlikeRequired: true,
    modificationNotice: SA_MODIFICATION_NOTICE,
  },
  {
    path: '/images/markets/london-residential-streets.jpg',
    webpPath: '/images/markets/london-residential-streets.webp',
    subject: 'Residential townhouse in Kensington, London',
    altText:
      'Residential townhouse and garden street along Kensington Palace Gardens in London, United Kingdom',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:London_-_Kensington_Palace_Gardens_-_View_ENE_II.jpg',
    creator: 'Txllxt TxllxT',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    attributionRequired: true,
    shareAlikeRequired: true,
    modificationNotice: SA_MODIFICATION_NOTICE,
  },
  {
    path: '/images/markets/berlin-residential-quarter.jpg',
    webpPath: '/images/markets/berlin-residential-quarter.webp',
    subject: 'Multi-family residential apartment building in Prenzlauer Berg, Berlin',
    altText:
      'Multi-family corner residential apartment building in Prenzlauer Berg, Berlin, Germany',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Berlin-Prenzlauer_Berg_-_Apartment_building_at_the_corner_of_Dunckerstra%C3%9Fe_%26_Raumerstra%C3%9Fe,_2018.jpg',
    creator: 'Joe Mabel',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    attributionRequired: true,
    shareAlikeRequired: true,
    modificationNotice: SA_MODIFICATION_NOTICE,
  },
  {
    path: '/images/markets/toledo-ohio-residential.jpg',
    webpPath: '/images/markets/toledo-ohio-residential.webp',
    subject: 'Toledo, Ohio waterfront and Maumee River skyline',
    altText:
      'Toledo, Ohio downtown waterfront skyline viewed across the Maumee River',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:20200805_22_Maumee_River,_Toledo,_Ohio_(50441936778).jpg',
    creator: 'David Wilson',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0',
    attributionRequired: true,
    shareAlikeRequired: false,
    modificationNotice: BY_MODIFICATION_NOTICE,
  },
  {
    path: '/images/markets/cleveland-ohio-residential.jpg',
    webpPath: '/images/markets/cleveland-ohio-residential.webp',
    subject: 'Cleveland, Ohio downtown skyline at sunrise',
    altText: 'Cleveland, Ohio downtown skyline photographed at sunrise',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Cleveland,_Ohio_Morning_Skyline_(9765227831).jpg',
    creator: 'Erik Drost',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0',
    attributionRequired: true,
    shareAlikeRequired: false,
    modificationNotice: BY_MODIFICATION_NOTICE,
  },
  {
    path: '/images/markets/san-francisco-residential-hills.jpg',
    webpPath: '/images/markets/san-francisco-residential-hills.webp',
    subject: 'Alamo Square Historic District Painted Ladies, San Francisco',
    altText:
      'Colorful Victorian Painted Ladies residential row houses facing Alamo Square park in San Francisco, California',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Alamo_Square_Historic_District.jpg',
    creator: 'Simon Cobb',
    license: 'CC0 1.0 Public Domain Dedication',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/deed.en',
    attributionRequired: false,
    shareAlikeRequired: false,
    modificationNotice: 'Adapted (cropped, resized, format-converted).',
  },
  {
    path: '/images/markets/manhattan-residential-skyline.jpg',
    webpPath: '/images/markets/manhattan-residential-skyline.webp',
    subject: 'Lower Manhattan residential and commercial skyline, New York City',
    altText:
      'Lower Manhattan skyline viewed across the harbor from Liberty Island, New York City',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Lower_Manhattan,_New_York_skyline_from_Liberty_Island_2021.jpg',
    creator: 'Percival Kestreltail',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
    attributionRequired: true,
    shareAlikeRequired: true,
    modificationNotice: SA_MODIFICATION_NOTICE,
  },
  {
    path: '/images/markets/toronto-waterfront-skyline.jpg',
    webpPath: '/images/markets/toronto-waterfront-skyline.webp',
    subject: 'Toronto Harbourfront high-rise residential towers, Ontario',
    altText:
      'High-rise residential condominium towers along York Quay on the Toronto Harbourfront waterfront, Ontario',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:York_Quay,_Waterfront,_Toronto,_Kanada.jpg',
    creator: 'AK-Bino',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    attributionRequired: true,
    shareAlikeRequired: true,
    modificationNotice: SA_MODIFICATION_NOTICE,
  },
  {
    path: '/images/markets/vancouver-coal-harbour-skyline.jpg',
    webpPath: '/images/markets/vancouver-coal-harbour-skyline.webp',
    subject: 'Vancouver downtown skyline with North Shore mountains',
    altText:
      'Vancouver downtown residential and commercial skyline across the waterfront with the North Shore mountains behind',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Vancouver_Skyline_and_Mountains.jpg',
    creator: 'Kyle Pearce / DIY Genius',
    license: 'CC BY-SA 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0',
    attributionRequired: true,
    shareAlikeRequired: true,
    modificationNotice: SA_MODIFICATION_NOTICE,
  },
  {
    path: '/images/markets/islamabad-residential-sector.jpg',
    webpPath: '/images/markets/islamabad-residential-sector.webp',
    subject: 'Centaurus residential and mixed-use towers in Islamabad, Pakistan',
    altText:
      'Centaurus residential and mixed-use high-rise towers in Islamabad, Pakistan',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:First_Mega_Mall_of_Islamabad_-_Centaurus.JPG',
    creator: 'Obaid747',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0',
    attributionRequired: true,
    shareAlikeRequired: true,
    modificationNotice: SA_MODIFICATION_NOTICE,
  },
  {
    path: '/images/markets/new-delhi-residential-neighbourhood.jpg',
    webpPath: '/images/markets/new-delhi-residential-neighbourhood.webp',
    subject: 'Aerial view of Dwarka residential neighborhood, New Delhi, India',
    altText:
      'Aerial view of mid-rise residential apartment blocks and streets in Dwarka, New Delhi, India',
    sourcePlatform: 'Wikimedia Commons',
    sourceUrl:
      'https://commons.wikimedia.org/wiki/File:Dwarka_-_Residential_Area_-_Aerial_View_-_New_Delhi_2016-08-04_5783.JPG',
    creator: 'Biswarup Ganguly',
    license: 'CC BY 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0',
    attributionRequired: true,
    shareAlikeRequired: false,
    modificationNotice: BY_MODIFICATION_NOTICE,
  },
] as const;

const ATTRIBUTION_BY_PATH: Record<string, ImageAttributionRecord> = (() => {
  const map: Record<string, ImageAttributionRecord> = {};
  for (const rec of EDITORIAL_IMAGE_ATTRIBUTIONS) {
    map[rec.path] = rec;
    map[rec.webpPath] = rec;
  }
  return map;
})();

export function resolveImageAttribution(rawUrl?: string | null): ImageAttributionRecord | null {
  const clean = (rawUrl || '').trim();
  if (!clean) return null;

  if (ATTRIBUTION_BY_PATH[clean]) {
    return ATTRIBUTION_BY_PATH[clean];
  }

  try {
    const parsed = new URL(clean, 'https://www.amaanestate.com');
    const host = parsed.hostname.toLowerCase();
    if (host === 'amaanestate.com' || host === 'www.amaanestate.com') {
      return ATTRIBUTION_BY_PATH[parsed.pathname] || null;
    }
  } catch {
    return null;
  }

  return null;
}

export function requiresShareAlikeNotice(record: ImageAttributionRecord): boolean {
  return record.shareAlikeRequired;
}

export function formatImageCreditLabel(record: ImageAttributionRecord): string {
  const base = `Photo by ${record.creator} via ${record.sourcePlatform} (${record.license})`;
  return record.modificationNotice ? `${base} · ${record.modificationNotice}` : base;
}
