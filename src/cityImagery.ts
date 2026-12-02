export interface CitySatellitePair {
  beforeImage: string;
  afterImage: string;
  beforeDate: string;
  afterDate: string;
  biomeLabel: string;
}

const COASTAL_STATES = new Set([
  'Tamil Nadu',
  'Maharashtra',
  'Kerala',
  'Goa',
  'West Bengal',
  'Odisha',
  'Andaman and Nicobar Islands',
  'Puducherry',
  'Lakshadweep',
  'Dadra and Nagar Haveli and Daman and Diu',
]);

const HILL_STATES = new Set([
  'Himachal Pradesh',
  'Uttarakhand',
  'Jammu and Kashmir',
  'Ladakh',
  'Sikkim',
  'Arunachal Pradesh',
  'Assam',
  'Meghalaya',
  'Manipur',
  'Mizoram',
  'Nagaland',
  'Tripura',
]);

export function getCitySatellitePair(cityName: string, stateName: string): CitySatellitePair {
  const cn = (cityName || '').toLowerCase();

  if (cn.includes('patna') || cn.includes('gaya') || cn.includes('muzaffarpur') || cn.includes('rajgir')) {
    return {
      beforeImage: '/src/assets/images/sat_patna_before_1796221440315.jpg',
      afterImage: '/src/assets/images/sat_patna_after_1796221440827.jpg',
      beforeDate: '2024-03-14',
      afterDate: '2026-11-28',
      biomeLabel: 'Gangetic Riverbank & Floodplain',
    };
  }

  if (cn.includes('delhi') || cn.includes('lucknow') || cn.includes('howrah') || cn.includes('chandigarh') || cn.includes('bengaluru')) {
    return {
      beforeImage: '/src/assets/images/sat_patna_before_1796221440315.jpg',
      afterImage: '/src/assets/images/sat_delhi_landfill_1796221440852.jpg',
      beforeDate: '2024-05-02',
      afterDate: '2026-11-28',
      biomeLabel: 'Metropolitan Landfill Terrace',
    };
  }

  if (cn.includes('varanasi') || cn.includes('mysuru')) {
    return {
      beforeImage: '/src/assets/images/sat_patna_before_1796221440315.jpg',
      afterImage: '/src/assets/images/sat_varanasi_riverbank_1796221441266.jpg',
      beforeDate: '2024-04-19',
      afterDate: '2026-11-28',
      biomeLabel: 'River Corridor & Bypass Embankment',
    };
  }

  if (COASTAL_STATES.has(stateName)) {
    return {
      beforeImage: '/src/assets/images/sat_coastal_before_1796229263054.jpg',
      afterImage: '/src/assets/images/sat_coastal_today_1796229263258.jpg',
      beforeDate: '2024-04-12',
      afterDate: '2026-11-28',
      biomeLabel: 'Coastal Estuary & Urban Fringe',
    };
  }

  if (HILL_STATES.has(stateName)) {
    return {
      beforeImage: '/src/assets/images/sat_valley_before_1796229265510.jpg',
      afterImage: '/src/assets/images/sat_valley_today_1796229265705.jpg',
      beforeDate: '2024-04-12',
      afterDate: '2026-11-28',
      biomeLabel: 'Valley Slope & River Terrace',
    };
  }

  return {
    beforeImage: '/src/assets/images/sat_industrial_before_1796229264963.jpg',
    afterImage: '/src/assets/images/sat_industrial_today_1796229265190.jpg',
    beforeDate: '2024-04-12',
    afterDate: '2026-11-28',
    biomeLabel: 'Peri-Urban Industrial & Highway Corridor',
  };
}
