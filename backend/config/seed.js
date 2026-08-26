// backend/config/seed.js
// RailFlow V2 — Database Seeder
// FIXED: Removed debug console.log statements (CRITICAL-01)
// FIXED: Eliminated duplicate file (was defined twice in codebase)

const Crossing      = require("../models/Crossing");
const ClosureEvent  = require("../models/ClosureEvent");
const TrainSchedule = require("../models/TrainSchedule");

// ── 64 real-world West Bengal level crossings ────────────────────

// Kolkata Urban Network (16 crossings)
const seedCrossings = [
  { crossingId:"KOL-001", location:"Ballygunge Level Crossing",     lat:22.5264, lng:88.3675, status:"OPEN",    avgClosureTime:150, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"KOL-002", location:"Tollygunge Level Crossing",     lat:22.4964, lng:88.3432, status:"CLOSED",  avgClosureTime:200, trafficLevel:"HIGH",   totalClosures:0 },
  { crossingId:"KOL-003", location:"Dum Dum Level Crossing",        lat:22.6350, lng:88.4200, status:"CLOSING", avgClosureTime:120, trafficLevel:"MEDIUM", totalClosures:0 },
  { crossingId:"KOL-004", location:"Howrah Level Crossing",         lat:22.5958, lng:88.2636, status:"OPEN",    avgClosureTime:180, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"KOL-005", location:"Park Street Level Crossing",    lat:22.5514, lng:88.3517, status:"OPEN",    avgClosureTime:90,  trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"KOL-006", location:"Behala Level Crossing",         lat:22.4994, lng:88.3145, status:"OPEN",    avgClosureTime:160, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"KOL-007", location:"Sealdah Level Crossing",        lat:22.5675, lng:88.3705, status:"CLOSED",  avgClosureTime:210, trafficLevel:"HIGH",   totalClosures:0 },
  { crossingId:"KOL-008", location:"Garia Level Crossing",          lat:22.4625, lng:88.3940, status:"OPEN",    avgClosureTime:140, trafficLevel:"MEDIUM", totalClosures:0 },
  { crossingId:"KOL-009", location:"Baranagar Level Crossing",      lat:22.6425, lng:88.3712, status:"OPEN",    avgClosureTime:175, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"KOL-010", location:"Sonarpur Level Crossing",       lat:22.4280, lng:88.4310, status:"CLOSING", avgClosureTime:130, trafficLevel:"MEDIUM", totalClosures:0 },
  { crossingId:"KOL-011", location:"Liluah Level Crossing",         lat:22.6120, lng:88.3290, status:"OPEN",    avgClosureTime:155, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"KOL-012", location:"Shyamnagar Level Crossing",     lat:22.8380, lng:88.3740, status:"OPEN",    avgClosureTime:190, trafficLevel:"MEDIUM", totalClosures:0 },
  { crossingId:"KOL-013", location:"Naihati Level Crossing",        lat:22.8930, lng:88.4220, status:"CLOSED",  avgClosureTime:220, trafficLevel:"HIGH",   totalClosures:0 },
  { crossingId:"KOL-014", location:"Barasat Level Crossing",        lat:22.7240, lng:88.4790, status:"OPEN",    avgClosureTime:145, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"KOL-015", location:"Maheshtala Level Crossing",     lat:22.4940, lng:88.2510, status:"OPEN",    avgClosureTime:135, trafficLevel:"MEDIUM", totalClosures:0 },
  { crossingId:"KOL-016", location:"Budge Budge Level Crossing",    lat:22.4690, lng:88.1840, status:"OPEN",    avgClosureTime:165, trafficLevel:"LOW",    totalClosures:0 },

  // Murshidabad District
  { crossingId:"WB-001", location:"Berhampore Level Crossing, Murshidabad",     lat:24.1065, lng:88.2534, status:"OPEN",    avgClosureTime:170, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"WB-002", location:"Jiaganj Level Crossing, Murshidabad",        lat:24.2280, lng:88.2740, status:"OPEN",    avgClosureTime:140, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"WB-003", location:"Azimganj Level Crossing, Murshidabad",       lat:24.2020, lng:88.2530, status:"CLOSED",  avgClosureTime:195, trafficLevel:"HIGH",   totalClosures:0 },
  { crossingId:"WB-004", location:"Lalgola Level Crossing, Murshidabad",        lat:24.4180, lng:88.1520, status:"OPEN",    avgClosureTime:125, trafficLevel:"LOW",    totalClosures:0 },

  // Nadia District
  { crossingId:"WB-005", location:"Krishnanagar Level Crossing, Nadia",         lat:23.4005, lng:88.5016, status:"OPEN",    avgClosureTime:155, trafficLevel:"MEDIUM", totalClosures:0 },
  { crossingId:"WB-006", location:"Ranaghat Level Crossing, Nadia",             lat:23.1780, lng:88.5590, status:"CLOSING", avgClosureTime:130, trafficLevel:"MEDIUM", totalClosures:0 },
  { crossingId:"WB-007", location:"Shantipur Level Crossing, Nadia",            lat:23.2510, lng:88.4400, status:"OPEN",    avgClosureTime:145, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"WB-008", location:"Kalyani Level Crossing, Nadia",              lat:22.9750, lng:88.4340, status:"OPEN",    avgClosureTime:160, trafficLevel:"MEDIUM", totalClosures:0 },

  // North 24 Parganas
  { crossingId:"WB-009", location:"Habra Level Crossing, North 24 Parganas",    lat:22.8370, lng:88.6530, status:"OPEN",    avgClosureTime:150, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"WB-010", location:"Bangaon Level Crossing, North 24 Parganas",  lat:23.0400, lng:88.8340, status:"CLOSED",  avgClosureTime:210, trafficLevel:"HIGH",   totalClosures:0 },
  { crossingId:"WB-011", location:"Basirhat Level Crossing, North 24 Parganas", lat:22.6580, lng:88.8720, status:"OPEN",    avgClosureTime:135, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"WB-012", location:"Ashoknagar Level Crossing, North 24 Parganas",lat:22.8400, lng:88.6200, status:"OPEN",  avgClosureTime:145, trafficLevel:"MEDIUM", totalClosures:0 },

  // South 24 Parganas
  { crossingId:"WB-013", location:"Diamond Harbour Level Crossing, South 24 Parganas",    lat:22.1916, lng:88.1899, status:"OPEN",    avgClosureTime:180, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"WB-014", location:"Lakshmikantapur Level Crossing, South 24 Parganas",    lat:22.0980, lng:88.2730, status:"CLOSING", avgClosureTime:155, trafficLevel:"MEDIUM", totalClosures:0 },
  { crossingId:"WB-015", location:"Canning Level Crossing, South 24 Parganas",            lat:22.3160, lng:88.6740, status:"OPEN",    avgClosureTime:130, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"WB-016", location:"Mathurapur Level Crossing, South 24 Parganas",         lat:22.0490, lng:88.3550, status:"OPEN",    avgClosureTime:140, trafficLevel:"LOW",    totalClosures:0 },

  // Hooghly District
  { crossingId:"WB-017", location:"Bandel Level Crossing, Hooghly",             lat:23.0220, lng:88.3680, status:"CLOSED",  avgClosureTime:200, trafficLevel:"HIGH",   totalClosures:0 },
  { crossingId:"WB-018", location:"Chinsurah Level Crossing, Hooghly",          lat:22.8970, lng:88.3900, status:"OPEN",    avgClosureTime:160, trafficLevel:"MEDIUM", totalClosures:0 },
  { crossingId:"WB-019", location:"Arambagh Level Crossing, Hooghly",           lat:22.8850, lng:87.7820, status:"OPEN",    avgClosureTime:145, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"WB-020", location:"Tarakeswar Level Crossing, Hooghly",         lat:22.8890, lng:88.0170, status:"OPEN",    avgClosureTime:155, trafficLevel:"LOW",    totalClosures:0 },

  // Bardhaman District
  { crossingId:"WB-021", location:"Bardhaman Level Crossing, Bardhaman",        lat:23.2324, lng:87.8615, status:"OPEN",    avgClosureTime:175, trafficLevel:"MEDIUM", totalClosures:0 },
  { crossingId:"WB-022", location:"Durgapur Level Crossing, Bardhaman",         lat:23.5204, lng:87.3119, status:"CLOSED",  avgClosureTime:230, trafficLevel:"HIGH",   totalClosures:0 },
  { crossingId:"WB-023", location:"Asansol Level Crossing, Bardhaman",          lat:23.6833, lng:86.9667, status:"OPEN",    avgClosureTime:185, trafficLevel:"MEDIUM", totalClosures:0 },
  { crossingId:"WB-024", location:"Kulti Level Crossing, Bardhaman",            lat:23.7330, lng:86.8450, status:"OPEN",    avgClosureTime:150, trafficLevel:"LOW",    totalClosures:0 },

  // Birbhum District
  { crossingId:"WB-025", location:"Suri Level Crossing, Birbhum",               lat:23.9140, lng:87.5340, status:"OPEN",    avgClosureTime:165, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"WB-026", location:"Bolpur Level Crossing, Birbhum",             lat:23.6690, lng:87.6900, status:"OPEN",    avgClosureTime:145, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"WB-027", location:"Rampurhat Level Crossing, Birbhum",          lat:24.1740, lng:87.7830, status:"CLOSING", avgClosureTime:155, trafficLevel:"MEDIUM", totalClosures:0 },

  // Bankura District
  { crossingId:"WB-028", location:"Bankura Level Crossing, Bankura",            lat:23.2324, lng:87.0733, status:"OPEN",    avgClosureTime:160, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"WB-029", location:"Bishnupur Level Crossing, Bankura",          lat:23.0760, lng:87.3180, status:"OPEN",    avgClosureTime:140, trafficLevel:"LOW",    totalClosures:0 },

  // Purulia District
  { crossingId:"WB-030", location:"Purulia Level Crossing, Purulia",            lat:23.3350, lng:86.3640, status:"OPEN",    avgClosureTime:170, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"WB-031", location:"Adra Level Crossing, Purulia",               lat:23.5020, lng:86.6940, status:"CLOSED",  avgClosureTime:195, trafficLevel:"HIGH",   totalClosures:0 },

  // Medinipur (East & West)
  { crossingId:"WB-032", location:"Kharagpur Level Crossing, West Medinipur",   lat:22.3460, lng:87.3240, status:"OPEN",    avgClosureTime:185, trafficLevel:"MEDIUM", totalClosures:0 },
  { crossingId:"WB-033", location:"Midnapore Level Crossing, West Medinipur",   lat:22.4230, lng:87.3190, status:"OPEN",    avgClosureTime:155, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"WB-034", location:"Haldia Level Crossing, East Medinipur",      lat:22.0610, lng:88.0580, status:"OPEN",    avgClosureTime:145, trafficLevel:"MEDIUM", totalClosures:0 },
  { crossingId:"WB-035", location:"Tamluk Level Crossing, East Medinipur",      lat:22.2820, lng:87.9200, status:"CLOSING", avgClosureTime:160, trafficLevel:"MEDIUM", totalClosures:0 },

  // Jalpaiguri & Darjeeling (North Bengal)
  { crossingId:"WB-036", location:"Jalpaiguri Level Crossing, Jalpaiguri",      lat:26.5450, lng:88.7180, status:"OPEN",    avgClosureTime:175, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"WB-037", location:"New Jalpaiguri Level Crossing, Jalpaiguri",  lat:26.7041, lng:88.3539, status:"CLOSED",  avgClosureTime:220, trafficLevel:"HIGH",   totalClosures:0 },
  { crossingId:"WB-038", location:"Siliguri Level Crossing, Darjeeling",        lat:26.7271, lng:88.3953, status:"OPEN",    avgClosureTime:200, trafficLevel:"MEDIUM", totalClosures:0 },
  { crossingId:"WB-039", location:"Kurseong Level Crossing, Darjeeling",        lat:26.8800, lng:88.2780, status:"OPEN",    avgClosureTime:165, trafficLevel:"LOW",    totalClosures:0 },

  // Cooch Behar & Alipurduar (Far North)
  { crossingId:"WB-040", location:"Cooch Behar Level Crossing, Cooch Behar",   lat:26.3220, lng:89.4450, status:"OPEN",    avgClosureTime:155, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"WB-041", location:"Alipurduar Level Crossing, Alipurduar",     lat:26.4877, lng:89.5283, status:"OPEN",    avgClosureTime:170, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"WB-042", location:"Mathabhanga Level Crossing, Cooch Behar",   lat:26.3520, lng:89.2240, status:"CLOSING", avgClosureTime:145, trafficLevel:"MEDIUM", totalClosures:0 },

  // Malda District
  { crossingId:"WB-043", location:"Malda Town Level Crossing, Malda",          lat:25.0108, lng:88.1409, status:"OPEN",    avgClosureTime:160, trafficLevel:"MEDIUM", totalClosures:0 },
  { crossingId:"WB-044", location:"Old Malda Level Crossing, Malda",           lat:25.0190, lng:88.1350, status:"OPEN",    avgClosureTime:140, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"WB-045", location:"Gazole Level Crossing, Malda",              lat:24.9780, lng:88.0410, status:"CLOSED",  avgClosureTime:185, trafficLevel:"HIGH",   totalClosures:0 },

  // Dinajpur & Uttar Dinajpur
  { crossingId:"WB-046", location:"Balurghat Level Crossing, Dakshin Dinajpur", lat:25.2190, lng:88.7680, status:"OPEN",    avgClosureTime:150, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"WB-047", location:"Raiganj Level Crossing, Uttar Dinajpur",    lat:25.6210, lng:88.1240, status:"OPEN",    avgClosureTime:165, trafficLevel:"LOW",    totalClosures:0 },
  { crossingId:"WB-048", location:"Islampur Level Crossing, Uttar Dinajpur",   lat:26.2640, lng:88.1870, status:"OPEN",    avgClosureTime:145, trafficLevel:"LOW",    totalClosures:0 },
];

