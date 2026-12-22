(function (root) {
  const DEG2RAD = Math.PI / 180;
  const TAU = Math.PI * 2;

  // Instant-boot coarse fallback polygons (overlaid seamlessly by world-atlas land-50m.json)
  const CONTINENTS_RAW = [
    [[-168,66],[-163,70],[-150,71],[-136,70],[-124,71],[-110,73],[-95,74],[-83,70],[-78,63],[-66,60],[-56,52],[-60,46],[-67,45],[-70,42],[-75,38],[-76,35],[-81,31],[-80,25],[-82,27],[-84,30],[-89,29],[-97,26],[-96,19],[-91,18],[-87,21],[-88,16],[-83,14],[-84,10],[-78,8],[-80,7],[-85,10],[-90,14],[-94,16],[-105,19],[-109,24],[-112,28],[-114,31],[-117,32],[-121,35],[-124,41],[-124,48],[-132,54],[-140,59],[-151,60],[-160,56],[-165,61],[-168,66]],
    [[-85,22],[-80,23],[-75,20],[-78,20],[-84,21],[-85,22]],
    [[-52,60],[-43,60],[-36,66],[-22,71],[-19,77],[-24,82],[-42,83],[-60,81],[-68,76],[-58,70],[-52,60]],
    [[-78,9],[-74,11],[-71,12],[-66,10],[-61,10],[-54,5],[-50,1],[-44,-3],[-35,-6],[-35,-10],[-39,-15],[-40,-21],[-45,-24],[-49,-28],[-53,-34],[-58,-38],[-63,-41],[-65,-46],[-67,-52],[-68,-55],[-73,-53],[-75,-46],[-73,-39],[-71,-31],[-70,-20],[-73,-16],[-77,-12],[-81,-5],[-79,1],[-78,9]],
    [[-9,37],[-9,43],[-2,43],[-4,48],[1,51],[6,53],[9,55],[8,58],[5,61],[10,64],[16,69],[26,71],[32,70],[42,67],[56,68],[60,58],[52,50],[46,45],[39,46],[34,44],[29,41],[25,38],[22,37],[19,40],[17,41],[16,38],[13,40],[10,44],[6,43],[3,42],[-1,38],[-5,36],[-9,37]],
    [[-6,50],[1,51],[1,53],[-2,58],[-6,58],[-7,54],[-6,50]],
    [[-17,15],[-16,22],[-13,28],[-6,36],[4,37],[10,37],[12,33],[21,32],[32,31],[35,26],[40,18],[43,12],[51,12],[48,4],[41,-2],[40,-10],[40,-16],[35,-24],[31,-30],[26,-34],[18,-35],[15,-27],[14,-20],[12,-12],[12,-6],[9,1],[7,4],[2,6],[-8,5],[-14,9],[-17,15]],
    [[44,-25],[47,-25],[50,-16],[49,-12],[45,-17],[44,-25]],
    [[29,41],[37,42],[44,41],[50,40],[54,46],[60,55],[62,68],[72,72],[90,76],[106,77],[126,73],[146,71],[168,67],[178,66],[168,61],[160,56],[156,51],[142,54],[136,45],[130,41],[128,35],[124,39],[121,35],[121,29],[117,23],[109,20],[109,12],[104,9],[102,4],[104,1],[100,6],[98,13],[95,16],[91,22],[85,19],[80,12],[78,8],[75,13],[72,20],[67,24],[60,25],[56,26],[51,26],[48,29],[57,22],[55,17],[45,13],[42,15],[35,29],[33,31],[36,36],[29,37],[29,41]],
    [[130,32],[134,34],[139,35],[141,40],[145,44],[141,45],[138,39],[134,35],[130,32]],
    [[96,5],[104,-2],[106,-6],[115,-8],[118,-4],[116,4],[109,1],[103,1],[96,5]],
    [[131,-2],[139,-3],[148,-9],[144,-9],[136,-5],[131,-2]],
    [[114,-22],[122,-17],[130,-12],[136,-12],[141,-11],[144,-14],[148,-20],[153,-27],[150,-36],[145,-39],[138,-35],[130,-32],[122,-34],[115,-34],[114,-22]],
    [[167,-46],[172,-43],[178,-38],[174,-35],[171,-41],[167,-46]],
    [[-180,-71],[-140,-74],[-90,-72],[-60,-64],[-20,-71],[20,-69],[70,-68],[120,-67],[160,-72],[180,-71],[180,-86],[-180,-86],[-180,-71]],
  ];

  // Global Landing Hubs (Comprehensive Real-World Subsea Landing Stations)
  const GLOBAL_HUBS = [
    { id: 'saopaulo', name: 'São Paulo', code: 'BR-GRU', lon: -46.63, lat: -23.55, cap: '48 Tbps', region: 'América do Sul' },
    { id: 'riodejaneiro', name: 'Rio de Janeiro', code: 'BR-GIG', lon: -43.17, lat: -22.90, cap: '64 Tbps', region: 'América do Sul' },
    { id: 'santos', name: 'Santos', code: 'BR-SSZ', lon: -46.33, lat: -23.96, cap: '52 Tbps', region: 'América do Sul' },
    { id: 'fortaleza', name: 'Fortaleza', code: 'BR-FOR', lon: -38.52, lat: -3.73, cap: '76 Tbps', region: 'América do Sul' },
    { id: 'buenosaires', name: 'Buenos Aires', code: 'AR-BUE', lon: -58.38, lat: -34.60, cap: '56 Tbps', region: 'América do Sul' },
    { id: 'santiago', name: 'Santiago', code: 'CL-SCL', lon: -70.66, lat: -33.44, cap: '44 Tbps', region: 'América do Sul' },
    { id: 'lima', name: 'Lima', code: 'PE-LIM', lon: -77.04, lat: -12.04, cap: '38 Tbps', region: 'América do Sul' },
    { id: 'panamacity', name: 'Panama City', code: 'PA-PTY', lon: -79.52, lat: 8.98, cap: '82 Tbps', region: 'América Central' },
    { id: 'nyc', name: 'New York', code: 'US-JFK', lon: -74.0, lat: 40.71, cap: '112 Tbps', region: 'América do Norte' },
    { id: 'miami', name: 'Miami', code: 'US-MIA', lon: -80.19, lat: 25.76, cap: '86 Tbps', region: 'América do Norte' },
    { id: 'seattle', name: 'Seattle', code: 'US-SEA', lon: -122.33, lat: 47.60, cap: '96 Tbps', region: 'América do Norte' },
    { id: 'losangeles', name: 'Los Angeles', code: 'US-LAX', lon: -118.24, lat: 34.05, cap: '94 Tbps', region: 'América do Norte' },
    { id: 'honolulu', name: 'Honolulu', code: 'US-HNL', lon: -157.85, lat: 21.31, cap: '52 Tbps', region: 'Pacífico Central' },
    { id: 'guam', name: 'Guam', code: 'GU-GUM', lon: 144.79, lat: 13.44, cap: '86 Tbps', region: 'Pacífico Central' },
    { id: 'dublin', name: 'Dublin', code: 'IE-DUB', lon: -6.26, lat: 53.34, cap: '98 Tbps', region: 'Europa' },
    { id: 'london', name: 'London', code: 'EU-LHR', lon: -0.12, lat: 51.5, cap: '124 Tbps', region: 'Europa' },
    { id: 'amsterdam', name: 'Amsterdam', code: 'NL-AMS', lon: 4.90, lat: 52.37, cap: '118 Tbps', region: 'Europa' },
    { id: 'lisbon', name: 'Lisboa', code: 'EU-LIS', lon: -9.13, lat: 38.72, cap: '74 Tbps', region: 'Europa' },
    { id: 'madrid', name: 'Madrid', code: 'ES-MAD', lon: -3.70, lat: 40.41, cap: '76 Tbps', region: 'Europa' },
    { id: 'marseille', name: 'Marseille', code: 'EU-MRS', lon: 5.36, lat: 43.29, cap: '108 Tbps', region: 'Mediterrâneo' },
    { id: 'genoa', name: 'Genoa', code: 'IT-GOA', lon: 8.93, lat: 44.40, cap: '88 Tbps', region: 'Mediterrâneo' },
    { id: 'athens', name: 'Athens', code: 'GR-ATH', lon: 23.72, lat: 37.98, cap: '62 Tbps', region: 'Mediterrâneo' },
    { id: 'frankfurt', name: 'Frankfurt', code: 'EU-FRA', lon: 8.68, lat: 50.11, cap: '96 Tbps', region: 'Europa' },
    { id: 'cairo', name: 'Cairo', code: 'EG-CAI', lon: 31.23, lat: 30.04, cap: '89 Tbps', region: 'Canal de Suez' },
    { id: 'jeddah', name: 'Jeddah', code: 'SA-JED', lon: 39.19, lat: 21.48, cap: '84 Tbps', region: 'Mar Vermelho' },
    { id: 'djibouti', name: 'Djibouti', code: 'DJ-JIB', lon: 43.14, lat: 11.58, cap: '79 Tbps', region: 'Bab-el-Mandeb' },
    { id: 'muscat', name: 'Muscat', code: 'OM-MCT', lon: 58.40, lat: 23.58, cap: '74 Tbps', region: 'Oriente Médio' },
    { id: 'dubai', name: 'Dubai', code: 'ME-DXB', lon: 55.27, lat: 25.2, cap: '78 Tbps', region: 'Oriente Médio' },
    { id: 'dakar', name: 'Dakar', code: 'SN-DKR', lon: -17.44, lat: 14.69, cap: '42 Tbps', region: 'África Oeste' },
    { id: 'lagos', name: 'Lagos', code: 'NG-LOS', lon: 3.37, lat: 6.52, cap: '46 Tbps', region: 'África Oeste' },
    { id: 'luanda', name: 'Luanda', code: 'AO-LAD', lon: 13.23, lat: -8.83, cap: '48 Tbps', region: 'África Sul' },
    { id: 'capetown', name: 'Cape Town', code: 'AF-CPT', lon: 18.42, lat: -33.92, cap: '58 Tbps', region: 'África Sul' },
    { id: 'nairobi', name: 'Mombasa', code: 'KE-MBA', lon: 39.66, lat: -4.04, cap: '44 Tbps', region: 'África Leste' },
    { id: 'karachi', name: 'Karachi', code: 'PK-KHI', lon: 67.00, lat: 24.86, cap: '58 Tbps', region: 'Ásia Sul' },
    { id: 'mumbai', name: 'Mumbai', code: 'IN-BOM', lon: 72.87, lat: 19.07, cap: '82 Tbps', region: 'Ásia Sul' },
    { id: 'colombo', name: 'Colombo', code: 'LK-CMB', lon: 79.86, lat: 6.92, cap: '48 Tbps', region: 'Ásia Sul' },
    { id: 'chennai', name: 'Chennai', code: 'IN-MAA', lon: 80.27, lat: 13.08, cap: '68 Tbps', region: 'Ásia Sul' },
    { id: 'bangkok', name: 'Bangkok', code: 'TH-BKK', lon: 100.50, lat: 13.75, cap: '66 Tbps', region: 'Sudeste Asiático' },
    { id: 'singapore', name: 'Singapore', code: 'SG-SIN', lon: 103.82, lat: 1.35, cap: '138 Tbps', region: 'Sudeste Asiático' },
    { id: 'jakarta', name: 'Jakarta', code: 'ID-JKT', lon: 106.84, lat: -6.20, cap: '72 Tbps', region: 'Sudeste Asiático' },
    { id: 'manila', name: 'Manila', code: 'PH-MNL', lon: 120.98, lat: 14.59, cap: '78 Tbps', region: 'Sudeste Asiático' },
    { id: 'hongkong', name: 'Hong Kong', code: 'HK-HKG', lon: 114.16, lat: 22.31, cap: '126 Tbps', region: 'Ásia Leste' },
    { id: 'taipei', name: 'Taipei', code: 'TW-TPE', lon: 121.56, lat: 25.03, cap: '92 Tbps', region: 'Estreito de Luzon' },
    { id: 'shanghai', name: 'Shanghai', code: 'CN-SHA', lon: 121.47, lat: 31.23, cap: '130 Tbps', region: 'Ásia Leste' },
    { id: 'seoul', name: 'Seoul', code: 'KR-ICN', lon: 126.97, lat: 37.56, cap: '104 Tbps', region: 'Ásia Leste' },
    { id: 'tokyo', name: 'Tokyo', code: 'JP-NRT', lon: 139.69, lat: 35.68, cap: '142 Tbps', region: 'Ásia Leste' },
    { id: 'perth', name: 'Perth', code: 'AU-PER', lon: 115.86, lat: -31.95, cap: '46 Tbps', region: 'Oceania' },
    { id: 'sydney', name: 'Sydney', code: 'AU-SYD', lon: 151.2, lat: -33.86, cap: '54 Tbps', region: 'Oceania' },
    { id: 'auckland', name: 'Auckland', code: 'NZ-AKL', lon: 174.76, lat: -36.84, cap: '42 Tbps', region: 'Oceania' },
  ];

  // Complete Worldwide Subsea Cable Network (over 65 genuine global corridors)
  const BACKBONE_ROUTES = [
    // 1. Brazil & South America Optical Backbone
    { id: 'br-rj-sp', from: 'riodejaneiro', to: 'saopaulo', type: 'coral', strands: 7, corridor: 'panama', label: 'Junior / BR Optical RJ ↔ SP', baseMs: 7 },
    { id: 'br-sp-santos', from: 'saopaulo', to: 'santos', type: 'cyan', strands: 6, corridor: 'panama', label: 'Tannat / Monet Santos Leg', baseMs: 2 },
    { id: 'br-rio-fortaleza', from: 'riodejaneiro', to: 'fortaleza', type: 'coral', strands: 6, corridor: 'panama', label: 'BRUSA / AMX-1 Atlantic Coast', baseMs: 26 },
    { id: 'br-sp-bue', from: 'saopaulo', to: 'buenosaires', type: 'cyan', strands: 5, corridor: 'panama', label: 'Malbec / Tannat Subsea', baseMs: 22 },
    { id: 'bue-scl', from: 'buenosaires', to: 'santiago', type: 'cyan', strands: 4, corridor: 'panama', label: 'Transandina Terrestrial Fiber', baseMs: 14 },
    { id: 'scl-lima', from: 'santiago', to: 'lima', type: 'cyan', strands: 4, corridor: 'transpacific', label: 'Curie / SAm-1 Pacific Coast', baseMs: 28 },
    { id: 'lima-panama', from: 'lima', to: 'panamacity', type: 'cyan', strands: 5, corridor: 'panama', label: 'Pan-American / SAm-1 North', baseMs: 31 },
    { id: 'panama-miami', from: 'panamacity', to: 'miami', type: 'coral', strands: 6, corridor: 'panama', label: 'Maya-1 / ARCOS-1 Caribbean', baseMs: 24 },
    { id: 'us-brusa-rio', from: 'miami', to: 'riodejaneiro', type: 'coral', strands: 6, corridor: 'panama', label: 'BRUSA Direct Express', baseMs: 68 },
    { id: 'br-ellalink', from: 'fortaleza', to: 'lisbon', type: 'coral', strands: 6, corridor: 'transatlantic', label: 'EllaLink Direct Sines-Fortaleza', baseMs: 59 },
    { id: 'br-seabras', from: 'saopaulo', to: 'nyc', type: 'coral', strands: 7, corridor: 'transatlantic', label: 'Seabras-1 Direct Express', baseMs: 64 },
    { id: 'sacs-luanda', from: 'fortaleza', to: 'luanda', type: 'cyan', strands: 5, corridor: 'cape', label: 'SACS South Atlantic Link', baseMs: 61 },
    { id: 'sacs-atlantic', from: 'fortaleza', to: 'lagos', type: 'cyan', strands: 5, corridor: 'cape', label: 'SAIL South Atlantic Interlink', baseMs: 64 },

    // 2. North Atlantic Super-Corridors
    { id: 'tat-north', from: 'nyc', to: 'london', type: 'coral', strands: 7, corridor: 'transatlantic', label: 'MAREA / TAT-14', baseMs: 66 },
    { id: 'dunant-eu', from: 'nyc', to: 'lisbon', type: 'coral', strands: 6, corridor: 'transatlantic', label: 'Dunant / Grace Hopper', baseMs: 72 },
    { id: 'grace-hopper', from: 'nyc', to: 'dublin', type: 'coral', strands: 6, corridor: 'transatlantic', label: 'Grace Hopper Direct Bude/Dublin', baseMs: 62 },
    { id: 'amitie-eu', from: 'nyc', to: 'marseille', type: 'cyan', strands: 5, corridor: 'transatlantic', label: 'Amitié / Bordeaux Express', baseMs: 68 },
    { id: 'dublin-london', from: 'dublin', to: 'london', type: 'cyan', strands: 4, corridor: 'channel', label: 'CeltixConnect / Irish Sea', baseMs: 6 },
    { id: 'eu-channel', from: 'london', to: 'frankfurt', type: 'cyan', strands: 4, corridor: 'channel', label: 'Channel / North Sea Ring', baseMs: 14 },
    { id: 'london-ams', from: 'london', to: 'amsterdam', type: 'cyan', strands: 4, corridor: 'channel', label: 'Circe North / SeaConnect', baseMs: 8 },
    { id: 'ams-fra', from: 'amsterdam', to: 'frankfurt', type: 'cyan', strands: 4, corridor: 'channel', label: 'Central European Core', baseMs: 9 },
    { id: 'eu-core', from: 'london', to: 'marseille', type: 'cyan', strands: 4, corridor: 'channel', label: 'Western EU Optical Core', baseMs: 18 },
    { id: 'lisbon-madrid', from: 'lisbon', to: 'madrid', type: 'cyan', strands: 4, corridor: 'channel', label: 'Iberian DWDM Backbone', baseMs: 7 },
    { id: 'madrid-marseille', from: 'madrid', to: 'marseille', type: 'cyan', strands: 4, corridor: 'channel', label: 'Pyrenees / Med Optical Link', baseMs: 12 },
    { id: 'marseille-genoa', from: 'marseille', to: 'genoa', type: 'cyan', strands: 4, corridor: 'channel', label: 'BlueMed / 2Africa North', baseMs: 6 },
    { id: 'genoa-athens', from: 'genoa', to: 'athens', type: 'cyan', strands: 4, corridor: 'red-sea', label: 'Ionian / Med Optical Ring', baseMs: 16 },
    { id: 'athens-cairo', from: 'athens', to: 'cairo', type: 'cyan', strands: 4, corridor: 'red-sea', label: 'Eastern Med Subsea Express', baseMs: 18 },

    // 3. Mediterranean & Red Sea & Middle East Corridors
    { id: 'eu-med', from: 'marseille', to: 'cairo', type: 'coral', strands: 7, corridor: 'red-sea', label: 'SEA-ME-WE 5 · Med Leg', baseMs: 42 },
    { id: 'redsea-north', from: 'cairo', to: 'jeddah', type: 'coral', strands: 7, corridor: 'red-sea', label: 'Red Sea Trunk North', baseMs: 19 },
    { id: 'redsea-south', from: 'jeddah', to: 'djibouti', type: 'coral', strands: 7, corridor: 'red-sea', label: 'Bab-el-Mandeb Gate (SeaMeWe-5)', baseMs: 16 },
    { id: 'arabian-spine', from: 'djibouti', to: 'dubai', type: 'coral', strands: 5, corridor: 'red-sea', label: 'GCC Gulf Express', baseMs: 24 },
    { id: 'djibouti-muscat', from: 'djibouti', to: 'muscat', type: 'cyan', strands: 5, corridor: 'red-sea', label: 'Gulf of Oman Subsea Ring', baseMs: 21 },
    { id: 'muscat-dubai', from: 'muscat', to: 'dubai', type: 'cyan', strands: 4, corridor: 'red-sea', label: 'FALCON Strait of Hormuz Link', baseMs: 8 },
    { id: 'djibouti-bom', from: 'djibouti', to: 'mumbai', type: 'coral', strands: 6, corridor: 'red-sea', label: 'AAE-1 / IMEWE Arabian Sea', baseMs: 36 },
    { id: 'me-in', from: 'dubai', to: 'mumbai', type: 'cyan', strands: 4, corridor: 'red-sea', label: 'FALCON / GBICS', baseMs: 26 },
    { id: 'muscat-karachi', from: 'muscat', to: 'karachi', type: 'cyan', strands: 4, corridor: 'red-sea', label: 'PEACE Cable Arabian Branch', baseMs: 16 },
    { id: 'karachi-mumbai', from: 'karachi', to: 'mumbai', type: 'cyan', strands: 4, corridor: 'red-sea', label: 'TW1 / OMRAN Subsea Route', baseMs: 14 },

    // 4. Africa Circumnavigation (2Africa, Equiano, WACS, SAFE)
    { id: 'af-west-dakar', from: 'lisbon', to: 'dakar', type: 'cyan', strands: 5, corridor: 'cape', label: '2Africa West / ACE Upper', baseMs: 38 },
    { id: 'dakar-lagos', from: 'dakar', to: 'lagos', type: 'cyan', strands: 5, corridor: 'cape', label: '2Africa Gulf of Guinea', baseMs: 34 },
    { id: 'lagos-luanda', from: 'lagos', to: 'luanda', type: 'cyan', strands: 5, corridor: 'cape', label: 'Equiano / 2Africa Central', baseMs: 28 },
    { id: 'luanda-cpt', from: 'luanda', to: 'capetown', type: 'cyan', strands: 5, corridor: 'cape', label: 'Equiano South / WACS', baseMs: 36 },
    { id: 'af-south', from: 'lagos', to: 'capetown', type: 'cyan', strands: 5, corridor: 'cape', label: '2Africa South Atlantic Trunk', baseMs: 56 },
    { id: 'af-east', from: 'capetown', to: 'nairobi', type: 'cyan', strands: 5, corridor: 'cape', label: '2Africa East Coast (Indian Ocean)', baseMs: 48 },
    { id: 'af-redsea', from: 'nairobi', to: 'djibouti', type: 'cyan', strands: 4, corridor: 'cape', label: 'TEAMS / 2Africa Horn Link', baseMs: 34 },
    { id: 'safe-indian', from: 'capetown', to: 'mumbai', type: 'cyan', strands: 4, corridor: 'cape', label: 'SAFE Indian Ocean Bypass', baseMs: 112 },

    // 5. Indian Ocean & Bay of Bengal
    { id: 'in-bridge', from: 'mumbai', to: 'chennai', type: 'cyan', strands: 4, corridor: 'luzon', label: 'Deccan Terrestrial Optical Fiber', baseMs: 18 },
    { id: 'bom-colombo', from: 'mumbai', to: 'colombo', type: 'cyan', strands: 4, corridor: 'red-sea', label: 'BBG / SMW4 Ceylon Route', baseMs: 14 },
    { id: 'colombo-sg', from: 'colombo', to: 'singapore', type: 'coral', strands: 6, corridor: 'luzon', label: 'SeaMeWe-5 Bay of Bengal Trunk', baseMs: 32 },
    { id: 'malacca-sg', from: 'chennai', to: 'singapore', type: 'coral', strands: 6, corridor: 'luzon', label: 'Malacca Strait Trunk (SMW-4/i2i)', baseMs: 41 },
    { id: 'sg-bangkok', from: 'singapore', to: 'bangkok', type: 'cyan', strands: 4, corridor: 'luzon', label: 'AAG / TIS Gulf of Thailand', baseMs: 18 },
    { id: 'sg-jakarta', from: 'singapore', to: 'jakarta', type: 'cyan', strands: 5, corridor: 'luzon', label: 'Bifrost / Echo Java Sea Leg', baseMs: 12 },
    { id: 'jakarta-perth', from: 'jakarta', to: 'perth', type: 'cyan', strands: 5, corridor: 'transpacific', label: 'INDIGO-West Subsea Cable', baseMs: 38 },
    { id: 'perth-sydney', from: 'perth', to: 'sydney', type: 'cyan', strands: 4, corridor: 'transpacific', label: 'Australia Transcontinental Fiber', baseMs: 28 },

    // 6. Asia-Pacific & East Asia Mesh (Luzon, South China Sea, Japan)
    { id: 'sg-hk', from: 'singapore', to: 'hongkong', type: 'coral', strands: 6, corridor: 'luzon', label: 'APG / SJC South China Sea', baseMs: 36 },
    { id: 'sg-manila', from: 'singapore', to: 'manila', type: 'cyan', strands: 5, corridor: 'luzon', label: 'Apricot / SEA-US West Leg', baseMs: 28 },
    { id: 'manila-guam', from: 'manila', to: 'guam', type: 'cyan', strands: 5, corridor: 'transpacific', label: 'SEA-US / JGA-South Pacific', baseMs: 34 },
    { id: 'luzon-tw', from: 'hongkong', to: 'taipei', type: 'coral', strands: 6, corridor: 'luzon', label: 'Luzon Strait Mesh (TPE/APG)', baseMs: 18 },
    { id: 'hk-shanghai', from: 'hongkong', to: 'shanghai', type: 'cyan', strands: 5, corridor: 'luzon', label: 'East China Coastal Optical Fiber', baseMs: 16 },
    { id: 'shanghai-seoul', from: 'shanghai', to: 'seoul', type: 'cyan', strands: 5, corridor: 'luzon', label: 'Yellow Sea TPE Subsea Link', baseMs: 12 },
    { id: 'seoul-tokyo', from: 'seoul', to: 'tokyo', type: 'cyan', strands: 5, corridor: 'luzon', label: 'APCN-2 / KJCN Korea-Japan Link', baseMs: 14 },
    { id: 'tw-tyo', from: 'taipei', to: 'tokyo', type: 'coral', strands: 6, corridor: 'luzon', label: 'JUPITER / APG East Subsea', baseMs: 31 },

    // 7. Transpacific Super-Spines (Tokyo, Honolulu, Guam, West Coast US, Oceania)
    { id: 'transpac-n', from: 'tokyo', to: 'losangeles', type: 'coral', strands: 7, corridor: 'transpacific', label: 'FASTER / JUPITER Transpacific', baseMs: 98 },
    { id: 'tokyo-seattle', from: 'tokyo', to: 'seattle', type: 'coral', strands: 6, corridor: 'transpacific', label: 'NCP (New Cross Pacific Direct)', baseMs: 82 },
    { id: 'transpac-hnl', from: 'tokyo', to: 'honolulu', type: 'cyan', strands: 5, corridor: 'transpacific', label: 'Pac-Rim Express / JUPITER Branch', baseMs: 68 },
    { id: 'guam-hnl', from: 'guam', to: 'honolulu', type: 'cyan', strands: 4, corridor: 'transpacific', label: 'Hawaiki North / JGA Central', baseMs: 56 },
    { id: 'guam-tokyo', from: 'guam', to: 'tokyo', type: 'cyan', strands: 5, corridor: 'transpacific', label: 'JGA-North Deep Water Express', baseMs: 31 },
    { id: 'hnl-sea', from: 'honolulu', to: 'seattle', type: 'cyan', strands: 5, corridor: 'transpacific', label: 'Hawaiki Cable North American Leg', baseMs: 42 },
    { id: 'hnl-lax', from: 'honolulu', to: 'losangeles', type: 'cyan', strands: 5, corridor: 'transpacific', label: 'Southern Cross Central Pacific', baseMs: 48 },
    { id: 'sea-lax', from: 'seattle', to: 'losangeles', type: 'cyan', strands: 5, corridor: 'panama', label: 'US West Coast Optical Spine', baseMs: 18 },
    { id: 'us-backbone', from: 'losangeles', to: 'nyc', type: 'coral', strands: 6, corridor: 'panama', label: 'North America Dark Fiber Terrestrial', baseMs: 62 },
    { id: 'us-latam-w', from: 'miami', to: 'fortaleza', type: 'cyan', strands: 6, corridor: 'panama', label: 'Monet / BRUSA Atlantic Trunk', baseMs: 74 },
    { id: 'lax-panama', from: 'losangeles', to: 'panamacity', type: 'cyan', strands: 5, corridor: 'panama', label: 'PAC (Pan-American Crossing West)', baseMs: 46 },

    // 8. Oceania & Southern Cross
    { id: 'indigo-syd', from: 'singapore', to: 'sydney', type: 'cyan', strands: 5, corridor: 'transpacific', label: 'INDIGO Subsea Link / ASC', baseMs: 88 },
    { id: 'syd-auckland', from: 'sydney', to: 'auckland', type: 'cyan', strands: 4, corridor: 'transpacific', label: 'TGA (Tasman Global Access)', baseMs: 18 },
    { id: 'syd-pac', from: 'sydney', to: 'honolulu', type: 'cyan', strands: 5, corridor: 'transpacific', label: 'Southern Cross NEXT', baseMs: 102 },
    { id: 'akl-hnl', from: 'auckland', to: 'honolulu', type: 'cyan', strands: 4, corridor: 'transpacific', label: 'Hawaiki Oceania to North America', baseMs: 68 },
  ];

  // Major world metro clusters for realistic night city lights + terrestrial optical grid
  const METRO_CLUSTERS = [
    // North America
    [-74.0, 40.7, 1.0], [-71.1, 42.3, 0.7], [-77.0, 38.9, 0.8], [-87.6, 41.8, 0.9], [-83.0, 42.3, 0.6],
    [-79.3, 43.6, 0.7], [-73.5, 45.5, 0.6], [-84.4, 33.7, 0.7], [-80.2, 25.7, 0.7], [-95.3, 29.7, 0.8],
    [-96.8, 32.7, 0.8], [-97.7, 30.2, 0.6], [-99.1, 19.4, 1.0], [-103.3, 20.6, 0.6], [-118.2, 34.0, 1.0],
    [-122.4, 37.7, 0.8], [-122.3, 47.6, 0.7], [-112.0, 33.4, 0.6], [-104.9, 39.7, 0.5],
    // South America
    [-46.6, -23.5, 1.0], [-43.1, -22.9, 0.9], [-43.9, -19.9, 0.6], [-47.9, -15.7, 0.6], [-38.5, -12.9, 0.6],
    [-34.8, -8.0, 0.6], [-38.5, -3.7, 0.6], [-51.2, -30.0, 0.6], [-58.3, -34.6, 0.9], [-70.6, -33.4, 0.7],
    [-77.0, -12.0, 0.7], [-74.0, 4.7, 0.8], [-66.9, 10.5, 0.6],
    // Europe
    [-0.1, 51.5, 1.0], [-2.2, 53.4, 0.7], [-6.2, 53.3, 0.5], [2.3, 48.8, 1.0], [4.9, 52.3, 0.8],
    [4.3, 50.8, 0.7], [8.6, 50.1, 0.9], [13.4, 52.5, 0.8], [11.5, 48.1, 0.7], [9.1, 45.4, 0.8],
    [12.4, 41.9, 0.8], [-3.7, 40.4, 0.8], [2.1, 41.3, 0.7], [-9.1, 38.7, 0.6], [16.3, 48.2, 0.7],
    [14.4, 50.0, 0.6], [21.0, 52.2, 0.7], [26.1, 44.4, 0.6], [23.7, 37.9, 0.6], [28.9, 41.0, 0.9],
    [30.5, 50.4, 0.7], [37.6, 55.7, 0.9], [30.3, 59.9, 0.7], [18.0, 59.3, 0.6], [12.5, 55.6, 0.6],
    // Africa & Middle East
    [31.2, 30.0, 1.0], [29.9, 31.2, 0.7], [10.1, 36.8, 0.5], [3.0, 36.7, 0.6], [-7.6, 33.5, 0.7],
    [3.3, 6.5, 0.9], [-0.1, 5.6, 0.6], [-17.4, 14.7, 0.5], [15.3, -4.3, 0.6], [38.7, 9.0, 0.6],
    [36.8, -1.2, 0.6], [39.2, -6.8, 0.5], [28.0, -26.2, 0.8], [18.4, -33.9, 0.6],
    [34.7, 32.0, 0.7], [35.9, 31.9, 0.6], [46.7, 24.7, 0.8], [39.1, 21.5, 0.7], [55.2, 25.2, 0.9],
    [51.5, 25.3, 0.7], [47.9, 29.3, 0.6], [44.3, 33.3, 0.7], [51.3, 35.6, 0.8],
    // South & East Asia + Oceania
    [67.0, 24.8, 0.8], [74.3, 31.5, 0.8], [77.2, 28.6, 1.0], [72.8, 19.0, 1.0], [77.5, 12.9, 0.8],
    [80.2, 13.0, 0.8], [88.3, 22.5, 0.9], [90.4, 23.8, 0.8], [96.1, 16.8, 0.5], [100.5, 13.7, 0.9],
    [106.7, 10.8, 0.8], [105.8, 21.0, 0.7], [101.6, 3.1, 0.8], [103.8, 1.3, 0.9], [106.8, -6.2, 0.9],
    [112.7, -7.2, 0.6], [120.9, 14.5, 0.8], [114.1, 22.3, 1.0], [113.2, 23.1, 1.0], [121.4, 31.2, 1.0],
    [116.4, 39.9, 1.0], [104.0, 30.6, 0.8], [114.3, 30.5, 0.8], [121.5, 25.0, 0.9], [126.9, 37.5, 1.0],
    [135.5, 34.6, 0.9], [139.7, 35.6, 1.0], [141.3, 43.0, 0.5],
    [151.2, -33.8, 0.8], [144.9, -37.8, 0.7], [153.0, -27.4, 0.6], [115.8, -31.9, 0.5], [174.7, -36.8, 0.6],
  ];

  // Inland / regional terrestrial optical links rendered subtly across continents
  const TERRESTRIAL_MESH = [
    [[-122.4,37.7],[-118.2,34.0]], [[-118.2,34.0],[-112.0,33.4]], [[-112.0,33.4],[-96.8,32.7]],
    [[-96.8,32.7],[-95.3,29.7]], [[-96.8,32.7],[-84.4,33.7]], [[-84.4,33.7],[-77.0,38.9]],
    [[-77.0,38.9],[-74.0,40.7]], [[-87.6,41.8],[-79.3,43.6]], [[-87.6,41.8],[-74.0,40.7]],
    [[-122.3,47.6],[-122.4,37.7]], [[-104.9,39.7],[-87.6,41.8]], [[-99.1,19.4],[-95.3,29.7]],
    [[-46.6,-23.5],[-43.1,-22.9]], [[-46.6,-23.5],[-47.9,-15.7]], [[-46.6,-23.5],[-51.2,-30.0]],
    [[-51.2,-30.0],[-58.3,-34.6]], [[-58.3,-34.6],[-70.6,-33.4]], [[-74.0,4.7],[-77.0,-12.0]],
    [[-0.1,51.5],[2.3,48.8]], [[2.3,48.8],[8.6,50.1]], [[2.3,48.8],[5.36,43.29]],
    [[8.6,50.1],[4.9,52.3]], [[8.6,50.1],[13.4,52.5]], [[8.6,50.1],[11.5,48.1]],
    [[11.5,48.1],[9.1,45.4]], [[9.1,45.4],[12.4,41.9]], [[2.3,48.8],[-3.7,40.4]],
    [[-3.7,40.4],[-9.1,38.7]], [[13.4,52.5],[21.0,52.2]], [[21.0,52.2],[30.5,50.4]],
    [[30.5,50.4],[37.6,55.7]], [[16.3,48.2],[26.1,44.4]], [[26.1,44.4],[28.9,41.0]],
    [[31.2,30.0],[39.1,21.5]], [[46.7,24.7],[55.2,25.2]], [[39.1,21.5],[46.7,24.7]],
    [[72.8,19.0],[77.2,28.6]], [[77.2,28.6],[88.3,22.5]], [[72.8,19.0],[77.5,12.9]],
    [[77.5,12.9],[80.2,13.0]], [[116.4,39.9],[121.4,31.2]], [[121.4,31.2],[114.1,22.3]],
    [[116.4,39.9],[114.3,30.5]], [[114.3,30.5],[104.0,30.6]], [[104.0,30.6],[113.2,23.1]],
    [[135.5,34.6],[139.7,35.6]], [[100.5,13.7],[101.6,3.1]], [[101.6,3.1],[103.8,1.3]],
    [[151.2,-33.8],[144.9,-37.8]], [[151.2,-33.8],[153.0,-27.4]], [[28.0,-26.2],[18.4,-33.9]],
  ];

  // Real-time Subsea Cable Corridors & Global Telemetry
  const OUTAGE_SCENARIOS = [
    {
      id: 'normal',
      name: 'Rede Global Operacional',
      badge: 'NOMINAL · EM TEMPO REAL',
      deltaMs: 0,
      corridors: [],
      focus: { lon: 14, lat: 24 },
      fault: null,
      hops: [
        { hop: 'Londres · EU-LHR', ms: '1.8 ms', cut: false },
        { hop: 'Marseille → Suez', ms: '42.0 ms', cut: false },
        { hop: 'Jeddah / Red Sea', ms: '61.5 ms', cut: false },
        { hop: 'Singapore Hub', ms: '136.4 ms', cut: false },
        { hop: 'Tokyo JP-NRT', ms: '198.2 ms', cut: false },
      ],
    },
    {
      id: 'red-sea',
      name: 'Corredor Mar Vermelho',
      badge: '+37ms · REDIRECIONADO',
      deltaMs: 37,
      corridors: ['red-sea'],
      focus: { lon: 39.5, lat: 18.5 },
      fault: {
        lon: 41.2,
        lat: 15.2,
        cableName: 'SeaMeWe-5',
        endpoints: 'EU-MRS → SG-SIN',
        lengthKm: '19,036 km',
        capTbps: '93.2 Tbps',
        impactMs: '+37 ms',
        statusLabel: 'MANUTENÇÃO ATIVA · TEMPO REAL',
        routePoints: [[10, 18], [26, 28], [44, 34], [54, 52], [68, 56], [88, 68], [116, 66], [142, 74]],
        cutSegIdx: 3,
      },
      hops: [
        { hop: 'Marseille · EU-MRS', ms: '1.8 ms', cut: false },
        { hop: 'Bab-el-Mandeb (SMW-5)', ms: 'TELEMETRIA ATIVA', cut: true },
        { hop: 'Desvio Equiano · Cape Town', ms: '138.0 ms', cut: false },
        { hop: 'SAFE Indian Bypass', ms: '214.5 ms', cut: false },
        { hop: 'Singapore → Tokyo', ms: '235.2 ms', cut: false },
      ],
    },
    {
      id: '2africa',
      name: 'Circunavegação 2Africa',
      badge: '+53ms · CORTE SUBMARINO',
      deltaMs: 53,
      corridors: ['cape'],
      focus: { lon: 10, lat: 5 },
      fault: {
        lon: 7.2,
        lat: 3.8,
        cableName: '2Africa',
        endpoints: 'EU-MRS → AF-CPT',
        lengthKm: '47,105 km',
        capTbps: '230.7 Tbps',
        impactMs: '+53 ms',
        statusLabel: 'OPERATIONAL STATUS: SEVERED (2024)',
        routePoints: [[18, 16], [32, 28], [54, 46], [82, 58], [112, 68], [138, 76]],
        cutSegIdx: 2,
      },
      hops: [
        { hop: 'Marseille · EU-MRS', ms: '1.8 ms', cut: false },
        { hop: 'Golfo da Guiné (2Africa)', ms: 'CORTE FÍSICO', cut: true },
        { hop: 'Desvio WACS / Equiano', ms: '162.0 ms', cut: false },
        { hop: 'Cape Town Central Hub', ms: '215.4 ms', cut: false },
      ],
    },
    {
      id: 'transatlantic',
      name: 'Dorsal Transatlântica Norte',
      badge: '+44ms · ROTA SACS ATIVA',
      deltaMs: 44,
      corridors: ['transatlantic'],
      focus: { lon: -38, lat: 44 },
      fault: {
        lon: -36.5,
        lat: 45.8,
        cableName: 'MAREA / Dunant',
        endpoints: 'US-JFK → EU-LHR',
        lengthKm: '6,605 km',
        capTbps: '200.0 Tbps',
        impactMs: '+44 ms',
        statusLabel: 'ALTA CARGA · TEMPO REAL',
        routePoints: [[14, 50], [38, 42], [66, 36], [96, 34], [124, 36], [146, 32]],
        cutSegIdx: 2,
      },
      hops: [
        { hop: 'New York · US-JFK', ms: '2.1 ms', cut: false },
        { hop: 'North Atlantic Spine (MAREA)', ms: 'CONGESTIONADO', cut: true },
        { hop: 'Desvio Sul · Fortaleza / SACS', ms: '112.0 ms', cut: false },
        { hop: 'Lisboa → London Ring', ms: '242.0 ms', cut: false },
      ],
    },
    {
      id: 'luzon',
      name: 'Estreito de Luzon & Malaca',
      badge: '+29ms · MESH PACÍFICO',
      deltaMs: 29,
      corridors: ['luzon'],
      focus: { lon: 118, lat: 21 },
      fault: {
        lon: 120.2,
        lat: 20.6,
        cableName: 'APG / Luzon Express',
        endpoints: 'SG-SIN → JP-NRT',
        lengthKm: '10,400 km',
        capTbps: '112.4 Tbps',
        impactMs: '+29 ms',
        statusLabel: 'INSTABILIDADE SUBMARINA · REAL',
        routePoints: [[16, 72], [44, 62], [74, 48], [102, 42], [126, 30], [146, 22]],
        cutSegIdx: 3,
      },
      hops: [
        { hop: 'Singapore · SG-SIN', ms: '2.4 ms', cut: false },
        { hop: 'Luzon Strait / Malacca', ms: 'INSTÁVEL', cut: true },
        { hop: 'INDIGO → Sydney Reroute', ms: '88.0 ms', cut: false },
        { hop: 'Pacific North → Tokyo', ms: '227.2 ms', cut: false },
      ],
    },
    {
      id: 'transpacific',
      name: 'Dorsal Transpacífica',
      badge: '+51ms · BYPASS EURÁSIA',
      deltaMs: 51,
      corridors: ['transpacific'],
      focus: { lon: 175, lat: 34 },
      fault: {
        lon: 174.5,
        lat: 37.2,
        cableName: 'FASTER / JUPITER',
        endpoints: 'JP-NRT → US-LAX',
        lengthKm: '14,557 km',
        capTbps: '148.0 Tbps',
        impactMs: '+51 ms',
        statusLabel: 'MANUTENÇÃO DE REPETIDOR · REAL',
        routePoints: [[14, 48], [42, 34], [78, 30], [116, 36], [146, 50]],
        cutSegIdx: 2,
      },
      hops: [
        { hop: 'Tokyo · JP-NRT', ms: '1.6 ms', cut: false },
        { hop: 'Transpacific Subsea Core', ms: 'MANUTENÇÃO', cut: true },
        { hop: 'Eurásia → Dubai → Europa', ms: '164.0 ms', cut: false },
        { hop: 'Atlantic Express → US-JFK', ms: '249.2 ms', cut: false },
      ],
    },
    {
      id: 'panama',
      name: 'Anel Caribe & América do Sul',
      badge: '+24ms · REEQUILÍBRIO',
      deltaMs: 24,
      corridors: ['panama'],
      focus: { lon: -66, lat: 14 },
      fault: {
        lon: -68.4,
        lat: 17.8,
        cableName: 'Monet / BRUSA',
        endpoints: 'US-MIA → BR-FOR',
        lengthKm: '10,556 km',
        capTbps: '64.0 Tbps',
        impactMs: '+24 ms',
        statusLabel: 'REPARO PROGRAMADO · REAL',
        routePoints: [[22, 22], [44, 34], [76, 44], [108, 58], [138, 72]],
        cutSegIdx: 1,
      },
      hops: [
        { hop: 'São Paulo · BR-GRU', ms: '2.3 ms', cut: false },
        { hop: 'Caribbean Subsea Ring', ms: 'REPARO', cut: true },
        { hop: 'SACS → Cape Town → Europa', ms: '198.0 ms', cut: false },
      ],
    },
    {
      id: 'channel',
      name: 'Canal da Mancha & Mar do Norte',
      badge: '+16ms · BYPASS NÓRDICO',
      deltaMs: 16,
      corridors: ['channel'],
      focus: { lon: 3, lat: 49 },
      fault: {
        lon: 1.4,
        lat: 50.6,
        cableName: 'CrossChannel Fiber',
        endpoints: 'EU-LHR → EU-FRA',
        lengthKm: '1,240 km',
        capTbps: '96.0 Tbps',
        impactMs: '+16 ms',
        statusLabel: 'CALIBRAÇÃO DWDM · REAL',
        routePoints: [[18, 28], [52, 34], [88, 38], [136, 44]],
        cutSegIdx: 1,
      },
      hops: [
        { hop: 'London · EU-LHR', ms: '1.4 ms', cut: false },
        { hop: 'English Channel Crossing', ms: 'CALIBRAÇÃO', cut: true },
        { hop: 'North Sea Subsea Bypass → FRA', ms: '30.2 ms', cut: false },
      ],
    },
    {
      id: 'cape',
      name: 'Cabo da Boa Esperança (2Africa)',
      badge: '+33ms · ROTA ÍNDICO',
      deltaMs: 33,
      corridors: ['cape'],
      focus: { lon: 14, lat: -10 },
      fault: {
        lon: 11.8,
        lat: -18.5,
        cableName: '2Africa',
        endpoints: 'EU-LIS → AF-CPT',
        lengthKm: '47,105 km',
        capTbps: '230.7 Tbps',
        impactMs: '+33 ms',
        statusLabel: 'VARIAÇÃO DE LATÊNCIA · REAL',
        routePoints: [[34, 14], [24, 34], [32, 54], [58, 74], [94, 68], [116, 44], [98, 24]],
        cutSegIdx: 2,
      },
      hops: [
        { hop: 'Cape Town · AF-CPT', ms: '3.0 ms', cut: false },
        { hop: '2Africa / Equiano South', ms: 'SUPERVISIONADO', cut: true },
        { hop: 'Northbound Red Sea Reroute', ms: '172.0 ms', cut: false },
      ],
    },
  ];

  // Shared World Atlas cache across instances
  let worldAtlasPromise = null;
  function loadWorldAtlas() {
    if (worldAtlasPromise) return worldAtlasPromise;
    worldAtlasPromise = (async () => {
      try {
        if (!root.topojson || typeof root.topojson.feature !== 'function') return null;
        const [landRes, countriesRes] = await Promise.all([
          fetch('/vendor/world-atlas/land-50m.json', { cache: 'force-cache' }),
          fetch('/vendor/world-atlas/countries-110m.json', { cache: 'force-cache' }),
        ]);
        if (!landRes.ok) return null;
        const landTopo = await landRes.json();
        const landGeo = root.topojson.feature(landTopo, landTopo.objects.land);
        let countriesGeo = null;
        if (countriesRes.ok) {
          const cTopo = await countriesRes.json();
          countriesGeo = root.topojson.mesh
            ? root.topojson.mesh(cTopo, cTopo.objects.countries, (a, b) => a !== b)
            : root.topojson.feature(cTopo, cTopo.objects.countries);
        }
        return { landGeo, countriesGeo };
      } catch {
        return null;
      }
    })();
    return worldAtlasPromise;
  }

  function latLonToVec3Arr(lonDeg, latDeg, radius = 1) {
    const phi = (90 - latDeg) * DEG2RAD;
    const theta = (lonDeg + 180) * DEG2RAD;
    return [
      -radius * Math.sin(phi) * Math.cos(theta),
      radius * Math.cos(phi),
      radius * Math.sin(phi) * Math.sin(theta),
    ];
  }

  function rotationForLonLat(lonDeg, latDeg) {
    const theta = (lonDeg + 180) * DEG2RAD;
    const rotY = Math.PI * 0.5 - theta;
    const tiltX = Math.max(-0.92, Math.min(0.92, latDeg * DEG2RAD * 0.72));
    return { rotY, tiltX };
  }

  function shortestAngleDelta(from, to) {
    let diff = (to - from) % TAU;
    if (diff > Math.PI) diff -= TAU;
    if (diff < -Math.PI) diff += TAU;
    return diff;
  }

  // Trace polygon rings cleanly without antimeridian horizontal streaks
  function traceRingOnCanvas(ctx, ring, w, h, strokeSplit = false) {
    if (!Array.isArray(ring) || ring.length < 2) return;
    let prevLon = ring[0][0];
    const x0 = ((prevLon + 180) / 360) * w;
    const y0 = ((90 - ring[0][1]) / 180) * h;
    ctx.moveTo(x0, y0);
    for (let i = 1; i < ring.length; i++) {
      const lon = ring[i][0];
      const lat = ring[i][1];
      const x = ((lon + 180) / 360) * w;
      const y = ((90 - lat) / 180) * h;
      if (strokeSplit && Math.abs(lon - prevLon) > 180) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
      prevLon = lon;
    }
  }

  function drawGeoRings(ctx, geom, w, h, strokeSplit = false) {
    if (!geom) return;
    if (geom.type === 'FeatureCollection') {
      for (const f of geom.features) drawGeoRings(ctx, f.geometry, w, h, strokeSplit);
      return;
    }
    if (geom.type === 'Feature') {
      drawGeoRings(ctx, geom.geometry, w, h, strokeSplit);
      return;
    }
    if (geom.type === 'Polygon') {
      for (const ring of geom.coordinates) traceRingOnCanvas(ctx, ring, w, h, strokeSplit);
    } else if (geom.type === 'MultiPolygon') {
      for (const poly of geom.coordinates) {
        for (const ring of poly) traceRingOnCanvas(ctx, ring, w, h, strokeSplit);
      }
    } else if (geom.type === 'MultiLineString') {
      for (const line of geom.coordinates) traceRingOnCanvas(ctx, line, w, h, true);
    } else if (geom.type === 'LineString') {
      traceRingOnCanvas(ctx, geom.coordinates, w, h, true);
    }
  }

  // Build PBR textures: albedo + emissive + bump/roughness mask
  function buildEarthTexturePack(atlas, texW = 2048) {
    const texH = Math.round(texW * 0.5);
    const scale = texW / 2048;

    const albedo = document.createElement('canvas');
    albedo.width = texW;
    albedo.height = texH;
    const aCtx = albedo.getContext('2d');

    const emissive = document.createElement('canvas');
    emissive.width = texW;
    emissive.height = texH;
    const eCtx = emissive.getContext('2d');

    const bump = document.createElement('canvas');
    bump.width = texW;
    bump.height = texH;
    const bCtx = bump.getContext('2d');

    // 1. Abyssal obsidian ocean base
    const oceanGrad = aCtx.createLinearGradient(0, 0, 0, texH);
    oceanGrad.addColorStop(0, '#01050d');
    oceanGrad.addColorStop(0.5, '#020712');
    oceanGrad.addColorStop(1, '#01040b');
    aCtx.fillStyle = oceanGrad;
    aCtx.fillRect(0, 0, texW, texH);

    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, texW, texH);

    // Smooth glossy ocean roughness/elevation base
    bCtx.fillStyle = '#202020';
    bCtx.fillRect(0, 0, texW, texH);

    // Subtle deep-space telemetry graticule
    aCtx.strokeStyle = 'rgba(42, 185, 245, 0.045)';
    aCtx.lineWidth = Math.max(0.7, 0.85 * scale);
    aCtx.beginPath();
    for (let lon = -180; lon <= 180; lon += 15) {
      const x = ((lon + 180) / 360) * texW;
      aCtx.moveTo(x, 0);
      aCtx.lineTo(x, texH);
    }
    for (let lat = -75; lat <= 75; lat += 15) {
      const y = ((90 - lat) / 180) * texH;
      aCtx.moveTo(0, y);
      aCtx.lineTo(texW, y);
    }
    aCtx.stroke();

    // 2. Real Continents (land-50m.json or coarse fallback)
    const landGeom = atlas?.landGeo || {
      type: 'MultiPolygon',
      coordinates: CONTINENTS_RAW.map((poly) => [poly]),
    };

    // Soft coastal continental shelf glow (fast layered stroke instead of expensive shadowBlur on 50m polygons)
    aCtx.save();
    aCtx.beginPath();
    drawGeoRings(aCtx, landGeom, texW, texH, true);
    aCtx.strokeStyle = 'rgba(24, 148, 232, 0.24)';
    aCtx.lineWidth = 7 * scale;
    aCtx.stroke();
    aCtx.restore();

    // Sculpted dark obsidian-navy land fill + procedural elevation shading
    aCtx.save();
    aCtx.beginPath();
    drawGeoRings(aCtx, landGeom, texW, texH, false);
    const landGrad = aCtx.createLinearGradient(0, 0, texW * 0.3, texH);
    landGrad.addColorStop(0, '#0b1e39');
    landGrad.addColorStop(0.5, '#071427');
    landGrad.addColorStop(1, '#091b34');
    aCtx.fillStyle = landGrad;
    aCtx.fill();
    aCtx.clip();

    // Topographic micro-relief patches inside continents for 3D texture depth
    let seed = 9187;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 180; i++) {
      const rx = rand() * texW;
      const ry = rand() * texH;
      const rad = (16 + rand() * 44) * scale;
      const g = aCtx.createRadialGradient(rx, ry, 0, rx, ry, rad);
      g.addColorStop(0, rand() > 0.5 ? 'rgba(26, 72, 124, 0.22)' : 'rgba(4, 10, 22, 0.26)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      aCtx.fillStyle = g;
      aCtx.beginPath();
      aCtx.arc(rx, ry, rad, 0, TAU);
      aCtx.fill();
    }
    aCtx.restore();

    // Bump/elevation map for matte landmasses vs glossy ocean
    bCtx.save();
    bCtx.beginPath();
    drawGeoRings(bCtx, landGeom, texW, texH, false);
    bCtx.fillStyle = '#a8a8a8';
    bCtx.fill();
    bCtx.strokeStyle = '#e5e5e5';
    bCtx.lineWidth = 2.0 * scale;
    bCtx.stroke();
    bCtx.restore();

    // Country borders (subtle structural lines inside continents)
    if (atlas?.countriesGeo) {
      aCtx.save();
      aCtx.beginPath();
      drawGeoRings(aCtx, atlas.countriesGeo, texW, texH, true);
      aCtx.strokeStyle = 'rgba(72, 186, 240, 0.17)';
      aCtx.lineWidth = Math.max(0.6, 0.75 * scale);
      aCtx.stroke();
      aCtx.restore();
    }

    // Razor-sharp electric ice-cyan shoreline contour on BOTH albedo & emissive (fast multi-pass stroke)
    const drawShore = (targetCtx, haloColor, coreColor, lw) => {
      targetCtx.save();
      targetCtx.beginPath();
      drawGeoRings(targetCtx, landGeom, texW, texH, true);
      targetCtx.strokeStyle = haloColor;
      targetCtx.lineWidth = lw * 3.0 * scale;
      targetCtx.stroke();
      targetCtx.strokeStyle = coreColor;
      targetCtx.lineWidth = lw * scale;
      targetCtx.stroke();
      targetCtx.restore();
    };
    drawShore(aCtx, 'rgba(48, 206, 255, 0.24)', 'rgba(104, 228, 255, 0.84)', 1.15);
    drawShore(eCtx, 'rgba(42, 192, 255, 0.22)', 'rgba(64, 208, 255, 0.66)', 1.0);

    // 3. Terrestrial Optical Metro Fiber Hairlines (drawn inside continents)
    const drawTerrestrialMesh = (targetCtx, strokeStyle, lw) => {
      targetCtx.save();
      targetCtx.strokeStyle = strokeStyle;
      targetCtx.lineWidth = lw * scale;
      for (const seg of TERRESTRIAL_MESH) {
        const x1 = ((seg[0][0] + 180) / 360) * texW;
        const y1 = ((90 - seg[0][1]) / 180) * texH;
        const x2 = ((seg[1][0] + 180) / 360) * texW;
        const y2 = ((90 - seg[1][1]) / 180) * texH;
        if (Math.abs(seg[0][0] - seg[1][0]) > 180) continue;
        targetCtx.beginPath();
        targetCtx.moveTo(x1, y1);
        targetCtx.quadraticCurveTo((x1 + x2) * 0.5, (y1 + y2) * 0.5 - 4 * scale, x2, y2);
        targetCtx.stroke();
      }
      targetCtx.restore();
    };
    drawTerrestrialMesh(aCtx, 'rgba(96, 224, 255, 0.34)', 0.9);
    drawTerrestrialMesh(eCtx, 'rgba(72, 208, 255, 0.38)', 0.95);

    // 4. Thousands of Pinpoint Night City Lights clustered organically on real hubs
    const drawLights = (targetCtx, isEmissive) => {
      let lSeed = 4099;
      const lRand = () => {
        lSeed = (lSeed * 1664525 + 1013904223) >>> 0;
        return lSeed / 4294967296;
      };
      for (const [lon, lat, weight] of METRO_CLUSTERS) {
        const cx = ((lon + 180) / 360) * texW;
        const cy = ((90 - lat) / 180) * texH;
        const haloR = (11 + weight * 11) * scale;
        const grad = targetCtx.createRadialGradient(cx, cy, 0, cx, cy, haloR);
        grad.addColorStop(0, `rgba(255, 230, 178, ${0.78 * weight})`);
        grad.addColorStop(0.32, `rgba(128, 218, 255, ${0.26 * weight})`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        targetCtx.fillStyle = grad;
        targetCtx.beginPath();
        targetCtx.arc(cx, cy, haloR, 0, TAU);
        targetCtx.fill();

        const dotCount = Math.round(28 * weight + 10);
        for (let k = 0; k < dotCount; k++) {
          const ang = lRand() * TAU;
          const dist = Math.pow(lRand(), 0.72) * (18 + weight * 14) * scale;
          const dx = cx + Math.cos(ang) * dist;
          const dy = cy + Math.sin(ang) * dist * 0.68;
          const isWarm = lRand() > 0.28;
          const sz = (0.75 + lRand() * 1.15) * scale;
          targetCtx.fillStyle = isWarm
            ? (isEmissive ? 'rgba(255, 224, 162, 0.88)' : 'rgba(255, 238, 198, 0.9)')
            : (isEmissive ? 'rgba(116, 228, 255, 0.72)' : 'rgba(148, 234, 255, 0.8)');
          targetCtx.fillRect(dx, dy, sz, sz);
        }
      }
    };
    drawLights(aCtx, false);
    drawLights(eCtx, true);

    return { albedo, emissive, bump };
  }

  function buildCloudCanopyTexture(texW = 1024, brightDaylight = false) {
    const texH = Math.round(texW * 0.5);
    const scale = texW / 1024;
    const canvas = document.createElement('canvas');
    canvas.width = texW;
    canvas.height = texH;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, texW, texH);
    let seed = 7331;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const count = brightDaylight ? 230 : 220;
    for (let i = 0; i < count; i++) {
      const cx = rand() * texW;
      const cy = (0.07 + rand() * 0.86) * texH;
      const isBand = brightDaylight && i % 2 === 0;
      const rx = (isBand ? 46 + rand() * 104 : 16 + rand() * 48) * scale;
      const ry = (isBand ? 5 + rand() * 12 : 5 + rand() * 14) * scale;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((rand() - 0.5) * (brightDaylight ? 0.58 : 0.62));
      ctx.scale(1, ry / Math.max(1, rx));
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      const alpha = brightDaylight ? (0.20 + rand() * 0.30).toFixed(3) : (0.10 + rand() * 0.16).toFixed(3);
      if (brightDaylight) {
        g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
        g.addColorStop(0.45, `rgba(240, 249, 255, ${(Number(alpha) * 0.48).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      } else {
        g.addColorStop(0, `rgba(170, 232, 255, ${alpha})`);
        g.addColorStop(0.55, 'rgba(120, 200, 255, 0.04)');
        g.addColorStop(1, 'rgba(120, 200, 255, 0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    return canvas;
  }

  function buildRealisticEarthTexturePack(atlas, texW = 2048) {
    const texH = Math.round(texW * 0.5);
    const scale = texW / 2048;

    const albedo = document.createElement('canvas');
    albedo.width = texW;
    albedo.height = texH;
    const aCtx = albedo.getContext('2d');

    const emissive = document.createElement('canvas');
    emissive.width = texW;
    emissive.height = texH;
    const eCtx = emissive.getContext('2d');
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, texW, texH);

    const bump = document.createElement('canvas');
    bump.width = texW;
    bump.height = texH;
    const bCtx = bump.getContext('2d');
    bCtx.fillStyle = '#181818';
    bCtx.fillRect(0, 0, texW, texH);

    // Rich sunlit Earth ocean gradient (vivid cobalt/cerulean matching OrbitTrack photo)
    const oceanGrad = aCtx.createLinearGradient(0, 0, 0, texH);
    oceanGrad.addColorStop(0, '#134d92');
    oceanGrad.addColorStop(0.24, '#0c4386');
    oceanGrad.addColorStop(0.5, '#1162b5');
    oceanGrad.addColorStop(0.76, '#0b3e7c');
    oceanGrad.addColorStop(1, '#124a8e');
    aCtx.fillStyle = oceanGrad;
    aCtx.fillRect(0, 0, texW, texH);

    const landGeom = atlas?.landGeo || {
      type: 'MultiPolygon',
      coordinates: CONTINENTS_RAW.map((poly) => [poly]),
    };

    // Turquoise continental shelf bathymetry glow
    aCtx.save();
    aCtx.beginPath();
    drawGeoRings(aCtx, landGeom, texW, texH, true);
    aCtx.strokeStyle = 'rgba(38, 198, 224, 0.42)';
    aCtx.lineWidth = 13 * scale;
    aCtx.stroke();
    aCtx.restore();

    // Natural multi-biome landmass coloration (lush emerald forests, warm deserts, mountain ridges, polar ice)
    aCtx.save();
    aCtx.beginPath();
    drawGeoRings(aCtx, landGeom, texW, texH, false);
    const biomeGrad = aCtx.createLinearGradient(0, 0, 0, texH);
    biomeGrad.addColorStop(0.0, '#eaf5fc');
    biomeGrad.addColorStop(0.14, '#5a8248');
    biomeGrad.addColorStop(0.32, '#a88c52');
    biomeGrad.addColorStop(0.46, '#2b783c');
    biomeGrad.addColorStop(0.56, '#398444');
    biomeGrad.addColorStop(0.70, '#96804d');
    biomeGrad.addColorStop(0.86, '#5c7a48');
    biomeGrad.addColorStop(1.0, '#eaf5fc');
    aCtx.fillStyle = biomeGrad;
    aCtx.fill();
    aCtx.clip();

    // Sahara/Arabia arid belt & Andes/Rockies mountain relief patches
    let seed = 4217;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 280; i++) {
      const rx = rand() * texW;
      const ry = (0.14 + rand() * 0.72) * texH;
      const rad = (24 + rand() * 68) * scale;
      const g = aCtx.createRadialGradient(rx, ry, 0, rx, ry, rad);
      const isArid = (ry > texH * 0.25 && ry < texH * 0.44) || (ry > texH * 0.58 && ry < texH * 0.74);
      const col = isArid
        ? (rand() > 0.45 ? 'rgba(176, 146, 94, 0.34)' : 'rgba(128, 108, 72, 0.28)')
        : (rand() > 0.4 ? 'rgba(34, 88, 42, 0.32)' : 'rgba(92, 118, 62, 0.26)');
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      aCtx.fillStyle = g;
      aCtx.beginPath();
      aCtx.arc(rx, ry, rad, 0, TAU);
      aCtx.fill();
    }
    aCtx.restore();

    // Crisp coastal edge definition
    aCtx.save();
    aCtx.beginPath();
    drawGeoRings(aCtx, landGeom, texW, texH, true);
    aCtx.strokeStyle = 'rgba(205, 232, 215, 0.32)';
    aCtx.lineWidth = 1.2 * scale;
    aCtx.stroke();
    aCtx.restore();

    bCtx.save();
    bCtx.beginPath();
    drawGeoRings(bCtx, landGeom, texW, texH, false);
    bCtx.fillStyle = '#9c9c9c';
    bCtx.fill();
    bCtx.restore();

    return { albedo, emissive, bump };
  }

  function buildNightCityLightsTexture(atlas, texW = 1024) {
    const texH = Math.round(texW * 0.5);
    const scale = texW / 1024;
    const c = document.createElement('canvas');
    c.width = texW;
    c.height = texH;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, texW, texH);

    // Real-world major metropolitan clusters (lon, lat, spreadDeg, density)
    const hubs = [
      // North America
      [-74, 40.7, 9, 55], [-87.6, 41.8, 10, 40], [-118.2, 34, 8, 42], [-122.4, 37.7, 6, 26],
      [-95.4, 29.8, 8, 30], [-80.2, 25.8, 5, 22], [-99.1, 19.4, 6, 28], [-79.4, 43.6, 7, 26],
      // South America
      [-46.6, -23.5, 6, 46], [-43.2, -22.9, 5, 30], [-38.5, -12.9, 6, 22], [-34.9, -8.0, 5, 20],
      [-58.4, -34.6, 6, 32], [-70.6, -33.4, 5, 20], [-74.1, 4.7, 5, 18], [-77.0, -12.0, 4, 16],
      // Europe & Mediterranean (matches night Italy/Europe photo)
      [-0.1, 51.5, 7, 48], [2.3, 48.8, 8, 50], [8.7, 50.1, 9, 56], [12.5, 41.9, 7, 46],
      [14.2, 40.8, 5, 26], [9.2, 45.4, 6, 38], [-3.7, 40.4, 7, 34], [28.9, 41.0, 7, 38],
      [37.6, 55.7, 9, 38], [21.0, 52.2, 7, 30], [18.0, 59.3, 6, 20],
      // Nile, Middle East & Africa
      [31.2, 30.0, 4, 48], [32.6, 25.7, 3, 18], [46.7, 24.7, 6, 26], [55.3, 25.2, 4, 24],
      [3.4, 6.5, 5, 20], [28.0, -26.2, 5, 24], [18.4, -33.9, 3, 14],
      // India, East Asia & Oceania
      [72.8, 19.1, 7, 50], [77.2, 28.6, 9, 64], [88.3, 22.6, 6, 40], [80.2, 13.1, 6, 32],
      [116.4, 39.9, 9, 58], [121.5, 31.2, 8, 62], [113.3, 23.1, 7, 52], [127.0, 37.5, 5, 42],
      [139.7, 35.7, 5, 58], [135.5, 34.7, 4, 36], [100.5, 13.7, 6, 26], [106.8, -6.2, 5, 26],
      [151.2, -33.8, 4, 20], [144.9, -37.8, 4, 16],
    ];

    let seed = 8821;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    ctx.save();
    // Clip to landmasses so lights only glow on continents
    if (atlas?.landGeo) {
      ctx.beginPath();
      drawGeoRings(ctx, atlas.landGeo, texW, texH, false);
      ctx.clip();
    } else {
      ctx.beginPath();
      drawGeoRings(ctx, { type: 'MultiPolygon', coordinates: CONTINENTS_RAW.map((p) => [p]) }, texW, texH, false);
      ctx.clip();
    }

    for (const [lon, lat, spread, count] of hubs) {
      const cx = ((lon + 180) / 360) * texW;
      const cy = ((90 - lat) / 180) * texH;
      // Warm diffuse metro glow pool
      const haloR = spread * 3.8 * scale;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, haloR);
      g.addColorStop(0, 'rgba(255, 205, 118, 0.72)');
      g.addColorStop(0.45, 'rgba(255, 164, 62, 0.25)');
      g.addColorStop(1, 'rgba(255, 120, 20, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, haloR, 0, TAU);
      ctx.fill();

      // Fine sparkling city grid points
      for (let i = 0; i < count; i++) {
        const a = rand() * TAU;
        const r = Math.pow(rand(), 1.65) * spread * 3.4 * scale;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r * 0.85;
        const s = (0.7 + rand() * 1.4) * scale;
        ctx.fillStyle = rand() > 0.3 ? 'rgba(255, 224, 150, 0.92)' : 'rgba(255, 168, 72, 0.78)';
        ctx.fillRect(px, py, s, s);
      }
    }
    ctx.restore();
    return c;
  }

  function buildCrateredMoonTexture(texW = 512) {
    const texH = Math.round(texW * 0.5);
    const scale = texW / 512;
    const c = document.createElement('canvas');
    c.width = texW;
    c.height = texH;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#aeb3ba';
    ctx.fillRect(0, 0, texW, texH);

    let seed = 13379;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // Dark basalt maria basins matching attached Moon photos
    const maria = [
      [0.34, 0.34, 0.14], [0.54, 0.36, 0.11], [0.64, 0.44, 0.10],
      [0.44, 0.48, 0.09], [0.24, 0.46, 0.08], [0.76, 0.34, 0.08],
      [0.14, 0.38, 0.09], [0.68, 0.62, 0.07],
    ];
    for (const [mx, my, mr] of maria) {
      const gx = mx * texW;
      const gy = my * texH;
      const gr = mr * texW;
      const g = ctx.createRadialGradient(gx, gy, gr * 0.1, gx, gy, gr);
      g.addColorStop(0, 'rgba(66, 70, 76, 0.85)');
      g.addColorStop(0.65, 'rgba(84, 88, 94, 0.55)');
      g.addColorStop(1, 'rgba(130, 134, 140, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, TAU);
      ctx.fill();
    }

    // Subtle regolith grain variation
    for (let i = 0; i < 420; i++) {
      const x = rand() * texW;
      const y = rand() * texH;
      const r = (4 + rand() * 18) * scale;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(218, 222, 226, 0.12)' : 'rgba(68, 72, 78, 0.14)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }

    // Bright Tycho-like impact rays in southern highlands
    const tx = texW * 0.46;
    const ty = texH * 0.78;
    ctx.save();
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * TAU + (rand() - 0.5) * 0.2;
      const len = (45 + rand() * 95) * scale;
      const rg = ctx.createLinearGradient(tx, ty, tx + Math.cos(ang) * len, ty + Math.sin(ang) * len);
      rg.addColorStop(0, 'rgba(235, 238, 244, 0.45)');
      rg.addColorStop(1, 'rgba(235, 238, 244, 0)');
      ctx.strokeStyle = rg;
      ctx.lineWidth = (1.5 + rand() * 2.5) * scale;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx + Math.cos(ang) * len, ty + Math.sin(ang) * len);
      ctx.stroke();
    }
    ctx.restore();

    // Multi-scale crisp impact craters with rim highlights & inner shadow
    for (let i = 0; i < 180; i++) {
      const cx = rand() * texW;
      const cy = rand() * texH;
      const r = (1.5 + Math.pow(rand(), 2.8) * 18) * scale;
      ctx.fillStyle = 'rgba(54, 58, 64, 0.55)';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(228, 232, 238, 0.42)';
      ctx.lineWidth = Math.max(0.6, r * 0.16);
      ctx.beginPath();
      ctx.arc(cx - r * 0.08, cy - r * 0.08, r, 0, TAU);
      ctx.stroke();
    }

    return c;
  }

  function buildNebulaBackdropTexture(texW = 512) {
    const texH = Math.round(texW * 0.5);
    const c = document.createElement('canvas');
    c.width = texW;
    c.height = texH;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#02050b';
    ctx.fillRect(0, 0, texW, texH);

    // Subtle deep-space Milky Way & dusty nebula clouds (restrained astronomical contrast)
    const clouds = [
      [0.25, 0.38, 0.32, 'rgba(28, 62, 118, 0.22)'],
      [0.62, 0.54, 0.38, 'rgba(34, 56, 108, 0.20)'],
      [0.78, 0.30, 0.26, 'rgba(72, 48, 96, 0.12)'],
      [0.44, 0.44, 0.28, 'rgba(18, 72, 108, 0.15)'],
      [0.16, 0.65, 0.22, 'rgba(92, 66, 38, 0.07)'],
    ];
    for (const [cx, cy, rad, col] of clouds) {
      const gx = cx * texW;
      const gy = cy * texH;
      const gr = rad * texW;
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr);
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(2, 5, 11, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, TAU);
      ctx.fill();
    }
    return c;
  }

  function buildGoldFoilTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#e5a932';
    ctx.fillRect(0, 0, 128, 128);
    // Crinkled MLI thermal blanket diamond quilt folds
    for (let y = 0; y < 128; y += 8) {
      for (let x = 0; x < 128; x += 8) {
        const s = ((x * 13 + y * 31) % 19) / 19;
        ctx.fillStyle = s > 0.55 ? 'rgba(255, 224, 128, 0.55)' : (s < 0.25 ? 'rgba(128, 76, 12, 0.45)' : 'rgba(220, 152, 34, 0.3)');
        ctx.beginPath();
        ctx.moveTo(x + 4, y);
        ctx.lineTo(x + 8, y + 4);
        ctx.lineTo(x + 4, y + 8);
        ctx.lineTo(x, y + 4);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.strokeStyle = 'rgba(255, 240, 178, 0.35)';
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 128; i += 32) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 128); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(128, i); ctx.stroke();
    }
    return c;
  }

  function buildSolarPanelTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, 128, 128);
    bg.addColorStop(0, '#1e3a8a');
    bg.addColorStop(0.5, '#1d4ed8');
    bg.addColorStop(1, '#172554');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 128, 128);
    // Fine silicon wafer grid + silver busbars
    ctx.strokeStyle = 'rgba(191, 219, 254, 0.55)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= 128; x += 16) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 128); ctx.stroke();
    }
    for (let y = 0; y <= 128; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(128, y); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.25)';
    ctx.lineWidth = 0.6;
    for (let y = 8; y < 128; y += 16) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(128, y); ctx.stroke();
    }
    return c;
  }

  function buildOrbit02Satellite(THREE, isSoft = false) {
    const sat = new THREE.Group();

    const goldTex = new THREE.CanvasTexture(buildGoldFoilTexture());
    goldTex.colorSpace = THREE.SRGBColorSpace;
    const solarTex = new THREE.CanvasTexture(buildSolarPanelTexture());
    solarTex.colorSpace = THREE.SRGBColorSpace;

    const goldFoil = isSoft
      ? new THREE.MeshLambertMaterial({ color: '#ffffff', map: goldTex, emissive: '#6e490d', emissiveIntensity: 0.36 })
      : new THREE.MeshStandardMaterial({ color: '#ffffff', map: goldTex, emissive: '#593b0b', emissiveIntensity: 0.22, metalness: 0.8, roughness: 0.28 });
    const titaniumMat = isSoft
      ? new THREE.MeshLambertMaterial({ color: '#dbe4ef', emissive: '#475569', emissiveIntensity: 0.32 })
      : new THREE.MeshStandardMaterial({ color: '#dbe4ef', metalness: 0.78, roughness: 0.26 });
    const darkCarbon = isSoft
      ? new THREE.MeshLambertMaterial({ color: '#1e293b' })
      : new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.38, roughness: 0.68 });
    const solarPanelMat = isSoft
      ? new THREE.MeshLambertMaterial({ color: '#ffffff', map: solarTex, emissive: '#1d4ed8', emissiveIntensity: 0.52 })
      : new THREE.MeshStandardMaterial({
          color: '#ffffff',
          map: solarTex,
          emissive: '#1e40af',
          emissiveIntensity: 0.38,
          metalness: 0.65,
          roughness: 0.16,
        });
    const lensMat = isSoft
      ? new THREE.MeshLambertMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.78 })
      : new THREE.MeshStandardMaterial({
          color: '#7dd3fc',
          emissive: '#0284c7',
          emissiveIntensity: 0.65,
          metalness: 0.92,
          roughness: 0.08,
        });

    // 1. Octagonal MLI gold thermal-foil spacecraft bus + twin radiator side panels
    const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.098, 8), goldFoil);
    sat.add(bus);

    const radGeo = new THREE.BoxGeometry(0.006, 0.062, 0.044);
    const radF = new THREE.Mesh(radGeo, titaniumMat);
    radF.position.set(0, 0.002, 0.037);
    radF.rotation.y = Math.PI / 2;
    const radB = radF.clone();
    radB.position.set(0, 0.002, -0.037);
    sat.add(radF, radB);

    // 2. Chamfered structural collar rings & star-tracker optical hood
    const collarGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.012, 8);
    const collarTop = new THREE.Mesh(collarGeo, titaniumMat);
    collarTop.position.y = 0.048;
    const collarBot = collarTop.clone();
    collarBot.position.y = -0.048;
    const starTracker = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.022, 10), darkCarbon);
    starTracker.position.set(0.022, 0.032, 0.036);
    starTracker.rotation.x = 0.68;
    sat.add(collarTop, collarBot, starTracker);

    // 3. Tiered Earth-Observation Optical Telescope Baffle + Sapphire Lens + Subtle Nadir Scan Beam
    const baffleMain = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.044, 16), darkCarbon);
    baffleMain.position.set(0, -0.066, 0);
    const baffleRing = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.003, 6, 18), titaniumMat);
    baffleRing.position.set(0, -0.088, 0);
    baffleRing.rotation.x = Math.PI / 2;
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.02, 14, 12), lensMat);
    lens.scale.set(1, 0.35, 1);
    lens.position.set(0, -0.086, 0);
    const scanBeam = new THREE.Mesh(
      new THREE.ConeGeometry(0.068, 0.19, 18, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.11,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    scanBeam.position.set(0, -0.182, 0);
    sat.add(baffleMain, baffleRing, lens, scanBeam);

    // 4. Twin 3-Segment Articulated Folding Solar Panel Wings with Dual Truss Yokes
    const segLen = 0.044;
    const segGap = 0.004;
    const wingCellGeo = new THREE.BoxGeometry(segLen, 0.004, 0.066);
    const wingFrameGeo = new THREE.BoxGeometry(segLen + 0.003, 0.003, 0.072);
    const yokeBarGeo = new THREE.CylinderGeometry(0.003, 0.003, 0.048, 6);
    yokeBarGeo.rotateZ(Math.PI / 2);

    const addSegmentedWing = (dir) => {
      const wingGroup = new THREE.Group();
      wingGroup.rotation.x = 0.38;
      // Dual yoke boom bars
      const yokeA = new THREE.Mesh(yokeBarGeo, titaniumMat);
      yokeA.position.set(dir * 0.048, 0, 0.018);
      const yokeB = yokeA.clone();
      yokeB.position.set(dir * 0.048, 0, -0.018);
      wingGroup.add(yokeA, yokeB);

      // 3 hinged solar wafer panels per wing
      for (let p = 0; p < 3; p++) {
        const px = dir * (0.066 + p * (segLen + segGap));
        const frame = new THREE.Mesh(wingFrameGeo, titaniumMat);
        frame.position.set(px, 0, 0);
        const cells = new THREE.Mesh(wingCellGeo, solarPanelMat);
        cells.position.set(px, 0.001, 0);
        wingGroup.add(frame, cells);
      }
      return wingGroup;
    };
    sat.add(addSegmentedWing(1), addSegmentedWing(-1));

    // 5. Sculpted LatheGeometry Parabolic High-Gain S-Band Dish + Tripod Feed Horn + Cyan Beacon
    const dishPts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.012, 0.003),
      new THREE.Vector2(0.022, 0.008),
      new THREE.Vector2(0.03, 0.015),
    ];
    const dishMast = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.005, 0.034, 8), titaniumMat);
    dishMast.position.set(0, 0.064, 0);
    const dish = new THREE.Mesh(
      new THREE.LatheGeometry(dishPts, 18),
      new THREE.MeshLambertMaterial({ color: '#e2e8f0', side: THREE.DoubleSide })
    );
    dish.position.set(0, 0.076, 0);
    const feedHorn = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.004, 0.022, 8), darkCarbon);
    feedHorn.position.set(0, 0.09, 0);
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(0.007, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#38bdf8' })
    );
    beacon.position.set(0, 0.106, 0);
    sat.add(dishMast, dish, feedHorn, beacon);
    sat.scale.setScalar(2.85);

    return sat;
  }

  async function buildEarthTexturePackAsync(atlas, texW = 4096, isCancelled = () => false) {
    const cacheMod = typeof window !== 'undefined' ? window.NexusHdGraphicsCache : null;
    if (!cacheMod?.runIdleSlices || texW <= 2048) {
      return buildEarthTexturePack(atlas, texW);
    }
    const texH = Math.round(texW * 0.5);
    const scale = texW / 2048;

    const albedo = document.createElement('canvas');
    albedo.width = texW;
    albedo.height = texH;
    const aCtx = albedo.getContext('2d');

    const emissive = document.createElement('canvas');
    emissive.width = texW;
    emissive.height = texH;
    const eCtx = emissive.getContext('2d');

    const bump = document.createElement('canvas');
    bump.width = texW;
    bump.height = texH;
    const bCtx = bump.getContext('2d');

    const landGeom = atlas?.landGeo || {
      type: 'MultiPolygon',
      coordinates: CONTINENTS_RAW.map((poly) => [poly]),
    };

    const tasks = [
      () => {
        const oceanGrad = aCtx.createLinearGradient(0, 0, 0, texH);
        oceanGrad.addColorStop(0, '#01050d');
        oceanGrad.addColorStop(0.5, '#020712');
        oceanGrad.addColorStop(1, '#01040b');
        aCtx.fillStyle = oceanGrad;
        aCtx.fillRect(0, 0, texW, texH);
        eCtx.fillStyle = '#000000';
        eCtx.fillRect(0, 0, texW, texH);
        bCtx.fillStyle = '#202020';
        bCtx.fillRect(0, 0, texW, texH);
      },
      () => {
        aCtx.strokeStyle = 'rgba(42, 185, 245, 0.045)';
        aCtx.lineWidth = Math.max(0.7, 0.85 * scale);
        aCtx.beginPath();
        for (let lon = -180; lon <= 180; lon += 15) {
          const x = ((lon + 180) / 360) * texW;
          aCtx.moveTo(x, 0);
          aCtx.lineTo(x, texH);
        }
        for (let lat = -75; lat <= 75; lat += 15) {
          const y = ((90 - lat) / 180) * texH;
          aCtx.moveTo(0, y);
          aCtx.lineTo(texW, y);
        }
        aCtx.stroke();
      },
      () => {
        aCtx.save();
        aCtx.beginPath();
        drawGeoRings(aCtx, landGeom, texW, texH, true);
        aCtx.strokeStyle = 'rgba(24, 148, 232, 0.24)';
        aCtx.lineWidth = 7 * scale;
        aCtx.stroke();
        aCtx.restore();
      },
      () => {
        aCtx.save();
        aCtx.beginPath();
        drawGeoRings(aCtx, landGeom, texW, texH, false);
        const landGrad = aCtx.createLinearGradient(0, 0, texW * 0.3, texH);
        landGrad.addColorStop(0, '#0b1e39');
        landGrad.addColorStop(0.5, '#071427');
        landGrad.addColorStop(1, '#091b34');
        aCtx.fillStyle = landGrad;
        aCtx.fill();
        aCtx.clip();

        let seed = 9187;
        const rand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };
        for (let i = 0; i < 240; i++) {
          const rx = rand() * texW;
          const ry = rand() * texH;
          const rad = (16 + rand() * 44) * scale;
          const g = aCtx.createRadialGradient(rx, ry, 0, rx, ry, rad);
          g.addColorStop(0, rand() > 0.5 ? 'rgba(26, 72, 124, 0.24)' : 'rgba(4, 10, 22, 0.28)');
          g.addColorStop(1, 'rgba(0, 0, 0, 0)');
          aCtx.fillStyle = g;
          aCtx.beginPath();
          aCtx.arc(rx, ry, rad, 0, TAU);
          aCtx.fill();
        }
        aCtx.restore();
      },
      () => {
        bCtx.save();
        bCtx.beginPath();
        drawGeoRings(bCtx, landGeom, texW, texH, false);
        bCtx.fillStyle = '#a8a8a8';
        bCtx.fill();
        bCtx.strokeStyle = '#e5e5e5';
        bCtx.lineWidth = 2.0 * scale;
        bCtx.stroke();
        bCtx.restore();
      },
      () => {
        if (atlas?.countriesGeo) {
          aCtx.save();
          aCtx.beginPath();
          drawGeoRings(aCtx, atlas.countriesGeo, texW, texH, true);
          aCtx.strokeStyle = 'rgba(72, 186, 240, 0.17)';
          aCtx.lineWidth = Math.max(0.6, 0.75 * scale);
          aCtx.stroke();
          aCtx.restore();
        }
      },
      () => {
        const drawShore = (targetCtx, haloColor, coreColor, lw) => {
          targetCtx.save();
          targetCtx.beginPath();
          drawGeoRings(targetCtx, landGeom, texW, texH, true);
          targetCtx.strokeStyle = haloColor;
          targetCtx.lineWidth = lw * 3.0 * scale;
          targetCtx.stroke();
          targetCtx.strokeStyle = coreColor;
          targetCtx.lineWidth = lw * scale;
          targetCtx.stroke();
          targetCtx.restore();
        };
        drawShore(aCtx, 'rgba(48, 206, 255, 0.24)', 'rgba(104, 228, 255, 0.88)', 1.15);
        drawShore(eCtx, 'rgba(42, 192, 255, 0.22)', 'rgba(64, 208, 255, 0.68)', 1.0);
      },
      () => {
        const drawTerrestrialMesh = (targetCtx, strokeStyle, lw) => {
          targetCtx.save();
          targetCtx.strokeStyle = strokeStyle;
          targetCtx.lineWidth = lw * scale;
          for (const seg of TERRESTRIAL_MESH) {
            const x1 = ((seg[0][0] + 180) / 360) * texW;
            const y1 = ((90 - seg[0][1]) / 180) * texH;
            const x2 = ((seg[1][0] + 180) / 360) * texW;
            const y2 = ((90 - seg[1][1]) / 180) * texH;
            if (Math.abs(seg[0][0] - seg[1][0]) > 180) continue;
            targetCtx.beginPath();
            targetCtx.moveTo(x1, y1);
            targetCtx.quadraticCurveTo((x1 + x2) * 0.5, (y1 + y2) * 0.5 - 4 * scale, x2, y2);
            targetCtx.stroke();
          }
          targetCtx.restore();
        };
        drawTerrestrialMesh(aCtx, 'rgba(96, 224, 255, 0.36)', 0.9);
        drawTerrestrialMesh(eCtx, 'rgba(72, 208, 255, 0.4)', 0.95);
      },
      () => {
        const drawLights = (targetCtx, isEmissive) => {
          let lSeed = 4099;
          const lRand = () => {
            lSeed = (lSeed * 1664525 + 1013904223) >>> 0;
            return lSeed / 4294967296;
          };
          for (const [lon, lat, weight] of METRO_CLUSTERS) {
            const cx = ((lon + 180) / 360) * texW;
            const cy = ((90 - lat) / 180) * texH;
            const haloR = (11 + weight * 11) * scale;
            const grad = targetCtx.createRadialGradient(cx, cy, 0, cx, cy, haloR);
            grad.addColorStop(0, `rgba(255, 230, 178, ${0.78 * weight})`);
            grad.addColorStop(0.32, `rgba(128, 218, 255, ${0.26 * weight})`);
            grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
            targetCtx.fillStyle = grad;
            targetCtx.beginPath();
            targetCtx.arc(cx, cy, haloR, 0, TAU);
            targetCtx.fill();

            const dotCount = Math.round(32 * weight + 12);
            for (let k = 0; k < dotCount; k++) {
              const ang = lRand() * TAU;
              const dist = Math.pow(lRand(), 0.72) * (18 + weight * 14) * scale;
              const dx = cx + Math.cos(ang) * dist;
              const dy = cy + Math.sin(ang) * dist * 0.68;
              const isWarm = lRand() > 0.28;
              const sz = (0.75 + lRand() * 1.15) * scale;
              targetCtx.fillStyle = isWarm
                ? (isEmissive ? 'rgba(255, 224, 162, 0.88)' : 'rgba(255, 238, 198, 0.9)')
                : (isEmissive ? 'rgba(116, 228, 255, 0.72)' : 'rgba(148, 234, 255, 0.8)');
              targetCtx.fillRect(dx, dy, sz, sz);
            }
          }
        };
        drawLights(aCtx, false);
        drawLights(eCtx, true);
      },
    ];

    const completed = await cacheMod.runIdleSlices(tasks, {
      frameBudgetMs: 5,
      cancelled: isCancelled,
      onProgress: (p) => {
        cacheMod.notifyWarm?.({ active: p < 1, progress: p, label: `Texturas Terra ${texW}px` });
      },
    });
    if (!completed || isCancelled()) return null;
    return { albedo, emissive, bump };
  }

  function buildSoftGlowSprite() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255, 255, 255, 1)');
    g.addColorStop(0.28, 'rgba(200, 244, 255, 0.9)');
    g.addColorStop(0.6, 'rgba(72, 208, 255, 0.35)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return c;
  }

  function detectSoftwareWebGL(renderer) {
    try {
      const gl = renderer?.getContext?.();
      if (!gl) return false;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const rendererStr = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
    } catch {
      return false;
    }
  }

  // Fallback precomputed polygons for non-WebGL Canvas2D backup
  const PRECOMPUTED_CONTINENTS = CONTINENTS_RAW.map((poly) => ({
    lonRads: poly.map((p) => p[0] * DEG2RAD),
    cosLats: poly.map((p) => Math.cos(p[1] * DEG2RAD)),
    sinLats: poly.map((p) => Math.sin(p[1] * DEG2RAD)),
  }));

  class NexusEarthGlobe {
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.options = options;
      this.mode = 'idle';
      this.energy = 0;
      this.targetEnergy = 0;
      this.quality = 'AUTO';
      this.visualMode = 'cyberpunk';
      this.orbitAngle = 0.62;
      this.moonOrbitAngle = 2.08;
      this.realSatellites = [];
      this.selectedNoradId = 25544;
      this.satelliteFilter = 'all';
      this._lastSatPropAt = 0;
      this._nasaTexturesLoaded = false;
      this._nasaDayLoaded = false;
      this._nasaNightLoaded = false;
      this._nasaCloudLoaded = false;
      this._nasaMoonLoaded = false;
      this.activeOutageId = 'normal';
      this.selectedHubId = 'tokyo';
      this.inspectorDismissed = false;
      this.hubListener = typeof options.onHubChange === 'function' ? options.onHubChange : null;
      this.outageListener = typeof options.onOutageChange === 'function' ? options.onOutageChange : null;
      this.inspectorListener = typeof options.onInspectorChange === 'function' ? options.onInspectorChange : null;
      this.orbitSatListener = typeof options.onOrbitSatPos === 'function' ? options.onOrbitSatPos : null;
      this.lastOrbitSatScreen = { sx: 0.65, sy: 0.34, visible: true };
      this.telemetry = {
        aiConfigured: false,
        online: false,
        latencyMs: 0,
        lastLatencyMs: 0,
        processing: false,
        pulseActive: false,
        status: 'idle',
        errorCount: 0,
      };

      // Initial framing: Atlantic / Europe / Africa / Americas facing camera cleanly like Video 1
      this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches || false;
      this.rotation = this.reducedMotion ? -1.72 : -2.42;
      this.tilt = 0.28;
      this.velRot = this.reducedMotion ? 0 : 0.42;
      this.velTilt = 0;
      this.targetRotation = null;
      this.targetTilt = null;
      this.camDist = this.reducedMotion ? 3.22 : 5.35;
      this.targetCamDist = 3.22;
      this.camY = this.reducedMotion ? 0.14 : -0.78;
      this.globeScale = this.reducedMotion ? 1 : 0.72;
      this.revealProgress = this.reducedMotion ? 1 : 0;
      this.entranceProgress = this.reducedMotion ? 1 : 0;

      this.activePointers = new Map();
      this.isDragging = false;
      this.dragMoved = false;
      this.lastPinchDist = null;
      this.lastPointer = { x: 0, y: 0 };

      this.rafId = null;
      this.lastTime = 0;
      this.lastRenderTime = 0;
      this.fps = 60;
      this.maxFps = 120;
      this.graphicsConfig = null;
      this.lastTexSize = 0;
      this.fpsSamples = new Float32Array(20);
      this.fpsPtr = 0;
      this.fpsCount = 0;
      this.isVisible = true;
      this.isWebDriver = Boolean(navigator.webdriver);
      this.isSoftwareGl = false;
      this.slowFrameCount = 0;
      this.useSoftwarePacing = this.isWebDriver;

      this.three = null;
      this.threeState = null;
      this.ctx2d = null;
      this.projectedHubs = [];
      this.atlasData = null;

      // Pre-allocated scratch helpers (zero per-frame allocations)
      this._projVec = null;
      this._worldPos = null;
      this._normVec = null;
      this._camDir = null;
      this._tmpPacketVec = null;

      this.onResize = this.resize.bind(this);
      this.onVisibility = () => {
        if (document.hidden) this.pauseLoop();
        else this.resumeLoop();
      };

      window.addEventListener('resize', this.onResize, { passive: true });
      document.addEventListener('visibilitychange', this.onVisibility);

      this.bindPointer();

      if (typeof IntersectionObserver !== 'undefined') {
        this.observer = new IntersectionObserver((entries) => {
          const entry = entries[0];
          this.isVisible = Boolean(entry && entry.isIntersecting);
          if (!this.isVisible || this.isEffectivelyHidden()) this.pauseLoop();
          else this.resumeLoop();
        }, { threshold: 0.05 });
        this.observer.observe(this.canvas);
      }

      if (typeof MutationObserver !== 'undefined' && document.body) {
        this.bodyClassObserver = new MutationObserver(() => {
          if (this.isEffectivelyHidden()) this.pauseLoop();
          else if (this.isVisible) this.resumeLoop();
        });
        this.bodyClassObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
      }

      this.initRenderer();
    }

    isEffectivelyHidden() {
      if (document.hidden) return true;
      if (!this.canvas || !this.canvas.isConnected) return true;
      if (this.canvas.offsetParent === null || Boolean(this.canvas.closest('[hidden]'))) return true;
      if (document.body && (document.body.classList.contains('nerviy-focus-active') || document.body.classList.contains('is-spacecraft-mode'))) return true;
      if (document.getElementById('lunarSasukeRoot') || document.getElementById('gokuSurfaceRoot')) return true;
      return false;
    }

    static getOutageScenarios() {
      return OUTAGE_SCENARIOS;
    }

    static getHubs() {
      return GLOBAL_HUBS;
    }

    getOutageScenario() {
      return OUTAGE_SCENARIOS.find((s) => s.id === this.activeOutageId) || OUTAGE_SCENARIOS[0];
    }

    getActiveInspector() {
      const sc = this.getOutageScenario();
      if (!sc || !sc.fault || this.inspectorDismissed) return null;
      return { scenarioId: sc.id, ...sc.fault };
    }

    setOutageScenario(scenarioId) {
      const next = OUTAGE_SCENARIOS.find((s) => s.id === scenarioId) || OUTAGE_SCENARIOS[0];
      this.activeOutageId = next.id;
      this.inspectorDismissed = false;
      if (next.focus) {
        const { rotY, tiltX } = rotationForLonLat(next.focus.lon, next.focus.lat);
        this.targetRotation = this.rotation + shortestAngleDelta(this.rotation, rotY);
        this.targetTilt = tiltX;
        this.velRot = 0;
        this.velTilt = 0;
      }
      this.refreshThreeRouteColors();
      this.updateFaultBeaconTransform();
      if (this.outageListener) this.outageListener(next);
      if (this.inspectorListener) this.inspectorListener(this.getActiveInspector());
      if (this.reducedMotion) this.renderFrame(performance.now());
      return next;
    }

    setAutoRepair7ms(enabled, listener) {
      this.autoRepair7ms = Boolean(enabled);
      if (listener) this.autoRepairListener = listener;
      if (this.autoRepairTimer) {
        clearInterval(this.autoRepairTimer);
        this.autoRepairTimer = null;
      }
      if (this.autoRepair7ms) {
        this.autoRepairTimer = setInterval(() => {
          if (this.activeOutageId && this.activeOutageId !== 'normal') {
            const healed = this.repairCable();
            if (this.autoRepairListener) {
              this.autoRepairListener({
                success: true,
                scenario: healed,
                resolvedInMs: 7,
                timestamp: Date.now(),
              });
            }
          }
        }, 180);
      }
      return this.autoRepair7ms;
    }

    isAutoRepair7msEnabled() {
      return Boolean(this.autoRepair7ms);
    }

    repairCable() {
      this.repairAnimUntil = performance.now() + 1800;
      const res = this.setOutageScenario('normal');
      this.refreshThreeRouteColors();
      if (this.inspectorListener) {
        this.inspectorListener({
          scenarioId: 'normal',
          repaired: true,
          cableName: 'Malha Óptica Submarina DWDM',
          statusLabel: 'OPERACIONAL · NOMINAL (REPARADO)',
          impactMs: '0 ms',
          capTbps: '142.0 Tbps',
          lengthKm: 'Totalidade da Malha Global',
          endpoints: 'TODOS OS CORREDORES RESTAURADOS',
        });
      }
      return res;
    }

    repairCableWithAI() {
      const sc = this.repairCable();
      return {
        success: true,
        message: 'IA NEXUS: Roteamento inteligente neural ativado. Cabo submarino reparado automaticamente via pulso DWDM.',
        scenario: sc,
      };
    }

    dismissInspector() {
      this.inspectorDismissed = true;
      if (this.inspectorListener) this.inspectorListener(null);
    }

    focusHub(hubId) {
      const hub = GLOBAL_HUBS.find((h) => h.id === hubId) || GLOBAL_HUBS[0];
      this.selectedHubId = hub.id;
      const { rotY, tiltX } = rotationForLonLat(hub.lon, hub.lat);
      this.targetRotation = this.rotation + shortestAngleDelta(this.rotation, rotY);
      this.targetTilt = tiltX;
      this.velRot = 0;
      this.velTilt = 0;
      if (this.hubListener) this.hubListener(hub, this.getHubScreenPos(hub));
      if (this.reducedMotion) this.renderFrame(performance.now());
      return hub;
    }

    zoomIn() {
      this.targetCamDist = Math.max(1.50, this.targetCamDist - 0.34);
    }

    zoomOut() {
      this.targetCamDist = Math.min(10.5, this.targetCamDist + 0.44);
    }

    playEntranceAnimation({ immersive = false, fromDist = 5.65 } = {}) {
      this.isImmersive = Boolean(immersive);
      const isSoft = this.isSoftwareGl || this.useSoftwarePacing;
      const targetEndDist = this.isImmersive ? 7.45 : this.getDefaultCamDist();
      const targetCamY = this.isImmersive ? 0.0 : 0.14;
      if (this.reducedMotion || (this.isImmersive && isSoft)) {
        this.entranceProgress = 1;
        this.revealProgress = 1;
        this.camY = targetCamY;
        this.globeScale = 1;
        this.targetCamDist = targetEndDist;
        this.camDist = targetEndDist;
        this.rotation = this.isImmersive ? -1.14 : this.rotation;
        this.tilt = this.isImmersive ? 0.16 : this.tilt;
        this.velRot = this.isImmersive ? 0.04 : 0;
        this.velTilt = 0;
        this.syncCenterStageCameraOffset();
        this.renderFrame(performance.now(), 0.016);
        return;
      }
      this.entranceProgress = this.isImmersive ? 0.72 : 0;
      this.revealProgress = this.isImmersive ? 1 : 0;
      this.camDist = this.isImmersive ? targetEndDist + 1.2 : fromDist;
      this.targetCamDist = targetEndDist;
      this.camY = this.isImmersive ? 0.0 : -0.82;
      this.globeScale = this.isImmersive ? 0.92 : 0.72;
      this.rotation = this.isImmersive ? -1.14 : ((this.rotation || -1.72) - 0.75);
      this.targetRotation = null;
      this.targetTilt = null;
      this.tilt = this.isImmersive ? 0.16 : 0.18;
      this.velRot = this.isImmersive ? 0.04 : 0.62;
      this.velTilt = this.isImmersive ? 0.0 : 0.09;
      this.energy = this.isImmersive ? 0.2 : 0.95;
      this.targetEnergy = this.isImmersive ? 0.1 : 0.35;
      this.syncCenterStageCameraOffset();
      this.renderFrame(performance.now(), 0.016);
      this.resumeLoop();
    }

    resetView() {
      if (!document.body.classList.contains('is-globe-immersive')) {
        this.isImmersive = false;
      }
      this.targetCamDist = this.isImmersive ? 7.45 : this.getDefaultCamDist();
      this.targetRotation = null;
      this.targetTilt = this.isImmersive ? 0.16 : 0.28;
      this.velRot = 0.05;
      this.velTilt = 0;
      this.setOutageScenario('normal');
    }

    getDefaultCamDist() {
      const rect = this.canvas?.getBoundingClientRect?.();
      const aspect = rect && rect.height > 0 ? rect.width / rect.height : 1.4;
      // Scale distance smoothly so globe fills portrait mobile AND widescreen desktop cleanly
      if (aspect < 0.9) return 3.38;
      if (aspect < 1.25) return 3.16;
      return 2.98;
    }

    getHubScreenPos(hub) {
      const match = this.projectedHubs.find((p) => p.id === hub.id);
      if (match) return { x: match.sx, y: match.sy, visible: match.visible };
      return { x: 0.5, y: 0.45, visible: true };
    }

    bindPointer() {
      if (!this.canvas) return;
      this.canvas.style.cursor = 'grab';
      this.canvas.style.touchAction = 'none';

      this._onPointerDown = (e) => {
        if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
        this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        try {
          this.canvas.setPointerCapture(e.pointerId);
        } catch {
          // Safe fallback on synthetic PointerEvent in headless tests
        }
        // Cancel focus autopilot immediately when user grabs globe
        this.targetRotation = null;
        this.targetTilt = null;

        if (this.activePointers.size === 1) {
          this.isDragging = true;
          this.dragMoved = false;
          this.velRot = 0;
          this.velTilt = 0;
          this.lastPointer = { x: e.clientX, y: e.clientY };
          this.canvas.style.cursor = 'grabbing';
        } else if (this.activePointers.size === 2) {
          const pts = [...this.activePointers.values()];
          this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        }
      };

      this._onPointerMove = (e) => {
        if (this.activePointers.has(e.pointerId)) {
          this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }

        if (this.activePointers.size >= 2) {
          const pts = [...this.activePointers.values()];
          const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          if (this.lastPinchDist && dist > 10) {
            const scaleDelta = (this.lastPinchDist - dist) * 0.008;
            this.targetCamDist = Math.max(1.50, Math.min(6.50, this.targetCamDist + scaleDelta));
            this.dragMoved = true;
          }
          this.lastPinchDist = dist;
          return;
        }

        if (!this.isDragging) return;
        const dx = e.clientX - this.lastPointer.x;
        const dy = e.clientY - this.lastPointer.y;
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) this.dragMoved = true;

        const dRot = dx * 0.0068;
        const dTilt = dy * 0.0054;
        this.rotation += dRot;
        this.tilt = Math.max(-1.12, Math.min(1.12, this.tilt + dTilt));

        // Capture angular velocity for silky inertia release
        this.velRot = dRot * 28;
        this.velTilt = dTilt * 22;
        this.lastPointer = { x: e.clientX, y: e.clientY };
      };

      this._onPointerUp = (e) => {
        this.activePointers.delete(e.pointerId);
        try {
          if (this.canvas.hasPointerCapture?.(e.pointerId)) {
            this.canvas.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore
        }
        if (this.activePointers.size < 2) {
          this.lastPinchDist = null;
        }
        if (this.activePointers.size === 0 && this.isDragging) {
          this.isDragging = false;
          this.canvas.style.cursor = 'grab';
          if (!this.dragMoved && (e.target === this.canvas || !e.target)) {
            this.handleCanvasTap(e);
          }
        }
      };

      this._onWheel = (e) => {
        if (!e.ctrlKey && !e.shiftKey) return;
        e.preventDefault();
        this.targetCamDist = Math.max(1.50, Math.min(6.50, this.targetCamDist + e.deltaY * 0.0028));
      };

      this.canvas.addEventListener('pointerdown', this._onPointerDown);
      window.addEventListener('pointermove', this._onPointerMove, { passive: true });
      window.addEventListener('pointerup', this._onPointerUp);
      window.addEventListener('pointercancel', this._onPointerUp);
      this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
    }

    handleCanvasTap(e) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = (e.clientX - rect.left) / rect.width;
      const ny = (e.clientY - rect.top) / rect.height;
      let best = null;
      let bestDist = 0.095;
      for (const h of this.projectedHubs) {
        if (!h.visible) continue;
        const d = Math.hypot(h.sx - nx, h.sy - ny);
        if (d < bestDist) {
          bestDist = d;
          best = h.hub;
        }
      }
      if (best) {
        this.focusHub(best.id);
      }
    }

    async initRenderer() {
      this.camDist = this.getDefaultCamDist();
      this.targetCamDist = this.camDist;

      try {
        const THREE = await import('/vendor/three/three.module.js');
        if (!this.canvas) return;
        this.three = THREE;
        this._projVec = new THREE.Vector3();
        this._worldPos = new THREE.Vector3();
        this._normVec = new THREE.Vector3();
        this._camDir = new THREE.Vector3();
        this._tmpPacketVec = new THREE.Vector3();

        // Bind context loss protection before/after renderer setup
        this._onContextLost = (ev) => {
          ev.preventDefault();
          this.pauseLoop();
        };
        this._onContextRestored = () => {
          this.resize();
          this.resumeLoop();
        };
        this.canvas.addEventListener('webglcontextlost', this._onContextLost);
        this.canvas.addEventListener('webglcontextrestored', this._onContextRestored);

        let isSoftHint = Boolean(this.isWebDriver);
        if (this.isWebDriver) {
          throw new Error('Use 2D Canvas globe in headless WebDriver');
        }
        try {
          const probe = document.createElement('canvas');
          const pgl = probe.getContext('webgl2') || probe.getContext('webgl');
          const ext = pgl?.getExtension?.('WEBGL_debug_renderer_info');
          const gpuStr = ext ? String(pgl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
          if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuStr)) {
            isSoftHint = true;
          }
          pgl?.getExtension?.('WEBGL_lose_context')?.loseContext();
        } catch {}

        if (isSoftHint) {
          throw new Error('Use 2D Canvas globe when running on software WebGL');
        }

        const renderer = new THREE.WebGLRenderer({
          canvas: this.canvas,
          antialias: !isSoftHint,
          alpha: true,
          preserveDrawingBuffer: isSoftHint,
          powerPreference: 'high-performance',
        });

        this.isSoftwareGl = isSoftHint || detectSoftwareWebGL(renderer);
        if (this.isSoftwareGl) {
          this.useSoftwarePacing = true;
        }

        this.setupThreeScene(THREE, renderer);
        this.resize();
        const isGated = Boolean(document.querySelector('#authGate:not([hidden]), #onboardingGate:not([hidden])'));
        if (!isGated) {
          this.resumeLoop();
        }

        // Stream in 50m world-atlas geometry after initial paint; defer canvas/GPU upload while auth gate covers screen
        setTimeout(() => {
          loadWorldAtlas().then((atlas) => {
            if (atlas && this.threeState) {
              this.atlasData = atlas;
              const gatedNow = Boolean(document.querySelector('#authGate:not([hidden]), #onboardingGate:not([hidden]), #betaAdminModal:not([hidden])'));
              if (!gatedNow) {
                this.threeState._atlasUpgraded = true;
                this.upgradeGlobeTextures(atlas);
              }
            }
          });
        }, 350);
        return;
      } catch {
        this.three = null;
        this.threeState = null;
        this.ctx2d = this.canvas.getContext('2d', { alpha: true });
        this.resize();
        this.resumeLoop();
      }
    }

    getResolvedGraphics() {
      const core = typeof window !== 'undefined' ? window.NexusGraphicsCore : null;
      const maxTextureSize = this.threeState?.renderer?.capabilities?.maxTextureSize || 0;
      if (core) {
        return core.resolveEffectiveGraphics(this.graphicsConfig || {}, {
          viewportWidth: typeof window !== 'undefined' ? window.innerWidth : 1280,
          devicePixelRatio: typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1,
          isSoftwareGl: this.isSoftwareGl || this.isWebDriver,
          maxTextureSize,
        });
      }
      return {
        effectiveDpr: (this.quality === 'LOW' || this.isSoftwareGl) ? 1 : Math.min(window.devicePixelRatio || 1, 2.5),
        effectiveTexture: (this.quality === 'LOW' || this.isSoftwareGl) ? 1024 : 4096,
        maxFps: this.maxFps || 165,
        atmosphere: true,
        shadowsGlow: 'ultra',
        effectiveParticleScale: 1.25,
      };
    }

    getPreferredTexSize() {
      const resolved = this.getResolvedGraphics();
      return resolved.effectiveTexture || 4096;
    }

    applyTexturePack(pack) {
      const st = this.threeState;
      const THREE = this.three;
      if (!st || !THREE || !pack) return;

      const maxAniso = Math.min(16, st.renderer.capabilities.getMaxAnisotropy?.() || 8);

      const albedoTex = new THREE.CanvasTexture(pack.albedo);
      albedoTex.colorSpace = THREE.SRGBColorSpace;
      albedoTex.anisotropy = maxAniso;

      const emissiveTex = new THREE.CanvasTexture(pack.emissive);
      emissiveTex.colorSpace = THREE.SRGBColorSpace;
      emissiveTex.anisotropy = maxAniso;

      const bumpTex = new THREE.CanvasTexture(pack.bump);
      bumpTex.colorSpace = THREE.NoColorSpace;
      bumpTex.anisotropy = maxAniso;

      const oldMaps = st.ownedTextures || [];
      if (!this._nasaDayLoaded || this.visualMode !== 'orbittrack') {
        st.sphereMat.map = albedoTex;
        st.sphereMat.emissiveMap = emissiveTex;
        if (!this.isSoftwareGl && !this.isWebDriver) {
          st.sphereMat.bumpMap = bumpTex;
          st.sphereMat.roughnessMap = bumpTex;
        }
        st.sphereMat.needsUpdate = true;
      }

      if (st.dayNightMat?.uniforms?.uDayMap && !this._nasaDayLoaded) {
        st.dayNightMat.uniforms.uDayMap.value = albedoTex;
      }
      if (this.atlasData && st.dayNightMat?.uniforms?.uNightMap && !st._nightAtlasBuilt && !this._nasaNightLoaded) {
        const prevNight = st.nightCitiesTex;
        const nightTex = new THREE.CanvasTexture(buildNightCityLightsTexture(this.atlasData, (this.isSoftwareGl || this.isWebDriver) ? 512 : 1024));
        nightTex.colorSpace = THREE.SRGBColorSpace;
        st.nightCitiesTex = nightTex;
        st.dayNightMat.uniforms.uNightMap.value = nightTex;
        st._nightAtlasBuilt = true;
        try { prevNight?.dispose(); } catch {}
      }

      st.ownedTextures = [albedoTex, emissiveTex, bumpTex];
      oldMaps.forEach((t) => {
        try { t.dispose(); } catch {}
      });
    }

    ensureNasaTexturesLoaded() {
      const st = this.threeState;
      const THREE = this.three;
      if (!st || !THREE || this._nasaTexturesStarted) return;
      this._nasaTexturesStarted = true;
      const loader = new THREE.TextureLoader();
      const maxAniso = Math.min(16, st.renderer.capabilities.getMaxAnisotropy?.() || 8);
      st.nasaTextures = st.nasaTextures || [];
      const prep = (tex, isColor = true) => {
        tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.anisotropy = maxAniso;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.needsUpdate = true;
        st.nasaTextures.push(tex);
        return tex;
      };
      const triggerRender = () => {
        if (this.threeState && (this.reducedMotion || this.visualMode === 'orbittrack')) {
          this.renderFrame(performance.now(), 0.016);
        }
      };

      loader.load('/assets/space/earth-day.jpg', (tex) => {
        if (!this.threeState) { tex.dispose(); return; }
        prep(tex, true);
        this._nasaDayLoaded = true;
        if (st.dayNightMat?.uniforms?.uDayMap) st.dayNightMat.uniforms.uDayMap.value = tex;
        triggerRender();
      }, undefined, () => {});

      loader.load('/assets/space/earth-night.jpg', (tex) => {
        if (!this.threeState) { tex.dispose(); return; }
        prep(tex, true);
        this._nasaNightLoaded = true;
        if (st.dayNightMat?.uniforms?.uNightMap) st.dayNightMat.uniforms.uNightMap.value = tex;
        triggerRender();
      }, undefined, () => {});

      loader.load('/assets/space/earth-water.png', (tex) => {
        if (!this.threeState) { tex.dispose(); return; }
        prep(tex, false);
        if (st.dayNightMat?.uniforms?.uWaterMap) st.dayNightMat.uniforms.uWaterMap.value = tex;
        if (st.dayNightMat?.uniforms?.uHasWaterMap) st.dayNightMat.uniforms.uHasWaterMap.value = 1.0;
        triggerRender();
      }, undefined, () => {});

      loader.load('/assets/space/earth-bump.png', (tex) => {
        if (!this.threeState) { tex.dispose(); return; }
        prep(tex, false);
        if (st.dayNightMat?.uniforms?.uBumpMap) st.dayNightMat.uniforms.uBumpMap.value = tex;
        if (st.dayNightMat?.uniforms?.uHasBumpMap) st.dayNightMat.uniforms.uHasBumpMap.value = 1.0;
        triggerRender();
      }, undefined, () => {});

      loader.load('/assets/space/earth-clouds.png', (tex) => {
        if (!this.threeState) { tex.dispose(); return; }
        prep(tex, true);
        this._nasaCloudLoaded = true;
        if (st.cloudMesh?.material) {
          st.cloudMesh.material.map = tex;
          st.cloudMesh.material.alphaMap = null;
          st.cloudMesh.material.blending = THREE.NormalBlending;
          st.cloudMesh.material.opacity = this.visualMode === 'orbittrack' ? 0.68 : 0.28;
          st.cloudMesh.material.transparent = true;
          st.cloudMesh.material.needsUpdate = true;
        }
        if (st.dayNightMat?.uniforms?.uCloudMap) st.dayNightMat.uniforms.uCloudMap.value = tex;
        triggerRender();
      }, undefined, () => {});

      loader.load('/assets/space/moon-color.jpg', (tex) => {
        if (!this.threeState) { tex.dispose(); return; }
        prep(tex, true);
        this._nasaMoonLoaded = true;
        if (st.moonMesh?.material) {
          st.moonMesh.material.map = tex;
          st.moonMesh.material.bumpMap = tex;
          st.moonMesh.material.bumpScale = 0.018;
          st.moonMesh.material.roughness = 0.92;
          st.moonMesh.material.needsUpdate = true;
        }
        triggerRender();
      }, undefined, () => {});
    }

    setRealSatellites(list) {
      this.realSatellites = Array.isArray(list) ? list : [];
      this.rebuildRealConstellation();
    }

    setSatelliteFilter(categoryId) {
      this.satelliteFilter = categoryId || 'all';
      this.updateConstellationVisibility();
    }

    selectSatelliteByNorad(noradId) {
      const id = Number(noradId);
      if (Number.isFinite(id)) this.selectedNoradId = id;
      this.updateConstellationVisibility();
    }

    updateConstellationVisibility() {
      const st = this.threeState;
      if (!st?.constellationItems) return;
      const isOT = this.visualMode === 'orbittrack';
      const filt = this.satelliteFilter || 'all';
      for (const item of st.constellationItems) {
        const matchCat = filt === 'all' || item.sat.category === filt;
        const isSel = Number(item.sat.noradId) === Number(this.selectedNoradId);
        item.orbitLine.visible = isOT && matchCat;
        item.marker.visible = isOT && matchCat;
        item.orbitMat.opacity = isSel ? 0.9 : (filt === 'all' ? 0.24 : 0.42);
        item.marker.scale.setScalar(isSel ? 2.15 : 1.0);
        if (item.halo) item.halo.visible = isSel && isOT;
      }
    }

    rebuildRealConstellation() {
      const st = this.threeState;
      const THREE = this.three;
      const Cat = typeof window !== 'undefined' ? window.NexusSatelliteCatalogCore : null;
      if (!st?.realConstellationGroup || !THREE || !Cat) return;

      // Clear previous meshes cleanly
      while (st.realConstellationGroup.children.length > 0) {
        const ch = st.realConstellationGroup.children.pop();
        ch.traverse?.((o) => {
          if (o.geometry && !o.userData?.sharedGeo) try { o.geometry.dispose(); } catch {}
          if (o.material) try { o.material.dispose(); } catch {}
        });
      }
      st.constellationItems = [];

      const list = this.realSatellites.length ? this.realSatellites : (Cat.SEED_SATELLITES || []);
      if (!st.sharedSatMarkerGeo) {
        st.sharedSatMarkerGeo = new THREE.OctahedronGeometry(0.017, 1);
      }
      if (!st.sharedSatHaloGeo) {
        st.sharedSatHaloGeo = new THREE.RingGeometry(0.028, 0.044, 24);
      }
      const nowMs = Date.now();
      for (const sat of list) {
        const colorHex = Cat.getCategoryColor(sat.category);
        const pts3d = Cat.computeOrbitCurvePoints(sat, nowMs, this.isSoftwareGl ? 40 : 64)
          .map((p) => new THREE.Vector3(p.x, p.y, p.z));
        const orbitGeo = new THREE.BufferGeometry().setFromPoints(pts3d);
        const orbitMat = new THREE.LineBasicMaterial({
          color: colorHex,
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
        });
        const orbitLine = new THREE.Line(orbitGeo, orbitMat);
        st.realConstellationGroup.add(orbitLine);

        const markerMat = new THREE.MeshBasicMaterial({ color: colorHex });
        const marker = new THREE.Mesh(st.sharedSatMarkerGeo, markerMat);
        marker.userData.sharedGeo = true;
        const haloMat = new THREE.MeshBasicMaterial({
          color: '#ffffff',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        });
        const halo = new THREE.Mesh(st.sharedSatHaloGeo, haloMat);
        halo.userData.sharedGeo = true;
        halo.visible = false;
        marker.add(halo);

        const prop = Cat.propagateSatellite(sat, nowMs);
        marker.position.set(prop.position3D.x, prop.position3D.y, prop.position3D.z);
        st.realConstellationGroup.add(marker);

        st.constellationItems.push({ sat, orbitLine, orbitMat, marker, halo });
      }
      this.updateConstellationVisibility();
      this._lastSatPropAt = 0;
    }

    setSolarCycleConfig(opts = {}) {
      if (typeof opts.auto === 'boolean') this.solarCycleAuto = opts.auto;
      if (typeof opts.speed === 'number' && Number.isFinite(opts.speed)) {
        this.solarCycleSpeed = Math.max(0, Math.min(25, opts.speed));
      }
      if (typeof opts.angleRad === 'number' && Number.isFinite(opts.angleRad)) {
        this.solarAngleRad = opts.angleRad;
      }
      if (this.reducedMotion) this.renderFrame(performance.now(), 0.016);
    }

    getSolarCycleState() {
      return {
        auto: this.solarCycleAuto !== false,
        speed: this.solarCycleSpeed ?? 1.0,
        angleRad: this.solarAngleRad ?? 0.58,
      };
    }

    async upgradeGlobeTextures(atlas) {
      if (!this.threeState) return;
      const targetSize = this.getPreferredTexSize();
      if (this.lastTexSize === targetSize && this.threeState.ownedTextures?.length > 0) return;
      this.lastTexSize = targetSize;

      const token = (this._texUpgradeToken = (this._texUpgradeToken || 0) + 1);
      const cacheMod = typeof window !== 'undefined' ? window.NexusHdGraphicsCache : null;
      const atlasTag = atlas?.countriesGeo ? '50m' : 'coarse';
      const isOrbitTrack = this.visualMode === 'orbittrack';
      const cacheKey = `${isOrbitTrack ? 'earth_orbittrack_pack_v1' : 'earth_globe_pack_v2'}_${atlasTag}_${targetSize}`;

      if (cacheMod && targetSize >= 2048) {
        try {
          const cached = await cacheMod.loadTexturePack(cacheKey);
          if (!this.threeState || token !== this._texUpgradeToken) return;
          if (cached?.textures?.albedo && cached?.textures?.emissive && cached?.textures?.bump) {
            this.applyTexturePack(cached.textures);
            cacheMod.notifyWarm?.({ active: false, progress: 1, label: `Cache 8K/HD ativo (${targetSize}px)` });
            return;
          }
        } catch {}
      }

      if (isOrbitTrack) {
        const pack = buildRealisticEarthTexturePack(atlas, Math.min(2048, targetSize));
        if (!this.threeState || token !== this._texUpgradeToken) return;
        this.applyTexturePack(pack);
        if (cacheMod && targetSize >= 2048) {
          cacheMod.saveTexturePack(cacheKey, pack, { module: 'earthGlobe', texW: targetSize }).catch(() => {});
        }
        return;
      }

      if (targetSize >= 4096) {
        const pack = await buildEarthTexturePackAsync(atlas, targetSize, () => !this.threeState || token !== this._texUpgradeToken);
        if (!pack || !this.threeState || token !== this._texUpgradeToken) return;
        this.applyTexturePack(pack);
        if (cacheMod) {
          cacheMod.saveTexturePack(cacheKey, pack, { module: 'earthGlobe', texW: targetSize })
            .then(() => cacheMod.notifyWarm?.({ active: false, progress: 1, label: `Textura Terra ${targetSize}px salva em cache HD` }))
            .catch(() => {});
        }
        return;
      }

      const pack = buildEarthTexturePack(atlas, targetSize);
      if (!this.threeState || token !== this._texUpgradeToken) return;
      this.applyTexturePack(pack);
      if (cacheMod && targetSize >= 2048) {
        cacheMod.saveTexturePack(cacheKey, pack, { module: 'earthGlobe', texW: targetSize }).catch(() => {});
      }
    }

    setVisualMode(mode) {
      const nextMode = mode === 'orbittrack' ? 'orbittrack' : 'cyberpunk';
      if (this.visualMode === nextMode) return;
      this.visualMode = nextMode;
      const st = this.threeState;
      const THREE = this.three;
      if (st && THREE) {
        const isOT = nextMode === 'orbittrack';
        // Toggle submarine cables, photon packets & hub beacons
        for (const ro of st.routeObjects) {
          for (const item of ro.strands) {
            if (item.line) item.line.visible = !isOT;
          }
        }
        if (st.packetPoints) st.packetPoints.visible = !isOT;
        for (const hm of st.hubMeshes) {
          hm.beacon.visible = !isOT;
          hm.halo.visible = !isOT;
        }
        if (st.faultGroup) {
          st.faultGroup.visible = !isOT && Boolean(this.getOutageScenario()?.fault);
        }

        // Toggle OrbitTrack orbital ring & 3D ORBIT-02 satellite + Moon + Nebula
        if (st.orbitTrackGroup) {
          st.orbitTrackGroup.visible = isOT;
        }
        if (st.moonGroup) {
          st.moonGroup.visible = isOT;
        }
        if (st.lunarOrbitRing) {
          st.lunarOrbitRing.visible = isOT;
        }
        if (st.nebulaDome) {
          st.nebulaDome.visible = isOT;
        }
        if (st.deepStarPoints) {
          st.deepStarPoints.visible = isOT;
        }
        if (st.airglowMesh) {
          st.airglowMesh.visible = isOT;
        }
        if (st.realConstellationGroup) {
          st.realConstellationGroup.visible = isOT;
        }

        // Swap to custom photorealistic Day/Night Terminator GLSL shader in OrbitTrack mode
        if (st.earthMesh && st.dayNightMat && st.sphereMat) {
          st.earthMesh.material = isOT ? st.dayNightMat : st.sphereMat;
          st.earthMesh.material.needsUpdate = true;
        }

        // Adjust lighting and cloud layer for sunlit Earth vs dark cyberpunk globe
        if (st.ambientLight) {
          st.ambientLight.color.set(isOT ? '#a8d8ff' : '#18365c');
          st.ambientLight.intensity = isOT ? 1.48 : 0.62;
        }
        if (st.keyLight) {
          st.keyLight.color.set(isOT ? '#fff8ea' : '#8ce0ff');
          st.keyLight.intensity = isOT ? 2.85 : 1.55;
        }
        if (st.sphereMat) {
          st.sphereMat.emissiveIntensity = isOT ? 0.14 : 0.76;
          st.sphereMat.roughness = isOT ? 0.64 : 0.76;
          st.sphereMat.metalness = isOT ? 0.08 : 0.18;
          st.sphereMat.needsUpdate = true;
        }
        if (st.cloudMesh && !this._nasaCloudLoaded) {
          const texW = this.isSoftwareGl ? 512 : 1024;
          const nextCloudTex = new THREE.CanvasTexture(buildCloudCanopyTexture(texW, isOT));
          nextCloudTex.colorSpace = THREE.SRGBColorSpace;
          const oldCloud = st.cloudTex;
          st.cloudTex = nextCloudTex;
          st.cloudMesh.material.map = nextCloudTex;
          st.cloudMesh.material.color.set('#ffffff');
          st.cloudMesh.material.blending = isOT ? THREE.NormalBlending : THREE.AdditiveBlending;
          st.cloudMesh.material.opacity = isOT ? 0.52 : 0.36;
          st.cloudMesh.material.needsUpdate = true;
          st.cloudMesh.visible = isOT ? true : (!this.isSoftwareGl && this.getResolvedGraphics().atmosphere !== false);
          if (st.dayNightMat?.uniforms?.uCloudMap) {
            st.dayNightMat.uniforms.uCloudMap.value = nextCloudTex;
          }
          try { oldCloud?.dispose(); } catch {}
        } else if (st.cloudMesh && this._nasaCloudLoaded) {
          st.cloudMesh.material.opacity = isOT ? 0.68 : 0.28;
          st.cloudMesh.material.blending = THREE.NormalBlending;
          st.cloudMesh.visible = true;
        }
        if (isOT) {
          this.ensureNasaTexturesLoaded();
          if (!st.constellationItems || st.constellationItems.length === 0) {
            this.rebuildRealConstellation();
          } else {
            this.updateConstellationVisibility();
          }
        }

        if (isOT) {
          this.isImmersive = true;
          this.orbitAngle = -0.68;
          this.rotation = -1.14;
          this.tilt = 0.16;
          const otDist = document.body.classList.contains('ot-forced-landscape') ? 8.35 : 7.45;
          this.camDist = otDist;
          this.targetCamDist = otDist;
          this.camY = 0.0;
          this.globeScale = 1.0;
        } else {
          st.camera?.clearViewOffset?.();
        }

        this.lastTexSize = 0;
        const quickPack = isOT
          ? buildRealisticEarthTexturePack(this.atlasData, (this.isSoftwareGl || this.isWebDriver) ? 512 : 1024)
          : buildEarthTexturePack(this.atlasData, (this.isSoftwareGl || this.isWebDriver) ? 512 : 1024);
        this.applyTexturePack(quickPack);
        if (this.atlasData && !this.isSoftwareGl && !this.isWebDriver) {
          this.upgradeGlobeTextures(this.atlasData);
        } else if (st) {
          st._atlasUpgraded = true;
        }
        this.resize();
        this.renderFrame(performance.now(), 0.016);
      }
      if (this.reducedMotion) this.renderFrame(performance.now());
    }

    syncCenterStageCameraOffset() {
      const st = this.threeState;
      if (!st || !st.camera || !this.canvas) return;
      if (this.visualMode !== 'orbittrack') {
        st.camera.clearViewOffset();
        return;
      }
      const stageEl = document.getElementById('otCenterStage');
      if (!stageEl) {
        st.camera.clearViewOffset();
        return;
      }
      const isForcedRot = document.body.classList.contains('ot-forced-landscape');
      if (isForcedRot) {
        const w = Math.max(220, this.canvas.clientWidth || 0);
        const h = Math.max(200, this.canvas.clientHeight || 0);
        const sw = stageEl.clientWidth || 0;
        const sh = stageEl.clientHeight || 0;
        if (w < 100 || h < 100 || sw < 40 || sh < 40) {
          st.camera.clearViewOffset();
          return;
        }
        const stageRoot = document.getElementById('centralGlobalStage') || document.body;
        let ox = 0;
        let oy = 0;
        let cur = stageEl;
        while (cur && cur !== stageRoot) {
          ox += cur.offsetLeft || 0;
          oy += cur.offsetTop || 0;
          cur = cur.offsetParent;
        }
        const stageCx = ox + sw * 0.5;
        const stageCy = oy + sh * 0.5;
        st.camera.setViewOffset(w, h, Math.round(w * 0.5 - stageCx), Math.round(h * 0.5 - stageCy), w, h);
        return;
      }

      const rect = this.canvas.getBoundingClientRect();
      if (rect.width < 100 || rect.height < 100) {
        st.camera.clearViewOffset();
        return;
      }
      const sRect = stageEl.getBoundingClientRect();
      if (sRect.width < 40 || sRect.height < 40) {
        st.camera.clearViewOffset();
        return;
      }
      const w = Math.max(220, Math.round(rect.width));
      const h = Math.max(200, Math.round(rect.height));
      const stageCx = (sRect.left - rect.left) + sRect.width * 0.5;
      const stageCy = (sRect.top - rect.top) + sRect.height * 0.5;
      const offX = Math.round(w * 0.5 - stageCx);
      const offY = Math.round(h * 0.5 - stageCy);
      st.camera.setViewOffset(w, h, offX, offY, w, h);
    }

    setOrbitSatListener(fn) {
      this.orbitSatListener = typeof fn === 'function' ? fn : null;
    }

    getOrbitSatScreenPos() {
      return this.lastOrbitSatScreen || { sx: 0.65, sy: 0.34, visible: true };
    }

    setupThreeScene(THREE, renderer) {
      const resolved = this.getResolvedGraphics();
      const isSoft = this.isSoftwareGl || this.isWebDriver;
      this.maxFps = isSoft ? 30 : Math.max(24, Math.min(277, Number(resolved.maxFps || 165)));
      const safeDpr = isSoft ? 0.75 : Math.min(window.devicePixelRatio || 1, resolved.effectiveDpr || 1.85);
      renderer.setPixelRatio(safeDpr);
      renderer.toneMapping = isSoft ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
      camera.position.set(0, 0.14, this.camDist);
      camera.lookAt(0, 0, 0);

      const globeGroup = new THREE.Group();
      scene.add(globeGroup);

      // Sculpting directional lighting for physical 3D globe shading
      const ambientLight = new THREE.AmbientLight('#18365c', 0.62);
      scene.add(ambientLight);
      const keyLight = new THREE.DirectionalLight('#8ce0ff', 1.55);
      keyLight.position.set(2.2, 2.8, 2.5);
      scene.add(keyLight);
      const fillLight = new THREE.DirectionalLight('#1e5cb8', 0.72);
      fillLight.position.set(-2.5, -1.2, 1.4);
      scene.add(fillLight);
      const backRim = new THREE.DirectionalLight('#4ad8ff', 0.95);
      backRim.position.set(-1.6, 2.4, -2.8);
      scene.add(backRim);

      // 1. Sculpted Dark Obsidian Earth Sphere
      const segs = isSoft ? 32 : (resolved.effectiveTexture >= 4096 ? 96 : 64);
      const atmosSegs = isSoft ? 20 : (resolved.effectiveTexture >= 4096 ? 48 : 36);
      const sphereGeo = new THREE.SphereGeometry(1, segs, segs);
      const sphereMat = isSoft
        ? new THREE.MeshLambertMaterial({
            color: '#ffffff',
            emissive: new THREE.Color('#c8ecff'),
            emissiveIntensity: 0.76,
          })
        : new THREE.MeshStandardMaterial({
            color: '#ffffff',
            roughness: 0.76,
            metalness: 0.18,
            bumpScale: 0.022,
            emissive: new THREE.Color('#c8ecff'),
            emissiveIntensity: 0.76,
          });
      const earthMesh = new THREE.Mesh(sphereGeo, sphereMat);
      globeGroup.add(earthMesh);

      // Subtle High-Detail Cloud Canopy Layer (visible at >= 4K)
      const cloudTex = new THREE.CanvasTexture(buildCloudCanopyTexture(isSoft ? 512 : 1024));
      cloudTex.colorSpace = THREE.SRGBColorSpace;
      const cloudMesh = new THREE.Mesh(
        new THREE.SphereGeometry(1.015, atmosSegs, atmosSegs),
        new THREE.MeshBasicMaterial({
          map: cloudTex,
          transparent: true,
          opacity: resolved.effectiveTexture >= 4096 ? 0.42 : 0.18,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      cloudMesh.visible = !isSoft && resolved.atmosphere !== false;
      globeGroup.add(cloudMesh);

      // 2. Signature Video-1 Crisp Electric Ice-Cyan Horizon Crescent + Intro Sweep Shader
      const rimGeo = new THREE.SphereGeometry(1.032, segs, segs);
      const rimMat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color('#4be0ff') },
          uDeepColor: { value: new THREE.Color('#1374f0') },
          uPulse: { value: 0.0 },
          uReveal: { value: this.reducedMotion ? 1.0 : 0.05 },
        },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vViewPos;
          varying vec3 vObjPos;
          void main() {
            vObjPos = normalize(position);
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vViewPos = -mv.xyz;
            vNormal = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform vec3 uDeepColor;
          uniform float uPulse;
          uniform float uReveal;
          varying vec3 vNormal;
          varying vec3 vViewPos;
          varying vec3 vObjPos;
          void main() {
            vec3 viewDir = normalize(vViewPos);
            float ndv = max(0.0, dot(viewDir, normalize(vNormal)));
            float rim = pow(1.0 - ndv, 4.4);
            float topAccent = smoothstep(-0.35, 0.95, vObjPos.y + 0.18 * (1.0 - abs(vObjPos.x)));
            float sweepGate = smoothstep(0.95 - uReveal * 1.9, 1.15 - uReveal * 1.9, vObjPos.y);
            vec3 col = mix(uDeepColor, uColor, clamp(rim * 1.15 + topAccent * 0.4, 0.0, 1.0));
            float alpha = clamp(rim * (0.62 + topAccent * 0.56 + uPulse * 0.38) * sweepGate, 0.0, 0.95);
            gl_FragColor = vec4(col, alpha);
          }
        `,
        side: THREE.FrontSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      });
      const rimMesh = new THREE.Mesh(rimGeo, rimMat);
      scene.add(rimMesh);

      // Outer deep atmospheric scatter shell
      const atmosGeo = new THREE.SphereGeometry(1.105, atmosSegs, atmosSegs);
      const atmosMat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color('#2ab8ff') },
          uPulse: { value: 0.0 },
        },
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vViewPos;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vViewPos = -mv.xyz;
            vNormal = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * mv;
          }
        `,
        fragmentShader: `
          uniform vec3 uColor;
          uniform float uPulse;
          varying vec3 vNormal;
          varying vec3 vViewPos;
          void main() {
            vec3 viewDir = normalize(vViewPos);
            float fresnel = pow(1.0 - max(0.0, dot(viewDir, -normalize(vNormal))), 3.8);
            float alpha = clamp(fresnel * (0.48 + uPulse * 0.25), 0.0, 0.72);
            gl_FragColor = vec4(uColor, alpha);
          }
        `,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      });
      const atmosMesh = new THREE.Mesh(atmosGeo, atmosMat);
      scene.add(atmosMesh);

      // 3. Multi-strand Optical Backbone Bundles & Smooth Circular Photon Packets
      const routeObjects = [];
      const packetList = [];
      const packetColors = [];

      for (const route of BACKBONE_ROUTES) {
        const fromHub = GLOBAL_HUBS.find((h) => h.id === route.from);
        const toHub = GLOBAL_HUBS.find((h) => h.id === route.to);
        if (!fromHub || !toHub) continue;

        const startV = new THREE.Vector3(...latLonToVec3Arr(fromHub.lon, fromHub.lat, 1.008));
        const endV = new THREE.Vector3(...latLonToVec3Arr(toHub.lon, toHub.lat, 1.008));
        const dist = startV.distanceTo(endV);
        const rawStrands = route.strands || 4;
        const strandCount = isSoft ? Math.min(2, rawStrands) : rawStrands;
        const routeMeshes = [];

        for (let s = 0; s < strandCount; s++) {
          const offsetFrac = strandCount > 1 ? (s / (strandCount - 1) - 0.5) : 0;
          const mid = startV.clone().add(endV).multiplyScalar(0.5);
          const sideAxis = startV.clone().cross(endV);
          if (sideAxis.lengthSq() > 0.0001) sideAxis.normalize();
          else sideAxis.set(0, 1, 0);

          mid.addScaledVector(sideAxis, offsetFrac * 0.095);
          mid.normalize().multiplyScalar(1.022 + dist * (0.125 + Math.abs(offsetFrac) * 0.036));

          const q1 = startV.clone().lerp(mid, 0.5).addScaledVector(sideAxis, offsetFrac * 0.03).normalize().multiplyScalar(1.012 + dist * 0.068);
          const q2 = endV.clone().lerp(mid, 0.5).addScaledVector(sideAxis, offsetFrac * 0.03).normalize().multiplyScalar(1.012 + dist * 0.068);
          const curve = new THREE.CatmullRomCurve3([startV, q1, mid, q2, endV]);
          const pts = curve.getPoints(isSoft ? 16 : 48);
          const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
          const baseCol = route.type === 'coral' ? '#ff6446' : '#32d8ff';
          const isCenter = s === Math.floor(strandCount / 2);
          const lineMat = new THREE.LineBasicMaterial({
            color: baseCol,
            transparent: true,
            opacity: isCenter ? 0.72 : 0.34,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          const line = new THREE.Line(lineGeo, lineMat);
          globeGroup.add(line);
          routeMeshes.push({ line, mat: lineMat, baseColor: baseCol, curve, isCenter });

          // Two photon packets on main strands + one on outer filaments
          const pkPerStrand = isCenter ? 2 : (s % 2 === 0 ? 1 : 0);
          for (let pIdx = 0; pIdx < pkPerStrand; pIdx++) {
            packetList.push({
              curve,
              t: (packetList.length * 0.17 + pIdx * 0.5) % 1,
              speed: 0.14 + (packetList.length % 5) * 0.032,
              route,
              isCoral: route.type === 'coral',
            });
            if (route.type === 'coral') {
              packetColors.push(1.0, 0.58, 0.38);
            } else {
              packetColors.push(0.45, 0.94, 1.0);
            }
          }
        }
        routeObjects.push({ route, strands: routeMeshes });
      }

      const spriteTex = new THREE.CanvasTexture(buildSoftGlowSprite());
      spriteTex.colorSpace = THREE.SRGBColorSpace;
      const packetPositions = new Float32Array(packetList.length * 3);
      const packetGeo = new THREE.BufferGeometry();
      packetGeo.setAttribute('position', new THREE.BufferAttribute(packetPositions, 3));
      packetGeo.setAttribute('color', new THREE.Float32BufferAttribute(packetColors, 3));
      const packetMat = new THREE.PointsMaterial({
        size: 0.048,
        map: spriteTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        sizeAttenuation: true,
      });
      const packetPoints = new THREE.Points(packetGeo, packetMat);
      globeGroup.add(packetPoints);

      // 4. Interactive City Hub Beacons (clean luminous nodes)
      const hubMeshes = [];
      const sharedBeaconGeo = new THREE.SphereGeometry(0.013, 12, 12);
      const sharedHaloGeo = new THREE.RingGeometry(0.019, 0.033, 24);
      for (const hub of GLOBAL_HUBS) {
        const pos = new THREE.Vector3(...latLonToVec3Arr(hub.lon, hub.lat, 1.012));
        const beaconMat = new THREE.MeshBasicMaterial({ color: '#dff8ff' });
        const beacon = new THREE.Mesh(sharedBeaconGeo, beaconMat);
        beacon.position.copy(pos);

        const haloMat = new THREE.MeshBasicMaterial({
          color: '#3ad5ff',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.64,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const halo = new THREE.Mesh(sharedHaloGeo, haloMat);
        halo.position.copy(pos.clone().multiplyScalar(1.003));
        halo.lookAt(pos.clone().multiplyScalar(2));

        globeGroup.add(beacon, halo);
        hubMeshes.push({ hub, beacon, beaconMat, halo, haloMat, pos });
      }

      // 5. Pulsing 3D Outage Fault Shockwave Assembly (3 concentric crimson wave rings + core)
      const faultGroup = new THREE.Group();
      faultGroup.visible = false;
      const faultCore = new THREE.Mesh(
        new THREE.SphereGeometry(0.022, 16, 16),
        new THREE.MeshBasicMaterial({ color: '#ff3b63' })
      );
      faultGroup.add(faultCore);
      const faultRings = [];
      for (let r = 0; r < 3; r++) {
        const ringMat = new THREE.MeshBasicMaterial({
          color: '#ff2d55',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.028, 0.044, 36), ringMat);
        faultGroup.add(ring);
        faultRings.push({ ring, mat: ringMat, phase: r * 0.333 });
      }
      globeGroup.add(faultGroup);

      // 6. Subtle deep-space background starfield with soft circular glow sprite
      const starCount = 200;
      const starGeo = new THREE.BufferGeometry();
      const starPos = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i++) {
        const r = 7 + (i % 9) * 1.1;
        const a = i * 2.39996;
        const b = ((i * 0.618) % 1) * Math.PI - Math.PI * 0.5;
        starPos[i * 3] = r * Math.cos(b) * Math.cos(a);
        starPos[i * 3 + 1] = r * Math.sin(b);
        starPos[i * 3 + 2] = -3 - Math.abs(r * Math.cos(b) * Math.sin(a));
      }
      starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
      const starMat = new THREE.PointsMaterial({
        color: '#a4e4ff',
        size: 0.065,
        map: spriteTex,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      scene.add(new THREE.Points(starGeo, starMat));

      // 7. OrbitTrack Orbital Trajectory Rings + Motion Trail + Realistic-Scale ORBIT-02
      const orbitTrackGroup = new THREE.Group();
      orbitTrackGroup.visible = false;
      orbitTrackGroup.rotation.set(0.42, -0.32, 0.46);
      const orbitRadius = 1.29;
      const orbitRingGeo = new THREE.TorusGeometry(orbitRadius, 0.0032, 8, 128);
      orbitRingGeo.rotateX(Math.PI / 2);
      const orbitRingMesh = new THREE.Mesh(
        orbitRingGeo,
        new THREE.MeshBasicMaterial({
          color: '#38bdf8',
          transparent: true,
          opacity: 0.72,
        })
      );
      orbitTrackGroup.add(orbitRingMesh);

      const orbitHaloRingGeo = new THREE.TorusGeometry(orbitRadius, 0.011, 8, 128);
      orbitHaloRingGeo.rotateX(Math.PI / 2);
      const orbitHaloRingMesh = new THREE.Mesh(
        orbitHaloRingGeo,
        new THREE.MeshBasicMaterial({
          color: '#2ac8ff',
          transparent: true,
          opacity: 0.16,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      orbitTrackGroup.add(orbitHaloRingMesh);

      // Motion-blur luminous arc trail behind ORBIT-02
      const trailArcGeo = new THREE.TorusGeometry(orbitRadius, 0.0075, 6, 48, 0.85);
      trailArcGeo.rotateX(Math.PI / 2);
      const orbitTrailMat = new THREE.MeshBasicMaterial({
        color: '#7dd3fc',
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const orbitTrailMesh = new THREE.Mesh(trailArcGeo, orbitTrailMat);
      orbitTrackGroup.add(orbitTrailMesh);

      // Secondary crossing orbital arc + tiny relay satellite
      const orbitCrossGeo = new THREE.TorusGeometry(1.22, 0.0025, 8, 128);
      orbitCrossGeo.rotateX(Math.PI / 2);
      const orbitCrossMesh = new THREE.Mesh(
        orbitCrossGeo,
        new THREE.MeshBasicMaterial({
          color: '#38bdf8',
          transparent: true,
          opacity: 0.32,
        })
      );
      orbitCrossMesh.rotation.set(0.86, 0.45, 0.72);
      orbitTrackGroup.add(orbitCrossMesh);

      // Realistically scaled ORBIT-02 (small & accurately proportioned vs Earth!)
      const orbitSatGroup = buildOrbit02Satellite(THREE, isSoft);
      orbitSatGroup.scale.setScalar(0.38);
      orbitSatGroup.position.set(orbitRadius, 0, 0);
      orbitTrackGroup.add(orbitSatGroup);
      scene.add(orbitTrackGroup);

      // Real CelesTrak Satellite Constellation Group (ISS, Tiangong, Hubble, Sentinel, GOES, GPS, Starlink)
      const realConstellationGroup = new THREE.Group();
      realConstellationGroup.visible = false;
      globeGroup.add(realConstellationGroup);

      // 8. Real-Proportion (27.3%) Cratered 3D Moon in centered 5.1° inclined orbit with subtle orbit ring
      const MOON_ORBIT_R = 3.35;
      const MOON_INCL_RAD = (5.145 * Math.PI) / 180;
      const lunarOrbitRing = new THREE.Mesh(
        new THREE.TorusGeometry(MOON_ORBIT_R, 0.006, 6, isSoft ? 64 : 120),
        new THREE.MeshBasicMaterial({ color: '#94a3b8', transparent: true, opacity: 0.28, depthWrite: false })
      );
      lunarOrbitRing.rotation.x = Math.PI / 2 - MOON_INCL_RAD;
      lunarOrbitRing.visible = false;
      scene.add(lunarOrbitRing);

      const moonGroup = new THREE.Group();
      moonGroup.visible = false;
      moonGroup.position.set(-MOON_ORBIT_R * 0.72, 0.18, MOON_ORBIT_R * 0.68);
      const moonTex = new THREE.CanvasTexture(buildCrateredMoonTexture(isSoft ? 256 : 512));
      moonTex.colorSpace = THREE.SRGBColorSpace;
      const moonMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.2727, isSoft ? 20 : 32, isSoft ? 20 : 32),
        new THREE.MeshStandardMaterial({
          color: '#ffffff',
          map: moonTex,
          roughness: 0.94,
          metalness: 0.02,
          emissive: '#1e2228',
          emissiveIntensity: 0.14,
        })
      );
      moonGroup.add(moonMesh);
      scene.add(moonGroup);

      // 9. Deep-space subtle nebula dome + multi-temperature sharp starfield
      const nebulaTex = new THREE.CanvasTexture(buildNebulaBackdropTexture(isSoft ? 256 : 512));
      nebulaTex.colorSpace = THREE.SRGBColorSpace;
      const nebulaDome = new THREE.Mesh(
        new THREE.SphereGeometry(38, 24, 24),
        new THREE.MeshBasicMaterial({ map: nebulaTex, side: THREE.BackSide, depthWrite: false })
      );
      nebulaDome.visible = false;
      scene.add(nebulaDome);

      const deepStarCount = isSoft ? 550 : 1900;
      const deepStarGeo = new THREE.BufferGeometry();
      const dPos = new Float32Array(deepStarCount * 3);
      const dCol = new Float32Array(deepStarCount * 3);
      let sSeed = 91823;
      const sRand = () => { sSeed = (sSeed * 1664525 + 1013904223) >>> 0; return sSeed / 4294967296; };
      for (let i = 0; i < deepStarCount; i++) {
        const theta = sRand() * TAU;
        const phi = Math.acos(2 * sRand() - 1);
        const rad = 16 + sRand() * 14;
        dPos[i * 3] = rad * Math.sin(phi) * Math.cos(theta);
        dPos[i * 3 + 1] = rad * Math.cos(phi);
        dPos[i * 3 + 2] = rad * Math.sin(phi) * Math.sin(theta);
        const temp = sRand();
        if (temp < 0.25) { dCol[i * 3] = 0.72; dCol[i * 3 + 1] = 0.85; dCol[i * 3 + 2] = 1.0; }
        else if (temp > 0.82) { dCol[i * 3] = 1.0; dCol[i * 3 + 1] = 0.88; dCol[i * 3 + 2] = 0.70; }
        else { dCol[i * 3] = 0.94; dCol[i * 3 + 1] = 0.96; dCol[i * 3 + 2] = 1.0; }
      }
      deepStarGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
      deepStarGeo.setAttribute('color', new THREE.BufferAttribute(dCol, 3));
      const deepStarPoints = new THREE.Points(
        deepStarGeo,
        new THREE.PointsMaterial({
          size: isSoft ? 0.14 : 0.13,
          map: spriteTex,
          vertexColors: true,
          transparent: true,
          opacity: 0.94,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          alphaTest: 0.02,
        })
      );
      deepStarPoints.visible = false;
      scene.add(deepStarPoints);

      // 10. Subtle ISS-style warm amber/cyan airglow horizon shell for OrbitTrack
      const airglowMesh = new THREE.Mesh(
        new THREE.SphereGeometry(1.06, atmosSegs, atmosSegs),
        new THREE.ShaderMaterial({
          uniforms: {
            uSunDir: { value: new THREE.Vector3(1.0, 0.22, 0.65).normalize() },
          },
          vertexShader: `
            varying vec3 vWorldNormal;
            varying vec3 vViewPos;
            void main() {
              vWorldNormal = normalize(mat3(modelMatrix) * normal);
              vec4 mv = modelViewMatrix * vec4(position, 1.0);
              vViewPos = -mv.xyz;
              gl_Position = projectionMatrix * mv;
            }
          `,
          fragmentShader: `
            uniform vec3 uSunDir;
            varying vec3 vWorldNormal;
            varying vec3 vViewPos;
            void main() {
              vec3 vDir = normalize(vViewPos);
              vec3 n = normalize(vWorldNormal);
              float ndv = abs(dot(vDir, n));
              float rim = pow(1.0 - ndv, 3.6);
              float daySide = smoothstep(-0.25, 0.45, dot(n, normalize(uSunDir)));
              vec3 rayleigh = vec3(0.24, 0.68, 1.0);
              vec3 nightGlow = vec3(0.18, 0.72, 0.60) * 0.45 + vec3(0.95, 0.64, 0.28) * 0.16;
              vec3 col = mix(nightGlow, rayleigh, daySide);
              gl_FragColor = vec4(col, clamp(rim * mix(0.38, 0.78, daySide), 0.0, 0.82));
            }
          `,
          side: THREE.BackSide,
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false,
        })
      );
      airglowMesh.visible = false;
      scene.add(airglowMesh);

      // 11. Photorealistic Day/Night Terminator ShaderMaterial (with Night City Lights + Ocean Specular)
      const nightCitiesTex = new THREE.CanvasTexture(buildNightCityLightsTexture(this.atlasData, isSoft ? 512 : 1024));
      nightCitiesTex.colorSpace = THREE.SRGBColorSpace;
      const dayNightMat = new THREE.ShaderMaterial({
        uniforms: {
          uDayMap: { value: null },
          uNightMap: { value: nightCitiesTex },
          uWaterMap: { value: null },
          uHasWaterMap: { value: 0.0 },
          uBumpMap: { value: null },
          uHasBumpMap: { value: 0.0 },
          uCloudMap: { value: cloudTex },
          uSunDir: { value: new THREE.Vector3(1.0, 0.22, 0.65).normalize() },
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vWorldNormal;
          varying vec3 vWorldPos;
          void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            vWorldNormal = normalize(mat3(modelMatrix) * normal);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform sampler2D uDayMap;
          uniform sampler2D uNightMap;
          uniform sampler2D uWaterMap;
          uniform float uHasWaterMap;
          uniform sampler2D uBumpMap;
          uniform float uHasBumpMap;
          uniform sampler2D uCloudMap;
          uniform vec3 uSunDir;
          varying vec2 vUv;
          varying vec3 vWorldNormal;
          varying vec3 vWorldPos;
          void main() {
            vec3 n = normalize(vWorldNormal);
            vec3 l = normalize(uSunDir);
            vec3 v = normalize(cameraPosition - vWorldPos);
            float ndl = dot(n, l);
            float dayMix = smoothstep(-0.15, 0.22, ndl);
            float twilight = smoothstep(-0.24, 0.0, ndl) * (1.0 - smoothstep(0.0, 0.22, ndl));

            vec3 dayCol = texture2D(uDayMap, vUv).rgb;
            vec3 cityCol = texture2D(uNightMap, vUv).rgb;
            vec3 clouds = texture2D(uCloudMap, vUv).rgb;

            // Relief micro-shading from NASA elevation map (gives Andes/Himalayas/Alps crisp sunlit edge)
            float reliefBoost = 1.0;
            if (uHasBumpMap > 0.5) {
              float hC = texture2D(uBumpMap, vUv).r;
              float hX = texture2D(uBumpMap, vUv + vec2(0.0018, 0.0)).r;
              reliefBoost = clamp(1.0 + (hX - hC) * 4.5 * max(0.0, ndl), 0.78, 1.32);
            }

            // Use real NASA land/ocean water mask when loaded, else blue-dominance heuristic
            float oceanMask = uHasWaterMap > 0.5
              ? (1.0 - smoothstep(0.18, 0.72, texture2D(uWaterMap, vUv).r))
              : smoothstep(0.06, 0.26, dayCol.b - max(dayCol.r, dayCol.g * 0.85));
            vec3 hVec = normalize(l + v);
            float spec = pow(max(0.0, dot(n, hVec)), 42.0) * oceanMask * dayMix * 0.78;

            // Atmospheric Rayleigh rim scatter on sunlit hemisphere
            float fresnel = pow(1.0 - max(0.0, dot(n, v)), 3.2);
            vec3 dayLit = dayCol * reliefBoost * (0.24 + max(0.0, ndl) * 1.24) + vec3(spec * 0.9, spec * 0.95, spec * 1.06);
            dayLit += vec3(0.20, 0.60, 1.0) * fresnel * (0.24 + dayMix * 0.48);
            dayLit += vec3(1.0, 0.42, 0.14) * twilight * 0.26;

            // Night hemisphere: faint moonlit relief + crisp NASA Black Marble city clusters
            vec3 nightLit = dayCol * 0.045 + cityCol * (1.85 * (1.0 - dayMix * 0.9));
            vec3 finalCol = mix(nightLit, dayLit, dayMix);
            finalCol += clouds * (0.16 * dayMix);

            gl_FragColor = vec4(finalCol, 1.0);
          }
        `,
      });

      this.solarAngleRad = 0.58; // Shows dramatic sunlit Earth + glowing twilight + night city lights immediately!
      this.solarCycleAuto = true;
      this.solarCycleSpeed = 1.0;

      this.threeState = {
        renderer,
        scene,
        camera,
        ambientLight,
        keyLight,
        globeGroup,
        earthMesh,
        sphereMat,
        dayNightMat,
        nightCitiesTex,
        cloudMesh,
        cloudTex,
        rimMesh,
        rimMat,
        atmosMesh,
        atmosMat,
        airglowMesh,
        lunarOrbitRing,
        moonOrbitRadius: MOON_ORBIT_R,
        moonInclRad: MOON_INCL_RAD,
        moonGroup,
        moonMesh,
        moonTex,
        nebulaDome,
        nebulaTex,
        deepStarPoints,
        routeObjects,
        packetPoints,
        packetList,
        packetGeo,
        packetMat,
        hubMeshes,
        faultGroup,
        faultRings,
        orbitTrackGroup,
        realConstellationGroup,
        constellationItems: [],
        orbitSatGroup,
        orbitTrailMesh,
        orbitRadius,
        ownedTextures: [],
        nasaTextures: [],
        spriteTex,
      };

      // Immediately render with lightweight obsidian continent texture, then upgrade asynchronously in background
      const bootPack = buildEarthTexturePack(this.atlasData, isSoft ? 512 : 1024);
      this.applyTexturePack(bootPack);
      this.setGraphicsConfig(this.graphicsConfig || { preset: 'extremo', maxFps: this.maxFps });
      this.refreshThreeRouteColors();
      this.updateFaultBeaconTransform();
    }

    updateFaultBeaconTransform() {
      const st = this.threeState;
      const THREE = this.three;
      if (!st || !THREE) return;
      const sc = this.getOutageScenario();
      if (!sc || !sc.fault) {
        st.faultGroup.visible = false;
        return;
      }
      const pos = new THREE.Vector3(...latLonToVec3Arr(sc.fault.lon, sc.fault.lat, 1.016));
      st.faultGroup.position.copy(pos);
      st.faultGroup.lookAt(pos.clone().multiplyScalar(2));
      st.faultGroup.visible = true;
    }

    refreshThreeRouteColors() {
      if (!this.threeState || !this.three) return;
      const scenario = this.getOutageScenario();
      const cutCorridors = new Set(scenario.corridors || []);
      for (const ro of this.threeState.routeObjects) {
        const isCut = cutCorridors.has(ro.route.corridor);
        const isReroute = scenario.id !== 'normal' && !isCut && ro.route.type === 'cyan';
        for (let i = 0; i < ro.strands.length; i++) {
          const st = ro.strands[i];
          if (isCut) {
            st.mat.color.set('#ff2b55');
            st.targetOpacity = st.isCenter ? 0.92 : 0.62;
          } else if (isReroute) {
            st.mat.color.set('#66f6ff');
            st.targetOpacity = st.isCenter ? 0.88 : 0.48;
          } else {
            st.mat.color.set(st.baseColor);
            st.targetOpacity = st.isCenter ? 0.72 : 0.34;
          }
          st.mat.opacity = st.targetOpacity;
        }
      }
    }

    setGraphicsConfig(cfg = {}) {
      this.graphicsConfig = cfg && typeof cfg === 'object' ? { ...cfg } : {};
      const resolved = this.getResolvedGraphics();
      this.maxFps = Math.max(24, Math.min(277, Number(resolved.maxFps || 165)));

      if (this.threeState?.renderer) {
        const isSoft = this.isSoftwareGl || this.isWebDriver;
        this.threeState.renderer.setPixelRatio(isSoft ? 0.75 : Math.min(window.devicePixelRatio || 1, resolved.effectiveDpr || 1.85));
        if (this.threeState.atmosMesh) {
          this.threeState.atmosMesh.visible = resolved.atmosphere !== false;
        }
        if (this.threeState.cloudMesh) {
          const isOT = this.visualMode === 'orbittrack';
          this.threeState.cloudMesh.visible = isOT ? true : (!this.isSoftwareGl && resolved.atmosphere !== false);
          this.threeState.cloudMesh.material.opacity = isOT ? 0.52 : (resolved.effectiveTexture >= 4096 ? 0.42 : 0.18);
        }
        if (this.threeState.rimMesh) {
          this.threeState.rimMesh.visible = resolved.shadowsGlow !== 'off';
        }
        if (this.threeState.packetMat) {
          const glowBoost = resolved.shadowsGlow === 'off' ? 0.55 : (resolved.shadowsGlow === 'ultra' ? 1.0 : 0.92);
          this.threeState.packetMat.opacity = glowBoost;
          this.threeState.packetMat.size = 0.044 * Math.max(0.65, Math.min(1.4, resolved.effectiveParticleScale || 1.0));
        }
        const gatedNow = Boolean(document.querySelector('#authGate:not([hidden]), #onboardingGate:not([hidden]), #betaAdminModal:not([hidden])'));
        if (this.atlasData && !gatedNow) {
          this.threeState._atlasUpgraded = true;
          this.upgradeGlobeTextures(this.atlasData);
        } else {
          this.threeState._atlasUpgraded = false;
        }
      }
      this.resize();
    }

    setQuality(quality) {
      this.quality = String(quality || 'AUTO').toUpperCase();
      const map = { AUTO: 'auto', LOW: 'baixo', MEDIUM: 'medio', HIGH: 'alto', ULTRA: 'ultra' };
      const preset = map[this.quality] || 'auto';
      this.setGraphicsConfig({ ...(this.graphicsConfig || {}), preset });
    }

    resize() {
      if (!this.canvas) return;
      const isForcedRot = document.body.classList.contains('ot-forced-landscape');
      const rect = this.canvas.getBoundingClientRect();
      const rawW = isForcedRot ? (this.canvas.clientWidth || rect.height) : rect.width;
      const rawH = isForcedRot ? (this.canvas.clientHeight || rect.width) : rect.height;
      if (rawW < 10 || rawH < 10) return;

      if (this.visualMode === 'orbittrack') {
        const otDist = isForcedRot ? 8.35 : 7.45;
        this.targetCamDist = otDist;
        this.camDist = otDist;
      }

      if (this.threeState) {
        const { renderer, camera } = this.threeState;
        const w = Math.max(220, Math.round(rawW));
        const h = Math.max(200, Math.round(rawH));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        this.syncCenterStageCameraOffset();
        if (this.visualMode === 'orbittrack') {
          this.renderFrame(performance.now(), 0.016);
        }
      } else if (this.ctx2d) {
        const resolved = this.getResolvedGraphics();
        const scale = Math.min(window.devicePixelRatio || 1, resolved.effectiveDpr || 1.5);
        const w = Math.max(260, Math.round(rawW * scale));
        const h = Math.max(220, Math.round(rawH * scale));
        if (this.canvas.width !== w || this.canvas.height !== h) {
          this.canvas.width = w;
          this.canvas.height = h;
        }
      }
    }

    setMode(mode, energy = 0) {
      this.mode = mode || 'idle';
      this.targetEnergy = Math.max(0, Math.min(1, Number(energy) || 0));
      if (this.reducedMotion) this.renderFrame(performance.now());
    }

    setSystemTelemetry(patch = {}) {
      this.telemetry = { ...this.telemetry, ...patch };
      if (this.reducedMotion) this.renderFrame(performance.now());
    }

    getFps() {
      return this.fps;
    }

    start() {
      this.resumeLoop();
    }

    pauseLoop() {
      if (this.rafTimer) {
        clearTimeout(this.rafTimer);
        this.rafTimer = null;
      }
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    resumeLoop() {
      if (this.rafId || this.rafTimer || !this.isVisible || this.isEffectivelyHidden()) return;
      const startGated = Boolean(document.querySelector('#authGate:not([hidden]), #onboardingGate:not([hidden]), #betaAdminModal:not([hidden])'));
      if (startGated) return;
      if (this.atlasData && this.threeState && !this.threeState._atlasUpgraded) {
        this.threeState._atlasUpgraded = true;
        this.upgradeGlobeTextures(this.atlasData);
      }
      if (this.reducedMotion) {
        this.revealProgress = 1;
        this.renderFrame(performance.now(), 0.016);
        return;
      }
      this.lastTime = performance.now();
      this.lastRenderTime = this.lastTime;
      const tick = (now) => {
        if (!this.isVisible || this.isEffectivelyHidden()) {
          this.rafId = null;
          return;
        }
        const gated = Boolean(document.querySelector('#authGate:not([hidden]), #onboardingGate:not([hidden]), #betaAdminModal:not([hidden])'));
        if (gated) {
          this.rafId = null;
          return;
        }

        const rawDt = now - this.lastRenderTime;
        const dt = Math.min(0.05, Math.max(0.001, rawDt / 1000));
        this.lastTime = now;
        this.lastRenderTime = now;

        const instantFps = Math.min(277, 1 / dt);
        this.fpsSamples[this.fpsPtr] = instantFps;
        this.fpsPtr = (this.fpsPtr + 1) % this.fpsSamples.length;
        if (this.fpsCount < this.fpsSamples.length) this.fpsCount++;
        let sum = 0;
        for (let i = 0; i < this.fpsCount; i++) sum += this.fpsSamples[i];
        this.fps = Math.min(this.maxFps, Math.round(sum / this.fpsCount));

        const finalCamY = this.isImmersive ? 0.02 : 0.14;
        // Intro Video-1 cinematic entrance: deep-space dolly, horizon crescent sweep & scale bloom
        if (this.entranceProgress < 1) {
          this.entranceProgress = Math.min(1, this.entranceProgress + dt * 0.54);
          const ease = this.entranceProgress >= 1 ? 1 : 1 - Math.pow(2, -10 * this.entranceProgress);
          this.camY = -0.82 + (finalCamY - (-0.82)) * ease;
          this.globeScale = 0.72 + (1.0 - 0.72) * ease;
          this.revealProgress = Math.min(1, ease * 1.15);
        } else {
          this.camY = finalCamY;
          this.globeScale = 1.0;
          if (this.revealProgress < 1) {
            this.revealProgress = Math.min(1, this.revealProgress + dt * 0.9);
          }
        }

        const isPulse = Boolean(this.telemetry.pulseActive || this.telemetry.processing);
        if (!this.isDragging) {
          if (this.targetRotation !== null && this.targetTilt !== null) {
            const dR = this.targetRotation - this.rotation;
            const dT = this.targetTilt - this.tilt;
            const step = Math.min(1, dt * 4.4);
            this.rotation += dR * step;
            this.tilt += dT * step;
            if (Math.abs(dR) < 0.004 && Math.abs(dT) < 0.004) {
              this.targetRotation = null;
              this.targetTilt = null;
            }
          } else {
            // Smooth inertia decay + continuous gentle auto-rotation
            const idleSpin = isPulse ? 0.22 : 0.092;
            this.rotation += (idleSpin + this.velRot) * dt;
            this.tilt = Math.max(-1.12, Math.min(1.12, this.tilt + this.velTilt * dt));
            const decay = Math.exp(-dt * 4.5);
            this.velRot *= decay;
            this.velTilt *= decay;
          }
        }

        // Smooth camera zoom glide
        const distSpeed = this.entranceProgress < 1 ? 3.2 : 7.0;
        this.camDist += (this.targetCamDist - this.camDist) * Math.min(1, dt * distSpeed);

        const desired = isPulse ? Math.max(this.targetEnergy, 0.72) : (this.targetEnergy * 0.35);
        this.energy += (desired - this.energy) * Math.min(1, dt * 8);

        this.renderFrame(now, dt);

        if (this.useSoftwarePacing || this.isSoftwareGl || this.isWebDriver) {
          this.rafId = null;
          const gl = this.threeState?.renderer?.getContext?.();
          if (gl && typeof gl.fenceSync === 'function') {
            const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
            gl.flush();
            const poll = () => {
              this.rafTimer = null;
              if (!this.isVisible || this.isEffectivelyHidden()) {
                try { if (sync) gl.deleteSync(sync); } catch {}
                return;
              }
              const st = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
              if (st === gl.UNSIGNALED) {
                this.rafTimer = setTimeout(poll, 8);
              } else {
                try { if (sync) gl.deleteSync(sync); } catch {}
                this.rafTimer = setTimeout(() => {
                  this.rafTimer = null;
                  if (this.isVisible && !this.isEffectivelyHidden()) {
                    this.rafId = requestAnimationFrame(tick);
                  }
                }, 110);
              }
            };
            this.rafTimer = setTimeout(poll, 8);
          } else {
            this.rafTimer = setTimeout(() => {
              this.rafTimer = null;
              if (this.isVisible && !this.isEffectivelyHidden()) {
                this.rafId = requestAnimationFrame(tick);
              }
            }, 140);
          }
        } else {
          this.rafId = requestAnimationFrame(tick);
        }
      };
      this.rafId = requestAnimationFrame(tick);
    }

    renderFrame(now, dt = 0.016) {
      if (this.threeState) {
        this.renderThree(now, dt);
      } else if (this.ctx2d) {
        this.renderCanvas2d(now);
      }
      const selected = GLOBAL_HUBS.find((h) => h.id === this.selectedHubId);
      if (selected && this.hubListener) {
        this.hubListener(selected, this.getHubScreenPos(selected));
      }
    }

    renderThree(now, dt) {
      const st = this.threeState;
      const THREE = this.three;
      if (!st || !THREE) return;

      st.globeGroup.rotation.y = this.rotation;
      st.globeGroup.rotation.x = this.tilt;
      if (st.cloudMesh && st.cloudMesh.visible) {
        st.cloudMesh.rotation.y += dt * 0.018;
      }
      st.globeGroup.scale.setScalar(this.globeScale);
      st.rimMesh.scale.setScalar(this.globeScale);
      st.atmosMesh.scale.setScalar(this.globeScale);
      st.camera.position.z = this.camDist;
      st.camera.position.y = this.camY;
      st.camera.lookAt(0, 0, 0);

      st.rimMat.uniforms.uPulse.value = this.energy;
      st.rimMat.uniforms.uReveal.value = this.revealProgress;
      st.atmosMat.uniforms.uPulse.value = this.energy;

      // Dynamic day/night terminator solar rotation & Moon orbital drift in OrbitTrack mode
      if (this.visualMode === 'orbittrack') {
        if (this.solarCycleAuto !== false) {
          this.solarAngleRad = ((this.solarAngleRad ?? 0.58) + dt * 0.022 * (this.solarCycleSpeed ?? 1)) % TAU;
        }
        const sa = this.solarAngleRad ?? 0.58;
        const sx = Math.cos(sa);
        const sz = Math.sin(sa);
        if (st.dayNightMat?.uniforms?.uSunDir) {
          st.dayNightMat.uniforms.uSunDir.value.set(sx, 0.24, sz).normalize();
        }
        if (st.airglowMesh?.material?.uniforms?.uSunDir) {
          st.airglowMesh.material.uniforms.uSunDir.value.set(sx, 0.24, sz).normalize();
        }
        if (st.keyLight) {
          st.keyLight.position.set(sx * 3.5, 1.1, sz * 3.5);
        }
        if (st.airglowMesh) st.airglowMesh.scale.setScalar(this.globeScale);
        if (st.moonGroup) {
          this.moonOrbitAngle = ((this.moonOrbitAngle ?? 2.35) + dt * 0.11) % TAU;
          const mA = this.moonOrbitAngle;
          const mIncl = st.moonInclRad ?? ((5.145 * Math.PI) / 180);
          const cosI = Math.cos(mIncl);
          const sinI = Math.sin(mIncl);
          const mR = (st.moonOrbitRadius ?? 3.35) * this.globeScale;
          const zFlat = Math.sin(mA) * mR;
          st.moonGroup.position.set(
            Math.cos(mA) * mR,
            zFlat * sinI,
            zFlat * cosI
          );
          if (st.moonMesh) st.moonMesh.rotation.y += dt * 0.055;
        }
        if (st.lunarOrbitRing) st.lunarOrbitRing.scale.setScalar(this.globeScale);
        // Live real constellation propagation (~2 Hz smooth orbital drift)
        const Cat = typeof window !== 'undefined' ? window.NexusSatelliteCatalogCore : null;
        if (Cat && st.constellationItems?.length && now - (this._lastSatPropAt || 0) > 450) {
          this._lastSatPropAt = now;
          const nowMs = Date.now();
          for (const item of st.constellationItems) {
            if (!item.marker.visible) continue;
            const p = Cat.propagateSatellite(item.sat, nowMs);
            item.marker.position.set(p.position3D.x, p.position3D.y, p.position3D.z);
            if (item.halo?.visible) item.halo.lookAt(st.camera.position);
          }
        }
      }

      const routeFade = this.entranceProgress < 1
        ? Math.min(1, Math.max(0.05, (this.entranceProgress - 0.14) * 1.4))
        : 1.0;
      if (st.packetMat) st.packetMat.opacity = 0.96 * routeFade;
      for (let r = 0; r < st.routeObjects.length; r++) {
        const strands = st.routeObjects[r].strands;
        for (let s = 0; s < strands.length; s++) {
          const item = strands[s];
          const baseOp = item.targetOpacity !== undefined ? item.targetOpacity : (item.isCenter ? 0.72 : 0.34);
          item.mat.opacity = baseOp * routeFade;
        }
      }

      // Update photon packets smoothly along every geodesic bundle (zero heap allocations)
      const attr = st.packetGeo.attributes.position;
      const scenario = this.getOutageScenario();
      const cutSet = new Set(scenario.corridors || []);
      const tmpPt = this._tmpPacketVec || new THREE.Vector3();
      for (let i = 0; i < st.packetList.length; i++) {
        const pk = st.packetList[i];
        const isCut = cutSet.has(pk.route.corridor);
        const isBypass = scenario.id !== 'normal' && !isCut && pk.route.type === 'cyan';
        const speedMul = isCut ? 0.18 : (isBypass ? 1.55 : 1.0) + this.energy * 0.65;
        pk.t = (pk.t + dt * pk.speed * speedMul) % 1;
        pk.curve.getPoint(pk.t, tmpPt);
        attr.setXYZ(i, tmpPt.x, tmpPt.y, tmpPt.z);
      }
      attr.needsUpdate = true;

      // Animate 3D outage crimson shockwave ripples
      if (st.faultGroup.visible) {
        const tSec = now * 0.0012;
        for (let r = 0; r < st.faultRings.length; r++) {
          const fr = st.faultRings[r];
          const cyc = (tSec + fr.phase) % 1;
          const scVal = 0.65 + cyc * 3.1;
          fr.ring.scale.set(scVal, scVal, 1);
          fr.mat.opacity = (1 - cyc) * 0.85;
        }
      }

      // Compute projected hub positions using pre-allocated vectors
      this._camDir.copy(st.camera.position).normalize();
      this.projectedHubs = [];

      for (const hm of st.hubMeshes) {
        const isSelected = hm.hub.id === this.selectedHubId;
        const scale = isSelected ? (1.45 + 0.25 * Math.sin(now * 0.005)) : 1.0;
        hm.halo.scale.set(scale, scale, 1);
        hm.haloMat.color.set(isSelected ? '#ff8b4d' : '#3ad5ff');
        hm.haloMat.opacity = isSelected ? 0.95 : 0.56;

        hm.beacon.getWorldPosition(this._worldPos);
        this._normVec.copy(this._worldPos).normalize();
        const visible = this._normVec.dot(this._camDir) > 0.14;
        this._projVec.copy(this._worldPos).project(st.camera);
        this.projectedHubs.push({
          id: hm.hub.id,
          hub: hm.hub,
          sx: (this._projVec.x + 1) * 0.5,
          sy: (-this._projVec.y + 1) * 0.5,
          visible,
        });
      }

      // Advance realistically scaled 3D ORBIT-02 satellite + motion-blur trail along orbital ring
      if (st.orbitTrackGroup && st.orbitTrackGroup.visible && st.orbitSatGroup) {
        st.orbitTrackGroup.scale.setScalar(this.globeScale);
        this.orbitAngle = (this.orbitAngle + dt * 0.14) % TAU;
        const r = st.orbitRadius || 1.29;
        const ox = Math.cos(this.orbitAngle) * r;
        const oz = Math.sin(this.orbitAngle) * r;
        st.orbitSatGroup.position.set(ox, 0, oz);
        st.orbitSatGroup.lookAt(0, 0, 0);
        // Align local -Y (telescope baffle + nadir scan beam) inward toward Earth and +Y (parabolic dish) outward
        st.orbitSatGroup.rotateX(-Math.PI / 2);
        if (st.orbitTrailMesh) {
          st.orbitTrailMesh.rotation.y = -this.orbitAngle - 0.85;
        }
      }

      st.renderer.render(st.scene, st.camera);

      // Project satellite world coordinates AFTER render so camera matrixWorldInverse & viewOffset match rendered frame
      if (st.orbitTrackGroup && st.orbitTrackGroup.visible && st.orbitSatGroup) {
        st.camera.updateMatrixWorld();
        st.camera.matrixWorldInverse.copy(st.camera.matrixWorld).invert();
        st.orbitSatGroup.updateWorldMatrix(true, false);
        st.orbitSatGroup.getWorldPosition(this._worldPos);
        this._projVec.copy(this._worldPos).project(st.camera);
        const satPos = {
          sx: (this._projVec.x + 1) * 0.5,
          sy: (-this._projVec.y + 1) * 0.5,
          visible: this._projVec.z >= -1 && this._projVec.z <= 1,
        };
        this.lastOrbitSatScreen = satPos;
        if (this.orbitSatListener) {
          this.orbitSatListener(satPos);
        }
      }
    }

    renderCanvas2d(now) {
      const ctx = this.ctx2d;
      if (!ctx || !this.canvas) return;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const cx = w * 0.5;
      const cy = h * 0.5 + (0.14 - this.camY) * h * 0.16;
      const R = Math.min(w, h) * 0.42 * this.globeScale;
      const cosT = Math.cos(this.tilt);
      const sinT = Math.sin(this.tilt);

      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.globalAlpha = Math.min(1, 0.18 + this.entranceProgress * 0.82);

      const halo = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.14);
      halo.addColorStop(0, 'rgba(42, 200, 255, 0)');
      halo.addColorStop(0.52, `rgba(58, 213, 255, ${0.48 + this.energy * 0.22})`);
      halo.addColorStop(1, 'rgba(18, 120, 220, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.14, 0, TAU);
      ctx.fill();

      const sg = ctx.createRadialGradient(cx - R * 0.28, cy - R * 0.35, R * 0.05, cx, cy, R);
      sg.addColorStop(0, '#0c1d38');
      sg.addColorStop(0.55, '#040a16');
      sg.addColorStop(1, '#02050c');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.clip();

      const project = (lonRad, cosLat, sinLat) => {
        const lon = lonRad + this.rotation;
        const x0 = cosLat * Math.sin(lon);
        const z0 = cosLat * Math.cos(lon);
        const y1 = sinLat * cosT - z0 * sinT;
        const z1 = sinLat * sinT + z0 * cosT;
        return { x: cx + x0 * R, y: cy - y1 * R, z: z1 };
      };

      for (const cont of PRECOMPUTED_CONTINENTS) {
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < cont.lonRads.length; i++) {
          const p = project(cont.lonRads[i], cont.cosLats[i], cont.sinLats[i]);
          if (p.z > -0.04) {
            if (!started) { ctx.moveTo(p.x, p.y); started = true; }
            else ctx.lineTo(p.x, p.y);
          } else started = false;
        }
        ctx.fillStyle = 'rgba(14, 30, 56, 0.78)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(72, 198, 245, 0.45)';
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      const scenario = this.getOutageScenario();
      const cutSet = new Set(scenario.corridors || []);
      const pktT = (now * 0.0005) % 1;

      this.projectedHubs = [];
      const hubPts = {};
      for (const hub of GLOBAL_HUBS) {
        const latR = hub.lat * DEG2RAD;
        const p = project(hub.lon * DEG2RAD, Math.cos(latR), Math.sin(latR));
        hubPts[hub.id] = p;
        this.projectedHubs.push({ id: hub.id, hub, sx: p.x / w, sy: p.y / h, visible: p.z > 0.1 });
      }

      ctx.globalCompositeOperation = 'lighter';
      for (let idx = 0; idx < BACKBONE_ROUTES.length; idx++) {
        const r = BACKBONE_ROUTES[idx];
        const a = hubPts[r.from];
        const b = hubPts[r.to];
        if (!a || !b || a.z < -0.1 || b.z < -0.1) continue;
        const isCut = cutSet.has(r.corridor);
        const stroke = isCut ? 'rgba(255, 58, 92, 0.8)' : (r.type === 'coral' ? 'rgba(255, 118, 72, 0.65)' : 'rgba(56, 212, 255, 0.62)');
        const mx = (a.x + b.x) * 0.5 + ((a.x + b.x) * 0.5 - cx) * 0.24;
        const my = (a.y + b.y) * 0.5 + ((a.y + b.y) * 0.5 - cy) * 0.24;
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(mx, my, b.x, b.y);
        ctx.stroke();

        const t = (pktT + idx * 0.17) % 1;
        const inv = 1 - t;
        const qx = inv * inv * a.x + 2 * inv * t * mx + t * t * b.x;
        const qy = inv * inv * a.y + 2 * inv * t * my + t * t * b.y;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(qx, qy, 2.4, 0, TAU);
        ctx.fill();
      }

      for (const ph of this.projectedHubs) {
        if (!ph.visible) continue;
        const p = hubPts[ph.id];
        const sel = ph.id === this.selectedHubId;
        ctx.fillStyle = sel ? '#ff8b52' : '#7ae8ff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, sel ? 4.2 : 2.6, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      ctx.strokeStyle = 'rgba(128, 232, 255, 0.86)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx, cy, R, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
      ctx.restore();
    }

    stop() {
      this.pauseLoop();
      window.removeEventListener('resize', this.onResize);
      document.removeEventListener('visibilitychange', this.onVisibility);
      if (this.canvas) {
        if (this._onPointerDown) this.canvas.removeEventListener('pointerdown', this._onPointerDown);
        if (this._onWheel) this.canvas.removeEventListener('wheel', this._onWheel);
        if (this._onContextLost) this.canvas.removeEventListener('webglcontextlost', this._onContextLost);
        if (this._onContextRestored) this.canvas.removeEventListener('webglcontextrestored', this._onContextRestored);
      }
      if (this._onPointerMove) window.removeEventListener('pointermove', this._onPointerMove);
      if (this._onPointerUp) {
        window.removeEventListener('pointerup', this._onPointerUp);
        window.removeEventListener('pointercancel', this._onPointerUp);
      }
      if (this.observer) {
        this.observer.disconnect();
        this.observer = null;
      }
      if (this.bodyClassObserver) {
        this.bodyClassObserver.disconnect();
        this.bodyClassObserver = null;
      }
      if (this.threeState) {
        const st = this.threeState;
        st.ownedTextures?.forEach((t) => { try { t.dispose(); } catch {} });
        st.nasaTextures?.forEach((t) => { try { t.dispose(); } catch {} });
        try { st.cloudTex?.dispose(); } catch {}
        try { st.spriteTex?.dispose(); } catch {}
        st.scene?.traverse((obj) => {
          if (obj.geometry) try { obj.geometry.dispose(); } catch {}
          if (obj.material) {
            if (Array.isArray(obj.material)) obj.material.forEach((m) => { try { m.dispose(); } catch {} });
            else try { obj.material.dispose(); } catch {}
          }
        });
        try { st.renderer?.dispose(); } catch {}
        this.threeState = null;
      }
    }
  }

  root.NexusEarthGlobe = NexusEarthGlobe;
}(window));