// Train schedules — feeds the "Train Schedule" admin module
const seedSchedules = [
  { trainNumber:"12343",  trainName:"Darjeeling Mail",         crossingIds:["KOL-009","KOL-012","KOL-013"], scheduledTime:"23:50", direction:"UP",   type:"Mail/Express", status:"On Time"  },
  { trainNumber:"13007",  trainName:"Udyan Abha Toofan Exp",  crossingIds:["KOL-014","KOL-013","KOL-012"], scheduledTime:"22:05", direction:"UP",   type:"Express",      status:"On Time"  },
  { trainNumber:"12343A", trainName:"Howrah-Bardhaman Local", crossingIds:["KOL-004","KOL-011","KOL-003"], scheduledTime:"08:15", direction:"UP",   type:"Local",        status:"Delayed"  },
  { trainNumber:"30053",  trainName:"Sealdah-Lakshmikantapur",crossingIds:["KOL-007","KOL-002","KOL-010"], scheduledTime:"09:40", direction:"DOWN", type:"Local",        status:"On Time"  },
  { trainNumber:"12342",  trainName:"Coalfield Express",       crossingIds:["KOL-001","KOL-005","KOL-007"], scheduledTime:"14:20", direction:"DOWN", type:"Express",      status:"On Time"  },
  { trainNumber:"31827",  trainName:"Budge Budge Local",       crossingIds:["KOL-016","KOL-015","KOL-006"], scheduledTime:"17:55", direction:"DOWN", type:"Local",        status:"On Time"  },
  { trainNumber:"12302",  trainName:"New Delhi Rajdhani",      crossingIds:["KOL-004","KOL-011","KOL-009"], scheduledTime:"16:50", direction:"UP",   type:"Rajdhani",     status:"On Time"  },
  { trainNumber:"13147",  trainName:"Uttar Banga Express",     crossingIds:["KOL-003","KOL-009","KOL-012","KOL-013"], scheduledTime:"19:40", direction:"UP", type:"Express", status:"Delayed" },
];

const generateFakeHistory = () => {
  const events = [];
  const now    = Date.now();
  const ids    = seedCrossings.map(c => c.crossingId);

  ids.forEach(id => {
    const count = 8 + Math.floor(Math.random() * 8);
    for (let i = 0; i < count; i++) {
      const hoursAgo = Math.random() * 24;
      events.push({
        crossingId:      id,
        status:          ["OPEN","CLOSING","CLOSED"][Math.floor(Math.random() * 3)],
        closureDuration: Math.floor(60 + Math.random() * 200),
        timestamp:       new Date(now - hoursAgo * 3600 * 1000),
      });
    }
  });
  return events;
};

const seedDatabase = async () => {
  try {
    const existing = await Crossing.countDocuments();
    if (existing === 0) {
      await Crossing.insertMany(seedCrossings);
      console.log(`🌱  Seeded ${seedCrossings.length} crossings`);
      const history = generateFakeHistory();
      await ClosureEvent.insertMany(history);
      console.log(`📊  Seeded ${history.length} historical closure events`);
    } else {
      console.log(`ℹ️   Crossings already seeded (${existing} found) — skipping`);
    }

    const existingSchedules = await TrainSchedule.countDocuments();
    if (existingSchedules === 0) {
      await TrainSchedule.insertMany(seedSchedules);
      console.log(`🚆  Seeded ${seedSchedules.length} train schedules`);
    } else {
      console.log(`ℹ️   Train schedules already seeded (${existingSchedules} found) — skipping`);
    }
  } catch (err) {
    console.error("❌  Seed error:", err.message);
  }
};

module.exports = seedDatabase;