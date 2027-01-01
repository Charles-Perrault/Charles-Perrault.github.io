// Auto-generated clean-room Mini Motorways simulator & motion bundle for /neats/ isolated replay stage.
// Zero proprietary assets or code; compiled via node:module stripTypeScriptTypes from read-only clean-room sources.

// --- SOURCE: rng.ts ---
/**
 * Deterministic seeded PRNG (Mulberry32) with serializable state.
 * Guarantees identical sequences across platforms and replays.
 */
export class SeededRng {
          state        ;

  constructor(seed        ) {
    this.state = seed >>> 0;
  }

  /** Returns a float in [0, 1). */
  next()         {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Returns an integer in [0, maxExclusive). */
  nextInt(maxExclusive        )         {
    if (maxExclusive <= 0) {
      throw new Error(`maxExclusive must be > 0, got ${maxExclusive}`);
    }
    return Math.floor(this.next() * maxExclusive);
  }

  /** Returns true with probability p in [0, 1]. */
  chance(p        )          {
    if (p <= 0) return false;
    if (p >= 1) return true;
    return this.next() < p;
  }

  getState()         {
    return this.state >>> 0;
  }

  setState(state        )       {
    this.state = state >>> 0;
  }
}

/**
 * Deterministic FNV-1a 32-bit hash encoded as 8-character lowercase hex.
 * Used to verify bit-for-bit identical replay states.
 */
export function fnv1aHex(input        )         {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}


// --- SOURCE: grid.ts ---
             
           
            
           
           
           
              
          
          
                    

export const ORTHOGONAL_DELTAS                       = [
  { x: 0, y: -1 }, // N
  { x: 1, y: 0 },  // E
  { x: 0, y: 1 },  // S
  { x: -1, y: 0 }, // W
];

export const DEFAULT_ROAD_SPECS                             = {
  dirt: {
    tier: "dirt",
    buildCost: 5,
    upkeepPerMinute: 0,
    baseTravelTicks: 4,
    maxOccupancy: 2,
    dischargePerTick: 1,
  },
  street: {
    tier: "street",
    buildCost: 10,
    upkeepPerMinute: 1,
    baseTravelTicks: 3,
    maxOccupancy: 3,
    dischargePerTick: 1,
  },
  avenue: {
    tier: "avenue",
    buildCost: 25,
    upkeepPerMinute: 3,
    baseTravelTicks: 2,
    maxOccupancy: 6,
    dischargePerTick: 2,
  },
  highway: {
    tier: "highway",
    buildCost: 50,
    upkeepPerMinute: 6,
    baseTravelTicks: 1,
    maxOccupancy: 10,
    dischargePerTick: 3,
  },
};

export function tileKey(pos           )          {
  return `${pos.x},${pos.y}`;
}

export function edgeKey(from           , to           )          {
  return `${from.x},${from.y}->${to.x},${to.y}`;
}

export function coordsEqual(a           , b           )          {
  return a.x === b.x && a.y === b.y;
}

export function manhattan(a           , b           )         {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export class RoadGrid {
           width        ;
           height        ;
                   tiles            ;
                   buildings                        = new Map();
          _graphVersion = 1;

  constructor(width        , height        ) {
    if (width <= 0 || height <= 0) {
      throw new Error(`Grid dimensions must be positive, got ${width}x${height}`);
    }
    this.width = width;
    this.height = height;
    this.tiles = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        this.tiles.push({
          pos: { x, y },
          terrain: "plain",
          road: null,
          buildingId: null,
        });
      }
    }
  }

  get graphVersion()         {
    return this._graphVersion;
  }

  inBounds(pos           )          {
    return pos.x >= 0 && pos.x < this.width && pos.y >= 0 && pos.y < this.height;
  }

  getTile(pos           )                  {
    if (!this.inBounds(pos)) return null;
    return this.tiles[pos.y * this.width + pos.x];
  }

  allTiles()                      {
    return this.tiles;
  }

  getBuilding(id        )                       {
    return this.buildings.get(id);
  }

  getBuildingAt(pos           )                       {
    const tile = this.getTile(pos);
    if (!tile || !tile.buildingId) return undefined;
    return this.buildings.get(tile.buildingId);
  }

  allBuildings()             {
    return Array.from(this.buildings.values()).sort((a, b) =>
      a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
    );
  }

  setTerrain(pos           , terrain             )                                   {
    const tile = this.getTile(pos);
    if (!tile) return { ok: false, reason: "out_of_bounds" };
    if (terrain !== "plain" && (tile.road !== null || tile.buildingId !== null)) {
      return { ok: false, reason: "tile_occupied" };
    }
    tile.terrain = terrain;
    return { ok: true };
  }

  placeRoad(pos           , tier          , tick        )                                   {
    const tile = this.getTile(pos);
    if (!tile) return { ok: false, reason: "out_of_bounds" };
    if (tile.terrain !== "plain") return { ok: false, reason: "terrain_blocked" };
    if (tile.buildingId !== null) return { ok: false, reason: "tile_has_building" };
    if (tile.road !== null) return { ok: false, reason: "road_already_exists" };

    tile.road = { pos: { x: pos.x, y: pos.y }, tier, builtAtTick: tick };
    this._graphVersion++;
    return { ok: true };
  }

  upgradeRoad(pos           , tier          )                                                            {
    const tile = this.getTile(pos);
    if (!tile) return { ok: false, reason: "out_of_bounds" };
    if (!tile.road) return { ok: false, reason: "no_road" };
    if (tile.road.tier === tier) return { ok: false, reason: "same_tier" };

    const previousTier = tile.road.tier;
    tile.road.tier = tier;
    this._graphVersion++;
    return { ok: true, previousTier };
  }

  deleteRoad(pos           )                                                           {
    const tile = this.getTile(pos);
    if (!tile) return { ok: false, reason: "out_of_bounds" };
    if (!tile.road) return { ok: false, reason: "no_road" };

    const removedTier = tile.road.tier;
    tile.road = null;
    this._graphVersion++;
    return { ok: true, removedTier };
  }

  addBuilding(building          )                                   {
    const tile = this.getTile(building.pos);
    if (!tile) return { ok: false, reason: "out_of_bounds" };
    if (tile.terrain !== "plain") return { ok: false, reason: "terrain_blocked" };
    if (tile.road !== null) return { ok: false, reason: "tile_has_road" };
    if (tile.buildingId !== null) return { ok: false, reason: "tile_has_building" };
    if (this.buildings.has(building.id)) return { ok: false, reason: "duplicate_building_id" };

    this.buildings.set(building.id, building);
    tile.buildingId = building.id;
    this._graphVersion++;
    return { ok: true };
  }

  removeBuilding(id        )                                   {
    const existing = this.buildings.get(id);
    if (!existing) return { ok: false, reason: "building_not_found" };
    const tile = this.getTile(existing.pos);
    if (tile) tile.buildingId = null;
    this.buildings.delete(id);
    this._graphVersion++;
    return { ok: true };
  }

  /**
   * Returns valid outgoing neighbors from `pos` for pathfinding.
   * Intermediate nodes must be roads; `goalKey` may be a building.
   */
  getTraversableNeighbors(pos           , goalKey         )              {
    const current = this.getTile(pos);
    if (!current) return [];
    const currentIsBuilding = current.buildingId !== null;
    const currentIsRoad = current.road !== null;
    if (!currentIsRoad && !currentIsBuilding) return [];

    const result              = [];
    for (const d of ORTHOGONAL_DELTAS) {
      const nextPos            = { x: pos.x + d.x, y: pos.y + d.y };
      const nextTile = this.getTile(nextPos);
      if (!nextTile) continue;
      if (nextTile.road !== null) {
        result.push(nextPos);
      } else if (nextTile.buildingId !== null && tileKey(nextPos) === goalKey && currentIsRoad) {
        // Buildings can only be entered from an adjacent road tile (not building-to-building).
        result.push(nextPos);
      }
    }
    return result;
  }

  /**
   * Returns the governing road tier for a directed edge (from -> to).
   * Uses destination road tier when entering a road, or source road tier when entering a building.
   */
  getEdgeRoadTier(from           , to           )                  {
    if (manhattan(from, to) !== 1) return null;
    const fromTile = this.getTile(from);
    const toTile = this.getTile(to);
    if (!fromTile || !toTile) return null;

    if (fromTile.road && toTile.road) {
      return toTile.road.tier;
    }
    if (fromTile.buildingId && toTile.road) {
      return toTile.road.tier;
    }
    if (fromTile.road && toTile.buildingId) {
      return fromTile.road.tier;
    }
    return null;
  }

  /**
   * Returns all currently valid directed edges in deterministic order.
   */
  getActiveDirectedEdges()                                                                          {
    const edges                                                                          = [];
    for (const tile of this.tiles) {
      if (!tile.road && !tile.buildingId) continue;
      for (const d of ORTHOGONAL_DELTAS) {
        const to            = { x: tile.pos.x + d.x, y: tile.pos.y + d.y };
        const tier = this.getEdgeRoadTier(tile.pos, to);
        if (tier !== null) {
          edges.push({
            key: edgeKey(tile.pos, to),
            from: tile.pos,
            to,
            tier,
          });
        }
      }
    }
    return edges;
  }
}


// --- SOURCE: miniMotorways.ts ---

// -----------------------------------------------------------------------------
// Clean-Room Mini Motorways (Los Angeles) Types & Public Reference Constants
// Derived strictly from public observations of ordinary Mini Motorways gameplay.
// -----------------------------------------------------------------------------

                                                                    

                                                            

                                                     

                                                                                  

                                
                        
                                   
                               
                                       
                                
                              
                               
                                     
                                     
                                  
                               
                                                                          
 

                                                  

                                             

                           
              
            
            
                
                   
                 

                                            
                                  
                             
                                    
 

export function getTrafficLightSignalState(tickCount        , pos           )                            {
  const safeTick = Number.isFinite(tickCount) ? Math.floor(tickCount) : 0;
  const safeX = Number.isFinite(pos.x) ? Math.floor(pos.x) : 0;
  const safeY = Number.isFinite(pos.y) ? Math.floor(pos.y) : 0;
  const shifted = safeTick + (safeX + safeY) * 3;
  const phaseIndex = Math.floor(shifted / 6);
  const phaseTick = ((shifted % 6) + 6) % 6;
  const greenAxis              = ((phaseIndex % 2) + 2) % 2 === 0 ? "EW" : "NS";
  return { greenAxis, phaseTick, isTransitioning: phaseTick === 5 };
}

export const MM_DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]         ;
                                                      

                              
                    
                  
                   
                    
                      
                        
 

                                
                      
                               
                        
                                      
                                                                                                
                               
                             
                                    
 

                                             
                      
                          
                               
                              
                                               
                            
 

                                          
                                
                                      
                                    
                                                      
                                 
                                                     
 

                                  
                              
                             
                               
                             
                         
 

                          
                      
                 
                          
                                 
                           
                        
                                     
 

                                
                      
                 
                          
                                 
                            
                      
                       
                                      
                                      
                            
                      
                           
                                     
                                                    
 

                             
                      
                  
                
                               
                          
                        
 

                        
                      
                           
                                 
                 
                                               
                     
                     
                            
                          
                              
                                 
 

                                   
                        
                                         
                      
                          
                          
                                              
                                                             
 

                                  
                                              
                                              
                                           
                                          
                                   
                                 
                                 
                                                     
                                       
                                     
                              
                                               
                                               
                                          
                                 
 

                                    
                      
                        
                         
                          
                               
                                        
                                          
                                         
                                                                                                     
                                                      
                                                        
                                     
                                                                                               
                                                      
                                                   
 

                                 
                                                            
                                                                             
                                                             
                                                              
                                                              
                                                                                         
                                                                                                             
                                                             
                                                                  
                                                                   
                                                                     
                                                                      
                                                                                                         
                                                                    
                                                                                             
     
                                            
                              
                              
                                                  
     
     
                                                  
                              
                              
                                          
                                                  
     
                                                                                                
     
                                                  
                          
                              
                                                  
     
                                                                      
                                                                         
                                             
                              

                                            
                       
                           
                                       
 

                                    
                          
                              
                            
                              
                               
                                  
                                    
                             
                                   
                                 
                                     
                              
 

                                   
                      
                           
                                 
                          
                                                        
                           
                         
                            
 

                                   
                            
                         
                            
                        
                        
                        
                        
                                  
                              
 

                                           
                           
                        
                        
                            
                              
                         
                         
                          
                                  
                                               
                                      
                                                  
                                            
                                             
                                                                                     
                                 
                                  
                                             
                                  
                                                   
                                                                  
                             
                                              
                             
 

                                   
                        
                                       
 

                                      
                            
                           
                        
                                 
                                       
                                                        
                                                
 

/**
 * Publicly observed ordinary-gameplay Los Angeles score/week milestones
 * used for clean-room divergence measurement (approximate ranges).
 */
export const PUBLIC_LA_REFERENCE_BENCHMARKS = {
  source: "Public ordinary gameplay observations of Mini Motorways (Los Angeles)",
  milestones: [
    { week: 1, approxScoreLow: 35, approxScoreHigh: 75, note: "Initial 2-color network (red + yellow)" },
    { week: 3, approxScoreLow: 170, approxScoreHigh: 320, note: "LA River crossings & 3rd/4th colors active" },
    { week: 5, approxScoreLow: 420, approxScoreHigh: 750, note: "Circle destination upgrades & motorway relief" },
    { week: 7, approxScoreLow: 800, approxScoreHigh: 1400, note: "Late-game LA congestion & multi-color crunch" },
  ],
  documentedApproximations: [
    "Exact internal pin-spawn curve and hidden RNG tables are not publicly observable; modeled with deterministic week-scaled pin cooldowns + seeded jitter.",
    "Continuous spline car kinematics and driveway entry micro-pauses are approximated by discrete tile/edge ticks with capacity and intersection delay penalties.",
    "Map zoom expansion is represented on a fixed 22x14 Los Angeles grid with progressive timed spawns across west/central/east-of-LA-River districts.",
    "Weekly Sunday upgrade card weights are approximated deterministically from public upgrade item pools (+20 roads + 1 motorway / 2 bridges / 1 roundabout / 2 traffic lights).",
  ],
}         ;

/**
 * Clean-room Los Angeles level fixture:
 * - Hollywood Hills (north edge), Santa Monica Bay coast (southwest), LA River (x=13..14).
 * - Timed multi-color house & destination spawns across Weeks 1-7.
 */
export const LOS_ANGELES_LEVEL                    = {
  id: "los_angeles",
  name: "Los Angeles",
  width: 22,
  height: 14,
  ticksPerDay: 20, // 140 ticks per week
  overcrowdingLimitTicks: 48,
  initialInventory: {
    roadTiles: 24,
    bridges: 2,
    motorways: 0,
    roundabouts: 0,
    trafficLights: 0,
  },
  terrainOverrides: [
    // Hollywood Hills (northern edge)
    { pos: { x: 4, y: 0 }, terrain: "hill" },
    { pos: { x: 5, y: 0 }, terrain: "hill" },
    { pos: { x: 6, y: 0 }, terrain: "hill" },
    { pos: { x: 7, y: 0 }, terrain: "hill" },
    { pos: { x: 8, y: 0 }, terrain: "hill" },
    { pos: { x: 9, y: 0 }, terrain: "hill" },
    // Santa Monica Bay (southwest coast)
    { pos: { x: 0, y: 11 }, terrain: "coast" },
    { pos: { x: 0, y: 12 }, terrain: "coast" },
    { pos: { x: 0, y: 13 }, terrain: "coast" },
    { pos: { x: 1, y: 12 }, terrain: "coast" },
    { pos: { x: 1, y: 13 }, terrain: "coast" },
    { pos: { x: 2, y: 13 }, terrain: "coast" },
    // LA River channel (east-central vertical/curving water channel; bridgeable)
    ...Array.from({ length: 14 }, (_, y) => ({
      pos: { x: y < 7 ? 13 : 14, y },
      terrain: "river"         ,
    })),
  ],
  initialSpawns: [
    // Week 1 starter pair (Red west-central)
    { tick: 0, kind: "house", id: "h_r1", color: "red", pos: { x: 4, y: 5 } },
    { tick: 0, kind: "house", id: "h_r2", color: "red", pos: { x: 5, y: 5 } },
    { tick: 0, kind: "destination", id: "d_r1", color: "red", pos: { x: 9, y: 5 } },
  ],
  scheduledSpawns: [
    // Week 1 mid: Yellow neighborhood (south-central)
    { tick: 35, kind: "house", id: "h_y1", color: "yellow", pos: { x: 4, y: 9 } },
    { tick: 45, kind: "house", id: "h_y2", color: "yellow", pos: { x: 5, y: 10 } },
    { tick: 35, kind: "destination", id: "d_y1", color: "yellow", pos: { x: 10, y: 9 } },
    { tick: 90, kind: "house", id: "h_r3", color: "red", pos: { x: 3, y: 4 } },

    // Week 2: Blue across LA River (forces bridge or motorway decisions!)
    { tick: 155, kind: "house", id: "h_b1", color: "blue", pos: { x: 8, y: 2 } },
    { tick: 165, kind: "house", id: "h_b2", color: "blue", pos: { x: 9, y: 2 } },
    { tick: 155, kind: "destination", id: "d_b1", color: "blue", pos: { x: 16, y: 3 } },
    { tick: 210, kind: "house", id: "h_y3", color: "yellow", pos: { x: 6, y: 11 } },
    { tick: 240, kind: "house", id: "h_r4", color: "red", pos: { x: 6, y: 3 } },

    // Week 3: Teal east-of-river + second Red destination across LA River
    { tick: 300, kind: "house", id: "h_t1", color: "teal", pos: { x: 17, y: 10 } },
    { tick: 310, kind: "house", id: "h_t2", color: "teal", pos: { x: 18, y: 10 } },
    { tick: 300, kind: "destination", id: "d_t1", color: "teal", pos: { x: 11, y: 11 } },
    { tick: 360, kind: "house", id: "h_b3", color: "blue", pos: { x: 10, y: 1 } },
    { tick: 390, kind: "destination", id: "d_r2", color: "red", pos: { x: 17, y: 6 } },
    { tick: 400, kind: "house", id: "h_r5", color: "red", pos: { x: 16, y: 8 } },

    // Week 4: Additional feeders & Purple downtown cluster
    { tick: 450, kind: "house", id: "h_y4", color: "yellow", pos: { x: 3, y: 8 } },
    { tick: 470, kind: "house", id: "h_t3", color: "teal", pos: { x: 19, y: 9 } },
    { tick: 500, kind: "house", id: "h_p1", color: "purple", pos: { x: 2, y: 2 } },
    { tick: 510, kind: "house", id: "h_p2", color: "purple", pos: { x: 2, y: 3 } },
    { tick: 500, kind: "destination", id: "d_p1", color: "purple", pos: { x: 11, y: 6 } },

    // Week 5+: Late-game reinforcement houses & second blue destination
    { tick: 600, kind: "house", id: "h_b4", color: "blue", pos: { x: 11, y: 2 } },
    { tick: 630, kind: "house", id: "h_r6", color: "red", pos: { x: 18, y: 5 } },
    { tick: 660, kind: "destination", id: "d_b2", color: "blue", pos: { x: 7, y: 7 } },
    { tick: 680, kind: "house", id: "h_p3", color: "purple", pos: { x: 3, y: 1 } },
    { tick: 740, kind: "house", id: "h_y5", color: "yellow", pos: { x: 8, y: 12 } },
    { tick: 800, kind: "house", id: "h_t4", color: "teal", pos: { x: 19, y: 11 } },
  ],
};

/**
 * Empirically calibrated Los Angeles level derived from permitted public gameplay trace
 * https://www.youtube.com/watch?v=GKqlRgPVmM4 (0:00-20:31 chapter, frames EV-02..EV-13).
 * Calibrated strictly on Weeks 1-2 (t=25s..212s); Weeks 3-5 (t=325s..555s) held out for validation.
 */
export const LOS_ANGELES_EMPIRICAL_PHYSICS                  = {
  baseSquarePinIntervalTicks: 22,
  baseCirclePinIntervalTicks: 13,
  initialPinCooldownTicks: 14,
  initialDestinationPins: 1,
  weekRampPerWeek: 0.09,
  minWeekFactor: 0.42,
  roadStepTicks: 1,
  uncontrolledIntersectionStepTicks: 2,
  roundaboutStepTicks: 1,
  motorwayStepTicks: 2,
  dwellTicks: 2,
  squareOvercrowdingThreshold: 7,
  circleOvercrowdingThreshold: 10,
  directedLaneQueueing: true,
  laneCapacity: 2,
};

export const LOS_ANGELES_LEGACY_PHYSICS                  = {
  baseSquarePinIntervalTicks: 13,
  baseCirclePinIntervalTicks: 9,
  initialPinCooldownTicks: 10,
  initialDestinationPins: 1,
  weekRampPerWeek: 0.08,
  minWeekFactor: 0.45,
  roadStepTicks: 2,
  uncontrolledIntersectionStepTicks: 3,
  roundaboutStepTicks: 1,
  motorwayStepTicks: 2,
  dwellTicks: 2,
  squareOvercrowdingThreshold: 6,
  circleOvercrowdingThreshold: 8,
};

function buildEmpiricalLaTerrain()                                                                  {
  const overrides                                                                  = [];
  const seen = new Set        ();
  const put = (x        , y        , terrain           ) => {
    const k = `${x},${y}`;
    if (seen.has(k)) return;
    seen.add(k);
    overrides.push({ pos: { x, y }, terrain });
  };

  // Northern Hollywood / Santa Monica Hills margin
  for (const x of [5, 6, 7, 8, 9, 10, 11, 18, 19, 20, 21]) put(x, 0, "hill");

  // Western Santa Monica Bay diagonal Pacific coastline wedge (EV-02..EV-13)
  const coastMaxXByRow                         = {
    2: 0, 3: 1, 4: 2, 5: 2, 6: 3, 7: 3, 8: 3, 9: 3, 10: 2, 11: 2, 12: 1, 13: 1, 14: 0, 15: 0,
  };
  for (const [ys, maxX] of Object.entries(coastMaxXByRow)) {
    const y = Number(ys);
    for (let x = 0; x <= maxX; x++) put(x, y, "coast");
  }

  // LA River channel: vertical N-S along x=16 (y=0..10), bending SW to harbor (y=11..15)
  for (let y = 0; y <= 10; y++) put(16, y, "river");
  put(15, 11, "river");
  put(14, 12, "river");
  put(13, 13, "river");
  put(12, 14, "river");
  put(11, 15, "river");

  // Far-eastern San Gabriel water margin revealed on Week 4-5 zoom-out (EV-12, EV-13)
  for (let y = 8; y <= 15; y++) put(25, y, "coast");
  for (let y = 13; y <= 15; y++) put(24, y, "coast");

  return overrides;
}

export const LOS_ANGELES_EMPIRICAL_LEVEL                    = {
  id: "los_angeles_empirical",
  name: "Los Angeles (GKqlRgPVmM4 Empirical Trace)",
  width: 26,
  height: 16,
  ticksPerDay: 20, // 20 ticks / 10.0s observed day = 2.0 ticks/s at 1x (140 ticks = 70.0s/week)
  realSecondsPerDay1x: 10.0,
  overcrowdingLimitTicks: 60,
  initialInventory: {
    roadTiles: 30,
    bridges: 2,
    motorways: 0,
    roundabouts: 0,
    trafficLights: 0,
  },
  terrainOverrides: buildEmpiricalLaTerrain(),
  physics: LOS_ANGELES_EMPIRICAL_PHYSICS,
  scriptedWeeklyUpgrades: [
    // EV-07 (t=103.02s, W1 Sun): Left = 2 Traffic Lights + 20 Roads; Right = 1 Roundabout + 20 Roads (Player chose Right)
    [
      { optionIndex: 0, roadTiles: 20, item: "traffic_light", itemCount: 2, label: "+20 Roads & 2 Traffic Lights" },
      { optionIndex: 1, roadTiles: 20, item: "roundabout", itemCount: 1, label: "+20 Roads & 1 Roundabout" },
    ],
    // EV-10 (t=212.0s, W2 Sun): Left = 30 Road tiles (Player chose Left); Right = 2 Traffic Lights + 20 Roads
    [
      { optionIndex: 0, roadTiles: 30, item: "roads_only", itemCount: 0, label: "+30 Road Tiles" },
      { optionIndex: 1, roadTiles: 20, item: "traffic_light", itemCount: 2, label: "+20 Roads & 2 Traffic Lights" },
    ],
  ],
  initialSpawns: [
    // EV-02 (t=30.0s, W1 Mon): Yellow-only startup — 2 Yellow houses west of LA River + 1 Yellow dest NW
    { tick: 0, kind: "house", id: "h_y1", color: "yellow", pos: { x: 14, y: 4 } },
    { tick: 0, kind: "house", id: "h_y2", color: "yellow", pos: { x: 14, y: 7 } },
    { tick: 0, kind: "destination", id: "d_y1", color: "yellow", pos: { x: 6, y: 5 } },
  ],
  scheduledSpawns: [
    // Week 1 mid (EV-04 t=65s Fri & EV-05 t=84s Sat): Red enters west-central & SW basin
    { tick: 75, kind: "house", id: "h_r1", color: "red", pos: { x: 11, y: 4 } },
    { tick: 75, kind: "destination", id: "d_r1", color: "red", pos: { x: 7, y: 11 } },
    { tick: 112, kind: "house", id: "h_r2", color: "red", pos: { x: 12, y: 7 } },

    // Week 2 (EV-09 t=210s W2 Sun -> 8H / 4D, Yellow + Red only, cross-river expansion)
    { tick: 155, kind: "destination", id: "d_y2", color: "yellow", pos: { x: 4, y: 7 } },
    { tick: 165, kind: "house", id: "h_y3", color: "yellow", pos: { x: 18, y: 5 } },
    { tick: 180, kind: "destination", id: "d_r2", color: "red", pos: { x: 19, y: 10 } },
    { tick: 195, kind: "house", id: "h_y4", color: "yellow", pos: { x: 18, y: 9 } },
    { tick: 205, kind: "house", id: "h_r3", color: "red", pos: { x: 9, y: 5 } },
    { tick: 235, kind: "house", id: "h_r4", color: "red", pos: { x: 9, y: 6 } },

    // Week 3 Withheld (EV-11 t=325s W3 Sun -> 12H / 6D, 3rd Red dest NE + Blue SE->NW cross-river)
    { tick: 295, kind: "destination", id: "d_r3", color: "red", pos: { x: 18, y: 3 } },
    { tick: 315, kind: "house", id: "h_r5", color: "red", pos: { x: 11, y: 9 } },
    { tick: 330, kind: "destination", id: "d_b1", color: "blue", pos: { x: 5, y: 3 } },
    { tick: 330, kind: "house", id: "h_b1", color: "blue", pos: { x: 20, y: 12 } },
    { tick: 350, kind: "house", id: "h_b2", color: "blue", pos: { x: 21, y: 13 } },
    { tick: 380, kind: "house", id: "h_b3", color: "blue", pos: { x: 9, y: 12 } },

    // Week 4 Withheld (EV-12 t=445s W4 Fri -> 13H / 7D, 2nd Blue dest NE Pasadena)
    { tick: 450, kind: "destination", id: "d_b2", color: "blue", pos: { x: 21, y: 4 } },
    { tick: 475, kind: "house", id: "h_b4", color: "blue", pos: { x: 10, y: 12 } },

    // Week 5 Withheld (EV-13 t=555s W5 Thu -> 18H / 7D, Yellow suburban wave west & east of river)
    { tick: 565, kind: "house", id: "h_y5", color: "yellow", pos: { x: 12, y: 8 } },
    { tick: 580, kind: "house", id: "h_y6", color: "yellow", pos: { x: 13, y: 8 } },
    { tick: 595, kind: "house", id: "h_y7", color: "yellow", pos: { x: 12, y: 10 } },
    { tick: 605, kind: "house", id: "h_y8", color: "yellow", pos: { x: 20, y: 5 } },
    { tick: 618, kind: "house", id: "h_y9", color: "yellow", pos: { x: 20, y: 8 } },

    // Week 6-7 post-trace continuation for full 7-week bot benchmarks
    { tick: 715, kind: "destination", id: "d_t1", color: "teal", pos: { x: 14, y: 11 } },
    { tick: 720, kind: "house", id: "h_t1", color: "teal", pos: { x: 22, y: 9 } },
    { tick: 745, kind: "house", id: "h_t2", color: "teal", pos: { x: 22, y: 10 } },
    { tick: 820, kind: "house", id: "h_r6", color: "red", pos: { x: 17, y: 2 } },
    { tick: 860, kind: "house", id: "h_b5", color: "blue", pos: { x: 22, y: 6 } },
  ],
};

const CARDINAL_DELTAS                                   = {
  N: { x: 0, y: -1 },
  E: { x: 1, y: 0 },
  S: { x: 0, y: 1 },
  W: { x: -1, y: 0 },
};

                        
                          
                     
                   
                     
                     
                         
                           
                   
                         
                       
                       
                            
 

                                          
                         
                                     
                                 
                                                        
                                         
                                       
                                               
 

                                                
                       
                   
                     
                       
                        
                            
                         
                             
                               
                                             
                                               
                                                 
                                               
                        
                            
                                           
                                  
     
                                          
 

                                    
                         
                              
                                
                                
                                    
                                      
                                    
                                   
                                  
                                       
     
                             
                                         
                                   
                         
                         
                             
                              
                                   
                                   
                                 
                             
                                 
                                   
                                 
                                                               
                                                                                      
                                         
                                                    
                                               
                                       
                                                        
                              
                                               
 

                                        
                        
                                
                              
                               
                               
                                                                          
 

export class MiniMotorwaysSim {
           level                   ;
           seed        ;
           challengeModifiers                                ;
           fullMechanicsEnabled         ;
           progressiveBoundsRequested         ;
  gameMode            ;
  spawnsPaused = false;
           expertLockDelayTicks = 20;
           expertMaxUpgradeWeeks = 8;
          lastExpertUpgrade                       = null;

                   rng           ;
                   tiles                ;
                   houses                       = new Map();
                   destinations                             = new Map();
                   motorways                          = new Map();
                   cars                     = new Map();
                   tileOccupancy                       = new Map();
                   actionLog                     = [];
                   deferredSpawns                     = [];
                   initialBaseBounds                                                            ;

          inventory             ;
          tickCount = 0;
          score = 0;
          nextCarSeq = 0;
          nextMotorwaySeq = 0;
          nextCreativeSeq = 0;
          nextEndlessMilestone = 30;
          lastPathfindExpansions = 0;
          spawnedIndex = 0;
          pendingUpgradeChoices                                            = null;
          gameOver = false;
          failedDestinationId                = null;
          budgetCash = 950;
                   budgetBankruptcyFloor = -50;
          budgetFarePerTrip = 14;
          budgetTotalRevenue = 0;
          budgetTotalCapex = 0;
          budgetTotalUpkeep = 0;
                   budgetCharterTripTarget = 160;
                   budgetCharterCashTarget = 400;
                   budgetCharterMinWeek = 4;
          budgetCharterWon = false;
          budgetOutcome                                                        = "active";

  constructor(options                          ) {
    this.level = options?.level ?? LOS_ANGELES_LEVEL;
    this.seed = (options?.seed ?? 1001) >>> 0;
    this.gameMode = options?.gameMode ?? "classic";
    this.challengeModifiers = options?.challengeModifiers ?? null;
    this.progressiveBoundsRequested = Boolean(options?.progressiveBounds);
    this.fullMechanicsEnabled = Boolean(
      options?.gameMode !== undefined ||
        options?.challengeModifiers !== undefined ||
        options?.enableFullMechanics ||
        options?.progressiveBounds ||
        (this.level.transitLines && this.level.transitLines.length > 0),
    );
    this.initialBaseBounds = this.computeInitialBaseBounds();
    this.rng = new SeededRng(this.seed);
    this.inventory = {
      roadTiles: this.level.initialInventory.roadTiles,
      bridges: this.level.initialInventory.bridges,
      tunnels: this.level.initialInventory.tunnels ?? 0,
      motorways: this.level.initialInventory.motorways,
      roundabouts: this.level.initialInventory.roundabouts,
      trafficLights: this.level.initialInventory.trafficLights,
      ...(this.challengeModifiers?.inventoryOverrides ?? {}),
    };
    if (this.gameMode === "creative") {
      this.spawnsPaused = true;
      this.topUpCreativeInventory();
    } else if (this.gameMode === "budget") {
      this.inventory = {
        roadTiles: Math.max(60, this.inventory.roadTiles),
        bridges: Math.max(4, this.inventory.bridges),
        tunnels: Math.max(3, this.inventory.tunnels ?? 0),
        motorways: Math.max(2, this.inventory.motorways),
        roundabouts: Math.max(2, this.inventory.roundabouts),
        trafficLights: Math.max(3, this.inventory.trafficLights),
        ...(this.challengeModifiers?.inventoryOverrides ?? {}),
      };
    }

    this.tiles = [];
    for (let y = 0; y < this.level.height; y++) {
      for (let x = 0; x < this.level.width; x++) {
        this.tiles.push({
          pos: { x, y },
          terrain: "land",
          hasRoad: false,
          hasBridge: false,
          hasTunnel: false,
          hasRoundabout: false,
          hasTrafficLight: false,
          hasRail: false,
          pendingDelete: false,
          spanItemCost: 0,
          placedAtTick: -1,
          buildingId: null,
        });
      }
    }

    for (const ov of this.level.terrainOverrides) {
      const t = this.getTile(ov.pos);
      if (t) t.terrain = ov.terrain;
    }

    for (const line of this.level.transitLines ?? []) {
      if (line.kind === "rail") {
        for (const p of line.path) {
          const t = this.getTile(p);
          if (t) t.hasRail = true;
        }
      }
    }

    if (this.gameMode !== "creative" || options?.creativeKeepInitialSpawns) {
      for (const sp of this.level.initialSpawns) {
        this.applySpawn(sp);
      }
    }
  }


          computeInitialBaseBounds()                                                             {
    const w = this.level.width;
    const h = this.level.height;
    const seeds = this.level.initialSpawns;
    if (seeds.length === 0) {
      const halfW = Math.max(5, Math.floor(w * 0.24));
      const halfH = Math.max(4, Math.floor(h * 0.28));
      const cx = Math.floor(w * 0.5);
      const cy = Math.floor(h * 0.5);
      return {
        minX: Math.max(0, cx - halfW),
        maxX: Math.min(w - 1, cx + halfW),
        minY: Math.max(0, cy - halfH),
        maxY: Math.min(h - 1, cy + halfH),
      };
    }
    let sMinX = w - 1;
    let sMaxX = 0;
    let sMinY = h - 1;
    let sMaxY = 0;
    for (const sp of seeds) {
      sMinX = Math.min(sMinX, sp.pos.x);
      sMaxX = Math.max(sMaxX, sp.pos.x);
      sMinY = Math.min(sMinY, sp.pos.y);
      sMaxY = Math.max(sMaxY, sp.pos.y);
    }
    let minX = Math.max(0, sMinX - 2);
    let maxX = Math.min(w - 1, sMaxX + 2);
    let minY = Math.max(0, sMinY - 2);
    let maxY = Math.min(h - 1, sMaxY + 4);
    const minSpanX = Math.min(w, Math.max(10, Math.ceil(w * 0.46)));
    const minSpanY = Math.min(h, Math.max(8, Math.ceil(h * 0.56)));
    while (maxX - minX + 1 < minSpanX && (minX > 0 || maxX < w - 1)) {
      if (minX > 0) minX--;
      if (maxX - minX + 1 < minSpanX && maxX < w - 1) maxX++;
    }
    while (maxY - minY + 1 < minSpanY && (minY > 0 || maxY < h - 1)) {
      if (maxY < h - 1) maxY++;
      if (maxY - minY + 1 < minSpanY && minY > 0) minY--;
    }
    return { minX, maxX, minY, maxY };
  }

  isProgressiveBoundsActive()          {
    return this.progressiveBoundsRequested && (this.gameMode === "classic" || this.gameMode === "budget");
  }

  getPlayableBounds()                   {
    const w = this.level.width;
    const h = this.level.height;
    const totalTiles = w * h;
    const maxStage = 4;
    if (!this.isProgressiveBoundsActive()) {
      return {
        enabled: false,
        stage: maxStage,
        maxStage,
        minX: 0,
        maxX: w - 1,
        minY: 0,
        maxY: h - 1,
        buildableTiles: totalTiles,
        totalTiles,
      };
    }
    const stage = Math.min(maxStage, Math.max(this.week - 1, Math.floor(this.score / 25)));
    if (stage >= maxStage) {
      return {
        enabled: true,
        stage: maxStage,
        maxStage,
        minX: 0,
        maxX: w - 1,
        minY: 0,
        maxY: h - 1,
        buildableTiles: totalTiles,
        totalTiles,
      };
    }
    const growX = stage * 3;
    const growY = stage * 2;
    const minX = Math.max(0, this.initialBaseBounds.minX - growX);
    const maxX = Math.min(w - 1, this.initialBaseBounds.maxX + growX);
    const minY = Math.max(0, this.initialBaseBounds.minY - growY);
    const maxY = Math.min(h - 1, this.initialBaseBounds.maxY + growY);
    const buildableTiles = (maxX - minX + 1) * (maxY - minY + 1);
    const allUnlocked = minX === 0 && maxX === w - 1 && minY === 0 && maxY === h - 1;
    return {
      enabled: true,
      stage: allUnlocked ? maxStage : stage,
      maxStage,
      minX,
      maxX,
      minY,
      maxY,
      buildableTiles,
      totalTiles,
    };
  }

  isWithinPlayableBounds(pos           )          {
    if (!this.isProgressiveBoundsActive()) return true;
    const b = this.getPlayableBounds();
    return pos.x >= b.minX && pos.x <= b.maxX && pos.y >= b.minY && pos.y <= b.maxY;
  }

          flushDeferredSpawns()       {
    if (this.deferredSpawns.length === 0) return;
    for (let i = 0; i < this.deferredSpawns.length; ) {
      const sp = this.deferredSpawns[i] ;
      if (!this.isProgressiveBoundsActive() || this.isWithinPlayableBounds(sp.pos)) {
        this.deferredSpawns.splice(i, 1);
        this.applySpawn(sp);
      } else {
        i++;
      }
    }
  }

          topUpCreativeInventory()       {
    this.inventory = {
      roadTiles: 999,
      bridges: 999,
      tunnels: 999,
      motorways: 999,
      roundabouts: 999,
      trafficLights: 999,
    };
  }

  isTilePermanent(t              )          {
    if (!t.hasRoad || t.placedAtTick < 0) return false;
    if (this.gameMode !== "expert" && !this.challengeModifiers?.permanentRoads) return false;
    return this.tickCount - t.placedAtTick >= this.expertLockDelayTicks;
  }

  isMotorwayPermanent(m            )          {
    if (this.gameMode !== "expert" && !this.challengeModifiers?.permanentRoads) return false;
    return this.tickCount - m.builtAtTick >= this.expertLockDelayTicks;
  }

  get tick()         {
    return this.tickCount;
  }

  get currentScore()         {
    return this.score;
  }

  get isGameOver()          {
    return this.gameOver;
  }

  get week()         {
    return Math.floor(this.tickCount / (this.level.ticksPerDay * 7)) + 1;
  }

  get dayIndex()         {
    return Math.floor(this.tickCount / this.level.ticksPerDay) % 7;
  }

  getTile(pos           )                      {
    if (pos.x < 0 || pos.x >= this.level.width || pos.y < 0 || pos.y >= this.level.height) {
      return null;
    }
    return this.tiles[pos.y * this.level.width + pos.x];
  }

  // ---------------------------------------------------------------------------
  // Bot & UI Action API
  // ---------------------------------------------------------------------------

  computeDailyBudgetUpkeep()         {
    let roadCount = 0;
    let spanCount = 0;
    let rbCount = 0;
    let tlCount = 0;
    for (const t of this.tiles) {
      if (!t.hasRoad || t.pendingDelete) continue;
      if (t.hasBridge || t.hasTunnel) spanCount++;
      else roadCount++;
      if (t.hasRoundabout) rbCount++;
      if (t.hasTrafficLight) tlCount++;
    }
    let mwCount = 0;
    for (const m of this.motorways.values()) {
      if (!m.pendingDelete) mwCount++;
    }
    return 6 + Math.floor(roadCount * 0.5) + spanCount * 2 + rbCount * 4 + tlCount * 2 + mwCount * 6;
  }

  getBudgetState()                            {
    if (this.gameMode !== "budget") return undefined;
    return {
      cash: this.budgetCash,
      bankruptcyFloor: this.budgetBankruptcyFloor,
      farePerTrip: this.budgetFarePerTrip,
      dailyUpkeepEstimate: this.computeDailyBudgetUpkeep(),
      totalRevenue: this.budgetTotalRevenue,
      totalCapex: this.budgetTotalCapex,
      totalUpkeep: this.budgetTotalUpkeep,
      charterTripTarget: this.budgetCharterTripTarget,
      charterCashTarget: this.budgetCharterCashTarget,
      charterMinWeek: this.budgetCharterMinWeek,
      charterWon: this.budgetCharterWon,
      outcome: this.budgetOutcome,
    };
  }

          canAffordBudgetCapex(cost        )          {
    if (this.gameMode !== "budget") return true;
    return this.budgetCash - cost >= this.budgetBankruptcyFloor;
  }

          spendBudgetCapex(cost        )          {
    if (this.gameMode !== "budget") return true;
    if (this.budgetCash - cost < this.budgetBankruptcyFloor) return false;
    this.budgetCash -= cost;
    this.budgetTotalCapex += cost;
    return true;
  }

          refundBudgetCapex(refund        )       {
    if (this.gameMode !== "budget") return;
    this.budgetCash += refund;
  }

  getObservation()                           {
    const tiles                      = this.tiles.map((t) => {
      const occ = this.tileOccupancy.get(tileKey(t.pos)) ?? 0;
      const cap = this.getTileCapacity(t);
      return {
        pos: { x: t.pos.x, y: t.pos.y },
        terrain: t.terrain,
        hasRoad: t.hasRoad,
        hasBridge: t.hasBridge,
        hasTunnel: t.hasTunnel,
        hasRoundabout: t.hasRoundabout,
        hasTrafficLight: t.hasTrafficLight,
        hasRail: t.hasRail,
        pendingDelete: t.pendingDelete,
        isPermanent: this.isTilePermanent(t),
        buildingId: t.buildingId,
        congestion: cap > 0 ? Math.min(1, occ / cap) : 0,
      };
    });

    const houses = Array.from(this.houses.values())
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .map((h) => ({ ...h, pos: { ...h.pos } }));

    const destinations = Array.from(this.destinations.values())
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .map((d) => ({ ...d, pos: { ...d.pos } }));

    const motorways = Array.from(this.motorways.values())
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .map((m) => ({
        ...m,
        from: { ...m.from },
        to: { ...m.to },
        isPermanent: this.isMotorwayPermanent(m),
      }));

    const cars                     = Array.from(this.cars.values())
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .map((c) => {
        const from = c.route[c.routeIndex] ?? c.route[0] ?? { x: 0, y: 0 };
        const to = c.route[Math.min(c.routeIndex + 1, c.route.length - 1)] ?? from;
        const progress =
          c.phase === "dwelling"
            ? 1
            : c.stepTravelTicks > 0
              ? Math.min(1, c.stepProgressTicks / c.stepTravelTicks)
              : 1;
        return {
          id: c.id,
          houseId: c.houseId,
          destinationId: c.destinationId,
          color: c.color,
          phase: c.phase,
          from: { x: from.x, y: from.y },
          to: { x: to.x, y: to.y },
          progress,
        };
      });

    return {
      levelId: this.level.id,
      tick: this.tickCount,
      week: this.week,
      dayIndex: this.dayIndex,
      dayName: MM_DAY_NAMES[this.dayIndex],
      score: this.score,
      width: this.level.width,
      height: this.level.height,
      inventory: { ...this.inventory },
      tiles,
      houses,
      destinations,
      motorways,
      cars,
      pendingUpgradeChoices: this.pendingUpgradeChoices
        ? [{ ...this.pendingUpgradeChoices[0] }, { ...this.pendingUpgradeChoices[1] }]
        : null,
      gameMode: this.gameMode,
      ...(this.gameMode === "budget" ? { budget: this.getBudgetState() } : {}),
      ...(this.isProgressiveBoundsActive() ? { playableBounds: this.getPlayableBounds() } : {}),
      ...(this.challengeModifiers ? { challengeModifiers: cloneChallengeModifiers(this.challengeModifiers) } : {}),
      spawnsPaused: this.spawnsPaused,
      transitLines: (this.level.transitLines ?? []).map((line) => ({
        ...line,
        path: line.path.map((p) => ({ x: p.x, y: p.y })),
        stationStops: line.stationStops.map((s) => ({
          ...s,
          pos: { x: s.pos.x, y: s.pos.y },
        })),
      })),
      activeTransits: this.getActiveTransits(),
      gameOver: this.gameOver,
      failedDestinationId: this.failedDestinationId,
      stateHash: this.computeStateHash(),
    };
  }

  /**
   * Returns legal actions at the current tick.
   * While a Sunday weekly upgrade card is pending, only the 2 `choose_upgrade` actions are legal.
   */
  getLegalActions(maxTileActions = 64)                        {
    if (this.gameOver) return [];
    if (this.pendingUpgradeChoices) {
      return [
        { type: "choose_upgrade", optionIndex: 0 },
        { type: "choose_upgrade", optionIndex: 1 },
      ];
    }

    const actions                        = [{ type: "noop" }];
    for (const t of this.tiles) {
      if (actions.length >= maxTileActions) break;
      if (t.buildingId !== null) continue;
      if (!this.isWithinPlayableBounds(t.pos)) continue;
      if (t.terrain === "land" && !t.hasRoad && this.inventory.roadTiles > 0 && this.canAffordBudgetCapex(10)) {
        actions.push({ type: "place_road", pos: { x: t.pos.x, y: t.pos.y } });
      } else if (
        t.terrain === "river" &&
        !t.hasBridge &&
        this.inventory.roadTiles > 0 &&
        (this.inventory.bridges > 0 || (this.fullMechanicsEnabled && this.hasAdjacentActiveSpan(t.pos, "bridge"))) &&
        (this.gameMode === "creative" || !this.challengeModifiers?.blockedUpgrades?.includes("bridge")) &&
        this.canAffordBudgetCapex(
          this.fullMechanicsEnabled && this.hasAdjacentActiveSpan(t.pos, "bridge") ? 24 : 48,
        )
      ) {
        actions.push({ type: "place_bridge", pos: { x: t.pos.x, y: t.pos.y } });
      } else if (
        t.terrain === "hill" &&
        !t.hasTunnel &&
        this.inventory.roadTiles > 0 &&
        ((this.inventory.tunnels ?? 0) > 0 || this.hasAdjacentActiveSpan(t.pos, "tunnel")) &&
        (this.gameMode === "creative" || !this.challengeModifiers?.blockedUpgrades?.includes("tunnel")) &&
        this.canAffordBudgetCapex(this.hasAdjacentActiveSpan(t.pos, "tunnel") ? 30 : 60)
      ) {
        actions.push({ type: "place_tunnel", pos: { x: t.pos.x, y: t.pos.y } });
      } else if (
        t.hasRoad &&
        !t.pendingDelete &&
        t.terrain === "land" &&
        t.buildingId === null &&
        !t.hasBridge &&
        !t.hasTunnel &&
        !t.hasRail &&
        !t.hasRoundabout &&
        this.inventory.roundabouts > 0 &&
        (this.gameMode === "creative" || !this.challengeModifiers?.blockedUpgrades?.includes("roundabout")) &&
        this.canAffordBudgetCapex(t.hasTrafficLight ? 50 : 90)
      ) {
        actions.push({ type: "place_roundabout", pos: { x: t.pos.x, y: t.pos.y } });
      } else if (
        t.hasRoad &&
        !t.pendingDelete &&
        t.terrain === "land" &&
        t.buildingId === null &&
        !t.hasBridge &&
        !t.hasTunnel &&
        !t.hasRail &&
        !t.hasTrafficLight &&
        !t.hasRoundabout &&
        this.inventory.trafficLights > 0 &&
        (this.gameMode === "creative" || !this.challengeModifiers?.blockedUpgrades?.includes("traffic_light")) &&
        this.canAffordBudgetCapex(55)
      ) {
        actions.push({ type: "place_traffic_light", pos: { x: t.pos.x, y: t.pos.y } });
      }
    }
    return actions;
  }

  /**
   * Rolls back an uncommitted live-drag road/bridge/tunnel tile even if a weekly upgrade
   * modal or game-over state triggered mid-drag.
   */
  rollbackUncommittedRoadTile(pos           )          {
    return this.cmdDeleteRoad(pos).ok;
  }

  applyBotAction(action                     )                            {
    if (action.type === "choose_upgrade" && action.optionIndex !== 0 && action.optionIndex !== 1) {
      if (this.gameOver) return { ok: false, reason: "game_over" };
      return { ok: false, reason: this.pendingUpgradeChoices ? "invalid_option" : "no_pending_upgrade" };
    }
    this.actionLog.push({ tick: this.tickCount, action: cloneMmAction(action) });
    if (action.type === "continue_after_gameover") {
      return this.continueAfterGameOver(action.targetMode);
    }
    if (this.gameOver) return { ok: false, reason: "game_over" };

    if (this.pendingUpgradeChoices && action.type !== "choose_upgrade") {
      return { ok: false, reason: "upgrade_choice_required" };
    }

    let res                           ;
    switch (action.type) {
      case "noop":
        res = { ok: true };
        break;
      case "choose_upgrade":
        res = this.cmdChooseUpgrade(action.optionIndex);
        break;
      case "place_road":
        res = this.cmdPlaceRoad(action.pos);
        break;
      case "place_road_line":
        res = this.cmdPlaceRoadLine(action.path);
        break;
      case "delete_road":
        res = this.cmdDeleteRoad(action.pos);
        break;
      case "place_bridge":
        res = this.cmdPlaceBridge(action.pos);
        break;
      case "place_tunnel":
        res = this.cmdPlaceTunnel(action.pos);
        break;
      case "place_motorway":
        res = this.cmdPlaceMotorway(action.from, action.to);
        break;
      case "move_motorway":
        res = this.cmdMoveMotorway(action.id, action.from, action.to);
        break;
      case "remove_motorway":
        res = this.cmdRemoveMotorway(action.id);
        break;
      case "place_roundabout":
        res = this.cmdPlaceRoundabout(action.pos);
        break;
      case "remove_roundabout":
        res = this.cmdRemoveRoundabout(action.pos);
        break;
      case "place_traffic_light":
        res = this.cmdPlaceTrafficLight(action.pos);
        break;
      case "remove_traffic_light":
        res = this.cmdRemoveTrafficLight(action.pos);
        break;
      case "rotate_building":
        res = this.cmdRotateBuilding(action.id, action.drivewayDir);
        break;
      case "creative_place_house":
        res = this.cmdCreativePlaceHouse(action.pos, action.color, action.drivewayDir ?? null);
        break;
      case "creative_place_destination":
        res = this.cmdCreativePlaceDestination(action.pos, action.color, action.shape ?? "square", action.drivewayDir ?? null);
        break;
      case "creative_recolor_building":
        res = this.cmdCreativeRecolorBuilding(action.id, action.color);
        break;
      case "creative_relocate_building":
        res = this.cmdCreativeRelocateBuilding(action.id, action.pos, action.drivewayDir);
        break;
      case "creative_delete_building":
        res = this.cmdCreativeDeleteBuilding(action.id);
        break;
      case "creative_toggle_spawns":
        this.spawnsPaused = action.paused;
        res = { ok: true };
        break;
      case "creative_clear_board":
        res = this.cmdCreativeClearBoard();
        break;
    }
    if (this.gameMode === "creative") {
      this.topUpCreativeInventory();
    }
    return res;
  }

  continueAfterGameOver(targetMode                        )                            {
    if (!this.gameOver) return { ok: false, reason: "not_game_over" };
    this.gameOver = false;
    this.failedDestinationId = null;
    this.budgetCharterWon = false;
    this.budgetOutcome = "active";
    this.pendingUpgradeChoices = null;
    this.gameMode = targetMode;
    for (const d of this.destinations.values()) {
      d.overcrowdingTicks = 0;
    }
    this.nextEndlessMilestone = Math.ceil((this.score + 20) / 30) * 30;
    this.flushDeferredSpawns();
    if (targetMode === "creative") {
      this.spawnsPaused = true;
      this.topUpCreativeInventory();
    }
    return { ok: true };
  }

  convertToCreativePreserveCity()                            {
    this.gameOver = false;
    this.failedDestinationId = null;
    this.budgetCharterWon = false;
    this.budgetOutcome = "active";
    this.pendingUpgradeChoices = null;
    this.gameMode = "creative";
    this.spawnsPaused = true;
    for (const d of this.destinations.values()) {
      d.overcrowdingTicks = 0;
    }
    this.flushDeferredSpawns();
    this.topUpCreativeInventory();
    return { ok: true };
  }

  captureSandboxSnapshot()                    {
    return {
      tiles: this.tiles.map((t) => ({
        hasRoad: t.hasRoad,
        hasBridge: t.hasBridge,
        hasTunnel: t.hasTunnel,
        hasRoundabout: t.hasRoundabout,
        hasTrafficLight: t.hasTrafficLight,
        pendingDelete: t.pendingDelete,
        spanItemCost: t.spanItemCost,
        placedAtTick: t.placedAtTick,
        buildingId: t.buildingId,
      })),
      houses: Array.from(this.houses.values()).map((h) => ({ ...h, pos: { ...h.pos } })),
      destinations: Array.from(this.destinations.values()).map((d) => ({ ...d, pos: { ...d.pos } })),
      motorways: Array.from(this.motorways.values()).map((m) => ({
        ...m,
        from: { ...m.from },
        to: { ...m.to },
      })),
      cars: Array.from(this.cars.values()).map((c) => ({
        ...c,
        route: c.route.map((p) => ({ ...p })),
      })),
      score: this.score,
      tickCount: this.tickCount,
      nextCarSeq: this.nextCarSeq,
      nextMotorwaySeq: this.nextMotorwaySeq,
      nextCreativeSeq: this.nextCreativeSeq,
      spawnsPaused: this.spawnsPaused,
      rngState: this.rng.getState(),
      spawnedIndex: this.spawnedIndex,
      inventory: { ...this.inventory },
      gameMode: this.gameMode,
      challengeModifiers: this.challengeModifiers ? cloneChallengeModifiers(this.challengeModifiers) : null,
      pendingUpgradeChoices: this.pendingUpgradeChoices
        ? [{ ...this.pendingUpgradeChoices[0] }, { ...this.pendingUpgradeChoices[1] }]
        : null,
      nextEndlessMilestone: this.nextEndlessMilestone,
      lastExpertUpgrade: this.lastExpertUpgrade,
      progressiveBounds: this.progressiveBoundsRequested,
      ...(this.progressiveBoundsRequested
        ? { deferredSpawns: this.deferredSpawns.map((sp) => ({ ...sp, pos: { ...sp.pos } })) }
        : {}),
      gameOver: this.gameOver,
      failedDestinationId: this.failedDestinationId,
      ...(this.gameMode === "budget"
        ? {
            budgetState: {
              cash: this.budgetCash,
              totalRevenue: this.budgetTotalRevenue,
              totalCapex: this.budgetTotalCapex,
              totalUpkeep: this.budgetTotalUpkeep,
              charterWon: this.budgetCharterWon,
              outcome: this.budgetOutcome,
            },
          }
        : {}),
    };
  }

  restoreSandboxSnapshot(snap                   )          {
    if (!snap || typeof snap !== "object" || !Array.isArray(snap.tiles) || snap.tiles.length !== this.tiles.length) {
      return false;
    }
    if (!Array.isArray(snap.houses) || !Array.isArray(snap.destinations) || !Array.isArray(snap.motorways) || !Array.isArray(snap.cars)) {
      return false;
    }
    const isFiniteNonNegInt = (v         )              =>
      typeof v === "number" && Number.isFinite(v) && Number.isInteger(v) && v >= 0;
    const isInBoundsCoord = (p         )                 =>
      Boolean(p && typeof p === "object") &&
      isFiniteNonNegInt((p             ).x) &&
      isFiniteNonNegInt((p             ).y) &&
      (p             ).x < this.level.width &&
      (p             ).y < this.level.height;
    if (
      !isFiniteNonNegInt(snap.score) ||
      !isFiniteNonNegInt(snap.tickCount) ||
      !isFiniteNonNegInt(snap.nextCarSeq) ||
      !isFiniteNonNegInt(snap.nextMotorwaySeq) ||
      !isFiniteNonNegInt(snap.nextCreativeSeq) ||
      typeof snap.spawnsPaused !== "boolean"
    ) {
      return false;
    }
    if (snap.rngState !== undefined && (!Number.isFinite(snap.rngState) || typeof snap.rngState !== "number")) {
      return false;
    }
    if (snap.spawnedIndex !== undefined && !isFiniteNonNegInt(snap.spawnedIndex)) {
      return false;
    }
    if (snap.inventory) {
      const inv = snap.inventory;
      if (
        !isFiniteNonNegInt(inv.roadTiles) ||
        !isFiniteNonNegInt(inv.bridges) ||
        !isFiniteNonNegInt(inv.tunnels) ||
        !isFiniteNonNegInt(inv.motorways) ||
        !isFiniteNonNegInt(inv.roundabouts) ||
        !isFiniteNonNegInt(inv.trafficLights)
      ) {
        return false;
      }
    }
    if (snap.gameMode !== undefined) {
      if (typeof snap.gameMode !== "string" || !VALID_REPLAY_GAME_MODES.has(snap.gameMode) || snap.gameMode !== this.gameMode) {
        return false;
      }
    }
    if (snap.challengeModifiers !== undefined) {
      if (snap.challengeModifiers !== null && !isValidChallengeModifiers(snap.challengeModifiers)) {
        return false;
      }
      if (!challengeModifiersEqual(snap.challengeModifiers, this.challengeModifiers)) {
        return false;
      }
    } else if (this.challengeModifiers !== null) {
      return false;
    }
    if (snap.nextEndlessMilestone !== undefined && (!isFiniteNonNegInt(snap.nextEndlessMilestone) || snap.nextEndlessMilestone <= 0)) {
      return false;
    }
    const validUpgradeItems = new Set        ([
      "motorway",
      "bridge",
      "tunnel",
      "roundabout",
      "traffic_light",
      "roads_only",
    ]);
    if (
      snap.lastExpertUpgrade !== undefined &&
      snap.lastExpertUpgrade !== null &&
      (typeof snap.lastExpertUpgrade !== "string" || !validUpgradeItems.has(snap.lastExpertUpgrade))
    ) {
      return false;
    }
    if (this.gameMode === "creative" && snap.pendingUpgradeChoices !== undefined && snap.pendingUpgradeChoices !== null) {
      return false;
    }
    const validBudgetOutcomes = new Set        (["active", "charter_won", "bankrupt", "overcrowded"]);
    if (snap.budgetState !== undefined) {
      if (this.gameMode !== "budget") return false;
      const bs = snap.budgetState;
      if (
        !bs ||
        typeof bs !== "object" ||
        Array.isArray(bs) ||
        typeof bs.cash !== "number" ||
        !Number.isFinite(bs.cash) ||
        !Number.isInteger(bs.cash) ||
        !isFiniteNonNegInt(bs.totalRevenue) ||
        !isFiniteNonNegInt(bs.totalCapex) ||
        !isFiniteNonNegInt(bs.totalUpkeep) ||
        typeof bs.charterWon !== "boolean" ||
        typeof bs.outcome !== "string" ||
        !validBudgetOutcomes.has(bs.outcome) ||
        bs.charterWon !== (bs.outcome === "charter_won")
      ) {
        return false;
      }
    } else if (this.gameMode === "budget") {
      return false;
    }
    if (snap.progressiveBounds !== undefined) {
      if (typeof snap.progressiveBounds !== "boolean" || snap.progressiveBounds !== this.progressiveBoundsRequested) {
        return false;
      }
    } else if (this.progressiveBoundsRequested) {
      return false;
    }
    const validColors = new Set        (["red", "yellow", "blue", "teal", "purple"]);
    const validDirs = new Set        (["N", "S", "E", "W"]);
    const validTransitHubs = new Set        (["train_station", "ferry_terminal"]);
    if (snap.deferredSpawns !== undefined) {
      if (!this.progressiveBoundsRequested || !Array.isArray(snap.deferredSpawns)) {
        return false;
      }
      const seenDeferredIds = new Set        ();
      for (const sp of snap.deferredSpawns) {
        if (
          !sp ||
          typeof sp !== "object" ||
          !isFiniteNonNegInt(sp.tick) ||
          (sp.kind !== "house" && sp.kind !== "destination") ||
          typeof sp.id !== "string" ||
          sp.id.trim().length === 0 ||
          seenDeferredIds.has(sp.id) ||
          typeof sp.color !== "string" ||
          !validColors.has(sp.color) ||
          !isInBoundsCoord(sp.pos) ||
          (sp.shape !== undefined && sp.shape !== "square" && sp.shape !== "circle") ||
          (sp.drivewayDir !== undefined && (typeof sp.drivewayDir !== "string" || !validDirs.has(sp.drivewayDir))) ||
          (sp.isTransitHub !== undefined && (typeof sp.isTransitHub !== "string" || !validTransitHubs.has(sp.isTransitHub)))
        ) {
          return false;
        }
        seenDeferredIds.add(sp.id);
      }
    } else if (this.progressiveBoundsRequested) {
      return false;
    }
    if (snap.gameOver !== undefined && typeof snap.gameOver !== "boolean") {
      return false;
    }
    if (
      snap.failedDestinationId !== undefined &&
      snap.failedDestinationId !== null &&
      (typeof snap.failedDestinationId !== "string" ||
        !snap.destinations.some((d) => d && typeof d === "object" && d.id === snap.failedDestinationId))
    ) {
      return false;
    }
    const resolvedGameOver =
      this.gameMode === "budget" && snap.budgetState
        ? snap.budgetState.outcome !== "active"
        : Boolean(snap.gameOver);
    if (snap.gameOver !== undefined && snap.gameOver !== resolvedGameOver) {
      return false;
    }
    if ((this.gameMode === "endless" || this.gameMode === "creative") && resolvedGameOver) {
      return false;
    }
    const resolvedFailedDestId = snap.failedDestinationId ?? null;
    if (resolvedFailedDestId !== null && !resolvedGameOver) {
      return false;
    }
    if (this.gameMode === "budget" && snap.budgetState) {
      if (snap.budgetState.outcome === "overcrowded") {
        if (snap.failedDestinationId === null) return false;
      } else if (resolvedFailedDestId !== null) {
        return false;
      }
    }
    if (snap.pendingUpgradeChoices !== undefined && snap.pendingUpgradeChoices !== null) {
      if (!Array.isArray(snap.pendingUpgradeChoices) || snap.pendingUpgradeChoices.length !== 2) return false;
      for (let i = 0; i < 2; i++) {
        const opt = snap.pendingUpgradeChoices[i];
        if (
          !opt ||
          typeof opt !== "object" ||
          opt.optionIndex !== i ||
          typeof opt.item !== "string" ||
          !validUpgradeItems.has(opt.item) ||
          !isFiniteNonNegInt(opt.roadTiles) ||
          !isFiniteNonNegInt(opt.itemCount) ||
          (opt.item === "roads_only" ? opt.itemCount !== 0 : opt.itemCount < 1) ||
          typeof opt.label !== "string" ||
          opt.label.trim().length === 0
        ) {
          return false;
        }
      }
    }
    for (let i = 0; i < snap.tiles.length; i++) {
      const src = snap.tiles[i];
      const dst = this.tiles[i];
      if (
        !src ||
        !dst ||
        typeof src !== "object" ||
        typeof src.hasRoad !== "boolean" ||
        typeof src.hasBridge !== "boolean" ||
        typeof src.hasTunnel !== "boolean" ||
        typeof src.hasRoundabout !== "boolean" ||
        typeof src.hasTrafficLight !== "boolean" ||
        typeof src.pendingDelete !== "boolean" ||
        typeof src.placedAtTick !== "number" ||
        !Number.isFinite(src.placedAtTick) ||
        !Number.isInteger(src.placedAtTick) ||
        (src.hasRoad ? src.placedAtTick < 0 || src.placedAtTick > snap.tickCount : src.placedAtTick !== -1)
      ) {
        return false;
      }
      if (dst.hasRail && src.buildingId !== null) {
        return false;
      }
      if (
        src.hasRoundabout &&
        (!src.hasRoad || src.hasBridge || src.hasTunnel || dst.hasRail || src.hasTrafficLight || dst.terrain !== "land" || src.buildingId !== null)
      ) {
        return false;
      }
      if (
        src.hasTrafficLight &&
        (!src.hasRoad || src.hasBridge || src.hasTunnel || dst.hasRail || dst.terrain !== "land" || src.buildingId !== null)
      ) {
        return false;
      }
      if (
        src.hasBridge &&
        (!src.hasRoad || src.hasTunnel || dst.terrain !== "river" || src.buildingId !== null)
      ) {
        return false;
      }
      if (
        src.hasTunnel &&
        (!src.hasRoad || src.hasBridge || dst.terrain !== "hill" || src.buildingId !== null)
      ) {
        return false;
      }
      if (src.pendingDelete && !src.hasRoad) {
        return false;
      }
      if (
        src.spanItemCost !== undefined &&
        (typeof src.spanItemCost !== "number" ||
          !Number.isFinite(src.spanItemCost) ||
          !Number.isInteger(src.spanItemCost) ||
          src.spanItemCost < 0 ||
          (!src.hasBridge && !src.hasTunnel && src.spanItemCost !== 0))
      ) {
        return false;
      }
    }
    const tileIdxOf = (p           )         => p.y * this.level.width + p.x;
    const buildingPosById = new Map                   ();
    const houseIds = new Set        ();
    for (const h of snap.houses) {
      if (
        !h ||
        typeof h !== "object" ||
        typeof h.id !== "string" ||
        h.id.length === 0 ||
        houseIds.has(h.id) ||
        !validColors.has(h.color) ||
        (h.drivewayDir !== undefined && h.drivewayDir !== null && !validDirs.has(h.drivewayDir)) ||
        !isInBoundsCoord(h.pos) ||
        !isFiniteNonNegInt(h.availableCars) ||
        !isFiniteNonNegInt(h.maxCars) ||
        h.availableCars > h.maxCars
      ) {
        return false;
      }
      const hIdx = tileIdxOf(h.pos);
      const hSrc = snap.tiles[hIdx] ;
      const hDst = this.tiles[hIdx] ;
      if (hSrc.buildingId !== h.id || hSrc.hasRoad || hDst.terrain !== "land" || hDst.hasRail) {
        return false;
      }
      houseIds.add(h.id);
      buildingPosById.set(h.id, h.pos);
    }
    const destIds = new Set        ();
    for (const d of snap.destinations) {
      if (
        !d ||
        typeof d !== "object" ||
        typeof d.id !== "string" ||
        d.id.length === 0 ||
        houseIds.has(d.id) ||
        destIds.has(d.id) ||
        !validColors.has(d.color) ||
        (d.drivewayDir !== undefined && d.drivewayDir !== null && !validDirs.has(d.drivewayDir)) ||
        !isInBoundsCoord(d.pos) ||
        (d.shape !== "square" && d.shape !== "circle") ||
        !isFiniteNonNegInt(d.pendingPins) ||
        !isFiniteNonNegInt(d.assignedPins) ||
        !isFiniteNonNegInt(d.servedCount) ||
        !isFiniteNonNegInt(d.overcrowdingTicks) ||
        !isFiniteNonNegInt(d.pinThresholdSquare) ||
        d.pinThresholdSquare <= 0 ||
        !isFiniteNonNegInt(d.pinThresholdCircle) ||
        d.pinThresholdCircle <= 0 ||
        !isFiniteNonNegInt(d.pinCooldownTicks)
      ) {
        return false;
      }
      const dIdx = tileIdxOf(d.pos);
      const dSrc = snap.tiles[dIdx] ;
      const dDst = this.tiles[dIdx] ;
      if (dSrc.buildingId !== d.id || dSrc.hasRoad || dDst.terrain !== "land" || dDst.hasRail) {
        return false;
      }
      destIds.add(d.id);
      buildingPosById.set(d.id, d.pos);
    }
    for (let i = 0; i < this.tiles.length; i++) {
      const bid = snap.tiles[i] .buildingId;
      if (bid === null) continue;
      const bPos = buildingPosById.get(bid);
      if (!bPos || !coordsEqual(bPos, this.tiles[i] .pos)) {
        return false;
      }
    }
    const motorwayIds = new Set        ();
    const activeRampKeys = new Set        ();
    const motorwaySpanKeys = new Set        ();
    for (const m of snap.motorways) {
      if (
        !m ||
        typeof m !== "object" ||
        typeof m.id !== "string" ||
        m.id.length === 0 ||
        motorwayIds.has(m.id) ||
        !isInBoundsCoord(m.from) ||
        !isInBoundsCoord(m.to) ||
        coordsEqual(m.from, m.to) ||
        !isFiniteNonNegInt(m.builtAtTick) ||
        m.builtAtTick > snap.tickCount ||
        (m.pendingDelete !== undefined && typeof m.pendingDelete !== "boolean")
      ) {
        return false;
      }
      motorwayIds.add(m.id);
      const fromIdx = tileIdxOf(m.from);
      const toIdx = tileIdxOf(m.to);
      const srcFrom = snap.tiles[fromIdx] ;
      const srcTo = snap.tiles[toIdx] ;
      const mFromTile = this.tiles[fromIdx] ;
      const mToTile = this.tiles[toIdx] ;
      if (
        !srcFrom.hasRoad ||
        !srcTo.hasRoad ||
        srcFrom.buildingId !== null ||
        srcTo.buildingId !== null ||
        srcFrom.hasBridge ||
        srcFrom.hasTunnel ||
        srcTo.hasBridge ||
        srcTo.hasTunnel
      ) {
        return false;
      }
      if (this.fullMechanicsEnabled) {
        if (mFromTile.hasRail || mToTile.hasRail || manhattan(m.from, m.to) < 2) {
          return false;
        }
        const fk = tileKey(m.from);
        const tk = tileKey(m.to);
        const spanKey = fk < tk ? `${fk}|${tk}` : `${tk}|${fk}`;
        if (motorwaySpanKeys.has(spanKey)) return false;
        motorwaySpanKeys.add(spanKey);
        if (!m.pendingDelete) {
          if (activeRampKeys.has(fk) || activeRampKeys.has(tk)) return false;
          activeRampKeys.add(fk);
          activeRampKeys.add(tk);
        }
      }
    }
    const carIds = new Set        ();
    const activeCarsByHouse = new Map                ();
    const outboundCarsByDest = new Map                ();
    for (const c of snap.cars) {
      if (
        !c ||
        typeof c !== "object" ||
        typeof c.id !== "string" ||
        c.id.length === 0 ||
        carIds.has(c.id) ||
        !houseIds.has(c.houseId) ||
        !destIds.has(c.destinationId) ||
        !validColors.has(c.color) ||
        (c.phase !== "outbound" && c.phase !== "dwelling" && c.phase !== "returning") ||
        !Array.isArray(c.route) ||
        c.route.length === 0 ||
        !isFiniteNonNegInt(c.routeIndex) ||
        c.routeIndex >= c.route.length ||
        !isFiniteNonNegInt(c.stepProgressTicks) ||
        !isFiniteNonNegInt(c.stepTravelTicks) ||
        c.stepTravelTicks < 1 ||
        !isFiniteNonNegInt(c.dwellRemainingTicks) ||
        !isFiniteNonNegInt(c.startedAtTick) ||
        c.startedAtTick > snap.tickCount
      ) {
        return false;
      }
      for (const p of c.route) {
        if (!isInBoundsCoord(p)) return false;
      }
      carIds.add(c.id);
      activeCarsByHouse.set(c.houseId, (activeCarsByHouse.get(c.houseId) ?? 0) + 1);
      if (c.phase === "outbound") {
        outboundCarsByDest.set(c.destinationId, (outboundCarsByDest.get(c.destinationId) ?? 0) + 1);
      }
    }
    for (const h of snap.houses) {
      if (h.availableCars + (activeCarsByHouse.get(h.id) ?? 0) !== h.maxCars) {
        return false;
      }
    }
    for (const d of snap.destinations) {
      if ((outboundCarsByDest.get(d.id) ?? 0) !== d.assignedPins) {
        return false;
      }
    }
    for (let i = 0; i < this.tiles.length; i++) {
      const dst = this.tiles[i] ;
      const src = snap.tiles[i] ;
      dst.hasRoad = src.hasRoad;
      dst.hasBridge = src.hasBridge;
      dst.hasTunnel = src.hasTunnel;
      dst.hasRoundabout = src.hasRoundabout;
      dst.hasTrafficLight = src.hasTrafficLight;
      dst.pendingDelete = src.pendingDelete;
      dst.spanItemCost = src.spanItemCost ?? (src.hasBridge || src.hasTunnel ? 1 : 0);
      dst.placedAtTick = src.placedAtTick;
      dst.buildingId = src.buildingId;
    }
    this.houses.clear();
    for (const h of snap.houses) this.houses.set(h.id, { ...h, pos: { ...h.pos } });
    this.destinations.clear();
    for (const d of snap.destinations) this.destinations.set(d.id, { ...d, pos: { ...d.pos } });
    this.motorways.clear();
    for (const m of snap.motorways) {
      this.motorways.set(m.id, { ...m, from: { ...m.from }, to: { ...m.to } });
    }
    this.cars.clear();
    for (const c of snap.cars) {
      this.cars.set(c.id, { ...c, route: c.route.map((p) => ({ ...p })) });
    }
    this.tileOccupancy.clear();
    for (const c of this.cars.values()) {
      if (c.phase === "dwelling") continue;
      const curPos = c.route[c.routeIndex];
      if (curPos) {
        const k = tileKey(curPos);
        this.tileOccupancy.set(k, (this.tileOccupancy.get(k) ?? 0) + 1);
      }
    }
    this.score = snap.score;
    this.tickCount = snap.tickCount;
    this.nextCarSeq = snap.nextCarSeq;
    this.nextMotorwaySeq = snap.nextMotorwaySeq;
    this.nextCreativeSeq = snap.nextCreativeSeq;
    this.spawnsPaused = snap.spawnsPaused;
    if (snap.rngState !== undefined) this.rng.setState(snap.rngState);
    if (snap.spawnedIndex !== undefined) this.spawnedIndex = snap.spawnedIndex;
    if (snap.inventory) {
      this.inventory = { ...snap.inventory };
    }
    this.pendingUpgradeChoices = snap.pendingUpgradeChoices
      ? [{ ...snap.pendingUpgradeChoices[0] }, { ...snap.pendingUpgradeChoices[1] }]
      : null;
    if (snap.nextEndlessMilestone !== undefined) this.nextEndlessMilestone = snap.nextEndlessMilestone;
    if (snap.lastExpertUpgrade !== undefined) this.lastExpertUpgrade = snap.lastExpertUpgrade;
    this.deferredSpawns.length = 0;
    if (this.progressiveBoundsRequested && snap.deferredSpawns) {
      for (const sp of snap.deferredSpawns) {
        this.deferredSpawns.push({ ...sp, pos: { ...sp.pos } });
      }
    }
    if (this.gameMode === "budget" && snap.budgetState) {
      this.budgetCash = snap.budgetState.cash;
      this.budgetTotalRevenue = snap.budgetState.totalRevenue;
      this.budgetTotalCapex = snap.budgetState.totalCapex;
      this.budgetTotalUpkeep = snap.budgetState.totalUpkeep;
      this.budgetCharterWon = snap.budgetState.charterWon;
      this.budgetOutcome = snap.budgetState.outcome;
    }
    this.gameOver = resolvedGameOver;
    this.failedDestinationId = resolvedFailedDestId;
    if (this.gameMode === "creative") this.topUpCreativeInventory();
    return true;
  }

  stepTick(steps = 1)       {
    for (let i = 0; i < steps; i++) {
      if (this.gameOver || this.pendingUpgradeChoices !== null) break;
      this.stepOnce();
    }
  }

  exportReplay()                      {
    const base                      = {
      formatVersion: 1,
      levelId: this.level.id,
      seed: this.seed,
      ...(this.fullMechanicsEnabled ? { gameMode: this.gameMode } : {}),
      ...(this.progressiveBoundsRequested ? { progressiveBounds: true } : {}),
      ...(this.challengeModifiers ? { challengeModifiers: cloneChallengeModifiers(this.challengeModifiers) } : {}),
      actions: this.actionLog.map((e) => ({ tick: e.tick, action: cloneMmAction(e.action) })),
    };
    return base;
  }

  computeStateHash()         {
    const parts           = [
      `t=${this.tickCount}`,
      `rng=${this.rng.getState()}`,
      `sc=${this.score}`,
      `inv=${this.inventory.roadTiles},${this.inventory.bridges},${this.inventory.motorways},${this.inventory.roundabouts},${this.inventory.trafficLights}`,
      `go=${this.gameOver ? 1 : 0}:${this.failedDestinationId ?? "-"}`,
      `up=${this.pendingUpgradeChoices ? this.pendingUpgradeChoices.map((u) => u.item).join("/") : "-"}`,
    ];
    if (this.fullMechanicsEnabled || (this.inventory.tunnels ?? 0) > 0) {
      parts.push(`gm=${this.gameMode}:tun=${this.inventory.tunnels ?? 0}:sp=${this.spawnsPaused ? 1 : 0}`);
      if (this.gameMode === "budget") parts.push(`b=${this.budgetCash}:${this.budgetOutcome}`);
      if (this.progressiveBoundsRequested) {
        const pb = this.getPlayableBounds();
        parts.push(`pb=${pb.minX},${pb.maxX},${pb.minY},${pb.maxY}:df=${this.deferredSpawns.length}`);
      }
    }
    for (const t of this.tiles) {
      if (t.hasRoad || t.hasBridge || t.hasTunnel || t.hasRoundabout || t.hasTrafficLight || t.buildingId) {
        if (this.fullMechanicsEnabled || t.hasTunnel || t.pendingDelete) {
          parts.push(
            `T:${t.pos.x},${t.pos.y}:${t.hasRoad ? 1 : 0}${t.hasBridge ? 1 : 0}${t.hasTunnel ? 1 : 0}${t.hasRoundabout ? 1 : 0}${t.hasTrafficLight ? 1 : 0}${t.pendingDelete ? 1 : 0}:${t.buildingId ?? "-"}`,
          );
        } else {
          parts.push(
            `T:${t.pos.x},${t.pos.y}:${t.hasRoad ? 1 : 0}${t.hasBridge ? 1 : 0}${t.hasRoundabout ? 1 : 0}${t.hasTrafficLight ? 1 : 0}:${t.buildingId ?? "-"}`,
          );
        }
      }
    }
    for (const m of Array.from(this.motorways.values()).sort((a, b) => (a.id < b.id ? -1 : 1))) {
      parts.push(`M:${m.id}:${m.from.x},${m.from.y}->${m.to.x},${m.to.y}`);
    }
    for (const d of Array.from(this.destinations.values()).sort((a, b) => (a.id < b.id ? -1 : 1))) {
      parts.push(`D:${d.id}:${d.shape}:${d.pendingPins}:${d.assignedPins}:${d.overcrowdingTicks}:${d.servedCount}`);
    }
    for (const c of Array.from(this.cars.values()).sort((a, b) => (a.id < b.id ? -1 : 1))) {
      parts.push(`C:${c.id}:${c.phase}:${c.routeIndex}:${c.stepProgressTicks}:${c.dwellRemainingTicks}`);
    }
    return fnv1aHex(parts.join("|"));
  }

  /**
   * Finds a path on the current road + motorway network (exposed for bots & UI previews).
   */
  getLastPathfindExpansions()         {
    return this.lastPathfindExpansions;
  }

  findPath(
    from           ,
    to           ,
    extraTileCost                             ,
    avoidTile            ,
    maxExpansions         ,
  )                     {
    this.lastPathfindExpansions = 0;
    if (coordsEqual(from, to)) return [{ ...from }];
    const stepBudget =
      maxExpansions !== undefined && Number.isFinite(maxExpansions) && maxExpansions > 0
        ? Math.floor(maxExpansions)
        : Math.max(128, this.tiles.length * 4);
    const startK = tileKey(from);
    const goalK = tileKey(to);
    const gScore = new Map                 ([[startK, 0]]);
    const cameFrom = new Map                    ();
    const closed = new Set         ();
    const open                                                                = [
      { key: startK, pos: { ...from }, g: 0, f: manhattan(from, to) },
    ];

    let expansions = 0;
    while (open.length > 0) {
      let best = 0;
      for (let i = 1; i < open.length; i++) {
        const a = open[i];
        const b = open[best];
        if (
          a.f < b.f - 1e-9 ||
          (Math.abs(a.f - b.f) <= 1e-9 && a.g < b.g - 1e-9) ||
          (Math.abs(a.f - b.f) <= 1e-9 && Math.abs(a.g - b.g) <= 1e-9 && a.key < b.key)
        ) {
          best = i;
        }
      }
      const cur = open[best];
      open[best] = open[open.length - 1];
      open.pop();
      if (closed.has(cur.key)) continue;
      if (expansions >= stepBudget) {
        this.lastPathfindExpansions = expansions;
        return null;
      }
      expansions += 1;
      closed.add(cur.key);

      if (cur.key === goalK) {
        this.lastPathfindExpansions = expansions;
        const path              = [];
        let cursor                        = cur.pos;
        while (cursor) {
          if (path.length > this.tiles.length + 1) return null;
          path.push({ ...cursor });
          const ck = tileKey(cursor);
          if (ck === startK) break;
          cursor = cameFrom.get(ck);
        }
        path.reverse();
        return path;
      }

      const neighbors = this.getRoadNeighbors(cur.pos, goalK, startK);
      for (const next of neighbors) {
        if (avoidTile && coordsEqual(next.pos, avoidTile)) continue;
        const nk = tileKey(next.pos);
        if (closed.has(nk)) continue;
        const rawPenalty = extraTileCost ? extraTileCost(next.pos) : 0;
        const penalty = Number.isFinite(rawPenalty) && rawPenalty > 0 ? rawPenalty : 0;
        const stepCost = Math.max(0.01, next.cost + penalty);
        const tentG = cur.g + stepCost;
        const prevG = gScore.get(nk);
        if (prevG === undefined || tentG < prevG - 1e-9) {
          cameFrom.set(nk, cur.pos);
          gScore.set(nk, tentG);
          open.push({
            key: nk,
            pos: next.pos,
            g: tentG,
            f: tentG + (next.isMotorway ? 1 : manhattan(next.pos, to)),
          });
        }
      }
    }
    this.lastPathfindExpansions = expansions;
    return null;
  }

  // ---------------------------------------------------------------------------
  // Commands
  // ---------------------------------------------------------------------------

          cmdChooseUpgrade(optionIndex       )                            {
    if (!this.pendingUpgradeChoices) return { ok: false, reason: "no_pending_upgrade" };
    if (optionIndex !== 0 && optionIndex !== 1) return { ok: false, reason: "invalid_option" };
    const chosen = this.pendingUpgradeChoices[optionIndex];
    if (!chosen) return { ok: false, reason: "invalid_option" };
    if (this.gameMode === "expert") this.lastExpertUpgrade = chosen.item;
    this.inventory.roadTiles += chosen.roadTiles;
    switch (chosen.item) {
      case "motorway":
        this.inventory.motorways += chosen.itemCount;
        break;
      case "bridge":
        this.inventory.bridges += chosen.itemCount;
        break;
      case "tunnel":
        this.inventory.tunnels = (this.inventory.tunnels ?? 0) + chosen.itemCount;
        break;
      case "roundabout":
        this.inventory.roundabouts += chosen.itemCount;
        break;
      case "traffic_light":
        this.inventory.trafficLights += chosen.itemCount;
        break;
      case "roads_only":
        break;
    }
    if (this.gameMode === "budget") {
      if (optionIndex === 0) {
        this.budgetCash += 160;
      } else {
        this.budgetCash += 80;
        this.budgetFarePerTrip += 2;
      }
    }
    this.pendingUpgradeChoices = null;
    return { ok: true };
  }

          findAdjacentActiveSpan(pos           , kind                     , includePending = false)                      {
    for (const d of ORTHOGONAL_DELTAS) {
      const nt = this.getTile({ x: pos.x + d.x, y: pos.y + d.y });
      if (!nt || (!includePending && nt.pendingDelete)) continue;
      if (kind === "bridge" && nt.hasBridge) return nt;
      if (kind === "tunnel" && nt.hasTunnel) return nt;
    }
    return null;
  }

          hasAdjacentActiveSpan(pos           , kind                     , includePending = false)          {
    return this.findAdjacentActiveSpan(pos, kind, includePending) !== null;
  }

          cmdPlaceRoad(pos           )                            {
    const t = this.getTile(pos);
    if (!t) return { ok: false, reason: "out_of_bounds" };
    if (!this.isWithinPlayableBounds(pos)) return { ok: false, reason: "outside_playable_bounds" };
    if (t.terrain !== "land") return { ok: false, reason: "terrain_not_land" };
    if (t.buildingId !== null) return { ok: false, reason: "tile_has_building" };
    if (t.pendingDelete && t.hasRoad) {
      t.pendingDelete = false;
      return { ok: true };
    }
    if (t.hasRoad) return { ok: false, reason: "road_exists" };
    if (this.inventory.roadTiles <= 0) return { ok: false, reason: "no_road_tiles" };
    if (!this.spendBudgetCapex(10)) return { ok: false, reason: "insufficient_budget" };
    t.hasRoad = true;
    t.placedAtTick = this.tickCount;
    this.inventory.roadTiles -= 1;
    return { ok: true };
  }

          cmdPlaceRoadLine(path                      )                            {
    if (!Array.isArray(path) || path.length === 0 || path.length > 64) {
      return { ok: false, reason: "invalid_line_length" };
    }
    const seen = new Set        ();
    const plannedBridgeKeys = new Set        ();
    const plannedTunnelKeys = new Set        ();
    const plannedLandRoadKeys = new Set        ();
    let neededRoads = 0;
    let neededBridges = 0;
    let neededTunnels = 0;
    let neededBudgetCapex = 0;
    let mutatedCount = 0;

    const hasAdjacentPlanned = (pos           , set             )          => {
      for (const d of ORTHOGONAL_DELTAS) {
        if (set.has(tileKey({ x: pos.x + d.x, y: pos.y + d.y }))) return true;
      }
      return false;
    };

    const isTileActiveRoadOrPlanned = (pos           )          => {
      const k = tileKey(pos);
      if (plannedLandRoadKeys.has(k)) return true;
      const t = this.getTile(pos);
      return Boolean(t && t.hasRoad && !t.pendingDelete);
    };

    for (let i = 0; i < path.length; i++) {
      const pos = path[i] ;
      const k = tileKey(pos);
      if (seen.has(k)) return { ok: false, reason: "line_duplicate_tile" };
      seen.add(k);

      const t = this.getTile(pos);
      if (!t) return { ok: false, reason: "out_of_bounds" };
      if (!this.isWithinPlayableBounds(pos)) return { ok: false, reason: "outside_playable_bounds" };
      if (t.buildingId !== null) return { ok: false, reason: "tile_has_building" };
      if (t.terrain === "coast") return { ok: false, reason: "terrain_coast_blocked" };

      if (i > 0) {
        const prev = path[i - 1] ;
        const dx = Math.abs(pos.x - prev.x);
        const dy = Math.abs(pos.y - prev.y);
        if (Math.max(dx, dy) !== 1) return { ok: false, reason: "line_not_continuous" };
        if (dx === 1 && dy === 1) {
          const prevTile = this.getTile(prev) ;
          if (t.terrain !== "land" || prevTile.terrain !== "land") {
            return { ok: false, reason: "line_diagonal_requires_land" };
          }
          const flankA = { x: prev.x, y: pos.y };
          const flankB = { x: pos.x, y: prev.y };
          if (isTileActiveRoadOrPlanned(flankA) && isTileActiveRoadOrPlanned(flankB)) {
            return { ok: false, reason: "line_diagonal_crossing" };
          }
        }
      }

      if (t.terrain === "land") {
        if (t.pendingDelete && t.hasRoad) {
          mutatedCount++;
        } else if (!t.hasRoad) {
          neededRoads += 1;
          neededBudgetCapex += 10;
          mutatedCount++;
        }
        plannedLandRoadKeys.add(k);
      } else if (t.terrain === "river") {
        if (t.pendingDelete && t.hasBridge) {
          mutatedCount++;
        } else if (!t.hasBridge) {
          if (this.challengeModifiers?.blockedUpgrades?.includes("bridge") && this.gameMode !== "creative") {
            return { ok: false, reason: "upgrade_blocked_by_challenge" };
          }
          const extendsSpan =
            this.fullMechanicsEnabled &&
            (this.hasAdjacentActiveSpan(pos, "bridge") || hasAdjacentPlanned(pos, plannedBridgeKeys));
          neededRoads += 1;
          if (!extendsSpan) {
            neededBridges += 1;
            neededBudgetCapex += 48;
          } else {
            neededBudgetCapex += 24;
          }
          mutatedCount++;
        }
        plannedBridgeKeys.add(k);
      } else if (t.terrain === "hill") {
        if (t.pendingDelete && t.hasTunnel) {
          mutatedCount++;
        } else if (!t.hasTunnel) {
          if (this.challengeModifiers?.blockedUpgrades?.includes("tunnel") && this.gameMode !== "creative") {
            return { ok: false, reason: "upgrade_blocked_by_challenge" };
          }
          const extendsSpan =
            this.hasAdjacentActiveSpan(pos, "tunnel") || hasAdjacentPlanned(pos, plannedTunnelKeys);
          neededRoads += 1;
          if (!extendsSpan) {
            neededTunnels += 1;
            neededBudgetCapex += 60;
          } else {
            neededBudgetCapex += 30;
          }
          mutatedCount++;
        }
        plannedTunnelKeys.add(k);
      }
    }

    if (mutatedCount === 0) return { ok: false, reason: "no_new_tiles" };
    if (neededRoads > this.inventory.roadTiles) return { ok: false, reason: "no_road_tiles" };
    if (neededBridges > this.inventory.bridges) return { ok: false, reason: "no_bridges" };
    if (neededTunnels > (this.inventory.tunnels ?? 0)) return { ok: false, reason: "no_tunnels" };
    if (!this.canAffordBudgetCapex(neededBudgetCapex)) return { ok: false, reason: "insufficient_budget" };

    for (const pos of path) {
      const t = this.getTile(pos) ;
      if (t.terrain === "land" && (!t.hasRoad || t.pendingDelete)) {
        this.cmdPlaceRoad(pos);
      } else if (t.terrain === "river" && (!t.hasBridge || t.pendingDelete)) {
        this.cmdPlaceBridge(pos);
      } else if (t.terrain === "hill" && (!t.hasTunnel || t.pendingDelete)) {
        this.cmdPlaceTunnel(pos);
      }
    }
    return { ok: true };
  }

          cmdPlaceBridge(pos           )                            {
    const t = this.getTile(pos);
    if (!t) return { ok: false, reason: "out_of_bounds" };
    if (!this.isWithinPlayableBounds(pos)) return { ok: false, reason: "outside_playable_bounds" };
    if (t.terrain !== "river") return { ok: false, reason: "not_river" };
    if (t.buildingId !== null) return { ok: false, reason: "tile_has_building" };
    if (t.pendingDelete && t.hasBridge) {
      t.pendingDelete = false;
      return { ok: true };
    }
    if (this.challengeModifiers?.blockedUpgrades?.includes("bridge") && this.gameMode !== "creative") {
      return { ok: false, reason: "upgrade_blocked_by_challenge" };
    }
    if (t.hasBridge) return { ok: false, reason: "bridge_exists" };
    const extendsSpan = this.fullMechanicsEnabled && this.hasAdjacentActiveSpan(pos, "bridge");
    if (!extendsSpan && this.inventory.bridges <= 0) return { ok: false, reason: "no_bridges" };
    if (this.inventory.roadTiles <= 0) return { ok: false, reason: "no_road_tiles" };
    if (!this.spendBudgetCapex(extendsSpan ? 24 : 48)) return { ok: false, reason: "insufficient_budget" };
    t.hasBridge = true;
    t.hasRoad = true;
    t.spanItemCost = extendsSpan ? 0 : 1;
    t.placedAtTick = this.tickCount;
    if (!extendsSpan) this.inventory.bridges -= 1;
    this.inventory.roadTiles -= 1;
    return { ok: true };
  }

          cmdPlaceTunnel(pos           )                            {
    const t = this.getTile(pos);
    if (!t) return { ok: false, reason: "out_of_bounds" };
    if (!this.isWithinPlayableBounds(pos)) return { ok: false, reason: "outside_playable_bounds" };
    if (t.terrain !== "hill") return { ok: false, reason: "not_hill" };
    if (t.buildingId !== null) return { ok: false, reason: "tile_has_building" };
    if (t.pendingDelete && t.hasTunnel) {
      t.pendingDelete = false;
      return { ok: true };
    }
    if (this.challengeModifiers?.blockedUpgrades?.includes("tunnel") && this.gameMode !== "creative") {
      return { ok: false, reason: "upgrade_blocked_by_challenge" };
    }
    if (t.hasTunnel) return { ok: false, reason: "tunnel_exists" };
    const extendsSpan = this.hasAdjacentActiveSpan(pos, "tunnel");
    if (!extendsSpan && (this.inventory.tunnels ?? 0) <= 0) return { ok: false, reason: "no_tunnels" };
    if (this.inventory.roadTiles <= 0) return { ok: false, reason: "no_road_tiles" };
    if (!this.spendBudgetCapex(extendsSpan ? 30 : 60)) return { ok: false, reason: "insufficient_budget" };
    t.hasTunnel = true;
    t.hasRoad = true;
    t.spanItemCost = extendsSpan ? 0 : 1;
    t.placedAtTick = this.tickCount;
    if (!extendsSpan) this.inventory.tunnels = (this.inventory.tunnels ?? 0) - 1;
    this.inventory.roadTiles -= 1;
    return { ok: true };
  }

          rerouteCarsAvoiding(blockedPos           )       {
    for (const c of this.cars.values()) {
      if (c.phase === "dwelling") continue;
      const futureSlice = c.route.slice(c.routeIndex + 1);
      if (!futureSlice.some((p) => coordsEqual(p, blockedPos))) continue;
      const curPos = c.route[c.routeIndex];
      const goalPos = c.route[c.route.length - 1];
      if (!curPos || !goalPos || coordsEqual(curPos, blockedPos)) continue;
      const alt = this.findPath(curPos, goalPos, undefined, blockedPos);
      if (alt && alt.length >= 2) {
        c.route = alt;
        c.routeIndex = 0;
        c.stepProgressTicks = 0;
        c.stepTravelTicks = this.getStepTravelTicks(alt[0], alt[1]);
      }
    }
  }

          demolishTileNow(t              )       {
    const wasBridge = t.hasBridge;
    const wasTunnel = t.hasTunnel;
    const adjBridge = wasBridge && this.fullMechanicsEnabled ? this.findAdjacentActiveSpan(t.pos, "bridge", true) : null;
    const adjTunnel = wasTunnel ? this.findAdjacentActiveSpan(t.pos, "tunnel", true) : null;
    if (this.gameMode === "budget") {
      let refund = wasBridge ? (adjBridge ? 18 : 36) : wasTunnel ? (adjTunnel ? 22 : 45) : 8;
      if (t.hasRoundabout) refund += 67;
      if (t.hasTrafficLight) refund += 41;
      this.refundBudgetCapex(refund);
    }
    const spanCost = t.spanItemCost;
    t.hasRoad = false;
    t.hasBridge = false;
    t.hasTunnel = false;
    t.pendingDelete = false;
    t.spanItemCost = 0;
    t.placedAtTick = -1;
    this.inventory.roadTiles += 1;
    if (wasBridge) {
      if (adjBridge) {
        adjBridge.spanItemCost += spanCost;
      } else {
        this.inventory.bridges += spanCost;
      }
    }
    if (wasTunnel) {
      if (adjTunnel) {
        adjTunnel.spanItemCost += spanCost;
      } else {
        this.inventory.tunnels = (this.inventory.tunnels ?? 0) + spanCost;
      }
    }
    if (t.hasRoundabout) {
      t.hasRoundabout = false;
      this.inventory.roundabouts += 1;
    }
    if (t.hasTrafficLight) {
      t.hasTrafficLight = false;
      this.inventory.trafficLights += 1;
    }
    for (const [mwId, m] of Array.from(this.motorways.entries())) {
      if (coordsEqual(m.from, t.pos) || coordsEqual(m.to, t.pos)) {
        const oldFrom = { ...m.from };
        const oldTo = { ...m.to };
        this.motorways.delete(mwId);
        this.inventory.motorways += 1;
        this.refundBudgetCapex(105);
        this.reconcileCarsForMotorwayChange(oldFrom, oldTo);
      }
    }
  }

          reconcileCarsForMotorwayChange(oldFrom           , oldTo           )       {
    for (const c of Array.from(this.cars.values())) {
      if (c.phase === "dwelling" || c.routeIndex + 1 >= c.route.length) continue;
      let usesOldSpan = false;
      for (let i = c.routeIndex; i + 1 < c.route.length; i++) {
        const a = c.route[i] ;
        const b = c.route[i + 1] ;
        if (
          (coordsEqual(a, oldFrom) && coordsEqual(b, oldTo)) ||
          (coordsEqual(a, oldTo) && coordsEqual(b, oldFrom))
        ) {
          usesOldSpan = true;
          break;
        }
      }
      if (!usesOldSpan) continue;
      const curPos = c.route[c.routeIndex];
      const goalPos = c.route[c.route.length - 1];
      const alt = curPos && goalPos ? this.findPath(curPos, goalPos) : null;
      if (alt && alt.length >= 2) {
        c.route = alt;
        c.routeIndex = 0;
        c.stepProgressTicks = 0;
        c.stepTravelTicks = this.getStepTravelTicks(alt[0], alt[1]);
      } else {
        this.returnCarToHouse(c);
      }
    }
  }

          cmdDeleteRoad(pos           )                            {
    const t = this.getTile(pos);
    if (!t) return { ok: false, reason: "out_of_bounds" };
    if (!t.hasRoad) return { ok: false, reason: "no_road" };
    if (t.pendingDelete) return { ok: false, reason: "already_pending_delete" };
    if (this.isTilePermanent(t)) return { ok: false, reason: "expert_permanent_road" };

    const anchoredMotorways = Array.from(this.motorways.values()).filter(
      (m) => coordsEqual(m.from, pos) || coordsEqual(m.to, pos),
    );
    if (anchoredMotorways.some((m) => this.isMotorwayPermanent(m))) {
      return { ok: false, reason: "expert_permanent_motorway" };
    }

    if (this.fullMechanicsEnabled && this.gameMode !== "creative") {
      this.rerouteCarsAvoiding(pos);
      const occupiedByActiveCar = Array.from(this.cars.values()).some(
        (c) => c.phase !== "dwelling" && c.route.slice(c.routeIndex).some((p) => coordsEqual(p, pos)),
      );
      const anyAnchoredMotorwayInUse = anchoredMotorways.some((m) => this.isMotorwayUsedByActiveCar(m));
      if (occupiedByActiveCar || anyAnchoredMotorwayInUse) {
        t.pendingDelete = true;
        return { ok: true, pendingDemolition: true };
      }
      this.demolishTileNow(t);
      return { ok: true, pendingDemolition: false };
    }

    this.demolishTileNow(t);
    for (const c of Array.from(this.cars.values())) {
      if (c.phase === "dwelling") continue;
      if (c.route.slice(c.routeIndex).some((p) => coordsEqual(p, pos))) {
        this.returnCarToHouse(c);
      }
    }
    return { ok: true };
  }

          cmdPlaceMotorway(from           , to           )                            {
    if (this.challengeModifiers?.blockedUpgrades?.includes("motorway") && this.gameMode !== "creative") {
      return { ok: false, reason: "upgrade_blocked_by_challenge" };
    }
    if (this.inventory.motorways <= 0) return { ok: false, reason: "no_motorways" };
    if (coordsEqual(from, to)) return { ok: false, reason: "same_endpoint" };
    const tf = this.getTile(from);
    const tt = this.getTile(to);
    if (!tf || !tt) return { ok: false, reason: "out_of_bounds" };
    if (!this.isWithinPlayableBounds(from) || !this.isWithinPlayableBounds(to)) {
      return { ok: false, reason: "outside_playable_bounds" };
    }
    if (!tf.hasRoad || !tt.hasRoad) return { ok: false, reason: "endpoints_require_road" };
    if (tf.pendingDelete || tt.pendingDelete) return { ok: false, reason: "tile_pending_delete" };
    if (this.fullMechanicsEnabled && (tf.hasBridge || tf.hasTunnel || tt.hasBridge || tt.hasTunnel)) {
      return { ok: false, reason: "motorway_endpoint_on_span" };
    }
    if (this.fullMechanicsEnabled && (tf.hasRail || tt.hasRail)) {
      return { ok: false, reason: "motorway_endpoint_on_rail" };
    }
    if (this.fullMechanicsEnabled && this.hasConflictingMotorwayRamp(from, to)) {
      return { ok: false, reason: "motorway_ramp_occupied" };
    }
    if (this.fullMechanicsEnabled && manhattan(from, to) < 2) {
      return { ok: false, reason: "motorway_too_short" };
    }
    if (!this.spendBudgetCapex(140)) return { ok: false, reason: "insufficient_budget" };
    const id = `mw${++this.nextMotorwaySeq}`;
    this.motorways.set(id, { id, from: { ...from }, to: { ...to }, builtAtTick: this.tickCount });
    this.inventory.motorways -= 1;
    return { ok: true };
  }

          cmdMoveMotorway(id        , from           , to           )                            {
    if (this.challengeModifiers?.blockedUpgrades?.includes("motorway") && this.gameMode !== "creative") {
      return { ok: false, reason: "upgrade_blocked_by_challenge" };
    }
    const m = this.motorways.get(id);
    if (!m) return { ok: false, reason: "motorway_not_found" };
    if (m.pendingDelete) return { ok: false, reason: "motorway_pending_delete" };
    if (this.isMotorwayPermanent(m)) return { ok: false, reason: "expert_permanent_motorway" };
    if (this.fullMechanicsEnabled && this.gameMode !== "creative" && this.isMotorwayUsedByActiveCar(m)) {
      return { ok: false, reason: "motorway_in_use" };
    }
    if (coordsEqual(from, to)) return { ok: false, reason: "same_endpoint" };
    const tf = this.getTile(from);
    const tt = this.getTile(to);
    if (!this.isWithinPlayableBounds(from) || !this.isWithinPlayableBounds(to)) {
      return { ok: false, reason: "outside_playable_bounds" };
    }
    if (!tf || !tt || !tf.hasRoad || !tt.hasRoad) return { ok: false, reason: "endpoints_require_road" };
    if (tf.pendingDelete || tt.pendingDelete) return { ok: false, reason: "tile_pending_delete" };
    if (tf.hasBridge || tf.hasTunnel || tt.hasBridge || tt.hasTunnel) {
      return { ok: false, reason: "motorway_endpoint_on_span" };
    }
    if (tf.hasRail || tt.hasRail) {
      return { ok: false, reason: "motorway_endpoint_on_rail" };
    }
    if (this.fullMechanicsEnabled && this.hasConflictingMotorwayRamp(from, to, id)) {
      return { ok: false, reason: "motorway_ramp_occupied" };
    }
    if (this.fullMechanicsEnabled && manhattan(from, to) < 2) {
      return { ok: false, reason: "motorway_too_short" };
    }
    const oldFrom = { ...m.from };
    const oldTo = { ...m.to };
    m.from = { ...from };
    m.to = { ...to };
    if (!this.fullMechanicsEnabled || this.gameMode === "creative") {
      this.reconcileCarsForMotorwayChange(oldFrom, oldTo);
    }
    return { ok: true };
  }

          hasConflictingMotorwayRamp(from           , to           , excludeId         )          {
    for (const m of this.motorways.values()) {
      if (excludeId && m.id === excludeId) continue;
      const sameSpan =
        (coordsEqual(m.from, from) && coordsEqual(m.to, to)) ||
        (coordsEqual(m.from, to) && coordsEqual(m.to, from));
      if (sameSpan) return true;
      if (
        !m.pendingDelete &&
        (coordsEqual(m.from, from) ||
          coordsEqual(m.to, from) ||
          coordsEqual(m.from, to) ||
          coordsEqual(m.to, to))
      ) {
        return true;
      }
    }
    return false;
  }

          isMotorwayUsedByActiveCar(m                                                      )          {
    return Array.from(this.cars.values()).some((c) => {
      if (c.phase === "dwelling" || c.routeIndex + 1 >= c.route.length) return false;
      for (let i = c.routeIndex; i + 1 < c.route.length; i++) {
        const a = c.route[i] ;
        const b = c.route[i + 1] ;
        if (
          (coordsEqual(a, m.from) && coordsEqual(b, m.to)) ||
          (coordsEqual(a, m.to) && coordsEqual(b, m.from))
        ) {
          return true;
        }
      }
      return false;
    });
  }

          cmdRemoveMotorway(id        )                            {
    const m = this.motorways.get(id);
    if (!m) return { ok: false, reason: "motorway_not_found" };
    if (m.pendingDelete) return { ok: false, reason: "already_pending_delete" };
    if (this.isMotorwayPermanent(m)) return { ok: false, reason: "expert_permanent_motorway" };
    if (this.fullMechanicsEnabled && this.gameMode !== "creative") {
      if (this.isMotorwayUsedByActiveCar(m)) {
        m.pendingDelete = true;
        return { ok: true, pendingDemolition: true };
      }
    }
    const oldFrom = { ...m.from };
    const oldTo = { ...m.to };
    this.motorways.delete(id);
    this.inventory.motorways += 1;
    this.refundBudgetCapex(105);
    if (!this.fullMechanicsEnabled || this.gameMode === "creative") {
      this.reconcileCarsForMotorwayChange(oldFrom, oldTo);
    }
    return { ok: true };
  }

          cmdPlaceRoundabout(pos           )                            {
    if (this.challengeModifiers?.blockedUpgrades?.includes("roundabout") && this.gameMode !== "creative") {
      return { ok: false, reason: "upgrade_blocked_by_challenge" };
    }
    if (!this.isWithinPlayableBounds(pos)) return { ok: false, reason: "outside_playable_bounds" };
    const t = this.getTile(pos);
    if (!t || !t.hasRoad || t.terrain !== "land" || t.buildingId !== null || t.hasBridge || t.hasTunnel || t.hasRail) {
      return { ok: false, reason: "invalid_roundabout_tile" };
    }
    if (t.pendingDelete) return { ok: false, reason: "tile_pending_delete" };
    if (t.hasRoundabout) return { ok: false, reason: "roundabout_exists" };
    if (this.inventory.roundabouts <= 0) return { ok: false, reason: "no_roundabouts" };
    const replacingTrafficLight = t.hasTrafficLight;
    const netCost = replacingTrafficLight ? 50 : 90;
    if (!this.canAffordBudgetCapex(netCost)) return { ok: false, reason: "insufficient_budget" };
    if (replacingTrafficLight) {
      t.hasTrafficLight = false;
      this.inventory.trafficLights += 1;
      this.refundBudgetCapex(40);
    }
    this.spendBudgetCapex(90);
    t.hasRoundabout = true;
    if (t.placedAtTick < 0) t.placedAtTick = this.tickCount;
    this.inventory.roundabouts -= 1;
    return { ok: true };
  }

          cmdPlaceTrafficLight(pos           )                            {
    if (this.challengeModifiers?.blockedUpgrades?.includes("traffic_light") && this.gameMode !== "creative") {
      return { ok: false, reason: "upgrade_blocked_by_challenge" };
    }
    if (!this.isWithinPlayableBounds(pos)) return { ok: false, reason: "outside_playable_bounds" };
    const t = this.getTile(pos);
    if (!t || !t.hasRoad || t.terrain !== "land" || t.buildingId !== null || t.hasBridge || t.hasTunnel || t.hasRail) {
      return { ok: false, reason: "invalid_traffic_light_tile" };
    }
    if (t.pendingDelete) return { ok: false, reason: "tile_pending_delete" };
    if (t.hasTrafficLight || t.hasRoundabout) return { ok: false, reason: "already_upgraded" };
    if (this.inventory.trafficLights <= 0) return { ok: false, reason: "no_traffic_lights" };
    if (!this.spendBudgetCapex(55)) return { ok: false, reason: "insufficient_budget" };
    t.hasTrafficLight = true;
    if (t.placedAtTick < 0) t.placedAtTick = this.tickCount;
    this.inventory.trafficLights -= 1;
    return { ok: true };
  }

          cmdRemoveRoundabout(pos           )                            {
    const t = this.getTile(pos);
    if (!t || !t.hasRoad || !t.hasRoundabout) return { ok: false, reason: "no_roundabout" };
    if (t.pendingDelete) return { ok: false, reason: "tile_pending_delete" };
    if (this.isTilePermanent(t)) return { ok: false, reason: "expert_permanent_road" };
    t.hasRoundabout = false;
    this.inventory.roundabouts += 1;
    this.refundBudgetCapex(65);
    return { ok: true };
  }

          cmdRemoveTrafficLight(pos           )                            {
    const t = this.getTile(pos);
    if (!t || !t.hasRoad || !t.hasTrafficLight) return { ok: false, reason: "no_traffic_light" };
    if (t.pendingDelete) return { ok: false, reason: "tile_pending_delete" };
    if (this.isTilePermanent(t)) return { ok: false, reason: "expert_permanent_road" };
    t.hasTrafficLight = false;
    this.inventory.trafficLights += 1;
    this.refundBudgetCapex(40);
    return { ok: true };
  }

          cmdRotateBuilding(id        , drivewayDir                      )                            {
    const enforceLegal = this.gameMode === "creative" || this.fullMechanicsEnabled;
    const h = this.houses.get(id);
    if (h) {
      if (enforceLegal && drivewayDir !== null && !this.isLegalDrivewayDir(h.pos, drivewayDir)) {
        return { ok: false, reason: "driveway_dir_blocked" };
      }
      h.drivewayDir = drivewayDir;
      this.reconcileCarsForBuildingRotation(id, "house");
      return { ok: true };
    }
    const d = this.destinations.get(id);
    if (d) {
      if (enforceLegal && drivewayDir !== null && !this.isLegalDrivewayDir(d.pos, drivewayDir)) {
        return { ok: false, reason: "driveway_dir_blocked" };
      }
      d.drivewayDir = drivewayDir;
      this.reconcileCarsForBuildingRotation(id, "destination");
      return { ok: true };
    }
    return { ok: false, reason: "building_not_found" };
  }

          isFrontTileStranded(
    front           ,
    ownerPos           ,
    hypotheticallyBlockedPos                   ,
    ownerKind                          ,
    hypotheticalBuilding                                                                                                                 ,
  )          {
    for (const mw of this.motorways.values()) {
      if (!mw.pendingDelete && (coordsEqual(mw.from, front) || coordsEqual(mw.to, front))) {
        return false;
      }
    }
    const ownerTileId = this.getTile(ownerPos)?.buildingId ?? null;
    const ownerIsDest = ownerKind === "destination" || (ownerTileId !== null && this.destinations.has(ownerTileId));
    const ownerIsHouse = ownerKind === "house" || (ownerTileId !== null && this.houses.has(ownerTileId));
    for (const d of ORTHOGONAL_DELTAS) {
      const np            = { x: front.x + d.x, y: front.y + d.y };
      if (coordsEqual(np, ownerPos)) continue;
      if (hypotheticalBuilding && coordsEqual(np, hypotheticalBuilding.pos)) {
        const facesFront =
          hypotheticalBuilding.dir === null ||
          (hypotheticalBuilding.pos.x + CARDINAL_DELTAS[hypotheticalBuilding.dir].x === front.x &&
            hypotheticalBuilding.pos.y + CARDINAL_DELTAS[hypotheticalBuilding.dir].y === front.y);
        if (
          facesFront &&
          ((ownerIsHouse && hypotheticalBuilding.kind === "destination") ||
            (ownerIsDest && hypotheticalBuilding.kind === "house"))
        ) {
          return false;
        }
        continue;
      }
      if (hypotheticallyBlockedPos && coordsEqual(np, hypotheticallyBlockedPos)) continue;
      if (!this.isWithinPlayableBounds(np)) continue;
      const nt = this.getTile(np);
      if (!nt) continue;
      if (nt.buildingId === null && nt.terrain !== "coast") {
        return false;
      }
      if (nt.buildingId !== null) {
        const partner = ownerIsDest
          ? this.houses.get(nt.buildingId)
          : this.destinations.get(nt.buildingId);
        if (partner) {
          if (!partner.drivewayDir) return false;
          const dd = CARDINAL_DELTAS[partner.drivewayDir];
          if (partner.pos.x + dd.x === front.x && partner.pos.y + dd.y === front.y) {
            return false;
          }
        }
      }
    }
    return true;
  }

  isLegalDrivewayDir(
    pos           ,
    dir               ,
    hypotheticallyBlockedPos                   ,
    ownerKind                          ,
    hypotheticalBuilding                                                                                                                 ,
  )          {
    const delta = CARDINAL_DELTAS[dir];
    const adj            = { x: pos.x + delta.x, y: pos.y + delta.y };
    if (hypotheticallyBlockedPos && coordsEqual(adj, hypotheticallyBlockedPos)) return false;
    if (hypotheticalBuilding && coordsEqual(adj, hypotheticalBuilding.pos)) return false;
    if (!this.isWithinPlayableBounds(adj)) return false;
    const t = this.getTile(adj);
    if (!t || t.buildingId !== null) return false;
    if ((t.hasRoad && !t.pendingDelete) || t.terrain === "land") {
      return !this.isFrontTileStranded(adj, pos, hypotheticallyBlockedPos, ownerKind, hypotheticalBuilding);
    }
    return false;
  }

          describeDrivewayBlocker(
    pos           ,
    dir               ,
    hypotheticallyBlockedPos                   ,
  )         {
    const delta = CARDINAL_DELTAS[dir];
    const adj            = { x: pos.x + delta.x, y: pos.y + delta.y };
    if (hypotheticallyBlockedPos && coordsEqual(adj, hypotheticallyBlockedPos)) return "building";
    if (!this.isWithinPlayableBounds(adj)) return "map edge";
    const t = this.getTile(adj);
    if (!t) return "map edge";
    if (t.buildingId !== null) return "building";
    if (t.terrain !== "land" && !(t.hasRoad && !t.pendingDelete)) return t.terrain;
    if (this.isFrontTileStranded(adj, pos, hypotheticallyBlockedPos)) return "stranded pocket";
    return "blocked tile";
  }

  getLegalDrivewayDirs(
    pos           ,
    hypotheticallyBlockedPos                   ,
    ownerKind                          ,
    hypotheticalBuilding                                                                                                                 ,
  )                  {
    const order                           = ["N", "E", "S", "W"];
    const roadDirs                  = [];
    const landDirs                  = [];
    for (const dir of order) {
      if (!this.isLegalDrivewayDir(pos, dir, hypotheticallyBlockedPos, ownerKind, hypotheticalBuilding)) continue;
      const delta = CARDINAL_DELTAS[dir];
      const t = this.getTile({ x: pos.x + delta.x, y: pos.y + delta.y });
      if (t && t.hasRoad && !t.pendingDelete) roadDirs.push(dir);
      else landDirs.push(dir);
    }
    return [...roadDirs, ...landDirs];
  }

  pickBestDrivewayDir(
    pos           ,
    preferredDir                      ,
    hypotheticallyBlockedPos                   ,
    ownerKind                          ,
    hypotheticalBuilding                                                                                                                 ,
  )                       {
    const legal = this.getLegalDrivewayDirs(pos, hypotheticallyBlockedPos, ownerKind, hypotheticalBuilding);
    if (legal.length === 0) return null;
    if (preferredDir && legal.includes(preferredDir)) return preferredDir;
    const roadLegal = legal.filter((dir) => {
      const d = CARDINAL_DELTAS[dir];
      const t = this.getTile({ x: pos.x + d.x, y: pos.y + d.y });
      return Boolean(t && t.hasRoad && !t.pendingDelete);
    });
    const pool = roadLegal.length > 0 ? roadLegal : legal;
    const cx = (this.level.width - 1) * 0.5;
    const cy = (this.level.height - 1) * 0.5;
    let best = pool[0] ;
    let bestScore = -Infinity;
    for (const dir of pool) {
      const d = CARDINAL_DELTAS[dir];
      const score = d.x * (cx - pos.x) + d.y * (cy - pos.y);
      if (score > bestScore) {
        bestScore = score;
        best = dir;
      }
    }
    return best;
  }

  evaluateCreativePlacement(
    pos           ,
    preferredDir                      ,
    placingKind                          ,
  )                                {
    const t = this.getTile(pos);
    if (!t) {
      return { ok: false, reason: "out_of_bounds", resolvedDir: null, legalDirs: [], blockedNeighborIds: [], reorientedNeighbors: [] };
    }
    if (t.terrain !== "land") {
      return { ok: false, reason: "invalid_terrain", resolvedDir: null, legalDirs: [], blockedNeighborIds: [], reorientedNeighbors: [] };
    }
    if (t.buildingId !== null) {
      return { ok: false, reason: "occupied_by_building", resolvedDir: null, legalDirs: [], blockedNeighborIds: [], reorientedNeighbors: [] };
    }
    if (t.hasRoad) {
      return { ok: false, reason: "occupied_by_road", resolvedDir: null, legalDirs: [], blockedNeighborIds: [], reorientedNeighbors: [] };
    }
    if (t.hasRail) {
      return { ok: false, reason: "occupied_by_rail", resolvedDir: null, legalDirs: [], blockedNeighborIds: [], reorientedNeighbors: [] };
    }

    const legalDirs = this.getLegalDrivewayDirs(pos, null, placingKind);
    if (legalDirs.length === 0) {
      return { ok: false, reason: "no_legal_driveway", resolvedDir: null, legalDirs: [], blockedNeighborIds: [], reorientedNeighbors: [] };
    }

    if (preferredDir !== null && !legalDirs.includes(preferredDir)) {
      return {
        ok: false,
        reason: "preferred_dir_blocked",
        resolvedDir: null,
        legalDirs,
        blockedNeighborIds: [],
        reorientedNeighbors: [],
        preferredDirBlockedBy: this.describeDrivewayBlocker(pos, preferredDir),
      };
    }

    const resolvedDir = this.pickBestDrivewayDir(pos, preferredDir, null, placingKind);
    const hypotheticalBuilding = placingKind ? { pos, kind: placingKind, dir: resolvedDir } : null;
    const blockedNeighborIds           = [];
    const reorientedNeighbors         
                          
                              
                                             
                                    
       = [];

    const checkedNeighborIds = new Set        ();
    const inspectNeighborBuilding = (buildingId        )       => {
      if (checkedNeighborIds.has(buildingId)) return;
      checkedNeighborIds.add(buildingId);
      const b = this.houses.get(buildingId) ?? this.destinations.get(buildingId);
      if (!b) return;

      const neighborLegalAfter = this.getLegalDrivewayDirs(b.pos, pos, undefined, hypotheticalBuilding);
      if (neighborLegalAfter.length === 0) {
        blockedNeighborIds.push(b.id);
        return;
      }

      const curDir = b.drivewayDir ?? null;
      if (curDir !== null && !this.isLegalDrivewayDir(b.pos, curDir, pos, undefined, hypotheticalBuilding)) {
        const altDir = this.pickBestDrivewayDir(b.pos, null, pos, undefined, hypotheticalBuilding);
        if (altDir) {
          reorientedNeighbors.push({ id: b.id, pos: { ...b.pos }, fromDir: curDir, toDir: altDir });
        } else {
          blockedNeighborIds.push(b.id);
        }
      }
    };

    for (const dir of ["N", "E", "S", "W"]         ) {
      const d = CARDINAL_DELTAS[dir];
      const nPos            = { x: pos.x + d.x, y: pos.y + d.y };
      const nt = this.getTile(nPos);
      if (!nt) continue;
      if (nt.buildingId) {
        inspectNeighborBuilding(nt.buildingId);
      } else if (nt.terrain !== "coast") {
        for (const dir2 of ["N", "E", "S", "W"]         ) {
          const d2 = CARDINAL_DELTAS[dir2];
          const bPos            = { x: nPos.x + d2.x, y: nPos.y + d2.y };
          if (coordsEqual(bPos, pos)) continue;
          const bt = this.getTile(bPos);
          if (bt && bt.buildingId) inspectNeighborBuilding(bt.buildingId);
        }
      }
    }

    if (blockedNeighborIds.length > 0) {
      return { ok: false, reason: "blocks_neighbor_egress", resolvedDir, legalDirs, blockedNeighborIds, reorientedNeighbors };
    }

    return { ok: true, resolvedDir, legalDirs, blockedNeighborIds: [], reorientedNeighbors };
  }

  isBuildingDrivewayBlocked(id        )          {
    const b = this.houses.get(id) ?? this.destinations.get(id);
    if (!b) return false;
    if (b.drivewayDir) return !this.isLegalDrivewayDir(b.pos, b.drivewayDir);
    return this.getLegalDrivewayDirs(b.pos).length === 0;
  }

  getBlockedBuildingIds()           {
    const out           = [];
    for (const h of this.houses.values()) {
      if (this.isBuildingDrivewayBlocked(h.id)) out.push(h.id);
    }
    for (const d of this.destinations.values()) {
      if (this.isBuildingDrivewayBlocked(d.id)) out.push(d.id);
    }
    return out;
  }

  getNextLegalDrivewayDir(id        )                                                                                  {
    const b = this.houses.get(id) ?? this.destinations.get(id);
    if (!b) return { nextDir: null, legalDirs: [], changed: false };
    const clockwise                           = ["N", "E", "S", "W"];
    const legalSet = new Set(this.getLegalDrivewayDirs(b.pos));
    const legalDirs = clockwise.filter((d) => legalSet.has(d));
    if (legalDirs.length === 0) return { nextDir: null, legalDirs: [], changed: false };

    const curDir = b.drivewayDir ?? null;
    if (!curDir || !legalSet.has(curDir)) {
      const best = this.pickBestDrivewayDir(b.pos, null);
      return { nextDir: best, legalDirs, changed: best !== curDir };
    }
    if (legalDirs.length === 1) return { nextDir: legalDirs[0] , legalDirs, changed: false };
    const curIdx = legalDirs.indexOf(curDir);
    const nextDir = legalDirs[(curIdx + 1) % legalDirs.length] ;
    return { nextDir, legalDirs, changed: nextDir !== curDir };
  }

  reorientBlockedBuildings()                                            {
    let fixed = 0;
    const stillBlocked           = [];
    for (const b of [...this.houses.values(), ...this.destinations.values()]) {
      if (!this.isBuildingDrivewayBlocked(b.id)) continue;
      const best = this.pickBestDrivewayDir(b.pos, null);
      if (best) {
        b.drivewayDir = best;
        fixed++;
      } else {
        stillBlocked.push(b.id);
      }
    }
    return { fixed, stillBlocked };
  }

          cmdCreativeClearBoard()                            {
    if (this.gameMode !== "creative") return { ok: false, reason: "requires_creative_mode" };
    for (const t of this.tiles) {
      t.hasRoad = false;
      t.hasBridge = false;
      t.hasTunnel = false;
      t.hasRoundabout = false;
      t.hasTrafficLight = false;
      t.pendingDelete = false;
      t.spanItemCost = 0;
      t.placedAtTick = -1;
      t.buildingId = null;
    }
    this.houses.clear();
    this.destinations.clear();
    this.motorways.clear();
    this.cars.clear();
    this.tileOccupancy.clear();
    this.deferredSpawns.length = 0;
    this.spawnedIndex = 0;
    this.score = 0;
    this.tickCount = 0;
    this.lastExpertUpgrade = null;
    this.pendingUpgradeChoices = null;
    this.gameOver = false;
    this.failedDestinationId = null;
    this.spawnsPaused = true;
    this.topUpCreativeInventory();
    return { ok: true };
  }

          cmdCreativePlaceHouse(
    pos           ,
    color         ,
    drivewayDir                      ,
  )                            {
    if (this.gameMode !== "creative") return { ok: false, reason: "requires_creative_mode" };
    const evalRes = this.evaluateCreativePlacement(pos, drivewayDir, "house");
    if (!evalRes.ok || !evalRes.resolvedDir) {
      return { ok: false, reason: evalRes.reason ?? "invalid_creative_tile" };
    }
    for (const nb of evalRes.reorientedNeighbors) {
      const b = this.houses.get(nb.id) ?? this.destinations.get(nb.id);
      if (b) {
        b.drivewayDir = nb.toDir;
        this.reconcileCarsForBuildingRotation(nb.id, this.houses.has(nb.id) ? "house" : "destination");
      }
    }
    const t = this.getTile(pos) ;
    const id = `ch_${++this.nextCreativeSeq}`;
    const carsPerHouse = this.challengeModifiers?.carsPerHouse ?? 2;
    this.houses.set(id, {
      id,
      color,
      pos: { ...pos },
      spawnedAtTick: this.tickCount,
      maxCars: carsPerHouse,
      availableCars: carsPerHouse,
      drivewayDir: evalRes.resolvedDir,
    });
    t.buildingId = id;
    return { ok: true };
  }

          cmdCreativePlaceDestination(
    pos           ,
    color         ,
    shape                    ,
    drivewayDir                      ,
  )                            {
    if (this.gameMode !== "creative") return { ok: false, reason: "requires_creative_mode" };
    const evalRes = this.evaluateCreativePlacement(pos, drivewayDir, "destination");
    if (!evalRes.ok || !evalRes.resolvedDir) {
      return { ok: false, reason: evalRes.reason ?? "invalid_creative_tile" };
    }
    for (const nb of evalRes.reorientedNeighbors) {
      const b = this.houses.get(nb.id) ?? this.destinations.get(nb.id);
      if (b) {
        b.drivewayDir = nb.toDir;
        this.reconcileCarsForBuildingRotation(nb.id, this.houses.has(nb.id) ? "house" : "destination");
      }
    }
    const t = this.getTile(pos) ;
    const id = `cd_${++this.nextCreativeSeq}`;
    this.destinations.set(id, {
      id,
      color,
      pos: { ...pos },
      spawnedAtTick: this.tickCount,
      shape,
      pendingPins: 1,
      assignedPins: 0,
      pinThresholdSquare: this.level.physics?.squareOvercrowdingThreshold ?? 7,
      pinThresholdCircle: this.level.physics?.circleOvercrowdingThreshold ?? 10,
      overcrowdingTicks: 0,
      servedCount: 0,
      pinCooldownTicks: this.level.physics?.initialPinCooldownTicks ?? 14,
      drivewayDir: evalRes.resolvedDir,
    });
    t.buildingId = id;
    return { ok: true };
  }

          cmdCreativeRecolorBuilding(id        , color         )                            {
    if (this.gameMode !== "creative") return { ok: false, reason: "requires_creative_mode" };
    const h = this.houses.get(id);
    if (h) {
      if (h.color === color) return { ok: true };
      h.color = color;
      for (const c of Array.from(this.cars.values())) {
        if (c.houseId !== id) continue;
        if (c.phase === "outbound") this.returnCarToHouse(c);
        else c.color = color;
      }
      return { ok: true };
    }
    const d = this.destinations.get(id);
    if (d) {
      if (d.color === color) return { ok: true };
      d.color = color;
      for (const c of Array.from(this.cars.values())) {
        if (c.destinationId === id && c.phase === "outbound") this.returnCarToHouse(c);
      }
      return { ok: true };
    }
    return { ok: false, reason: "building_not_found" };
  }

          reconcileCarsForBuildingRotation(buildingId        , kind                         )       {
    if (kind === "destination") {
      const dest = this.destinations.get(buildingId);
      if (!dest) return;
      const legalFront =
        dest.drivewayDir === null || dest.drivewayDir === undefined
          ? null
          : {
              x: dest.pos.x + CARDINAL_DELTAS[dest.drivewayDir].x,
              y: dest.pos.y + CARDINAL_DELTAS[dest.drivewayDir].y,
            };
      for (const c of Array.from(this.cars.values())) {
        if (c.destinationId !== buildingId || c.phase !== "outbound") continue;
        const approach = c.route.length >= 2 ? c.route[c.route.length - 2] : null;
        if (legalFront === null || (approach && coordsEqual(approach, legalFront))) continue;
        const curPos = c.route[c.routeIndex] ?? c.route[0];
        const newPath = curPos ? this.findPath(curPos, dest.pos) : null;
        if (newPath && newPath.length >= 2) {
          c.route = newPath;
          c.routeIndex = 0;
          c.stepProgressTicks = 0;
          c.stepTravelTicks = this.getStepTravelTicks(newPath[0], newPath[1]);
        } else {
          this.returnCarToHouse(c);
        }
      }
      return;
    }
    const house = this.houses.get(buildingId);
    if (!house) return;
    const legalFront =
      house.drivewayDir === null || house.drivewayDir === undefined
        ? null
        : {
            x: house.pos.x + CARDINAL_DELTAS[house.drivewayDir].x,
            y: house.pos.y + CARDINAL_DELTAS[house.drivewayDir].y,
          };
    for (const c of Array.from(this.cars.values())) {
      if (c.houseId !== buildingId || c.phase !== "returning") continue;
      const approach = c.route.length >= 2 ? c.route[c.route.length - 2] : null;
      if (legalFront === null || (approach && coordsEqual(approach, legalFront))) continue;
      const curPos = c.route[c.routeIndex] ?? c.route[0];
      const newPath = curPos ? this.findPath(curPos, house.pos) : null;
      if (newPath && newPath.length >= 2) {
        c.route = newPath;
        c.routeIndex = 0;
        c.stepProgressTicks = 0;
        c.stepTravelTicks = this.getStepTravelTicks(newPath[0], newPath[1]);
      } else {
        this.returnCarToHouse(c);
      }
    }
  }

          cmdCreativeRelocateBuilding(
    id        ,
    pos           ,
    drivewayDir                       ,
  )                            {
    if (this.gameMode !== "creative") return { ok: false, reason: "requires_creative_mode" };
    const h = this.houses.get(id);
    const d = h ? undefined : this.destinations.get(id);
    const existing = h ?? d;
    if (!existing) return { ok: false, reason: "building_not_found" };
    const kind                          = h ? "house" : "destination";
    const oldPos = { x: existing.pos.x, y: existing.pos.y };
    if (coordsEqual(oldPos, pos)) {
      if (drivewayDir !== undefined) return this.cmdRotateBuilding(id, drivewayDir);
      return { ok: true };
    }
    const oldTile = this.getTile(oldPos);
    if (oldTile && oldTile.buildingId === id) oldTile.buildingId = null;
    const evalRes = this.evaluateCreativePlacement(
      pos,
      drivewayDir !== undefined ? drivewayDir : (existing.drivewayDir ?? null),
      kind,
    );
    if (!evalRes.ok || !evalRes.resolvedDir) {
      if (oldTile) oldTile.buildingId = id;
      return { ok: false, reason: evalRes.reason ?? "invalid_creative_tile" };
    }
    for (const nb of evalRes.reorientedNeighbors) {
      const b = this.houses.get(nb.id) ?? this.destinations.get(nb.id);
      if (b) {
        b.drivewayDir = nb.toDir;
        this.reconcileCarsForBuildingRotation(nb.id, this.houses.has(nb.id) ? "house" : "destination");
      }
    }
    const newTile = this.getTile(pos) ;
    newTile.buildingId = id;
    if (h) {
      this.houses.set(id, {
        ...h,
        pos: { x: pos.x, y: pos.y },
        drivewayDir: evalRes.resolvedDir,
      });
      for (const c of Array.from(this.cars.values())) {
        if (c.houseId !== id) continue;
        if (c.phase === "returning") {
          const curPos = c.route[c.routeIndex] ?? c.route[0];
          const newPath = curPos ? this.findPath(curPos, pos) : null;
          if (newPath && newPath.length >= 2) {
            c.route = newPath;
            c.routeIndex = 0;
            c.stepProgressTicks = 0;
            c.stepTravelTicks = this.getStepTravelTicks(newPath[0], newPath[1]);
          } else {
            this.returnCarToHouse(c);
          }
        } else if (c.phase === "outbound" && c.routeIndex === 0 && c.route[0] && coordsEqual(c.route[0], oldPos)) {
          const dest = this.destinations.get(c.destinationId);
          const newPath = dest ? this.findPath(pos, dest.pos) : null;
          if (newPath && newPath.length >= 2) {
            c.route = newPath;
            c.routeIndex = 0;
            c.stepProgressTicks = 0;
            c.stepTravelTicks = this.getStepTravelTicks(newPath[0], newPath[1]);
          } else {
            this.returnCarToHouse(c);
          }
        }
      }
    } else if (d) {
      this.destinations.set(id, {
        ...d,
        pos: { x: pos.x, y: pos.y },
        drivewayDir: evalRes.resolvedDir,
      });
      for (const c of Array.from(this.cars.values())) {
        if (c.destinationId !== id) continue;
        if (c.phase === "outbound") {
          const curPos = c.route[c.routeIndex] ?? c.route[0];
          const newPath = curPos ? this.findPath(curPos, pos) : null;
          if (newPath && newPath.length >= 2) {
            c.route = newPath;
            c.routeIndex = 0;
            c.stepProgressTicks = 0;
            c.stepTravelTicks = this.getStepTravelTicks(newPath[0], newPath[1]);
          } else {
            this.returnCarToHouse(c);
          }
        } else if (c.phase === "dwelling") {
          c.route = [{ x: pos.x, y: pos.y }];
          c.routeIndex = 0;
          c.stepProgressTicks = 0;
        } else if (c.phase === "returning" && c.routeIndex === 0 && c.route[0] && coordsEqual(c.route[0], oldPos)) {
          const home = this.houses.get(c.houseId);
          const newPath = home ? this.findPath(pos, home.pos) : null;
          if (newPath && newPath.length >= 2) {
            c.route = newPath;
            c.routeIndex = 0;
            c.stepProgressTicks = 0;
            c.stepTravelTicks = this.getStepTravelTicks(newPath[0], newPath[1]);
          } else {
            this.returnCarToHouse(c);
          }
        }
      }
    }
    return { ok: true };
  }

          cmdCreativeDeleteBuilding(id        )                            {
    if (this.gameMode !== "creative") return { ok: false, reason: "requires_creative_mode" };
    const h = this.houses.get(id);
    if (h) {
      const t = this.getTile(h.pos);
      if (t && t.buildingId === id) t.buildingId = null;
      for (const c of Array.from(this.cars.values())) {
        if (c.houseId === id) {
          if (c.phase === "outbound") {
            const dst = this.destinations.get(c.destinationId);
            if (dst) {
              dst.assignedPins = Math.max(0, dst.assignedPins - 1);
              dst.pendingPins += 1;
            }
          }
          this.cars.delete(c.id);
        }
      }
      this.houses.delete(id);
      return { ok: true };
    }
    const d = this.destinations.get(id);
    if (d) {
      const t = this.getTile(d.pos);
      if (t && t.buildingId === id) t.buildingId = null;
      for (const c of Array.from(this.cars.values())) {
        if (c.destinationId === id) {
          const home = this.houses.get(c.houseId);
          if (home) home.availableCars = Math.min(home.maxCars, home.availableCars + 1);
          this.cars.delete(c.id);
        }
      }
      this.destinations.delete(id);
      if (this.failedDestinationId === id) this.failedDestinationId = null;
      return { ok: true };
    }
    return { ok: false, reason: "building_not_found" };
  }

  // ---------------------------------------------------------------------------
  // Core Tick Loop
  // ---------------------------------------------------------------------------

  getActiveTransits()                               {
    const lines = this.level.transitLines;
    if (!lines || lines.length === 0 || this.tickCount <= 0) return [];
    const res                               = [];
    for (const line of lines) {
      if (line.path.length === 0) continue;
      const stepTicks = Math.max(1, line.stepTicks);
      const lenTiles = Math.max(1, line.trainLengthTiles);
      const runTicks = (line.path.length + lenTiles) * stepTicks;
      const cycle = Math.max(line.periodTicks, runTicks + 4);
      const phase = this.tickCount % cycle;
      if (phase >= runTicks) continue;
      const headIdx = Math.floor(phase / stepTicks);
      const progress = (phase % stepTicks) / stepTicks;
      const occupiedTiles              = [];
      const startK = Math.max(0, headIdx - lenTiles + 1);
      const endK = Math.min(line.path.length - 1, headIdx);
      for (let k = startK; k <= endK; k++) {
        occupiedTiles.push({ ...line.path[k] });
      }
      if (occupiedTiles.length === 0) continue;
      const headPos = line.path[Math.min(line.path.length - 1, headIdx)];
      res.push({
        id: `${line.id}_active`,
        lineId: line.id,
        kind: line.kind,
        headPos: { ...headPos },
        occupiedTiles,
        progress,
      });
    }
    return res;
  }

          applyTransitStationPulses()       {
    const lines = this.level.transitLines;
    if (!lines || lines.length === 0 || this.tickCount <= 0) return;
    for (const line of lines) {
      if (line.path.length === 0 || line.stationStops.length === 0) continue;
      const stepTicks = Math.max(1, line.stepTicks);
      const lenTiles = Math.max(1, line.trainLengthTiles);
      const runTicks = (line.path.length + lenTiles) * stepTicks;
      const cycle = Math.max(line.periodTicks, runTicks + 4);
      const phase = this.tickCount % cycle;
      if (phase >= line.path.length * stepTicks || phase % stepTicks !== 0) continue;
      const headPos = line.path[Math.floor(phase / stepTicks)];
      for (const stop of line.stationStops) {
        if (coordsEqual(headPos, stop.pos)) {
          for (const d of this.destinations.values()) {
            if (manhattan(d.pos, stop.pos) <= 1) {
              d.pendingPins += stop.pulsePins;
            }
          }
        }
      }
    }
  }

          finalizePendingDemolitions()       {
    if (!this.fullMechanicsEnabled) return;
    for (const [id, m] of Array.from(this.motorways.entries())) {
      if (!m.pendingDelete) continue;
      if (!this.isMotorwayUsedByActiveCar(m)) {
        this.motorways.delete(id);
        this.inventory.motorways += 1;
        this.refundBudgetCapex(105);
      }
    }
    for (const t of this.tiles) {
      if (!t.pendingDelete) continue;
      const stillUsedByCar = Array.from(this.cars.values()).some(
        (c) => c.phase !== "dwelling" && c.route.slice(c.routeIndex).some((p) => coordsEqual(p, t.pos)),
      );
      const stillAnchoredByPendingMw = Array.from(this.motorways.values()).some(
        (m) => m.pendingDelete && (coordsEqual(m.from, t.pos) || coordsEqual(m.to, t.pos)),
      );
      if (!stillUsedByCar && !stillAnchoredByPendingMw) {
        this.demolishTileNow(t);
      }
    }
  }

          stepOnce()       {
    this.tickCount++;
    if (this.gameMode === "creative") this.topUpCreativeInventory();

    if (!this.spawnsPaused) {
      if (this.isProgressiveBoundsActive()) this.flushDeferredSpawns();
      while (
        this.spawnedIndex < this.level.scheduledSpawns.length &&
        this.level.scheduledSpawns[this.spawnedIndex].tick <= this.tickCount
      ) {
        const sp = this.level.scheduledSpawns[this.spawnedIndex] ;
        this.spawnedIndex++;
        if (this.isProgressiveBoundsActive() && !this.isWithinPlayableBounds(sp.pos)) {
          this.deferredSpawns.push(sp);
        } else {
          this.applySpawn(sp);
        }
      }
    }

    this.applyTransitStationPulses();
    this.updateDestinationUpgrades();
    this.spawnDestinationPins();
    this.dispatchCommuters();
    this.stepCars();
    if (!this.spawnsPaused && this.isProgressiveBoundsActive()) this.flushDeferredSpawns();
    this.finalizePendingDemolitions();
    this.updateOvercrowdingTimers();
    if (this.gameOver) return;

    if (this.gameMode === "budget") {
      if (this.tickCount > 0 && this.tickCount % this.level.ticksPerDay === 0) {
        const upkeep = this.computeDailyBudgetUpkeep();
        this.budgetCash -= upkeep;
        this.budgetTotalUpkeep += upkeep;
        if (this.budgetCash < this.budgetBankruptcyFloor) {
          this.gameOver = true;
          this.budgetOutcome = "bankrupt";
          return;
        }
      }
      if (
        this.week >= this.budgetCharterMinWeek &&
        this.score >= this.budgetCharterTripTarget &&
        this.budgetCash >= this.budgetCharterCashTarget
      ) {
        this.budgetCharterWon = true;
        this.budgetOutcome = "charter_won";
        this.gameOver = true;
        return;
      }
    }

    if (this.gameMode === "creative") return;
    if (this.gameMode === "endless") {
      if (this.score >= this.nextEndlessMilestone && this.pendingUpgradeChoices === null) {
        this.pendingUpgradeChoices = this.generateWeeklyChoices(this.week);
        this.nextEndlessMilestone += 35;
      }
      return;
    }
    const ticksPerWeek = this.level.ticksPerDay * 7;
    if (this.tickCount > 0 && this.tickCount % ticksPerWeek === 0) {
      this.pendingUpgradeChoices = this.generateWeeklyChoices(this.week);
    }
  }

          findLegalSpawnPlacement(
    preferredPos           ,
    preferredDir                      ,
  )   
                   
                               
                                                                                                            
           {
    const tryPos = (pos           ) => {
      if (!this.isWithinPlayableBounds(pos)) return null;
      let evalRes = this.evaluateCreativePlacement(pos, preferredDir);
      if (!evalRes.ok && evalRes.reason === "preferred_dir_blocked") {
        evalRes = this.evaluateCreativePlacement(pos, null);
      }
      if (evalRes.ok && evalRes.resolvedDir) {
        return { pos, resolvedDir: evalRes.resolvedDir, reorientedNeighbors: evalRes.reorientedNeighbors };
      }
      return null;
    };

    const direct = tryPos(preferredPos);
    if (direct) return direct;

    for (let r = 1; r <= 3; r++) {
      const candidates         
                       
                                   
                                                                                                                
                         
         = [];
      for (let dy = -r; dy <= r; dy++) {
        const rem = r - Math.abs(dy);
        const dxs = rem === 0 ? [0] : [-rem, rem];
        for (const dx of dxs) {
          const p = { x: preferredPos.x + dx, y: preferredPos.y + dy };
          const hit = tryPos(p);
          if (!hit) continue;
          const delta = CARDINAL_DELTAS[hit.resolvedDir];
          const adjTile = this.getTile({ x: p.x + delta.x, y: p.y + delta.y });
          candidates.push({ ...hit, adjRoad: Boolean(adjTile?.hasRoad) });
        }
      }
      if (candidates.length > 0) {
        candidates.sort((a, b) => {
          if (a.adjRoad !== b.adjRoad) return a.adjRoad ? -1 : 1;
          if (a.pos.y !== b.pos.y) return a.pos.y - b.pos.y;
          return a.pos.x - b.pos.x;
        });
        const best = candidates[0] ;
        return { pos: best.pos, resolvedDir: best.resolvedDir, reorientedNeighbors: best.reorientedNeighbors };
      }
    }
    return null;
  }

          applySpawn(sp                  )       {
    let spawnPos            = { ...sp.pos };
    let resolvedDrivewayDir                                   = sp.drivewayDir;

    if (this.fullMechanicsEnabled) {
      const legal = this.findLegalSpawnPlacement(sp.pos, sp.drivewayDir ?? null);
      if (!legal) return;
      spawnPos = { ...legal.pos };
      if (sp.drivewayDir !== undefined && sp.drivewayDir !== null) {
        resolvedDrivewayDir = legal.resolvedDir;
      } else {
        const d = CARDINAL_DELTAS[legal.resolvedDir];
        const adjTile = this.getTile({ x: spawnPos.x + d.x, y: spawnPos.y + d.y });
        resolvedDrivewayDir = adjTile?.hasRoad ? legal.resolvedDir : undefined;
      }
      for (const nb of legal.reorientedNeighbors) {
        const b = this.houses.get(nb.id) ?? this.destinations.get(nb.id);
        if (b) b.drivewayDir = nb.toDir;
      }
    }

    const t = this.getTile(spawnPos);
    if (!t || t.buildingId !== null) return;
    if (this.fullMechanicsEnabled && t.hasRoad) return;
    const carsPerHouse = this.challengeModifiers?.carsPerHouse ?? 2;
    if (sp.kind === "house") {
      this.houses.set(sp.id, {
        id: sp.id,
        color: sp.color,
        pos: { ...spawnPos },
        spawnedAtTick: this.tickCount,
        maxCars: carsPerHouse,
        availableCars: carsPerHouse,
        ...(resolvedDrivewayDir !== undefined ? { drivewayDir: resolvedDrivewayDir } : {}),
      });
    } else {
      this.destinations.set(sp.id, {
        id: sp.id,
        color: sp.color,
        pos: { ...spawnPos },
        spawnedAtTick: this.tickCount,
        shape: "square",
        pendingPins: this.level.physics?.initialDestinationPins ?? 1,
        assignedPins: 0,
        pinThresholdSquare: this.level.physics?.squareOvercrowdingThreshold ?? 6,
        pinThresholdCircle: this.level.physics?.circleOvercrowdingThreshold ?? 8,
        overcrowdingTicks: 0,
        servedCount: 0,
        pinCooldownTicks: this.level.physics?.initialPinCooldownTicks ?? 10,
        ...(resolvedDrivewayDir !== undefined ? { drivewayDir: resolvedDrivewayDir } : {}),
        ...(sp.isTransitHub !== undefined ? { isTransitHub: sp.isTransitHub } : {}),
      });
    }
    t.buildingId = sp.id;
  }

          updateDestinationUpgrades()       {
    for (const d of this.destinations.values()) {
      if (d.shape === "square" && this.tickCount - d.spawnedAtTick >= this.level.ticksPerDay * 14 && d.servedCount >= 18) {
        d.shape = "circle";
      }
    }
  }

          spawnDestinationPins()       {
    const p = this.level.physics;
    const minFactor = p?.minWeekFactor ?? 0.45;
    const ramp = p?.weekRampPerWeek ?? 0.08;
    const weekFactor = Math.max(minFactor, 1 - (this.week - 1) * ramp);
    for (const d of Array.from(this.destinations.values()).sort((a, b) => (a.id < b.id ? -1 : 1))) {
      d.pinCooldownTicks -= 1;
      if (d.pinCooldownTicks <= 0) {
        if (this.gameMode === "endless" || this.gameMode === "creative") {
          const maxOverflowPins = (d.shape === "circle" ? d.pinThresholdCircle : d.pinThresholdSquare) * 2;
          if (d.pendingPins < maxOverflowPins) d.pendingPins += 1;
        } else {
          d.pendingPins += 1;
        }
        const rawBase =
          d.shape === "circle"
            ? (p?.baseCirclePinIntervalTicks ?? 9)
            : (p?.baseSquarePinIntervalTicks ?? 13);
        const mult = this.challengeModifiers?.pinRateMultiplier ?? 1;
        const baseInterval = mult !== 1 ? rawBase / Math.max(0.25, mult) : rawBase;
        const jitter = this.rng.nextInt(3) - 1; // -1, 0, or +1
        d.pinCooldownTicks = Math.max(3, Math.round(baseInterval * weekFactor) + jitter);
      }
    }
  }

          dispatchCommuters()       {
    const dests = Array.from(this.destinations.values())
      .filter((d) => d.pendingPins > 0)
      .sort((a, b) => {
        if (b.overcrowdingTicks !== a.overcrowdingTicks) return b.overcrowdingTicks - a.overcrowdingTicks;
        if (b.pendingPins !== a.pendingPins) return b.pendingPins - a.pendingPins;
        return a.id < b.id ? -1 : 1;
      });

    const houses = Array.from(this.houses.values()).sort((a, b) => (a.id < b.id ? -1 : 1));

    for (const dest of dests) {
      while (dest.pendingPins > 0) {
        let bestHouse                 = null;
        let bestPath                     = null;
        let bestLen = Infinity;

        for (const h of houses) {
          if (h.color !== dest.color || h.availableCars <= 0) continue;
          const path = this.findPath(h.pos, dest.pos);
          if (!path || path.length < 2) continue;
          if (path.length < bestLen || (path.length === bestLen && bestHouse && h.id < bestHouse.id)) {
            bestHouse = h;
            bestPath = path;
            bestLen = path.length;
          }
        }

        if (!bestHouse || !bestPath) break;
        const carId = `c${++this.nextCarSeq}`;
        bestHouse.availableCars -= 1;
        dest.pendingPins -= 1;
        dest.assignedPins += 1;
        this.cars.set(carId, {
          id: carId,
          houseId: bestHouse.id,
          destinationId: dest.id,
          color: dest.color,
          phase: "outbound",
          route: bestPath,
          routeIndex: 0,
          stepProgressTicks: 0,
          stepTravelTicks: this.getStepTravelTicks(bestPath[0], bestPath[1]),
          dwellRemainingTicks: 0,
          startedAtTick: this.tickCount,
        });
      }
    }
  }

          stepCars()       {
    const useDirectedLanes = this.level.physics?.directedLaneQueueing === true || this.fullMechanicsEnabled;
    const baseLaneCap = this.level.physics?.laneCapacity ?? 2;
    const laneOccupancy = new Map                ();
    const blockedRailTiles = new Set         ();
    const blockedFerryTiles = new Set         ();
    const intersectionAxisClaims = new Map                      ();
    if (this.fullMechanicsEnabled) {
      for (const tr of this.getActiveTransits()) {
        for (const p of tr.occupiedTiles) {
          if (tr.kind === "rail") blockedRailTiles.add(tileKey(p));
          else blockedFerryTiles.add(tileKey(p));
        }
      }
    }
    this.tileOccupancy.clear();

    for (const c of this.cars.values()) {
      if (c.phase === "dwelling") continue;
      const curPos = c.route[c.routeIndex];
      if (curPos) {
        const k = tileKey(curPos);
        this.tileOccupancy.set(k, (this.tileOccupancy.get(k) ?? 0) + 1);
        if (useDirectedLanes && c.routeIndex + 1 < c.route.length) {
          const lk = `${k}->${tileKey(c.route[c.routeIndex + 1])}`;
          laneOccupancy.set(lk, (laneOccupancy.get(lk) ?? 0) + 1);
        }
      }
    }

    const sortedIds = useDirectedLanes
      ? Array.from(this.cars.values())
          .sort((a, b) => {
            if (b.routeIndex !== a.routeIndex) return b.routeIndex - a.routeIndex;
            if (a.startedAtTick !== b.startedAtTick) return a.startedAtTick - b.startedAtTick;
            return a.id < b.id ? -1 : 1;
          })
          .map((c) => c.id)
      : Array.from(this.cars.keys()).sort();

    for (const id of sortedIds) {
      const c = this.cars.get(id);
      if (!c) continue;

      if (c.phase === "dwelling") {
        c.dwellRemainingTicks -= 1;
        if (c.dwellRemainingTicks <= 0) {
          const dest = this.destinations.get(c.destinationId);
          const house = this.houses.get(c.houseId);
          if (!dest || !house) {
            this.cars.delete(c.id);
            continue;
          }
          const backPath = this.findPath(dest.pos, house.pos);
          if (!backPath || backPath.length < 2) {
            this.returnCarToHouse(c);
            continue;
          }
          c.phase = "returning";
          c.route = backPath;
          c.routeIndex = 0;
          c.stepProgressTicks = 0;
          c.stepTravelTicks = this.getStepTravelTicks(backPath[0], backPath[1]);
          if (useDirectedLanes) {
            const lk = `${tileKey(backPath[0])}->${tileKey(backPath[1])}`;
            laneOccupancy.set(lk, (laneOccupancy.get(lk) ?? 0) + 1);
          }
        }
        continue;
      }

      c.stepProgressTicks += 1;
      if (c.stepProgressTicks < c.stepTravelTicks) continue;

      const prevPos = c.route[c.routeIndex];
      const prevKey = tileKey(prevPos);
      const nextIdx = c.routeIndex + 1;
      if (nextIdx >= c.route.length - 1) {
        if (useDirectedLanes && c.routeIndex + 1 < c.route.length) {
          const prevLk = `${prevKey}->${tileKey(c.route[c.routeIndex + 1])}`;
          laneOccupancy.set(prevLk, Math.max(0, (laneOccupancy.get(prevLk) ?? 1) - 1));
        }
        this.tileOccupancy.set(prevKey, Math.max(0, (this.tileOccupancy.get(prevKey) ?? 1) - 1));
        // Reached destination or home.
        if (c.phase === "outbound") {
          const dest = this.destinations.get(c.destinationId);
          this.score += 1;
          if (this.gameMode === "budget") {
            this.budgetCash += this.budgetFarePerTrip;
            this.budgetTotalRevenue += this.budgetFarePerTrip;
          }
          if (dest) {
            dest.assignedPins = Math.max(0, dest.assignedPins - 1);
            dest.servedCount += 1;
            if (this.fullMechanicsEnabled && dest.overcrowdingTicks > 0) {
              dest.overcrowdingTicks = Math.max(0, dest.overcrowdingTicks - 4);
            }
          }
          c.phase = "dwelling";
          c.dwellRemainingTicks = this.level.physics?.dwellTicks ?? 2;
        } else {
          const house = this.houses.get(c.houseId);
          if (house) house.availableCars = Math.min(house.maxCars, house.availableCars + 1);
          this.cars.delete(c.id);
        }
        continue;
      }

      const nextPos = c.route[nextIdx];
      const nextTile = this.getTile(nextPos);
      const isMotorwayJump = manhattan(prevPos, nextPos) > 1 && !this.isDiagonalRoad(prevPos, nextPos);
      const hopStillValid = isMotorwayJump
        ? Boolean(nextTile?.hasRoad) &&
          Array.from(this.motorways.values()).some(
            (m) =>
              (coordsEqual(m.from, prevPos) && coordsEqual(m.to, nextPos)) ||
              (coordsEqual(m.to, prevPos) && coordsEqual(m.from, nextPos)),
          )
        : Boolean(nextTile && (nextTile.hasRoad || nextTile.buildingId !== null));
      if (!hopStillValid) {
        const goalPos = c.route[c.route.length - 1];
        const alt = goalPos ? this.findPath(prevPos, goalPos) : null;
        if (alt && alt.length >= 2) {
          c.route = alt;
          c.routeIndex = 0;
          c.stepProgressTicks = 0;
          c.stepTravelTicks = this.getStepTravelTicks(alt[0], alt[1]);
        } else {
          if (useDirectedLanes && c.routeIndex + 1 < c.route.length) {
            const prevLk = `${prevKey}->${tileKey(c.route[c.routeIndex + 1])}`;
            laneOccupancy.set(prevLk, Math.max(0, (laneOccupancy.get(prevLk) ?? 1) - 1));
          }
          this.tileOccupancy.set(prevKey, Math.max(0, (this.tileOccupancy.get(prevKey) ?? 1) - 1));
          this.returnCarToHouse(c);
        }
        continue;
      }
      if (this.fullMechanicsEnabled && nextTile && blockedRailTiles.has(tileKey(nextPos))) {
        continue;
      }
      if (this.fullMechanicsEnabled && !isMotorwayJump && nextTile) {
        const nk = tileKey(nextPos);
        if (nextTile.hasBridge && blockedFerryTiles.has(nk)) continue;
        const axis              =
          Math.abs(nextPos.x - prevPos.x) >= Math.abs(nextPos.y - prevPos.y) ? "EW" : "NS";
        if (nextTile.hasTrafficLight) {
          const claimed = intersectionAxisClaims.get(nk);
          if (claimed && claimed !== axis) continue;
          const { greenAxis } = getTrafficLightSignalState(this.tickCount, nextPos);
          if (axis !== greenAxis) {
            const perpDirs = axis === "EW" ? [CARDINAL_DELTAS.N, CARDINAL_DELTAS.S] : [CARDINAL_DELTAS.E, CARDINAL_DELTAS.W];
            const perpWaiting = perpDirs.some((d) => {
              const pk = tileKey({ x: nextPos.x + d.x, y: nextPos.y + d.y });
              return (this.tileOccupancy.get(pk) ?? 0) > 0;
            });
            if (perpWaiting) continue;
          }
          intersectionAxisClaims.set(nk, axis);
        } else if (nextTile.hasRoundabout) {
          const ringOcc = this.tileOccupancy.get(nk) ?? 0;
          const ringCap = this.getTileCapacity(nextTile);
          if (ringOcc >= ringCap) continue;
        } else if (this.getRoadDegree(nextPos) >= 3) {
          const claimed = intersectionAxisClaims.get(nk);
          if (claimed && claimed !== axis) continue;
          intersectionAxisClaims.set(nk, axis);
        }
      }
      if (useDirectedLanes) {
        const afterPos = c.route[nextIdx + 1];
        const nextLk = `${tileKey(nextPos)}->${tileKey(afterPos)}`;
        const laneOcc = laneOccupancy.get(nextLk) ?? 0;
        const laneCap = nextTile?.hasRoundabout
          ? baseLaneCap + 2
          : nextTile?.hasTrafficLight
            ? baseLaneCap + 1
            : baseLaneCap;
        if (laneOcc >= laneCap) continue;

        const prevLk = `${prevKey}->${tileKey(nextPos)}`;
        laneOccupancy.set(prevLk, Math.max(0, (laneOccupancy.get(prevLk) ?? 1) - 1));
        laneOccupancy.set(nextLk, laneOcc + 1);
      } else {
        const occ = this.tileOccupancy.get(tileKey(nextPos)) ?? 0;
        const cap = nextTile ? this.getTileCapacity(nextTile) : 2;
        if (occ >= cap) continue;
      }

      this.tileOccupancy.set(prevKey, Math.max(0, (this.tileOccupancy.get(prevKey) ?? 1) - 1));
      const nextKey = tileKey(nextPos);
      this.tileOccupancy.set(nextKey, (this.tileOccupancy.get(nextKey) ?? 0) + 1);

      c.routeIndex = nextIdx;
      c.stepProgressTicks = 0;
      c.stepTravelTicks = this.getStepTravelTicks(c.route[nextIdx], c.route[nextIdx + 1]);
    }
  }

          updateOvercrowdingTimers()       {
    const canFail = this.gameMode !== "endless" && this.gameMode !== "creative";
    for (const d of Array.from(this.destinations.values()).sort((a, b) => (a.id < b.id ? -1 : 1))) {
      const threshold = d.shape === "circle" ? d.pinThresholdCircle : d.pinThresholdSquare;
      if (d.pendingPins >= threshold) {
        if (canFail) {
          d.overcrowdingTicks += 1;
          if (d.overcrowdingTicks >= this.level.overcrowdingLimitTicks) {
            this.gameOver = true;
            this.failedDestinationId = d.id;
            if (this.gameMode === "budget") this.budgetOutcome = "overcrowded";
            return;
          }
        } else {
          d.overcrowdingTicks = Math.min(this.level.overcrowdingLimitTicks - 1, d.overcrowdingTicks + 1);
        }
      } else if (d.overcrowdingTicks > 0) {
        d.overcrowdingTicks = Math.max(0, d.overcrowdingTicks - 2);
      }
    }
  }

          generateWeeklyChoices(nextWeek        )                                     {
    if (this.gameMode === "expert" && nextWeek - 1 > this.expertMaxUpgradeWeeks) {
      const grant = { roadTiles: 30, item: "roads_only", itemCount: 0, label: "+30 Road Tiles" }         ;
      return [{ ...grant, optionIndex: 0 }, { ...grant, optionIndex: 1 }];
    }
    const scriptedIdx = nextWeek - 2;
    if (
      this.gameMode !== "expert" &&
      !this.challengeModifiers?.blockedUpgrades?.length &&
      this.level.scriptedWeeklyUpgrades &&
      scriptedIdx >= 0 &&
      scriptedIdx < this.level.scriptedWeeklyUpgrades.length
    ) {
      const [s0, s1] = this.level.scriptedWeeklyUpgrades[scriptedIdx];
      return [{ ...s0, optionIndex: 0 }, { ...s1, optionIndex: 1 }];
    }
    if (!this.fullMechanicsEnabled && this.gameMode !== "expert") {
      const optA                  =
        nextWeek % 2 === 0
          ? { optionIndex: 0, roadTiles: 20, item: "motorway", itemCount: 1, label: "+20 Roads & 1 Motorway" }
          : { optionIndex: 0, roadTiles: 20, item: "roundabout", itemCount: 1, label: "+20 Roads & 1 Roundabout" };
      const optB                  =
        nextWeek <= 3 || this.rng.chance(0.55)
          ? { optionIndex: 1, roadTiles: 20, item: "bridge", itemCount: 2, label: "+20 Roads & 2 Bridges" }
          : { optionIndex: 1, roadTiles: 20, item: "traffic_light", itemCount: 2, label: "+20 Roads & 2 Traffic Lights" };
      return [optA, optB];
    }

    const hasHills = this.tiles.some((t) => t.terrain === "hill");
    const hasRiver = this.tiles.some((t) => t.terrain === "river");
    const allowed = new Set               (
      this.level.allowedUpgrades ?? [
        "motorway",
        ...(hasRiver ? (["bridge"]         ) : []),
        ...(hasHills ? (["tunnel"]         ) : []),
        "roundabout",
        "traffic_light",
        "roads_only",
      ],
    );
    if (!hasHills) allowed.delete("tunnel");
    if (!hasRiver) allowed.delete("bridge");
    for (const b of this.challengeModifiers?.blockedUpgrades ?? []) allowed.delete(b);
    if (this.gameMode === "expert" && this.lastExpertUpgrade && this.lastExpertUpgrade !== "roads_only") {
      allowed.delete(this.lastExpertUpgrade);
    }
    const completedWeek = Math.max(1, nextWeek - 1);
    const catalog                    = [
      { optionIndex: 0, roadTiles: 20, item: "motorway", itemCount: 1, label: "+20 Roads & 1 Motorway" },
      { optionIndex: 0, roadTiles: 20, item: "roundabout", itemCount: 1, label: "+20 Roads & 1 Roundabout" },
      { optionIndex: 0, roadTiles: 20, item: "bridge", itemCount: 2, label: "+20 Roads & 2 Bridges" },
      { optionIndex: 0, roadTiles: 20, item: "tunnel", itemCount: 1, label: "+20 Roads & 1 Tunnel" },
      { optionIndex: 0, roadTiles: 20, item: "traffic_light", itemCount: 2, label: "+20 Roads & 2 Traffic Lights" },
      { optionIndex: 0, roadTiles: 30, item: "roads_only", itemCount: 0, label: "+30 Road Tiles" },
    ].filter((c) => {
      if (!allowed.has(c.item)) return false;
      if (completedWeek <= 1 && c.item === "motorway" && allowed.size > 2) return false;
      if (completedWeek <= 1 && c.item === "roads_only" && allowed.size > 2) return false;
      return true;
    });
    if (catalog.length === 0) {
      return [
        { optionIndex: 0, roadTiles: 25, item: "roads_only", itemCount: 0, label: "+25 Road Tiles" },
        { optionIndex: 1, roadTiles: 30, item: "roads_only", itemCount: 0, label: "+30 Road Tiles" },
      ];
    }
    const idxA = (nextWeek + this.rng.nextInt(catalog.length)) % catalog.length;
    let idxB = (idxA + 1 + this.rng.nextInt(Math.max(1, catalog.length - 1))) % catalog.length;
    if (idxB === idxA && catalog.length > 1) idxB = (idxA + 1) % catalog.length;
    return [
      { ...catalog[idxA], optionIndex: 0 },
      { ...catalog[idxB], optionIndex: 1 },
    ];
  }

          returnCarToHouse(c       )       {
    const house = this.houses.get(c.houseId);
    if (house) house.availableCars = Math.min(house.maxCars, house.availableCars + 1);
    if (c.phase === "outbound") {
      const dest = this.destinations.get(c.destinationId);
      if (dest) {
        dest.assignedPins = Math.max(0, dest.assignedPins - 1);
        dest.pendingPins += 1;
      }
    }
    this.cars.delete(c.id);
  }

          getTileCapacity(t              )         {
    if (t.buildingId !== null) return 8;
    if (t.hasRoundabout) return 5;
    if (t.hasTrafficLight) return 4;
    if (t.hasBridge) return 2;
    return 2;
  }

          getStepTravelTicks(from           , to           )         {
    const p = this.level.physics;
    if (this.isDiagonalRoad(from, to)) return Math.ceil(Math.SQRT2 * (p?.roadStepTicks ?? 1));
    if (manhattan(from, to) > 1) {
      // Direct motorway hop: fast express travel.
      return p?.motorwayStepTicks ?? 2;
    }
    const baseRoad = p?.roadStepTicks ?? 2;
    const t = this.getTile(to);
    if (!t) return baseRoad;
    if (t.hasRoundabout) return p?.roundaboutStepTicks ?? 1;
    const deg = this.getRoadDegree(to);
    if (deg >= 3 && !t.hasTrafficLight) {
      // Uncontrolled 3-way/4-way intersection slowdown.
      return p?.uncontrolledIntersectionStepTicks ?? 3;
    }
    return baseRoad;
  }

  isDiagonalRoad(a           , b           )          {
    if (this.level.id === LOS_ANGELES_LEVEL.id ||
        Math.abs(a.x - b.x) !== 1 || Math.abs(a.y - b.y) !== 1) return false;
    const start = this.getTile(a), end = this.getTile(b);
    if (
      !start?.hasRoad ||
      !end?.hasRoad ||
      start.pendingDelete ||
      end.pendingDelete ||
      start.terrain !== "land" ||
      end.terrain !== "land"
    ) return false;
    // Preserve existing elbows and forbid cutting through water, buildings or hills.
    return [this.getTile({x:a.x,y:b.y}), this.getTile({x:b.x,y:a.y})]
      .every(t => t?.terrain === "land" && !t.hasRoad && t.buildingId === null);
  }

  roadDirections(pos           )                       {
    if (this.level.id === LOS_ANGELES_LEVEL.id || !this.getTile(pos)?.hasRoad) return ORTHOGONAL_DELTAS;
    const extra = [{x:1,y:1},{x:-1,y:1},{x:1,y:-1},{x:-1,y:-1}]
      .filter(d => this.isDiagonalRoad(pos, {x:pos.x+d.x, y:pos.y+d.y}));
    return extra.length ? [...ORTHOGONAL_DELTAS, ...extra] : ORTHOGONAL_DELTAS;
  }

          getRoadDegree(pos           )         {
    let deg = 0;
    for (const d of this.roadDirections(pos)) {
      const nt = this.getTile({ x: pos.x + d.x, y: pos.y + d.y });
      if (nt && (nt.hasRoad || nt.buildingId !== null)) deg++;
    }
    return deg;
  }

          getBuildingDrivewayDir(buildingId               )                       {
    if (!buildingId) return null;
    const h = this.houses.get(buildingId);
    if (h) return h.drivewayDir ?? null;
    const d = this.destinations.get(buildingId);
    if (d) return d.drivewayDir ?? null;
    return null;
  }

          getRoadNeighbors(
    pos           ,
    goalK         ,
    startK          ,
  )                                                               {
    const cur = this.getTile(pos);
    if (!cur || (!cur.hasRoad && cur.buildingId === null)) return [];
    const res                                                               = [];
    const curKey = tileKey(pos);
    const startDriveway = curKey === startK ? this.getBuildingDrivewayDir(cur.buildingId) : null;

    for (const d of this.roadDirections(pos)) {
      if (startDriveway) {
        const req = CARDINAL_DELTAS[startDriveway];
        if (d.x !== req.x || d.y !== req.y) continue;
      }
      const np            = { x: pos.x + d.x, y: pos.y + d.y };
      const nt = this.getTile(np);
      if (!nt) continue;
      if (nt.hasRoad && !nt.pendingDelete) {
        const occ = this.tileOccupancy.get(tileKey(np)) ?? 0;
        const base = this.getStepTravelTicks(pos, np);
        res.push({ pos: np, cost: base + occ * 1.5, isMotorway: false });
      } else if (nt.buildingId !== null && tileKey(np) === goalK && cur.hasRoad && !cur.pendingDelete) {
        const goalDriveway = this.getBuildingDrivewayDir(nt.buildingId);
        if (goalDriveway) {
          const req = CARDINAL_DELTAS[goalDriveway];
          const allowedEntry = { x: np.x + req.x, y: np.y + req.y };
          if (!coordsEqual(pos, allowedEntry)) continue;
        }
        res.push({ pos: np, cost: 1, isMotorway: false });
      }
    }

    // Point-to-point motorway hops from road tiles.
    if (cur.hasRoad && !cur.pendingDelete) {
      for (const m of this.motorways.values()) {
        if (m.pendingDelete) continue;
        if (coordsEqual(m.from, pos)) {
          res.push({ pos: m.to, cost: 2, isMotorway: true });
        } else if (coordsEqual(m.to, pos)) {
          res.push({ pos: m.from, cost: 2, isMotorway: true });
        }
      }
    }

    return res;
  }
}

const VALID_REPLAY_GAME_MODES = new Set        (["classic", "budget", "endless", "expert", "creative"]);
const VALID_CHALLENGE_UPGRADE_ITEMS = new Set        ([
  "motorway",
  "bridge",
  "tunnel",
  "roundabout",
  "traffic_light",
  "roads_only",
]);
const VALID_INVENTORY_KEYS = new Set        ([
  "roadTiles",
  "bridges",
  "tunnels",
  "motorways",
  "roundabouts",
  "trafficLights",
]);

export function isValidChallengeModifiers(v         )                               {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const m = v                           ;
  if (m.challengeId !== undefined && (typeof m.challengeId !== "string" || m.challengeId.trim().length === 0)) {
    return false;
  }
  if (
    m.pinRateMultiplier !== undefined &&
    (typeof m.pinRateMultiplier !== "number" || !Number.isFinite(m.pinRateMultiplier) || m.pinRateMultiplier < 0.25 || m.pinRateMultiplier > 10)
  ) {
    return false;
  }
  if (m.permanentRoads !== undefined && typeof m.permanentRoads !== "boolean") {
    return false;
  }
  if (m.blockedUpgrades !== undefined) {
    if (!Array.isArray(m.blockedUpgrades)) return false;
    for (const item of m.blockedUpgrades) {
      if (typeof item !== "string" || !VALID_CHALLENGE_UPGRADE_ITEMS.has(item)) return false;
    }
  }
  if (
    m.carsPerHouse !== undefined &&
    (typeof m.carsPerHouse !== "number" || !Number.isFinite(m.carsPerHouse) || !Number.isInteger(m.carsPerHouse) || m.carsPerHouse < 1 || m.carsPerHouse > 8)
  ) {
    return false;
  }
  if (m.inventoryOverrides !== undefined) {
    if (!m.inventoryOverrides || typeof m.inventoryOverrides !== "object" || Array.isArray(m.inventoryOverrides)) {
      return false;
    }
    for (const [k, val] of Object.entries(m.inventoryOverrides                           )) {
      if (!VALID_INVENTORY_KEYS.has(k)) return false;
      if (val !== undefined && (typeof val !== "number" || !Number.isFinite(val) || !Number.isInteger(val) || val < 0)) {
        return false;
      }
    }
  }
  return true;
}

function cloneChallengeModifiers(m                         )                          {
  return {
    ...(m.challengeId !== undefined ? { challengeId: m.challengeId } : {}),
    ...(m.pinRateMultiplier !== undefined ? { pinRateMultiplier: m.pinRateMultiplier } : {}),
    ...(m.permanentRoads !== undefined ? { permanentRoads: m.permanentRoads } : {}),
    ...(m.blockedUpgrades !== undefined ? { blockedUpgrades: [...m.blockedUpgrades] } : {}),
    ...(m.carsPerHouse !== undefined ? { carsPerHouse: m.carsPerHouse } : {}),
    ...(m.inventoryOverrides !== undefined ? { inventoryOverrides: { ...m.inventoryOverrides } } : {}),
  };
}

function challengeModifiersEqual(a                                , b                                )          {
  if (a === null && b === null) return true;
  if (a === null || b === null) return false;
  if ((a.challengeId ?? undefined) !== (b.challengeId ?? undefined)) return false;
  if ((a.pinRateMultiplier ?? 1) !== (b.pinRateMultiplier ?? 1)) return false;
  if (Boolean(a.permanentRoads) !== Boolean(b.permanentRoads)) return false;
  if ((a.carsPerHouse ?? 2) !== (b.carsPerHouse ?? 2)) return false;
  const ba = Array.from(new Set(a.blockedUpgrades ?? [])).sort();
  const bb = Array.from(new Set(b.blockedUpgrades ?? [])).sort();
  if (ba.length !== bb.length || ba.some((x, i) => x !== bb[i])) return false;
  const ia = a.inventoryOverrides ?? {};
  const ib = b.inventoryOverrides ?? {};
  for (const k of VALID_INVENTORY_KEYS) {
    if ((ia                                      )[k] !== (ib                                      )[k]) return false;
  }
  return true;
}
const VALID_REPLAY_ACTION_TYPES = new Set        ([
  "noop",
  "place_road",
  "place_road_line",
  "delete_road",
  "place_bridge",
  "place_tunnel",
  "place_motorway",
  "move_motorway",
  "remove_motorway",
  "place_roundabout",
  "remove_roundabout",
  "place_traffic_light",
  "remove_traffic_light",
  "rotate_building",
  "choose_upgrade",
  "continue_after_gameover",
  "creative_place_house",
  "creative_place_destination",
  "creative_recolor_building",
  "creative_relocate_building",
  "creative_delete_building",
  "creative_toggle_spawns",
  "creative_clear_board",
]);

const VALID_REPLAY_COLORS = new Set        (["red", "yellow", "blue", "teal", "purple"]);
const VALID_REPLAY_DIRS = new Set        (["N", "S", "E", "W"]);
const VALID_REPLAY_SHAPES = new Set        (["square", "circle"]);

export function validateMiniMotorwaysReplay(
  replay         ,
  expectedLevel                    ,
)                                                     {
  if (!replay || typeof replay !== "object" || Array.isArray(replay)) return { ok: false, reason: "replay_not_object" };
  const r = replay                                ;
  if (r.formatVersion !== 1) return { ok: false, reason: `unsupported_format_version:${String(r.formatVersion)}` };
  if (typeof r.seed !== "number" || !Number.isFinite(r.seed) || !Number.isInteger(r.seed)) {
    return { ok: false, reason: "invalid_seed" };
  }
  if (typeof r.levelId !== "string" || r.levelId.length === 0) {
    return { ok: false, reason: "invalid_level_id" };
  }
  if (expectedLevel && r.levelId !== expectedLevel.id) {
    return { ok: false, reason: `level_id_mismatch:${r.levelId}!=${expectedLevel.id}` };
  }
  if (r.gameMode !== undefined && (typeof r.gameMode !== "string" || !VALID_REPLAY_GAME_MODES.has(r.gameMode))) {
    return { ok: false, reason: "invalid_game_mode" };
  }
  if (r.progressiveBounds !== undefined && typeof r.progressiveBounds !== "boolean") {
    return { ok: false, reason: "invalid_progressive_bounds" };
  }
  if (r.challengeModifiers !== undefined && !isValidChallengeModifiers(r.challengeModifiers)) {
    return { ok: false, reason: "invalid_challenge_modifiers" };
  }
  if (!Array.isArray(r.actions)) return { ok: false, reason: "actions_not_array" };
  const checkCoord = (p         )          => {
    if (!p || typeof p !== "object" || Array.isArray(p)) return false;
    const c = p             ;
    if (typeof c.x !== "number" || typeof c.y !== "number" || !Number.isInteger(c.x) || !Number.isInteger(c.y)) return false;
    if (expectedLevel && (c.x < 0 || c.x >= expectedLevel.width || c.y < 0 || c.y >= expectedLevel.height)) return false;
    return true;
  };
  const checkNonEmptyId = (id         )          => typeof id === "string" && id.length > 0;
  const checkColor = (c         )          => typeof c === "string" && VALID_REPLAY_COLORS.has(c);
  const checkDirNullable = (d         )          => d === null || (typeof d === "string" && VALID_REPLAY_DIRS.has(d));
  const checkOptionalDir = (d         )          => d === undefined || checkDirNullable(d);
  let prevTick = 0;
  for (let i = 0; i < r.actions.length; i++) {
    const entry = r.actions[i];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return { ok: false, reason: `invalid_entry:${i}` };
    if (typeof entry.tick !== "number" || !Number.isFinite(entry.tick) || !Number.isInteger(entry.tick) || entry.tick < prevTick || entry.tick > 1_000_000) {
      return { ok: false, reason: `invalid_action_tick:${i}` };
    }
    prevTick = entry.tick;
    const act = entry.action                                       ;
    if (!act || typeof act !== "object" || Array.isArray(act) || typeof act.type !== "string" || !VALID_REPLAY_ACTION_TYPES.has(act.type)) {
      return { ok: false, reason: `invalid_action_type:${i}` };
    }
    switch (act.type) {
      case "place_road":
      case "delete_road":
      case "place_bridge":
      case "place_tunnel":
      case "place_roundabout":
      case "remove_roundabout":
      case "place_traffic_light":
      case "remove_traffic_light":
        if (!checkCoord(act.pos)) return { ok: false, reason: `invalid_action_pos:${i}` };
        break;
      case "place_road_line":
        if (!Array.isArray(act.path) || act.path.length === 0 || act.path.length > 64) {
          return { ok: false, reason: `invalid_action_path:${i}` };
        }
        for (const p of act.path) {
          if (!checkCoord(p)) return { ok: false, reason: `invalid_action_path:${i}` };
        }
        break;
      case "place_motorway":
        if (!checkCoord(act.from)) return { ok: false, reason: `invalid_action_from:${i}` };
        if (!checkCoord(act.to)) return { ok: false, reason: `invalid_action_to:${i}` };
        break;
      case "move_motorway":
        if (!checkNonEmptyId(act.id)) return { ok: false, reason: `invalid_action_id:${i}` };
        if (!checkCoord(act.from)) return { ok: false, reason: `invalid_action_from:${i}` };
        if (!checkCoord(act.to)) return { ok: false, reason: `invalid_action_to:${i}` };
        break;
      case "remove_motorway":
      case "creative_delete_building":
        if (!checkNonEmptyId(act.id)) return { ok: false, reason: `invalid_action_id:${i}` };
        break;
      case "rotate_building":
        if (!checkNonEmptyId(act.id)) return { ok: false, reason: `invalid_action_id:${i}` };
        if (!checkDirNullable(act.drivewayDir)) return { ok: false, reason: `invalid_action_dir:${i}` };
        break;
      case "choose_upgrade":
        if (act.optionIndex !== 0 && act.optionIndex !== 1) {
          return { ok: false, reason: `invalid_upgrade_index:${i}` };
        }
        break;
      case "continue_after_gameover":
        if (act.targetMode !== "endless" && act.targetMode !== "creative") {
          return { ok: false, reason: `invalid_target_mode:${i}` };
        }
        break;
      case "creative_place_house":
        if (!checkCoord(act.pos)) return { ok: false, reason: `invalid_action_pos:${i}` };
        if (!checkColor(act.color)) return { ok: false, reason: `invalid_action_color:${i}` };
        if (!checkOptionalDir(act.drivewayDir)) return { ok: false, reason: `invalid_action_dir:${i}` };
        break;
      case "creative_place_destination":
        if (!checkCoord(act.pos)) return { ok: false, reason: `invalid_action_pos:${i}` };
        if (!checkColor(act.color)) return { ok: false, reason: `invalid_action_color:${i}` };
        if (act.shape !== undefined && (typeof act.shape !== "string" || !VALID_REPLAY_SHAPES.has(act.shape))) {
          return { ok: false, reason: `invalid_action_shape:${i}` };
        }
        if (!checkOptionalDir(act.drivewayDir)) return { ok: false, reason: `invalid_action_dir:${i}` };
        break;
      case "creative_recolor_building":
        if (!checkNonEmptyId(act.id)) return { ok: false, reason: `invalid_action_id:${i}` };
        if (!checkColor(act.color)) return { ok: false, reason: `invalid_action_color:${i}` };
        break;
      case "creative_relocate_building":
        if (!checkNonEmptyId(act.id)) return { ok: false, reason: `invalid_action_id:${i}` };
        if (!checkCoord(act.pos)) return { ok: false, reason: `invalid_action_pos:${i}` };
        if (!checkOptionalDir(act.drivewayDir)) return { ok: false, reason: `invalid_action_dir:${i}` };
        break;
      case "creative_toggle_spawns":
        if (typeof act.paused !== "boolean") return { ok: false, reason: `invalid_action_paused:${i}` };
        break;
      case "creative_clear_board":
      case "noop":
        break;
    }
  }
  return { ok: true };
}

export function replayMiniMotorways(
  replay                     ,
  targetTick         ,
  level                    = LOS_ANGELES_LEVEL,
)                   {
  const check = validateMiniMotorwaysReplay(replay, level);
  if (!check.ok) {
    throw new Error(`Invalid MiniMotorwaysReplay: ${check.reason}`);
  }
  if (targetTick !== undefined && (!Number.isFinite(targetTick) || !Number.isInteger(targetTick) || targetTick < 0 || targetTick > 1_000_000)) {
    throw new Error(`Invalid MiniMotorwaysReplay targetTick: ${String(targetTick)}`);
  }
  const sim = new MiniMotorwaysSim({
    seed: replay.seed,
    level,
    ...(replay.gameMode !== undefined ? { gameMode: replay.gameMode } : {}),
    ...(replay.progressiveBounds ? { progressiveBounds: true } : {}),
    ...(replay.challengeModifiers !== undefined ? { challengeModifiers: cloneChallengeModifiers(replay.challengeModifiers) } : {}),
  });
  const actions = replay.actions.slice();
  const lastTick = actions.length > 0 ? actions[actions.length - 1].tick : 0;
  const endTick = targetTick ?? lastTick;

  let idx = 0;
  while (sim.tick <= endTick) {
    while (idx < actions.length && actions[idx].tick === sim.tick) {
      sim.applyBotAction(actions[idx].action);
      idx++;
    }
    if (sim.tick === endTick || sim.isGameOver) break;
    sim.stepTick(1);
  }
  return sim;
}

function cloneMmAction(action                     )                      {
  switch (action.type) {
    case "place_road":
    case "delete_road":
    case "place_bridge":
    case "place_roundabout":
    case "remove_roundabout":
    case "place_tunnel":
    case "place_traffic_light":
    case "remove_traffic_light":
      return { type: action.type, pos: { x: action.pos.x, y: action.pos.y } };
    case "place_road_line":
      return { type: "place_road_line", path: action.path.map((p) => ({ x: p.x, y: p.y })) };
    case "move_motorway":
      return {
        type: "move_motorway",
        id: action.id,
        from: { x: action.from.x, y: action.from.y },
        to: { x: action.to.x, y: action.to.y },
      };
    case "creative_place_house":
    case "creative_place_destination":
    case "creative_relocate_building":
      return { ...action, pos: { x: action.pos.x, y: action.pos.y } };
    case "rotate_building":
    case "continue_after_gameover":
    case "creative_recolor_building":
    case "creative_delete_building":
    case "creative_toggle_spawns":
    case "creative_clear_board":
      return { ...action };
    case "place_motorway":
      return {
        type: "place_motorway",
        from: { x: action.from.x, y: action.from.y },
        to: { x: action.to.x, y: action.to.y },
      };
    case "remove_motorway":
      return { type: "remove_motorway", id: action.id };
    case "choose_upgrade":
      return { type: "choose_upgrade", optionIndex: action.optionIndex };
    case "noop":
      return { type: "noop" };
  }
}

// -----------------------------------------------------------------------------
// Sourced Empirical Trace Checkpoints & Human Input Parity Harness (GKqlRgPVmM4)
// -----------------------------------------------------------------------------

                                    
                              
                                             
                                
                                  
                          
                        
                              
                           
                                 
                                  
                                        
                                
                                            
 

export const LA_EMPIRICAL_TRACE_CHECKPOINTS                               = [
  {
    evidenceId: "EV-02",
    split: "calibration",
    videoTimeSec: 30.0,
    screenshotFile: "browser-screenshot-www-youtube-com-mxvnmf1o-ea83ab27.png",
    sha256: "0d9e17ff11716ea5b82ed24ec0e95b0db1aa67abc88b83376bf11a3d1fde9031",
    week: 1,
    dayName: "Mon",
    simTick: 10,
    observedScore: 0,
    observedHouses: 2,
    observedDestinations: 1,
    cameraTilePx: 69,
    activeColors: ["yellow"],
  },
  {
    evidenceId: "EV-03",
    split: "calibration",
    videoTimeSec: 35.0,
    screenshotFile: "browser-screenshot-www-youtube-com-mxvnjkp5-fa541a2a.png",
    sha256: "cf2578921d385fc3b455dd1376e152d907c2c68bc9c82de9d66528d8f5c221aa",
    week: 1,
    dayName: "Tue",
    simTick: 22,
    observedScore: 1,
    observedHouses: 2,
    observedDestinations: 1,
    cameraTilePx: 69,
    activeColors: ["yellow"],
  },
  {
    evidenceId: "EV-04",
    split: "calibration",
    videoTimeSec: 65.0,
    screenshotFile: "browser-screenshot-www-youtube-com-mxvnkflz-0688aac7.png",
    sha256: "d3a8299528e7770a5474439fe8eb2e29e3eb322cc116744f6b7e2178619aee68",
    week: 1,
    dayName: "Fri",
    simTick: 82,
    observedScore: 5,
    observedHouses: 3,
    observedDestinations: 2,
    cameraTilePx: 67,
    activeColors: ["yellow", "red"],
  },
  {
    evidenceId: "EV-05",
    split: "calibration",
    videoTimeSec: 84.0,
    screenshotFile: "browser-screenshot-www-youtube-com-mxvnp6ms-aa9562ec.png",
    sha256: "578aa52b5e8d15e081195084c2c352331ddf215e3dde569bc5795faca3841013",
    week: 1,
    dayName: "Sat",
    simTick: 118,
    observedScore: 7,
    observedHouses: 4,
    observedDestinations: 2,
    cameraTilePx: 66,
    activeColors: ["yellow", "red"],
  },
  {
    evidenceId: "EV-06",
    split: "calibration",
    videoTimeSec: 96.0,
    screenshotFile: "browser-screenshot-www-youtube-com-mxvnq5xj-7908d162.png",
    sha256: "ce78bcd9597a80d4e1126f4b6a9a473b1f5353ca5e60d989642a8ee7c7ad5f09",
    week: 1,
    dayName: "Sun",
    simTick: 138,
    observedScore: 11,
    observedHouses: 4,
    observedDestinations: 2,
    cameraTilePx: 65,
    activeColors: ["yellow", "red"],
  },
  {
    evidenceId: "EV-08",
    split: "calibration",
    videoTimeSec: 106.0,
    screenshotFile: "browser-screenshot-www-youtube-com-mxvo2wnv-c71280ac.png",
    sha256: "a7599a5a8e40d8189a666990e0ac5917013b06c28b853790221b869af24b8786",
    week: 2,
    dayName: "Mon",
    simTick: 146,
    observedScore: 13,
    observedHouses: 4,
    observedDestinations: 2,
    cameraTilePx: 64,
    activeColors: ["yellow", "red"],
  },
  {
    evidenceId: "EV-09",
    split: "calibration",
    videoTimeSec: 210.0,
    screenshotFile: "browser-screenshot-www-youtube-com-mxvo4vkl-2b3e26ea.png",
    sha256: "83cbf737672421269ca622549557b9146329058fd888ad9ad8100b6ba3857941",
    week: 2,
    dayName: "Sun",
    simTick: 278,
    observedScore: 39,
    observedHouses: 8,
    observedDestinations: 4,
    cameraTilePx: 51,
    activeColors: ["yellow", "red"],
  },
  {
    evidenceId: "EV-11",
    split: "withheld",
    videoTimeSec: 325.0,
    screenshotFile: "browser-screenshot-www-youtube-com-mxvo7dhx-378cb791.png",
    sha256: "2e9d9655c9c7679b969ec7b9f5b160e7db43cc47a686987d376afb89bcc59c56",
    week: 3,
    dayName: "Sun",
    simTick: 418,
    observedScore: 77,
    observedHouses: 12,
    observedDestinations: 6,
    cameraTilePx: 40,
    activeColors: ["yellow", "red", "blue"],
  },
  {
    evidenceId: "EV-12",
    split: "withheld",
    videoTimeSec: 445.0,
    screenshotFile: "browser-screenshot-www-youtube-com-mxvo9p6i-340e6b9f.png",
    sha256: "b1ef1d3cfc20dc0ce7039fd04e7fab1749781e91d1da61c76f68513b9e9d2f65",
    week: 4,
    dayName: "Fri",
    simTick: 520,
    observedScore: 122,
    observedHouses: 13,
    observedDestinations: 7,
    cameraTilePx: 35,
    activeColors: ["yellow", "red", "blue"],
  },
  {
    evidenceId: "EV-13",
    split: "withheld",
    videoTimeSec: 555.0,
    screenshotFile: "browser-screenshot-www-youtube-com-mxvoawv1-d260f0c0.png",
    sha256: "dafb15cfa087ab78d5c8866f3f7c5d13bcdeb135bce8dde9261b616f2a9f0ff0",
    week: 5,
    dayName: "Thu",
    simTick: 630,
    observedScore: 180,
    observedHouses: 18,
    observedDestinations: 7,
    cameraTilePx: 31,
    activeColors: ["yellow", "red", "blue"],
  },
];

export function buildLaEmpiricalHumanReplay(seed = 1001)                      {
  const level = LOS_ANGELES_EMPIRICAL_LEVEL;
  const terrain = new Map                    ();
  for (let y = 0; y < level.height; y++) {
    for (let x = 0; x < level.width; x++) terrain.set(tileKey({ x, y }), "land");
  }
  for (const ov of level.terrainOverrides) terrain.set(tileKey(ov.pos), ov.terrain);

  const allBuildings = new Set         ();
  for (const sp of [...level.initialSpawns, ...level.scheduledSpawns]) {
    allBuildings.add(tileKey(sp.pos));
  }

  const placedRoads = new Set         ();
  const placedBridges = new Set         ();
  const actions                     = [];

  const connectCorridor = (tick        , from           , to           , allowRiverBridge = false) => {
    const startK = tileKey(from);
    const goalK = tileKey(to);
    const dist = new Map                 ([[startK, 0]]);
    const prev = new Map                    ();
    const pq                                          = [{ pos: from, cost: 0 }];
    const seen = new Set         ();

    while (pq.length > 0) {
      pq.sort((a, b) => a.cost - b.cost);
      const cur = pq.shift() ;
      const ck = tileKey(cur.pos);
      if (seen.has(ck)) continue;
      seen.add(ck);
      if (ck === goalK) break;

      for (const d of ORTHOGONAL_DELTAS) {
        const np = { x: cur.pos.x + d.x, y: cur.pos.y + d.y };
        if (np.x < 0 || np.x >= level.width || np.y < 0 || np.y >= level.height) continue;
        const nk = tileKey(np);
        if (nk === goalK) {
          if (ck !== startK) {
            const nextCost = cur.cost + 0.1;
            if (nextCost < (dist.get(nk) ?? Infinity)) {
              dist.set(nk, nextCost);
              prev.set(nk, cur.pos);
              pq.push({ pos: np, cost: nextCost });
            }
          }
          continue;
        }
        if (allBuildings.has(nk)) continue;
        const ter = terrain.get(nk) ?? "land";
        if (ter === "coast" || ter === "hill") continue;
        if (ter === "river" && !placedBridges.has(nk) && !allowRiverBridge) continue;

        const stepCost = placedRoads.has(nk) ? 0.25 : ter === "river" ? 6.0 : 1.0;
        const nextCost = cur.cost + stepCost;
        if (nextCost < (dist.get(nk) ?? Infinity)) {
          dist.set(nk, nextCost);
          prev.set(nk, cur.pos);
          pq.push({ pos: np, cost: nextCost });
        }
      }
    }

    const chain              = [];
    let cursor = prev.get(goalK);
    while (cursor && tileKey(cursor) !== startK) {
      chain.push(cursor);
      cursor = prev.get(tileKey(cursor));
    }
    chain.reverse();
    for (const pos of chain) {
      const k = tileKey(pos);
      if (placedRoads.has(k)) continue;
      const ter = terrain.get(k) ?? "land";
      if (ter === "river") {
        actions.push({ tick, action: { type: "place_bridge", pos } });
        placedBridges.add(k);
        placedRoads.add(k);
      } else {
        actions.push({ tick, action: { type: "place_road", pos } });
        placedRoads.add(k);
      }
    }
  };

  // Week 1 (EV-02..EV-07): Yellow starter arterial + mid-week Red branch + W1 Sunday Roundabout
  connectCorridor(0, { x: 14, y: 4 }, { x: 6, y: 5 }, false);
  connectCorridor(0, { x: 14, y: 7 }, { x: 10, y: 5 }, false);
  connectCorridor(76, { x: 11, y: 4 }, { x: 7, y: 11 }, false);
  connectCorridor(113, { x: 12, y: 7 }, { x: 10, y: 7 }, false);
  actions.push({ tick: 140, action: { type: "choose_upgrade", optionIndex: 1 } }); // +20 Roads & 1 Roundabout
  if (!placedRoads.has("10,7")) {
    actions.push({ tick: 141, action: { type: "place_road", pos: { x: 10, y: 7 } } });
    placedRoads.add("10,7");
  }
  actions.push({ tick: 141, action: { type: "place_roundabout", pos: { x: 10, y: 7 } } });

  // Week 2 (EV-08..EV-10): West Yellow #2 + 1st LA River Bridge + eastern Yellow/Red links + W2 Sunday +30 Roads
  connectCorridor(156, { x: 14, y: 7 }, { x: 4, y: 7 }, false);
  connectCorridor(166, { x: 18, y: 5 }, { x: 6, y: 5 }, true); // Builds 1st LA River bridge
  connectCorridor(181, { x: 11, y: 4 }, { x: 19, y: 10 }, true);
  connectCorridor(196, { x: 18, y: 9 }, { x: 6, y: 5 }, false);
  connectCorridor(206, { x: 9, y: 5 }, { x: 7, y: 11 }, false);
  connectCorridor(236, { x: 9, y: 6 }, { x: 19, y: 10 }, false);
  actions.push({ tick: 280, action: { type: "choose_upgrade", optionIndex: 0 } }); // +30 Road Tiles

  // Week 3 Withheld (EV-11): 3rd Red NE dest + 2nd LA River Bridge for SE->NW Blue corridor
  connectCorridor(296, { x: 12, y: 7 }, { x: 18, y: 3 }, false);
  connectCorridor(316, { x: 11, y: 9 }, { x: 7, y: 11 }, false);
  connectCorridor(332, { x: 20, y: 12 }, { x: 5, y: 3 }, true); // Builds 2nd LA River bridge
  connectCorridor(352, { x: 21, y: 13 }, { x: 5, y: 3 }, false);
  connectCorridor(382, { x: 9, y: 12 }, { x: 5, y: 3 }, false);
  actions.push({ tick: 420, action: { type: "choose_upgrade", optionIndex: 0 } });

  // Week 4 Withheld (EV-12): NE Pasadena Blue dest #2 + south Blue house #4
  connectCorridor(452, { x: 20, y: 12 }, { x: 21, y: 4 }, false);
  connectCorridor(476, { x: 10, y: 12 }, { x: 21, y: 4 }, false);
  actions.push({ tick: 560, action: { type: "choose_upgrade", optionIndex: 0 } });

  // Week 5 Withheld (EV-13): Yellow suburban wave west & east of LA River
  connectCorridor(566, { x: 12, y: 8 }, { x: 4, y: 7 }, false);
  connectCorridor(581, { x: 13, y: 8 }, { x: 4, y: 7 }, false);
  connectCorridor(596, { x: 12, y: 10 }, { x: 4, y: 7 }, false);
  connectCorridor(606, { x: 20, y: 5 }, { x: 6, y: 5 }, false);
  connectCorridor(619, { x: 20, y: 8 }, { x: 6, y: 5 }, false);

  actions.sort((a, b) => a.tick - b.tick);
  return {
    formatVersion: 1,
    levelId: level.id,
    seed,
    actions,
  };
}

                                        
                              
                                             
                                
                           
                           
                                 
                               
                              
                                  
                                 
                                     
                                        
                                  
                                   
                                  
 

                                      
                        
                                    
                                                  
                                        
                                       
                                     
                                    
                                         
                                        
                                             
 

export function evaluateLaTraceParity(seed = 1001)                      {
  const humanReplay = buildLaEmpiricalHumanReplay(seed);
  const beforeLevel                    = {
    ...LOS_ANGELES_EMPIRICAL_LEVEL,
    id: "los_angeles_before_uncalibrated",
    physics: LOS_ANGELES_LEGACY_PHYSICS,
  };
  const afterLevel = LOS_ANGELES_EMPIRICAL_LEVEL;

  const beforeReplay                      = { ...humanReplay, levelId: beforeLevel.id };
  const rows                          = LA_EMPIRICAL_TRACE_CHECKPOINTS.map((cp) => {
    const beforeSim = replayMiniMotorways(beforeReplay, cp.simTick, beforeLevel);
    const afterSim = replayMiniMotorways(humanReplay, cp.simTick, afterLevel);
    const legacySim = new MiniMotorwaysSim({ seed, level: LOS_ANGELES_LEVEL });
    legacySim.stepTick(cp.simTick);

    const bObs = beforeSim.getObservation();
    const aObs = afterSim.getObservation();
    const lObs = legacySim.getObservation();

    return {
      evidenceId: cp.evidenceId,
      split: cp.split,
      videoTimeSec: cp.videoTimeSec,
      simTick: cp.simTick,
      weekDay: `W${cp.week} ${cp.dayName}`,
      observedScore: cp.observedScore,
      beforeScore: bObs.score,
      afterScore: aObs.score,
      beforeAbsError: Math.abs(bObs.score - cp.observedScore),
      afterAbsError: Math.abs(aObs.score - cp.observedScore),
      observedBuildings: `${cp.observedHouses}H/${cp.observedDestinations}D`,
      legacyLevelBuildings: `${lObs.houses.length}H/${lObs.destinations.length}D`,
      afterBuildings: `${aObs.houses.length}H/${aObs.destinations.length}D`,
      beforeGameOver: bObs.gameOver,
      afterGameOver: aObs.gameOver,
    };
  });

  const cal = rows.filter((r) => r.split === "calibration");
  const wit = rows.filter((r) => r.split === "withheld");
  const mean = (xs          ) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

  const calibrationBeforeMae = Number(mean(cal.map((r) => r.beforeAbsError)).toFixed(2));
  const calibrationAfterMae = Number(mean(cal.map((r) => r.afterAbsError)).toFixed(2));
  const withheldBeforeMae = Number(mean(wit.map((r) => r.beforeAbsError)).toFixed(2));
  const withheldAfterMae = Number(mean(wit.map((r) => r.afterAbsError)).toFixed(2));
  const withheldBeforeMapePct = Number(
    mean(wit.map((r) => (r.beforeAbsError / Math.max(1, r.observedScore)) * 100)).toFixed(1),
  );
  const withheldAfterMapePct = Number(
    mean(wit.map((r) => (r.afterAbsError / Math.max(1, r.observedScore)) * 100)).toFixed(1),
  );
  const errorReductionWithheldPct = Number(
    (((withheldBeforeMae - withheldAfterMae) / Math.max(0.01, withheldBeforeMae)) * 100).toFixed(1),
  );

  return {
    seed,
    humanActionCount: humanReplay.actions.length,
    rows,
    calibrationBeforeMae,
    calibrationAfterMae,
    withheldBeforeMae,
    withheldAfterMae,
    withheldBeforeMapePct,
    withheldAfterMapePct,
    errorReductionWithheldPct,
  };
}


// --- SOURCE: mmCities.ts ---

function buildTerrainOverrides(
  entries                 
                        
                        
                        
                        
                                                          
    ,
)                                   {
  const map = new Map                               ();
  for (const rect of entries) {
    for (let y = rect.y1; y <= rect.y2; y++) {
      for (let x = rect.x1; x <= rect.x2; x++) {
        map.set(`${x},${y}`, { pos: { x, y }, terrain: rect.terrain });
      }
    }
  }
  return Array.from(map.values());
}

function buildOrthoPath(waypoints                      )                       {
  if (waypoints.length === 0) return [];
  const result              = [waypoints[0]];
  for (let i = 1; i < waypoints.length; i++) {
    let cx = result[result.length - 1].x;
    let cy = result[result.length - 1].y;
    const target = waypoints[i];
    while (cx !== target.x) {
      cx += cx < target.x ? 1 : -1;
      result.push({ x: cx, y: cy });
    }
    while (cy !== target.y) {
      cy += cy < target.y ? 1 : -1;
      result.push({ x: cx, y: cy });
    }
  }
  return result;
}

export const WELLINGTON_HARBOR_CITY                     = {
  id: "wellington_harbor",
  name: "Wellington",
  country: "New Zealand",
  subtitle: "Steep harbor ridges & tunnel passes",
  unlockScoreRequired: 0,
  expertUnlockScore: 150,
  width: 26,
  height: 16,
  ticksPerDay: 20,
  realSecondsPerDay1x: 10,
  overcrowdingLimitTicks: 40,
  initialInventory: {
    roadTiles: 30,
    bridges: 1,
    tunnels: 1,
    motorways: 0,
    roundabouts: 0,
    trafficLights: 0,
  },
  allowedUpgrades: [
    "motorway",
    "bridge",
    "tunnel",
    "roundabout",
    "traffic_light",
    "roads_only",
  ],
  terrainOverrides: buildTerrainOverrides([
    // Steep north-south hill ridge separating western suburbs from harbor basin
    { x1: 9, y1: 2, x2: 10, y2: 13, terrain: "hill" },
    // Eastern harbor bay (coast)
    { x1: 21, y1: 4, x2: 25, y2: 12, terrain: "coast" },
    { x1: 23, y1: 2, x2: 25, y2: 14, terrain: "coast" },
    // Harbor stream flowing east from the hills into the bay
    { x1: 11, y1: 8, x2: 20, y2: 8, terrain: "river" },
  ]),
  initialSpawns: [
    { tick: 0, kind: "house", id: "wel_h_red_1", color: "red", pos: { x: 5, y: 5 }, drivewayDir: "E" },
    { tick: 0, kind: "house", id: "wel_h_red_2", color: "red", pos: { x: 6, y: 7 }, drivewayDir: "E" },
    { tick: 0, kind: "destination", id: "wel_d_red_1", color: "red", pos: { x: 14, y: 5 }, drivewayDir: "W" },
    { tick: 0, kind: "house", id: "wel_h_yel_1", color: "yellow", pos: { x: 13, y: 12 }, drivewayDir: "N" },
    { tick: 0, kind: "destination", id: "wel_d_yel_1", color: "yellow", pos: { x: 17, y: 11 }, drivewayDir: "W" },
  ],
  scheduledSpawns: [
    { tick: 30, kind: "house", id: "wel_h_yel_2", color: "yellow", pos: { x: 12, y: 14 }, drivewayDir: "N" },
    { tick: 60, kind: "house", id: "wel_h_red_3", color: "red", pos: { x: 4, y: 6 }, drivewayDir: "E" },
    { tick: 95, kind: "house", id: "wel_h_blu_1", color: "blue", pos: { x: 5, y: 11 }, drivewayDir: "E" },
    { tick: 110, kind: "destination", id: "wel_d_blu_1", color: "blue", pos: { x: 18, y: 4 }, drivewayDir: "S" },
    { tick: 145, kind: "house", id: "wel_h_blu_2", color: "blue", pos: { x: 6, y: 13 }, drivewayDir: "E" },
    { tick: 180, kind: "house", id: "wel_h_red_4", color: "red", pos: { x: 3, y: 4 }, drivewayDir: "S" },
    { tick: 215, kind: "destination", id: "wel_d_red_2", color: "red", pos: { x: 19, y: 12 }, drivewayDir: "W" },
    { tick: 250, kind: "house", id: "wel_h_yel_3", color: "yellow", pos: { x: 15, y: 14 }, drivewayDir: "N" },
    { tick: 290, kind: "house", id: "wel_h_tea_1", color: "teal", pos: { x: 13, y: 2 }, drivewayDir: "S" },
    { tick: 315, kind: "destination", id: "wel_d_tea_1", color: "teal", pos: { x: 7, y: 9 }, drivewayDir: "W" },
    { tick: 355, kind: "house", id: "wel_h_tea_2", color: "teal", pos: { x: 16, y: 1 }, drivewayDir: "S" },
    { tick: 395, kind: "house", id: "wel_h_blu_3", color: "blue", pos: { x: 2, y: 12 }, drivewayDir: "E" },
    { tick: 435, kind: "destination", id: "wel_d_yel_2", color: "yellow", pos: { x: 18, y: 6 }, drivewayDir: "W" },
    { tick: 475, kind: "house", id: "wel_h_pur_1", color: "purple", pos: { x: 2, y: 8 }, drivewayDir: "E" },
    { tick: 505, kind: "destination", id: "wel_d_pur_1", color: "purple", pos: { x: 19, y: 10 }, drivewayDir: "W" },
    { tick: 550, kind: "house", id: "wel_h_pur_2", color: "purple", pos: { x: 4, y: 10 }, drivewayDir: "E" },
    { tick: 595, kind: "house", id: "wel_h_tea_3", color: "teal", pos: { x: 19, y: 2 }, drivewayDir: "S" },
    { tick: 640, kind: "house", id: "wel_h_red_5", color: "red", pos: { x: 7, y: 3 }, drivewayDir: "W" },
    { tick: 685, kind: "destination", id: "wel_d_blu_2", color: "blue", pos: { x: 15, y: 10 }, drivewayDir: "N" },
    { tick: 730, kind: "house", id: "wel_h_yel_4", color: "yellow", pos: { x: 12, y: 6 }, drivewayDir: "S" },
    { tick: 780, kind: "house", id: "wel_h_pur_3", color: "purple", pos: { x: 3, y: 14 }, drivewayDir: "E" },
    { tick: 835, kind: "destination", id: "wel_d_tea_2", color: "teal", pos: { x: 14, y: 13 }, drivewayDir: "N" },
    { tick: 890, kind: "house", id: "wel_h_blu_4", color: "blue", pos: { x: 6, y: 1 }, drivewayDir: "S" },
  ],
  transitLines: [],
};

export const ZURICH_RAIL_CITY                     = {
  id: "zurich_rail",
  name: "Zurich",
  country: "Switzerland",
  subtitle: "Limmat confluence & alpine rail loops",
  unlockScoreRequired: 100,
  expertUnlockScore: 180,
  width: 26,
  height: 16,
  ticksPerDay: 20,
  realSecondsPerDay1x: 10,
  overcrowdingLimitTicks: 40,
  initialInventory: {
    roadTiles: 30,
    bridges: 2,
    tunnels: 1,
    motorways: 0,
    roundabouts: 0,
    trafficLights: 0,
  },
  allowedUpgrades: [
    "motorway",
    "bridge",
    "tunnel",
    "roundabout",
    "traffic_light",
    "roads_only",
  ],
  terrainOverrides: buildTerrainOverrides([
    // Limmat river running north-south through central Zurich
    { x1: 13, y1: 0, x2: 13, y2: 15, terrain: "river" },
    // Sihl tributary joining the Limmat from the southwest
    { x1: 5, y1: 10, x2: 12, y2: 10, terrain: "river" },
    { x1: 5, y1: 11, x2: 5, y2: 15, terrain: "river" },
    // Alpine foothills on northwest and southeast corners
    { x1: 0, y1: 0, x2: 2, y2: 2, terrain: "hill" },
    { x1: 23, y1: 13, x2: 25, y2: 15, terrain: "hill" },
  ]),
  initialSpawns: [
    { tick: 0, kind: "house", id: "zur_h_red_1", color: "red", pos: { x: 4, y: 6 }, drivewayDir: "E" },
    { tick: 0, kind: "house", id: "zur_h_red_2", color: "red", pos: { x: 3, y: 8 }, drivewayDir: "E" },
    { tick: 0, kind: "destination", id: "zur_d_red_1", color: "red", pos: { x: 6, y: 5 }, drivewayDir: "S", isTransitHub: "train_station" },
    { tick: 0, kind: "house", id: "zur_h_blu_1", color: "blue", pos: { x: 16, y: 2 }, drivewayDir: "S" },
    { tick: 0, kind: "destination", id: "zur_d_blu_1", color: "blue", pos: { x: 19, y: 5 }, drivewayDir: "W", isTransitHub: "train_station" },
  ],
  scheduledSpawns: [
    { tick: 35, kind: "house", id: "zur_h_blu_2", color: "blue", pos: { x: 21, y: 2 }, drivewayDir: "S" },
    { tick: 70, kind: "house", id: "zur_h_red_3", color: "red", pos: { x: 8, y: 8 }, drivewayDir: "N" },
    { tick: 105, kind: "house", id: "zur_h_yel_1", color: "yellow", pos: { x: 8, y: 13 }, drivewayDir: "N" },
    { tick: 125, kind: "destination", id: "zur_d_yel_1", color: "yellow", pos: { x: 16, y: 12 }, drivewayDir: "E", isTransitHub: "train_station" },
    { tick: 165, kind: "house", id: "zur_h_yel_2", color: "yellow", pos: { x: 10, y: 14 }, drivewayDir: "N" },
    { tick: 205, kind: "house", id: "zur_h_blu_3", color: "blue", pos: { x: 24, y: 6 }, drivewayDir: "W" },
    { tick: 245, kind: "destination", id: "zur_d_red_2", color: "red", pos: { x: 23, y: 8 }, drivewayDir: "N", isTransitHub: "train_station" },
    { tick: 285, kind: "house", id: "zur_h_tea_1", color: "teal", pos: { x: 2, y: 13 }, drivewayDir: "E" },
    { tick: 315, kind: "destination", id: "zur_d_tea_1", color: "teal", pos: { x: 10, y: 6 }, drivewayDir: "S" },
    { tick: 355, kind: "house", id: "zur_h_tea_2", color: "teal", pos: { x: 3, y: 11 }, drivewayDir: "S" },
    { tick: 395, kind: "house", id: "zur_h_red_4", color: "red", pos: { x: 11, y: 2 }, drivewayDir: "S" },
    { tick: 440, kind: "destination", id: "zur_d_blu_2", color: "blue", pos: { x: 8, y: 12 }, drivewayDir: "E" },
    { tick: 485, kind: "house", id: "zur_h_pur_1", color: "purple", pos: { x: 19, y: 14 }, drivewayDir: "N" },
    { tick: 520, kind: "destination", id: "zur_d_pur_1", color: "purple", pos: { x: 18, y: 8 }, drivewayDir: "E" },
    { tick: 565, kind: "house", id: "zur_h_pur_2", color: "purple", pos: { x: 21, y: 13 }, drivewayDir: "N" },
    { tick: 610, kind: "house", id: "zur_h_yel_3", color: "yellow", pos: { x: 15, y: 14 }, drivewayDir: "N" },
    { tick: 655, kind: "house", id: "zur_h_tea_3", color: "teal", pos: { x: 1, y: 8 }, drivewayDir: "E" },
    { tick: 705, kind: "destination", id: "zur_d_yel_2", color: "yellow", pos: { x: 6, y: 1 }, drivewayDir: "S" },
    { tick: 755, kind: "house", id: "zur_h_blu_4", color: "blue", pos: { x: 24, y: 2 }, drivewayDir: "W" },
    { tick: 805, kind: "house", id: "zur_h_pur_3", color: "purple", pos: { x: 15, y: 2 }, drivewayDir: "S" },
    { tick: 855, kind: "destination", id: "zur_d_tea_2", color: "teal", pos: { x: 20, y: 10 }, drivewayDir: "W" },
    { tick: 900, kind: "house", id: "zur_h_red_5", color: "red", pos: { x: 9, y: 1 }, drivewayDir: "S" },
  ],
  transitLines: [
    {
      id: "zurich_s_bahn_main",
      kind: "rail",
      name: "S-Bahn Limmat Express",
      path: buildOrthoPath([
        { x: 0, y: 4 },
        { x: 25, y: 4 },
      ]),
      stationStops: [
        { pos: { x: 6, y: 4 }, pulsePins: 2 },
        { pos: { x: 19, y: 4 }, pulsePins: 2 },
      ],
      periodTicks: 40,
      stepTicks: 1,
      trainLengthTiles: 3,
    },
    {
      id: "zurich_ring_loop",
      kind: "rail",
      name: "Zürichberg Ring Line",
      path: buildOrthoPath([
        { x: 16, y: 6 },
        { x: 22, y: 6 },
        { x: 22, y: 11 },
        { x: 16, y: 11 },
        { x: 16, y: 6 },
      ]),
      stationStops: [
        { pos: { x: 22, y: 8 }, pulsePins: 2 },
        { pos: { x: 16, y: 11 }, pulsePins: 2 },
      ],
      periodTicks: 48,
      stepTicks: 1,
      trainLengthTiles: 2,
    },
  ],
};

export const ISTANBUL_BOSPHORUS_CITY                     = {
  id: "istanbul_bosphorus",
  name: "Istanbul",
  country: "Turkey",
  subtitle: "Bosphorus strait & Golden Horn ferries",
  unlockScoreRequired: 200,
  expertUnlockScore: 220,
  width: 26,
  height: 16,
  ticksPerDay: 20,
  realSecondsPerDay1x: 10,
  overcrowdingLimitTicks: 40,
  initialInventory: {
    roadTiles: 32,
    bridges: 2,
    tunnels: 0,
    motorways: 0,
    roundabouts: 0,
    trafficLights: 0,
  },
  allowedUpgrades: [
    "motorway",
    "bridge",
    "roundabout",
    "traffic_light",
    "roads_only",
  ],
  terrainOverrides: buildTerrainOverrides([
    // Bosphorus strait (2 tiles wide mid-channel)
    { x1: 12, y1: 0, x2: 13, y2: 15, terrain: "river" },
    // Golden Horn inlet branching west from the Bosphorus
    { x1: 6, y1: 7, x2: 11, y2: 8, terrain: "river" },
    { x1: 3, y1: 7, x2: 5, y2: 7, terrain: "river" },
    // Sea of Marmara southern coastline
    { x1: 0, y1: 15, x2: 11, y2: 15, terrain: "coast" },
    { x1: 14, y1: 15, x2: 25, y2: 15, terrain: "coast" },
  ]),
  initialSpawns: [
    { tick: 0, kind: "house", id: "ist_h_red_1", color: "red", pos: { x: 6, y: 3 }, drivewayDir: "E" },
    { tick: 0, kind: "house", id: "ist_h_red_2", color: "red", pos: { x: 8, y: 2 }, drivewayDir: "S" },
    { tick: 0, kind: "destination", id: "ist_d_red_1", color: "red", pos: { x: 11, y: 3 }, drivewayDir: "W", isTransitHub: "ferry_terminal" },
    { tick: 0, kind: "house", id: "ist_h_yel_1", color: "yellow", pos: { x: 18, y: 4 }, drivewayDir: "W" },
    { tick: 0, kind: "destination", id: "ist_d_yel_1", color: "yellow", pos: { x: 14, y: 5 }, drivewayDir: "E", isTransitHub: "ferry_terminal" },
  ],
  scheduledSpawns: [
    { tick: 30, kind: "house", id: "ist_h_yel_2", color: "yellow", pos: { x: 20, y: 6 }, drivewayDir: "W" },
    { tick: 65, kind: "house", id: "ist_h_red_3", color: "red", pos: { x: 4, y: 4 }, drivewayDir: "E" },
    { tick: 100, kind: "house", id: "ist_h_blu_1", color: "blue", pos: { x: 4, y: 11 }, drivewayDir: "E" },
    { tick: 120, kind: "destination", id: "ist_d_blu_1", color: "blue", pos: { x: 8, y: 6 }, drivewayDir: "N", isTransitHub: "ferry_terminal" },
    { tick: 155, kind: "house", id: "ist_h_blu_2", color: "blue", pos: { x: 7, y: 12 }, drivewayDir: "N" },
    { tick: 195, kind: "house", id: "ist_h_yel_3", color: "yellow", pos: { x: 22, y: 3 }, drivewayDir: "S" },
    { tick: 230, kind: "destination", id: "ist_d_red_2", color: "red", pos: { x: 14, y: 12 }, drivewayDir: "E", isTransitHub: "ferry_terminal" },
    { tick: 270, kind: "house", id: "ist_h_tea_1", color: "teal", pos: { x: 17, y: 10 }, drivewayDir: "E" },
    { tick: 305, kind: "destination", id: "ist_d_tea_1", color: "teal", pos: { x: 9, y: 11 }, drivewayDir: "W" },
    { tick: 345, kind: "house", id: "ist_h_tea_2", color: "teal", pos: { x: 21, y: 11 }, drivewayDir: "W" },
    { tick: 385, kind: "house", id: "ist_h_blu_3", color: "blue", pos: { x: 2, y: 9 }, drivewayDir: "E" },
    { tick: 425, kind: "destination", id: "ist_d_yel_2", color: "yellow", pos: { x: 3, y: 2 }, drivewayDir: "S" },
    { tick: 465, kind: "house", id: "ist_h_pur_1", color: "purple", pos: { x: 23, y: 8 }, drivewayDir: "W" },
    { tick: 500, kind: "destination", id: "ist_d_pur_1", color: "purple", pos: { x: 17, y: 2 }, drivewayDir: "S" },
    { tick: 540, kind: "house", id: "ist_h_pur_2", color: "purple", pos: { x: 24, y: 12 }, drivewayDir: "N" },
    { tick: 585, kind: "house", id: "ist_h_red_4", color: "red", pos: { x: 1, y: 5 }, drivewayDir: "E" },
    { tick: 625, kind: "destination", id: "ist_d_blu_2", color: "blue", pos: { x: 19, y: 8 }, drivewayDir: "N" },
    { tick: 670, kind: "house", id: "ist_h_tea_3", color: "teal", pos: { x: 16, y: 14 }, drivewayDir: "N" },
    { tick: 715, kind: "house", id: "ist_h_yel_4", color: "yellow", pos: { x: 10, y: 13 }, drivewayDir: "W" },
    { tick: 760, kind: "house", id: "ist_h_pur_3", color: "purple", pos: { x: 2, y: 13 }, drivewayDir: "E" },
    { tick: 805, kind: "destination", id: "ist_d_tea_2", color: "teal", pos: { x: 6, y: 5 }, drivewayDir: "N" },
    { tick: 850, kind: "house", id: "ist_h_red_5", color: "red", pos: { x: 19, y: 13 }, drivewayDir: "N" },
    { tick: 890, kind: "house", id: "ist_h_blu_4", color: "blue", pos: { x: 16, y: 6 }, drivewayDir: "E" },
    { tick: 920, kind: "destination", id: "ist_d_pur_2", color: "purple", pos: { x: 5, y: 9 }, drivewayDir: "S" },
  ],
  transitLines: [
    {
      id: "istanbul_bosphorus_ferry",
      kind: "ferry",
      name: "Bosphorus & Golden Horn Ferry",
      path: buildOrthoPath([
        { x: 12, y: 2 },
        { x: 12, y: 4 },
        { x: 13, y: 4 },
        { x: 13, y: 7 },
        { x: 8, y: 7 },
        { x: 8, y: 8 },
        { x: 12, y: 8 },
        { x: 12, y: 11 },
        { x: 13, y: 11 },
        { x: 13, y: 13 },
      ]),
      stationStops: [
        { pos: { x: 12, y: 3 }, pulsePins: 2 },
        { pos: { x: 13, y: 5 }, pulsePins: 2 },
        { pos: { x: 8, y: 7 }, pulsePins: 2 },
        { pos: { x: 13, y: 12 }, pulsePins: 2 },
      ],
      periodTicks: 52,
      stepTicks: 2,
      trainLengthTiles: 1,
    },
  ],
};

export const TOKYO_METROPOLIS_CITY                     = {
  id: "tokyo_metropolis",
  name: "Tokyo",
  country: "Japan",
  subtitle: "Twin river channels & Shinkansen corridor",
  unlockScoreRequired: 300,
  expertUnlockScore: 250,
  width: 26,
  height: 16,
  ticksPerDay: 20,
  realSecondsPerDay1x: 10,
  overcrowdingLimitTicks: 40,
  initialInventory: {
    roadTiles: 34,
    bridges: 2,
    tunnels: 0,
    motorways: 1,
    roundabouts: 0,
    trafficLights: 1,
  },
  allowedUpgrades: [
    "motorway",
    "bridge",
    "roundabout",
    "traffic_light",
    "roads_only",
  ],
  terrainOverrides: buildTerrainOverrides([
    // Sumida river channel
    { x1: 10, y1: 0, x2: 10, y2: 12, terrain: "river" },
    // Arakawa river channel
    { x1: 18, y1: 0, x2: 18, y2: 12, terrain: "river" },
    // Tokyo Bay southern coastline
    { x1: 8, y1: 13, x2: 22, y2: 15, terrain: "coast" },
  ]),
  initialSpawns: [
    { tick: 0, kind: "house", id: "tok_h_red_1", color: "red", pos: { x: 3, y: 3 }, drivewayDir: "S" },
    { tick: 0, kind: "house", id: "tok_h_red_2", color: "red", pos: { x: 2, y: 7 }, drivewayDir: "E" },
    { tick: 0, kind: "destination", id: "tok_d_red_1", color: "red", pos: { x: 5, y: 6 }, drivewayDir: "S", isTransitHub: "train_station" },
    { tick: 0, kind: "house", id: "tok_h_blu_1", color: "blue", pos: { x: 13, y: 2 }, drivewayDir: "S" },
    { tick: 0, kind: "destination", id: "tok_d_blu_1", color: "blue", pos: { x: 14, y: 6 }, drivewayDir: "S", isTransitHub: "train_station" },
  ],
  scheduledSpawns: [
    { tick: 25, kind: "house", id: "tok_h_blu_2", color: "blue", pos: { x: 16, y: 3 }, drivewayDir: "W" },
    { tick: 55, kind: "house", id: "tok_h_red_3", color: "red", pos: { x: 7, y: 2 }, drivewayDir: "S" },
    { tick: 85, kind: "house", id: "tok_h_yel_1", color: "yellow", pos: { x: 21, y: 2 }, drivewayDir: "S" },
    { tick: 105, kind: "destination", id: "tok_d_yel_1", color: "yellow", pos: { x: 22, y: 6 }, drivewayDir: "S", isTransitHub: "train_station" },
    { tick: 140, kind: "house", id: "tok_h_yel_2", color: "yellow", pos: { x: 24, y: 3 }, drivewayDir: "W" },
    { tick: 175, kind: "house", id: "tok_h_red_4", color: "red", pos: { x: 4, y: 11 }, drivewayDir: "N" },
    { tick: 210, kind: "destination", id: "tok_d_red_2", color: "red", pos: { x: 12, y: 10 }, drivewayDir: "E" },
    { tick: 250, kind: "house", id: "tok_h_tea_1", color: "teal", pos: { x: 15, y: 10 }, drivewayDir: "N" },
    { tick: 280, kind: "destination", id: "tok_d_tea_1", color: "teal", pos: { x: 7, y: 9 }, drivewayDir: "W" },
    { tick: 320, kind: "house", id: "tok_h_tea_2", color: "teal", pos: { x: 13, y: 11 }, drivewayDir: "N" },
    { tick: 360, kind: "house", id: "tok_h_blu_3", color: "blue", pos: { x: 20, y: 9 }, drivewayDir: "N" },
    { tick: 400, kind: "destination", id: "tok_d_blu_2", color: "blue", pos: { x: 3, y: 13 }, drivewayDir: "N" },
    { tick: 440, kind: "house", id: "tok_h_pur_1", color: "purple", pos: { x: 24, y: 10 }, drivewayDir: "W" },
    { tick: 475, kind: "destination", id: "tok_d_pur_1", color: "purple", pos: { x: 16, y: 8 }, drivewayDir: "W" },
    { tick: 515, kind: "house", id: "tok_h_pur_2", color: "purple", pos: { x: 24, y: 13 }, drivewayDir: "N" },
    { tick: 560, kind: "house", id: "tok_h_yel_3", color: "yellow", pos: { x: 21, y: 11 }, drivewayDir: "N" },
    { tick: 600, kind: "destination", id: "tok_d_yel_2", color: "yellow", pos: { x: 8, y: 3 }, drivewayDir: "W" },
    { tick: 645, kind: "house", id: "tok_h_tea_3", color: "teal", pos: { x: 1, y: 10 }, drivewayDir: "E" },
    { tick: 690, kind: "house", id: "tok_h_red_5", color: "red", pos: { x: 6, y: 13 }, drivewayDir: "N" },
    { tick: 735, kind: "destination", id: "tok_d_tea_2", color: "teal", pos: { x: 23, y: 8 }, drivewayDir: "W" },
    { tick: 780, kind: "house", id: "tok_h_blu_4", color: "blue", pos: { x: 12, y: 1 }, drivewayDir: "S" },
    { tick: 825, kind: "house", id: "tok_h_pur_3", color: "purple", pos: { x: 2, y: 2 }, drivewayDir: "E" },
    { tick: 865, kind: "destination", id: "tok_d_pur_2", color: "purple", pos: { x: 6, y: 10 }, drivewayDir: "N" },
    { tick: 905, kind: "house", id: "tok_h_yel_4", color: "yellow", pos: { x: 23, y: 1 }, drivewayDir: "S" },
    { tick: 950, kind: "house", id: "tok_h_red_6", color: "red", pos: { x: 16, y: 1 }, drivewayDir: "S" },
  ],
  transitLines: [
    {
      id: "tokyo_shinkansen_line",
      kind: "rail",
      name: "Tokaido Shinkansen Corridor",
      path: buildOrthoPath([
        { x: 0, y: 5 },
        { x: 25, y: 5 },
      ]),
      stationStops: [
        { pos: { x: 5, y: 5 }, pulsePins: 3 },
        { pos: { x: 14, y: 5 }, pulsePins: 3 },
        { pos: { x: 22, y: 5 }, pulsePins: 3 },
      ],
      periodTicks: 36,
      stepTicks: 1,
      trainLengthTiles: 4,
    },
  ],
};


export const LONDON_THAMES_CITY                     = {
  id: "london_thames",
  name: "London",
  country: "United Kingdom",
  subtitle: "Winding Thames S-bend & North Bank rail termini (clean-room)",
  planningProblem:
    "Alternating Westminster and Isle of Dogs S-bend peninsulas force cross-Thames desire lines to double-back or spend scarce bridges, while North Bank mainline rail gates station approaches.",
  designGrounding:
    "Original clean-room layout grounded in public River Thames geography (Westminster arch, Southwark bend, Isle of Dogs horseshoe, Docklands estuary) and publicly documented Mini Motorways London bridges, roundabouts, and mainline commuter rail termini.",
  unlockScoreRequired: 350,
  expertUnlockScore: 260,
  width: 26,
  height: 16,
  ticksPerDay: 20,
  realSecondsPerDay1x: 10,
  overcrowdingLimitTicks: 42,
  initialInventory: { roadTiles: 32, bridges: 2, tunnels: 0, motorways: 0, roundabouts: 1, trafficLights: 0 },
  allowedUpgrades: ["motorway", "bridge", "roundabout", "traffic_light", "roads_only"],
  terrainOverrides: buildTerrainOverrides([
    { x1: 0, y1: 9, x2: 4, y2: 9, terrain: "river" },
    { x1: 5, y1: 6, x2: 5, y2: 9, terrain: "river" },
    { x1: 6, y1: 6, x2: 11, y2: 6, terrain: "river" },
    { x1: 12, y1: 6, x2: 12, y2: 11, terrain: "river" },
    { x1: 13, y1: 11, x2: 16, y2: 11, terrain: "river" },
    { x1: 17, y1: 7, x2: 17, y2: 11, terrain: "river" },
    { x1: 18, y1: 7, x2: 22, y2: 8, terrain: "river" },
    { x1: 23, y1: 6, x2: 25, y2: 9, terrain: "coast" },
  ]),
  initialSpawns: [
    { tick: 0, kind: "house", id: "lon_h_red_1", color: "red", pos: { x: 6, y: 4 }, drivewayDir: "S" },
    { tick: 0, kind: "house", id: "lon_h_red_2", color: "red", pos: { x: 7, y: 4 }, drivewayDir: "S" },
    { tick: 0, kind: "destination", id: "lon_d_red_1", color: "red", pos: { x: 8, y: 4 }, drivewayDir: "S", isTransitHub: "train_station" },
    { tick: 0, kind: "house", id: "lon_h_yel_1", color: "yellow", pos: { x: 9, y: 9 }, drivewayDir: "N" },
    { tick: 0, kind: "destination", id: "lon_d_yel_1", color: "yellow", pos: { x: 14, y: 8 }, drivewayDir: "N" },
  ],
  scheduledSpawns: [
    { tick: 30, kind: "house", id: "lon_h_yel_2", color: "yellow", pos: { x: 10, y: 9 }, drivewayDir: "N" },
    { tick: 65, kind: "house", id: "lon_h_red_3", color: "red", pos: { x: 10, y: 8 }, drivewayDir: "W" },
    { tick: 100, kind: "house", id: "lon_h_blu_1", color: "blue", pos: { x: 14, y: 9 }, drivewayDir: "E" },
    { tick: 115, kind: "destination", id: "lon_d_blu_1", color: "blue", pos: { x: 15, y: 4 }, drivewayDir: "S", isTransitHub: "train_station" },
    { tick: 155, kind: "house", id: "lon_h_blu_2", color: "blue", pos: { x: 16, y: 9 }, drivewayDir: "W" },
    { tick: 190, kind: "house", id: "lon_h_yel_3", color: "yellow", pos: { x: 7, y: 11 }, drivewayDir: "N" },
    { tick: 230, kind: "destination", id: "lon_d_red_2", color: "red", pos: { x: 15, y: 13 }, drivewayDir: "N" },
    { tick: 270, kind: "house", id: "lon_h_tea_1", color: "teal", pos: { x: 3, y: 6 }, drivewayDir: "E" },
    { tick: 305, kind: "destination", id: "lon_d_tea_1", color: "teal", pos: { x: 9, y: 12 }, drivewayDir: "N" },
    { tick: 345, kind: "house", id: "lon_h_tea_2", color: "teal", pos: { x: 2, y: 7 }, drivewayDir: "E" },
    { tick: 385, kind: "house", id: "lon_h_blu_3", color: "blue", pos: { x: 2, y: 12 }, drivewayDir: "E" },
    { tick: 425, kind: "destination", id: "lon_d_yel_2", color: "yellow", pos: { x: 3, y: 4 }, drivewayDir: "S" },
    { tick: 465, kind: "house", id: "lon_h_pur_1", color: "purple", pos: { x: 20, y: 11 }, drivewayDir: "N" },
    { tick: 500, kind: "destination", id: "lon_d_pur_1", color: "purple", pos: { x: 22, y: 4 }, drivewayDir: "W" },
    { tick: 545, kind: "house", id: "lon_h_pur_2", color: "purple", pos: { x: 22, y: 12 }, drivewayDir: "W" },
    { tick: 590, kind: "house", id: "lon_h_red_4", color: "red", pos: { x: 11, y: 1 }, drivewayDir: "S" },
    { tick: 635, kind: "destination", id: "lon_d_blu_2", color: "blue", pos: { x: 19, y: 12 }, drivewayDir: "W" },
    { tick: 680, kind: "house", id: "lon_h_tea_3", color: "teal", pos: { x: 16, y: 1 }, drivewayDir: "S" },
    { tick: 725, kind: "house", id: "lon_h_yel_4", color: "yellow", pos: { x: 18, y: 4 }, drivewayDir: "S" },
    { tick: 770, kind: "house", id: "lon_h_pur_3", color: "purple", pos: { x: 5, y: 13 }, drivewayDir: "E" },
    { tick: 815, kind: "destination", id: "lon_d_tea_2", color: "teal", pos: { x: 22, y: 2 }, drivewayDir: "S" },
    { tick: 865, kind: "house", id: "lon_h_red_5", color: "red", pos: { x: 4, y: 1 }, drivewayDir: "S" },
    { tick: 910, kind: "house", id: "lon_h_blu_4", color: "blue", pos: { x: 24, y: 12 }, drivewayDir: "W" },
  ],
  transitLines: [{
    id: "london_north_mainline",
    kind: "rail",
    name: "North London & Cross-City Mainline",
    path: buildOrthoPath([{ x: 0, y: 3 }, { x: 20, y: 3 }, { x: 20, y: 0 }]),
    stationStops: [{ pos: { x: 8, y: 3 }, pulsePins: 2 }, { pos: { x: 15, y: 3 }, pulsePins: 2 }],
    periodTicks: 42,
    stepTicks: 1,
    trainLengthTiles: 3,
  }],
};

export const COPENHAGEN_SOUND_CITY                     = {
  id: "copenhagen_sound",
  name: "Copenhagen",
  country: "Denmark",
  subtitle: "Zealand-Christianshavn-Amager canals & original Harbor Bus ferry (clean-room)",
  planningProblem:
    "Four-band canal archipelago (Soerne lakes, Inderhavnen harbor, enclosed Christianshavn island, and Amager/Oresund coast) with zero tunnels requires stepping-stone bridge budgeting while absorbing harbor terminal surges.",
  designGrounding:
    "Original clean-room layout grounded in public Copenhagen geography (Zealand, Soerne lakes, Inderhavnen, Christianshavn canal island, Amager, Oresund sound) and observable harbor-bridge bottlenecks; the Inderhavnen Harbor Bus ferry line is an original clean-room design inspired by real-world Copenhagen Havnebusser water transit.",
  unlockScoreRequired: 425,
  expertUnlockScore: 275,
  width: 26,
  height: 16,
  ticksPerDay: 20,
  realSecondsPerDay1x: 10,
  overcrowdingLimitTicks: 42,
  initialInventory: { roadTiles: 32, bridges: 3, tunnels: 0, motorways: 0, roundabouts: 1, trafficLights: 0 },
  allowedUpgrades: ["motorway", "bridge", "roundabout", "traffic_light", "roads_only"],
  terrainOverrides: buildTerrainOverrides([
    { x1: 5, y1: 3, x2: 5, y2: 10, terrain: "river" },
    { x1: 13, y1: 0, x2: 25, y2: 1, terrain: "coast" },
    { x1: 22, y1: 2, x2: 25, y2: 4, terrain: "coast" },
    { x1: 23, y1: 11, x2: 25, y2: 15, terrain: "coast" },
    { x1: 13, y1: 2, x2: 14, y2: 15, terrain: "river" },
    { x1: 15, y1: 4, x2: 18, y2: 4, terrain: "river" },
    { x1: 18, y1: 4, x2: 18, y2: 10, terrain: "river" },
    { x1: 15, y1: 10, x2: 18, y2: 10, terrain: "river" },
  ]),
  initialSpawns: [
    { tick: 0, kind: "house", id: "cph_h_red_1", color: "red", pos: { x: 8, y: 5 }, drivewayDir: "E" },
    { tick: 0, kind: "house", id: "cph_h_red_2", color: "red", pos: { x: 8, y: 7 }, drivewayDir: "E" },
    { tick: 0, kind: "destination", id: "cph_d_red_1", color: "red", pos: { x: 12, y: 5 }, drivewayDir: "W", isTransitHub: "ferry_terminal" },
    { tick: 0, kind: "house", id: "cph_h_yel_1", color: "yellow", pos: { x: 10, y: 8 }, drivewayDir: "E" },
    { tick: 0, kind: "destination", id: "cph_d_yel_1", color: "yellow", pos: { x: 15, y: 7 }, drivewayDir: "E", isTransitHub: "ferry_terminal" },
  ],
  scheduledSpawns: [
    { tick: 30, kind: "house", id: "cph_h_yel_2", color: "yellow", pos: { x: 20, y: 7 }, drivewayDir: "W" },
    { tick: 65, kind: "house", id: "cph_h_red_3", color: "red", pos: { x: 16, y: 8 }, drivewayDir: "N" },
    { tick: 100, kind: "house", id: "cph_h_blu_1", color: "blue", pos: { x: 9, y: 12 }, drivewayDir: "E" },
    { tick: 115, kind: "destination", id: "cph_d_blu_1", color: "blue", pos: { x: 15, y: 12 }, drivewayDir: "E", isTransitHub: "ferry_terminal" },
    { tick: 155, kind: "house", id: "cph_h_blu_2", color: "blue", pos: { x: 10, y: 14 }, drivewayDir: "N" },
    { tick: 195, kind: "house", id: "cph_h_yel_3", color: "yellow", pos: { x: 21, y: 8 }, drivewayDir: "W" },
    { tick: 235, kind: "destination", id: "cph_d_red_2", color: "red", pos: { x: 21, y: 6 }, drivewayDir: "S" },
    { tick: 275, kind: "house", id: "cph_h_tea_1", color: "teal", pos: { x: 2, y: 6 }, drivewayDir: "E" },
    { tick: 310, kind: "destination", id: "cph_d_tea_1", color: "teal", pos: { x: 16, y: 6 }, drivewayDir: "E" },
    { tick: 350, kind: "house", id: "cph_h_tea_2", color: "teal", pos: { x: 3, y: 8 }, drivewayDir: "W" },
    { tick: 390, kind: "house", id: "cph_h_blu_3", color: "blue", pos: { x: 20, y: 13 }, drivewayDir: "W" },
    { tick: 430, kind: "destination", id: "cph_d_yel_2", color: "yellow", pos: { x: 2, y: 4 }, drivewayDir: "S" },
    { tick: 470, kind: "house", id: "cph_h_pur_1", color: "purple", pos: { x: 18, y: 2 }, drivewayDir: "S" },
    { tick: 505, kind: "destination", id: "cph_d_pur_1", color: "purple", pos: { x: 8, y: 2 }, drivewayDir: "S" },
    { tick: 550, kind: "house", id: "cph_h_pur_2", color: "purple", pos: { x: 20, y: 3 }, drivewayDir: "W" },
    { tick: 595, kind: "house", id: "cph_h_red_4", color: "red", pos: { x: 2, y: 11 }, drivewayDir: "E" },
    { tick: 640, kind: "destination", id: "cph_d_blu_2", color: "blue", pos: { x: 7, y: 10 }, drivewayDir: "E" },
    { tick: 685, kind: "house", id: "cph_h_tea_3", color: "teal", pos: { x: 22, y: 9 }, drivewayDir: "N" },
    { tick: 730, kind: "house", id: "cph_h_yel_4", color: "yellow", pos: { x: 11, y: 2 }, drivewayDir: "W" },
    { tick: 775, kind: "house", id: "cph_h_pur_3", color: "purple", pos: { x: 18, y: 14 }, drivewayDir: "N" },
    { tick: 820, kind: "destination", id: "cph_d_tea_2", color: "teal", pos: { x: 21, y: 11 }, drivewayDir: "W" },
    { tick: 870, kind: "house", id: "cph_h_red_5", color: "red", pos: { x: 3, y: 1 }, drivewayDir: "S" },
    { tick: 915, kind: "house", id: "cph_h_blu_4", color: "blue", pos: { x: 1, y: 14 }, drivewayDir: "E" },
  ],
  transitLines: [{
    id: "copenhagen_harbor_bus",
    kind: "ferry",
    name: "Inderhavnen Harbor Bus (Original Clean-Room Ferry)",
    path: buildOrthoPath([{ x: 13, y: 1 }, { x: 13, y: 6 }, { x: 14, y: 6 }, { x: 14, y: 13 }]),
    stationStops: [{ pos: { x: 13, y: 5 }, pulsePins: 2 }, { pos: { x: 14, y: 7 }, pulsePins: 2 }, { pos: { x: 14, y: 12 }, pulsePins: 2 }],
    periodTicks: 48,
    stepTicks: 2,
    trainLengthTiles: 1,
  }],
};

export const NEW_YORK_HARBOR_CITY                     = {
  id: "new_york_harbor",
  name: "New York City",
  country: "United States",
  subtitle: "Manhattan two-river funnel, Central Park reserve & Queens rail (clean-room)",
  planningProblem:
    "Narrow central Manhattan island sits between the 2-tile Hudson and East Rivers with unbridgeable Upper New York Bay to the south and Central Park splitting Midtown/Uptown, funneling tri-borough traffic across scarce transverse corridors.",
  designGrounding:
    "Original clean-room layout grounded in public NYC tri-borough geography (New Jersey Palisades, Hudson River, Manhattan Island, Central Park transverse reserve, East River, Brooklyn/Queens, Upper New York Bay) and publicly documented Mini Motorways NYC bridges, tunnels, signalized grid, and commuter rail.",
  unlockScoreRequired: 500,
  expertUnlockScore: 300,
  width: 26,
  height: 16,
  ticksPerDay: 20,
  realSecondsPerDay1x: 10,
  overcrowdingLimitTicks: 42,
  initialInventory: { roadTiles: 34, bridges: 2, tunnels: 1, motorways: 0, roundabouts: 0, trafficLights: 2 },
  allowedUpgrades: ["motorway", "bridge", "tunnel", "roundabout", "traffic_light", "roads_only"],
  terrainOverrides: buildTerrainOverrides([
    { x1: 4, y1: 1, x2: 4, y2: 5, terrain: "hill" },
    { x1: 7, y1: 0, x2: 8, y2: 12, terrain: "river" },
    { x1: 12, y1: 2, x2: 13, y2: 5, terrain: "hill" },
    { x1: 16, y1: 0, x2: 17, y2: 12, terrain: "river" },
    { x1: 6, y1: 13, x2: 18, y2: 15, terrain: "coast" },
  ]),
  initialSpawns: [
    { tick: 0, kind: "house", id: "nyc_h_yel_1", color: "yellow", pos: { x: 10, y: 8 }, drivewayDir: "E" },
    { tick: 0, kind: "house", id: "nyc_h_yel_2", color: "yellow", pos: { x: 10, y: 10 }, drivewayDir: "E" },
    { tick: 0, kind: "destination", id: "nyc_d_yel_1", color: "yellow", pos: { x: 14, y: 8 }, drivewayDir: "S", isTransitHub: "train_station" },
    { tick: 0, kind: "house", id: "nyc_h_red_1", color: "red", pos: { x: 19, y: 9 }, drivewayDir: "W" },
    { tick: 0, kind: "destination", id: "nyc_d_red_1", color: "red", pos: { x: 12, y: 11 }, drivewayDir: "N" },
  ],
  scheduledSpawns: [
    { tick: 30, kind: "house", id: "nyc_h_red_2", color: "red", pos: { x: 20, y: 10 }, drivewayDir: "W" },
    { tick: 65, kind: "house", id: "nyc_h_yel_3", color: "yellow", pos: { x: 19, y: 5 }, drivewayDir: "W" },
    { tick: 100, kind: "house", id: "nyc_h_blu_1", color: "blue", pos: { x: 5, y: 8 }, drivewayDir: "E" },
    { tick: 115, kind: "destination", id: "nyc_d_blu_1", color: "blue", pos: { x: 21, y: 8 }, drivewayDir: "S", isTransitHub: "train_station" },
    { tick: 155, kind: "house", id: "nyc_h_blu_2", color: "blue", pos: { x: 4, y: 10 }, drivewayDir: "E" },
    { tick: 195, kind: "house", id: "nyc_h_red_3", color: "red", pos: { x: 5, y: 6 }, drivewayDir: "S" },
    { tick: 235, kind: "destination", id: "nyc_d_red_2", color: "red", pos: { x: 10, y: 3 }, drivewayDir: "S" },
    { tick: 275, kind: "house", id: "nyc_h_tea_1", color: "teal", pos: { x: 22, y: 3 }, drivewayDir: "W" },
    { tick: 310, kind: "destination", id: "nyc_d_tea_1", color: "teal", pos: { x: 15, y: 3 }, drivewayDir: "S" },
    { tick: 350, kind: "house", id: "nyc_h_tea_2", color: "teal", pos: { x: 2, y: 3 }, drivewayDir: "S" },
    { tick: 390, kind: "house", id: "nyc_h_blu_3", color: "blue", pos: { x: 11, y: 1 }, drivewayDir: "W" },
    { tick: 430, kind: "destination", id: "nyc_d_yel_2", color: "yellow", pos: { x: 3, y: 12 }, drivewayDir: "E" },
    { tick: 470, kind: "house", id: "nyc_h_pur_1", color: "purple", pos: { x: 23, y: 12 }, drivewayDir: "W" },
    { tick: 505, kind: "destination", id: "nyc_d_pur_1", color: "purple", pos: { x: 14, y: 11 }, drivewayDir: "N" },
    { tick: 550, kind: "house", id: "nyc_h_pur_2", color: "purple", pos: { x: 24, y: 10 }, drivewayDir: "W" },
    { tick: 595, kind: "house", id: "nyc_h_red_4", color: "red", pos: { x: 23, y: 5 }, drivewayDir: "W" },
    { tick: 640, kind: "destination", id: "nyc_d_blu_2", color: "blue", pos: { x: 2, y: 8 }, drivewayDir: "E" },
    { tick: 685, kind: "house", id: "nyc_h_tea_3", color: "teal", pos: { x: 24, y: 2 }, drivewayDir: "W" },
    { tick: 730, kind: "house", id: "nyc_h_yel_4", color: "yellow", pos: { x: 14, y: 1 }, drivewayDir: "E" },
    { tick: 775, kind: "house", id: "nyc_h_pur_3", color: "purple", pos: { x: 1, y: 13 }, drivewayDir: "E" },
    { tick: 820, kind: "destination", id: "nyc_d_tea_2", color: "teal", pos: { x: 21, y: 13 }, drivewayDir: "N" },
    { tick: 870, kind: "house", id: "nyc_h_red_5", color: "red", pos: { x: 1, y: 5 }, drivewayDir: "E" },
    { tick: 920, kind: "house", id: "nyc_h_blu_4", color: "blue", pos: { x: 24, y: 14 }, drivewayDir: "N" },
  ],
  transitLines: [{
    id: "nyc_midtown_queens_rail",
    kind: "rail",
    name: "Midtown-Queens-Atlantic Rail",
    path: buildOrthoPath([{ x: 13, y: 7 }, { x: 25, y: 7 }]),
    stationStops: [{ pos: { x: 14, y: 7 }, pulsePins: 2 }, { pos: { x: 21, y: 7 }, pulsePins: 2 }],
    periodTicks: 40,
    stepTicks: 1,
    trainLengthTiles: 3,
  }],
};

export const VANCOUVER_INLET_CITY                     = {
  id: "vancouver_inlet",
  name: "Vancouver",
  country: "Canada",
  subtitle: "Burrard Inlet, False Creek & Fraser arms + original SeaBus ferry (clean-room)",
  planningProblem:
    "Downtown Vancouver sits on a narrow peninsula pinched between Stanley Park, Burrard Inlet, and False Creek, while North Shore mountains and the southern Fraser River arm split growth across three water barriers.",
  designGrounding:
    "Original clean-room layout grounded in observable Vancouver geography (North Shore mountains, Burrard Inlet/Lions Gate & Second Narrows, Stanley Park headland, False Creek, and Fraser River/Lulu Island) and public Mini Motorways bridge/peninsula pinch-points; the Burrard Inlet SeaBus ferry is an original clean-room transit addition inspired by Vancouver's real SeaBus.",
  unlockScoreRequired: 550,
  expertUnlockScore: 310,
  width: 26,
  height: 16,
  ticksPerDay: 20,
  realSecondsPerDay1x: 10,
  overcrowdingLimitTicks: 42,
  initialInventory: { roadTiles: 34, bridges: 2, tunnels: 1, motorways: 0, roundabouts: 1, trafficLights: 0 },
  allowedUpgrades: ["motorway", "bridge", "tunnel", "roundabout", "traffic_light", "roads_only"],
  terrainOverrides: buildTerrainOverrides([
    { x1: 4, y1: 0, x2: 23, y2: 0, terrain: "hill" },
    { x1: 6, y1: 1, x2: 9, y2: 1, terrain: "hill" },
    { x1: 16, y1: 1, x2: 20, y2: 1, terrain: "hill" },
    { x1: 0, y1: 2, x2: 8, y2: 4, terrain: "coast" },
    { x1: 9, y1: 3, x2: 21, y2: 4, terrain: "river" },
    { x1: 22, y1: 3, x2: 25, y2: 4, terrain: "coast" },
    { x1: 0, y1: 5, x2: 5, y2: 12, terrain: "coast" },
    { x1: 6, y1: 5, x2: 7, y2: 6, terrain: "hill" },
    { x1: 6, y1: 8, x2: 14, y2: 8, terrain: "river" },
    { x1: 0, y1: 13, x2: 3, y2: 15, terrain: "coast" },
    { x1: 4, y1: 13, x2: 25, y2: 13, terrain: "river" },
  ]),
  initialSpawns: [
    { tick: 0, kind: "house", id: "van_h_red_1", color: "red", pos: { x: 9, y: 6 }, drivewayDir: "E" },
    { tick: 0, kind: "house", id: "van_h_red_2", color: "red", pos: { x: 9, y: 7 }, drivewayDir: "E" },
    { tick: 0, kind: "destination", id: "van_d_red_1", color: "red", pos: { x: 12, y: 5 }, drivewayDir: "S", isTransitHub: "ferry_terminal" },
    { tick: 0, kind: "house", id: "van_h_yel_1", color: "yellow", pos: { x: 9, y: 10 }, drivewayDir: "E" },
    { tick: 0, kind: "destination", id: "van_d_yel_1", color: "yellow", pos: { x: 13, y: 10 }, drivewayDir: "W" },
  ],
  scheduledSpawns: [
    { tick: 30, kind: "house", id: "van_h_yel_2", color: "yellow", pos: { x: 9, y: 11 }, drivewayDir: "E" },
    { tick: 65, kind: "house", id: "van_h_red_3", color: "red", pos: { x: 14, y: 6 }, drivewayDir: "W" },
    { tick: 100, kind: "house", id: "van_h_blu_1", color: "blue", pos: { x: 10, y: 2 }, drivewayDir: "N" },
    { tick: 115, kind: "destination", id: "van_d_blu_1", color: "blue", pos: { x: 12, y: 2 }, drivewayDir: "N", isTransitHub: "ferry_terminal" },
    { tick: 155, kind: "house", id: "van_h_blu_2", color: "blue", pos: { x: 14, y: 2 }, drivewayDir: "N" },
    { tick: 195, kind: "house", id: "van_h_yel_3", color: "yellow", pos: { x: 16, y: 10 }, drivewayDir: "W" },
    { tick: 235, kind: "destination", id: "van_d_red_2", color: "red", pos: { x: 16, y: 6 }, drivewayDir: "S" },
    { tick: 275, kind: "house", id: "van_h_tea_1", color: "teal", pos: { x: 8, y: 14 }, drivewayDir: "E" },
    { tick: 310, kind: "destination", id: "van_d_tea_1", color: "teal", pos: { x: 11, y: 11 }, drivewayDir: "N" },
    { tick: 350, kind: "house", id: "van_h_tea_2", color: "teal", pos: { x: 11, y: 15 }, drivewayDir: "N" },
    { tick: 390, kind: "house", id: "van_h_blu_3", color: "blue", pos: { x: 18, y: 9 }, drivewayDir: "W" },
    { tick: 430, kind: "destination", id: "van_d_yel_2", color: "yellow", pos: { x: 11, y: 6 }, drivewayDir: "S" },
    { tick: 470, kind: "house", id: "van_h_pur_1", color: "purple", pos: { x: 21, y: 7 }, drivewayDir: "W" },
    { tick: 505, kind: "destination", id: "van_d_pur_1", color: "purple", pos: { x: 18, y: 14 }, drivewayDir: "E" },
    { tick: 550, kind: "house", id: "van_h_pur_2", color: "purple", pos: { x: 22, y: 9 }, drivewayDir: "W" },
    { tick: 595, kind: "house", id: "van_h_red_4", color: "red", pos: { x: 7, y: 11 }, drivewayDir: "E" },
    { tick: 640, kind: "destination", id: "van_d_blu_2", color: "blue", pos: { x: 20, y: 6 }, drivewayDir: "S" },
    { tick: 685, kind: "house", id: "van_h_tea_3", color: "teal", pos: { x: 21, y: 2 }, drivewayDir: "E" },
    { tick: 730, kind: "house", id: "van_h_yel_4", color: "yellow", pos: { x: 15, y: 15 }, drivewayDir: "N" },
    { tick: 775, kind: "house", id: "van_h_pur_3", color: "purple", pos: { x: 13, y: 1 }, drivewayDir: "E" },
    { tick: 820, kind: "destination", id: "van_d_tea_2", color: "teal", pos: { x: 23, y: 8 }, drivewayDir: "W" },
    { tick: 870, kind: "house", id: "van_h_red_5", color: "red", pos: { x: 6, y: 14 }, drivewayDir: "E" },
    { tick: 915, kind: "house", id: "van_h_blu_4", color: "blue", pos: { x: 24, y: 11 }, drivewayDir: "W" },
  ],
  transitLines: [{
    id: "vancouver_burrard_seabus",
    kind: "ferry",
    name: "Burrard Inlet SeaBus (Original Clean-Room Ferry)",
    path: buildOrthoPath([{ x: 10, y: 3 }, { x: 15, y: 3 }, { x: 15, y: 4 }, { x: 10, y: 4 }]),
    stationStops: [{ pos: { x: 12, y: 3 }, pulsePins: 2 }, { pos: { x: 12, y: 4 }, pulsePins: 2 }],
    periodTicks: 48,
    stepTicks: 2,
    trainLengthTiles: 1,
  }],
};

export const LISBON_TAGUS_CITY                     = {
  id: "lisbon_tagus",
  name: "Lisbon",
  country: "Portugal",
  subtitle: "Tagus throat, Mar da Palha basin, Seven Hills & waterfront rail (clean-room)",
  planningProblem:
    "The unbridgeable central Mar da Palha estuary splits cross-Tagus road links between the western 25 de Abril throat and eastern Vasco da Gama reach, while northern Seven Hills ridges and waterfront rail constrain east-west avenues.",
  designGrounding:
    "Original clean-room layout grounded in observable Lisbon geography (Tagus throat, wide Mar da Palha basin, Monsanto & Castelo hills, Almada/Montijo south bank) and publicly documented Mini Motorways Lisbon bridges, hills/tunnels, and coastal commuter rail.",
  unlockScoreRequired: 600,
  expertUnlockScore: 320,
  width: 26,
  height: 16,
  ticksPerDay: 20,
  realSecondsPerDay1x: 10,
  overcrowdingLimitTicks: 42,
  initialInventory: { roadTiles: 34, bridges: 2, tunnels: 1, motorways: 0, roundabouts: 1, trafficLights: 0 },
  allowedUpgrades: ["motorway", "bridge", "tunnel", "roundabout", "traffic_light", "roads_only"],
  terrainOverrides: buildTerrainOverrides([
    { x1: 3, y1: 3, x2: 5, y2: 5, terrain: "hill" },
    { x1: 12, y1: 3, x2: 13, y2: 4, terrain: "hill" },
    { x1: 0, y1: 9, x2: 3, y2: 15, terrain: "coast" },
    { x1: 4, y1: 9, x2: 10, y2: 10, terrain: "river" },
    { x1: 11, y1: 8, x2: 17, y2: 11, terrain: "coast" },
    { x1: 18, y1: 6, x2: 22, y2: 7, terrain: "river" },
    { x1: 23, y1: 5, x2: 25, y2: 7, terrain: "coast" },
  ]),
  initialSpawns: [
    { tick: 0, kind: "house", id: "lis_h_red_1", color: "red", pos: { x: 7, y: 5 }, drivewayDir: "E" },
    { tick: 0, kind: "house", id: "lis_h_red_2", color: "red", pos: { x: 7, y: 6 }, drivewayDir: "E" },
    { tick: 0, kind: "destination", id: "lis_d_red_1", color: "red", pos: { x: 9, y: 6 }, drivewayDir: "N", isTransitHub: "train_station" },
    { tick: 0, kind: "house", id: "lis_h_yel_1", color: "yellow", pos: { x: 7, y: 12 }, drivewayDir: "E" },
    { tick: 0, kind: "destination", id: "lis_d_yel_1", color: "yellow", pos: { x: 10, y: 12 }, drivewayDir: "N" },
  ],
  scheduledSpawns: [
    { tick: 30, kind: "house", id: "lis_h_yel_2", color: "yellow", pos: { x: 6, y: 13 }, drivewayDir: "E" },
    { tick: 65, kind: "house", id: "lis_h_red_3", color: "red", pos: { x: 10, y: 4 }, drivewayDir: "S" },
    { tick: 100, kind: "house", id: "lis_h_blu_1", color: "blue", pos: { x: 17, y: 3 }, drivewayDir: "E" },
    { tick: 115, kind: "destination", id: "lis_d_blu_1", color: "blue", pos: { x: 19, y: 4 }, drivewayDir: "N", isTransitHub: "train_station" },
    { tick: 155, kind: "house", id: "lis_h_blu_2", color: "blue", pos: { x: 21, y: 3 }, drivewayDir: "W" },
    { tick: 195, kind: "house", id: "lis_h_yel_3", color: "yellow", pos: { x: 9, y: 14 }, drivewayDir: "N" },
    { tick: 235, kind: "destination", id: "lis_d_red_2", color: "red", pos: { x: 5, y: 12 }, drivewayDir: "E" },
    { tick: 275, kind: "house", id: "lis_h_tea_1", color: "teal", pos: { x: 19, y: 10 }, drivewayDir: "E" },
    { tick: 310, kind: "destination", id: "lis_d_tea_1", color: "teal", pos: { x: 15, y: 3 }, drivewayDir: "S" },
    { tick: 350, kind: "house", id: "lis_h_tea_2", color: "teal", pos: { x: 21, y: 11 }, drivewayDir: "W" },
    { tick: 390, kind: "house", id: "lis_h_blu_3", color: "blue", pos: { x: 2, y: 6 }, drivewayDir: "N" },
    { tick: 430, kind: "destination", id: "lis_d_yel_2", color: "yellow", pos: { x: 6, y: 8 }, drivewayDir: "E" },
    { tick: 470, kind: "house", id: "lis_h_pur_1", color: "purple", pos: { x: 22, y: 12 }, drivewayDir: "W" },
    { tick: 505, kind: "destination", id: "lis_d_pur_1", color: "purple", pos: { x: 20, y: 2 }, drivewayDir: "S" },
    { tick: 550, kind: "house", id: "lis_h_pur_2", color: "purple", pos: { x: 24, y: 11 }, drivewayDir: "W" },
    { tick: 595, kind: "house", id: "lis_h_red_4", color: "red", pos: { x: 1, y: 4 }, drivewayDir: "E" },
    { tick: 640, kind: "destination", id: "lis_d_blu_2", color: "blue", pos: { x: 14, y: 13 }, drivewayDir: "N" },
    { tick: 685, kind: "house", id: "lis_h_tea_3", color: "teal", pos: { x: 8, y: 2 }, drivewayDir: "S" },
    { tick: 730, kind: "house", id: "lis_h_yel_4", color: "yellow", pos: { x: 18, y: 2 }, drivewayDir: "W" },
    { tick: 775, kind: "house", id: "lis_h_pur_3", color: "purple", pos: { x: 12, y: 14 }, drivewayDir: "N" },
    { tick: 820, kind: "destination", id: "lis_d_tea_2", color: "teal", pos: { x: 23, y: 9 }, drivewayDir: "W" },
    { tick: 870, kind: "house", id: "lis_h_red_5", color: "red", pos: { x: 4, y: 1 }, drivewayDir: "S" },
    { tick: 910, kind: "house", id: "lis_h_blu_4", color: "blue", pos: { x: 24, y: 14 }, drivewayDir: "N" },
  ],
  transitLines: [{
    id: "lisbon_cascais_apollonia_rail",
    kind: "rail",
    name: "Linha de Cascais & Santa Apolonia Rail",
    path: buildOrthoPath([{ x: 0, y: 7 }, { x: 16, y: 7 }, { x: 16, y: 5 }, { x: 22, y: 5 }]),
    stationStops: [{ pos: { x: 9, y: 7 }, pulsePins: 2 }, { pos: { x: 19, y: 5 }, pulsePins: 2 }],
    periodTicks: 42,
    stepTicks: 1,
    trainLengthTiles: 3,
  }],
};

export const MUMBAI_ISLAND_CITY                     = {
  id: "mumbai_island",
  name: "Mumbai",
  country: "India",
  subtitle: "Narrow Seven Islands peninsula, Mahim & Thane creeks & suburban rail (clean-room)",
  planningProblem:
    "A flat north-south peninsula pinched between the Arabian Sea, Back Bay, and Thane Creek funnels commuters across Mahim Creek alongside a high-frequency north-south suburban rail spine, with zero tunnels and competing Navi Mumbai creek crossings.",
  designGrounding:
    "Original clean-room layout grounded in observable Mumbai geography (Arabian Sea, Back Bay, Malabar Hill & Colaba spits, Mahim/Mithi Creek, Thane Creek, Navi Mumbai) and publicly documented Mini Motorways Mumbai peninsula bottlenecks and suburban commuter rail.",
  unlockScoreRequired: 650,
  expertUnlockScore: 330,
  width: 26,
  height: 16,
  ticksPerDay: 20,
  realSecondsPerDay1x: 10,
  overcrowdingLimitTicks: 42,
  initialInventory: { roadTiles: 34, bridges: 2, tunnels: 0, motorways: 0, roundabouts: 0, trafficLights: 2 },
  allowedUpgrades: ["motorway", "bridge", "roundabout", "traffic_light", "roads_only"],
  terrainOverrides: buildTerrainOverrides([
    { x1: 0, y1: 0, x2: 6, y2: 15, terrain: "coast" },
    { x1: 7, y1: 6, x2: 15, y2: 6, terrain: "river" },
    { x1: 8, y1: 12, x2: 10, y2: 15, terrain: "coast" },
    { x1: 7, y1: 15, x2: 15, y2: 15, terrain: "coast" },
    { x1: 16, y1: 0, x2: 17, y2: 9, terrain: "river" },
    { x1: 15, y1: 10, x2: 25, y2: 15, terrain: "coast" },
  ]),
  initialSpawns: [
    { tick: 0, kind: "house", id: "mum_h_red_1", color: "red", pos: { x: 8, y: 8 }, drivewayDir: "E" },
    { tick: 0, kind: "house", id: "mum_h_red_2", color: "red", pos: { x: 8, y: 9 }, drivewayDir: "E" },
    { tick: 0, kind: "destination", id: "mum_d_red_1", color: "red", pos: { x: 12, y: 10 }, drivewayDir: "E", isTransitHub: "train_station" },
    { tick: 0, kind: "house", id: "mum_h_yel_1", color: "yellow", pos: { x: 8, y: 4 }, drivewayDir: "E" },
    { tick: 0, kind: "destination", id: "mum_d_yel_1", color: "yellow", pos: { x: 12, y: 4 }, drivewayDir: "E", isTransitHub: "train_station" },
  ],
  scheduledSpawns: [
    { tick: 30, kind: "house", id: "mum_h_yel_2", color: "yellow", pos: { x: 9, y: 3 }, drivewayDir: "S" },
    { tick: 65, kind: "house", id: "mum_h_red_3", color: "red", pos: { x: 14, y: 8 }, drivewayDir: "W" },
    { tick: 100, kind: "house", id: "mum_h_blu_1", color: "blue", pos: { x: 9, y: 2 }, drivewayDir: "E" },
    { tick: 115, kind: "destination", id: "mum_d_blu_1", color: "blue", pos: { x: 13, y: 12 }, drivewayDir: "N" },
    { tick: 155, kind: "house", id: "mum_h_blu_2", color: "blue", pos: { x: 13, y: 2 }, drivewayDir: "E" },
    { tick: 195, kind: "house", id: "mum_h_yel_3", color: "yellow", pos: { x: 14, y: 9 }, drivewayDir: "W" },
    { tick: 235, kind: "destination", id: "mum_d_red_2", color: "red", pos: { x: 9, y: 5 }, drivewayDir: "N" },
    { tick: 275, kind: "house", id: "mum_h_tea_1", color: "teal", pos: { x: 19, y: 4 }, drivewayDir: "E" },
    { tick: 310, kind: "destination", id: "mum_d_tea_1", color: "teal", pos: { x: 14, y: 5 }, drivewayDir: "W" },
    { tick: 350, kind: "house", id: "mum_h_tea_2", color: "teal", pos: { x: 20, y: 6 }, drivewayDir: "W" },
    { tick: 390, kind: "house", id: "mum_h_blu_3", color: "blue", pos: { x: 7, y: 12 }, drivewayDir: "N" },
    { tick: 430, kind: "destination", id: "mum_d_yel_2", color: "yellow", pos: { x: 12, y: 13 }, drivewayDir: "E" },
    { tick: 470, kind: "house", id: "mum_h_pur_1", color: "purple", pos: { x: 21, y: 3 }, drivewayDir: "W" },
    { tick: 505, kind: "destination", id: "mum_d_pur_1", color: "purple", pos: { x: 9, y: 10 }, drivewayDir: "N" },
    { tick: 550, kind: "house", id: "mum_h_pur_2", color: "purple", pos: { x: 22, y: 7 }, drivewayDir: "W" },
    { tick: 595, kind: "house", id: "mum_h_red_4", color: "red", pos: { x: 8, y: 1 }, drivewayDir: "E" },
    { tick: 640, kind: "destination", id: "mum_d_blu_2", color: "blue", pos: { x: 19, y: 8 }, drivewayDir: "N" },
    { tick: 685, kind: "house", id: "mum_h_tea_3", color: "teal", pos: { x: 14, y: 1 }, drivewayDir: "W" },
    { tick: 730, kind: "house", id: "mum_h_yel_4", color: "yellow", pos: { x: 23, y: 5 }, drivewayDir: "W" },
    { tick: 775, kind: "house", id: "mum_h_pur_3", color: "purple", pos: { x: 7, y: 10 }, drivewayDir: "N" },
    { tick: 820, kind: "destination", id: "mum_d_tea_2", color: "teal", pos: { x: 22, y: 2 }, drivewayDir: "S" },
    { tick: 870, kind: "house", id: "mum_h_red_5", color: "red", pos: { x: 14, y: 13 }, drivewayDir: "N" },
    { tick: 910, kind: "house", id: "mum_h_blu_4", color: "blue", pos: { x: 24, y: 8 }, drivewayDir: "W" },
  ],
  transitLines: [{
    id: "mumbai_suburban_line",
    kind: "rail",
    name: "Western & Central Suburban Rail",
    path: buildOrthoPath([{ x: 11, y: 0 }, { x: 11, y: 13 }]),
    stationStops: [{ pos: { x: 11, y: 4 }, pulsePins: 3 }, { pos: { x: 11, y: 10 }, pulsePins: 3 }],
    periodTicks: 38,
    stepTicks: 1,
    trainLengthTiles: 3,
  }],
};

export const RIO_GUANABARA_CITY                     = {
  id: "rio_guanabara",
  name: "Rio de Janeiro",
  country: "Brazil",
  subtitle: "Tijuca granite massifs, coastal beaches & Guanabara Bay span (clean-room)",
  planningProblem:
    "Steep Tijuca, Corcovado, and Sugarloaf granite massifs pinch Zona Sul and Barra beaches against the Atlantic Ocean, requiring mountain tunnel bores while Niteroi demand across Guanabara Bay competes for scarce multi-tile bridge or motorway spans.",
  designGrounding:
    "Original clean-room layout grounded in observable Rio de Janeiro geography (Tijuca/Corcovado massif, Sugarloaf headland, Lagoa Rodrigo de Freitas, Copacabana/Barra coast, Guanabara Bay & Niteroi) and publicly documented Mini Motorways Rio mountain-tunnel and bay-bridge road-planning constraints (no rail or ferry lines).",
  unlockScoreRequired: 700,
  expertUnlockScore: 340,
  width: 26,
  height: 16,
  ticksPerDay: 20,
  realSecondsPerDay1x: 10,
  overcrowdingLimitTicks: 42,
  initialInventory: { roadTiles: 34, bridges: 2, tunnels: 2, motorways: 0, roundabouts: 1, trafficLights: 0 },
  allowedUpgrades: ["motorway", "bridge", "tunnel", "roundabout", "traffic_light", "roads_only"],
  terrainOverrides: buildTerrainOverrides([
    { x1: 0, y1: 14, x2: 25, y2: 15, terrain: "coast" },
    { x1: 7, y1: 5, x2: 11, y2: 9, terrain: "hill" },
    { x1: 9, y1: 4, x2: 10, y2: 10, terrain: "hill" },
    { x1: 15, y1: 11, x2: 16, y2: 12, terrain: "hill" },
    { x1: 11, y1: 12, x2: 12, y2: 12, terrain: "river" },
    { x1: 17, y1: 0, x2: 18, y2: 8, terrain: "river" },
    { x1: 17, y1: 9, x2: 19, y2: 13, terrain: "coast" },
    { x1: 22, y1: 10, x2: 23, y2: 11, terrain: "hill" },
  ]),
  initialSpawns: [
    { tick: 0, kind: "house", id: "rio_h_yel_1", color: "yellow", pos: { x: 13, y: 6 }, drivewayDir: "E" },
    { tick: 0, kind: "house", id: "rio_h_yel_2", color: "yellow", pos: { x: 13, y: 7 }, drivewayDir: "E" },
    { tick: 0, kind: "destination", id: "rio_d_yel_1", color: "yellow", pos: { x: 15, y: 5 }, drivewayDir: "S" },
    { tick: 0, kind: "house", id: "rio_h_red_1", color: "red", pos: { x: 13, y: 11 }, drivewayDir: "N" },
    { tick: 0, kind: "destination", id: "rio_d_red_1", color: "red", pos: { x: 15, y: 9 }, drivewayDir: "W" },
  ],
  scheduledSpawns: [
    { tick: 30, kind: "house", id: "rio_h_red_2", color: "red", pos: { x: 14, y: 12 }, drivewayDir: "N" },
    { tick: 65, kind: "house", id: "rio_h_yel_3", color: "yellow", pos: { x: 12, y: 3 }, drivewayDir: "E" },
    { tick: 100, kind: "house", id: "rio_h_blu_1", color: "blue", pos: { x: 5, y: 8 }, drivewayDir: "W" },
    { tick: 115, kind: "destination", id: "rio_d_blu_1", color: "blue", pos: { x: 14, y: 4 }, drivewayDir: "S" },
    { tick: 155, kind: "house", id: "rio_h_blu_2", color: "blue", pos: { x: 4, y: 10 }, drivewayDir: "E" },
    { tick: 195, kind: "house", id: "rio_h_red_3", color: "red", pos: { x: 8, y: 12 }, drivewayDir: "E" },
    { tick: 235, kind: "destination", id: "rio_d_red_2", color: "red", pos: { x: 8, y: 2 }, drivewayDir: "S" },
    { tick: 275, kind: "house", id: "rio_h_tea_1", color: "teal", pos: { x: 20, y: 5 }, drivewayDir: "E" },
    { tick: 310, kind: "destination", id: "rio_d_tea_1", color: "teal", pos: { x: 13, y: 8 }, drivewayDir: "E" },
    { tick: 350, kind: "house", id: "rio_h_tea_2", color: "teal", pos: { x: 21, y: 7 }, drivewayDir: "W" },
    { tick: 390, kind: "house", id: "rio_h_blu_3", color: "blue", pos: { x: 5, y: 2 }, drivewayDir: "E" },
    { tick: 430, kind: "destination", id: "rio_d_yel_2", color: "yellow", pos: { x: 9, y: 13 }, drivewayDir: "N" },
    { tick: 470, kind: "house", id: "rio_h_pur_1", color: "purple", pos: { x: 2, y: 11 }, drivewayDir: "E" },
    { tick: 505, kind: "destination", id: "rio_d_pur_1", color: "purple", pos: { x: 21, y: 4 }, drivewayDir: "S" },
    { tick: 550, kind: "house", id: "rio_h_pur_2", color: "purple", pos: { x: 3, y: 12 }, drivewayDir: "N" },
    { tick: 595, kind: "house", id: "rio_h_red_4", color: "red", pos: { x: 23, y: 6 }, drivewayDir: "W" },
    { tick: 640, kind: "destination", id: "rio_d_blu_2", color: "blue", pos: { x: 22, y: 8 }, drivewayDir: "W" },
    { tick: 685, kind: "house", id: "rio_h_tea_3", color: "teal", pos: { x: 2, y: 6 }, drivewayDir: "E" },
    { tick: 730, kind: "house", id: "rio_h_yel_4", color: "yellow", pos: { x: 14, y: 1 }, drivewayDir: "S" },
    { tick: 775, kind: "house", id: "rio_h_pur_3", color: "purple", pos: { x: 11, y: 1 }, drivewayDir: "S" },
    { tick: 820, kind: "destination", id: "rio_d_tea_2", color: "teal", pos: { x: 5, y: 12 }, drivewayDir: "N" },
    { tick: 870, kind: "house", id: "rio_h_red_5", color: "red", pos: { x: 24, y: 3 }, drivewayDir: "W" },
    { tick: 910, kind: "house", id: "rio_h_blu_4", color: "blue", pos: { x: 24, y: 12 }, drivewayDir: "N" },
  ],
  transitLines: [],
};

export const HONG_KONG_HARBOR_CITY                     = {
  id: "hong_kong_harbor",
  name: "Hong Kong",
  country: "China",
  subtitle: "Victoria Harbour strait, Peak & Lion Rock ridges & Star Ferry (clean-room)",
  planningProblem:
    "2-tile Victoria Harbour separates Kowloon from Hong Kong Island while steep Lion Rock and Victoria Peak ridges block north-south inland movement, combining cross-harbor bridge/motorway scarcity with Star Ferry terminal surges.",
  designGrounding:
    "Original clean-room layout grounded in observable Hong Kong geography (Victoria Harbour, Kowloon Peninsula, Lion Rock ridge, Hong Kong Island, Victoria Peak spine) and the official Dinosaur Polo Club Hong Kong Ferries update (2025-12-09).",
  unlockScoreRequired: 750,
  expertUnlockScore: 350,
  width: 26,
  height: 16,
  ticksPerDay: 20,
  realSecondsPerDay1x: 10,
  overcrowdingLimitTicks: 42,
  initialInventory: { roadTiles: 34, bridges: 2, tunnels: 1, motorways: 1, roundabouts: 0, trafficLights: 1 },
  allowedUpgrades: ["motorway", "bridge", "tunnel", "roundabout", "traffic_light", "roads_only"],
  terrainOverrides: buildTerrainOverrides([
    { x1: 9, y1: 2, x2: 16, y2: 2, terrain: "hill" },
    { x1: 0, y1: 6, x2: 5, y2: 10, terrain: "coast" },
    { x1: 6, y1: 7, x2: 21, y2: 8, terrain: "river" },
    { x1: 22, y1: 7, x2: 25, y2: 9, terrain: "coast" },
    { x1: 9, y1: 11, x2: 17, y2: 12, terrain: "hill" },
    { x1: 0, y1: 15, x2: 25, y2: 15, terrain: "coast" },
  ]),
  initialSpawns: [
    { tick: 0, kind: "house", id: "hkg_h_red_1", color: "red", pos: { x: 8, y: 5 }, drivewayDir: "E" },
    { tick: 0, kind: "house", id: "hkg_h_red_2", color: "red", pos: { x: 8, y: 6 }, drivewayDir: "E" },
    { tick: 0, kind: "destination", id: "hkg_d_red_1", color: "red", pos: { x: 11, y: 6 }, drivewayDir: "N", isTransitHub: "ferry_terminal" },
    { tick: 0, kind: "house", id: "hkg_h_yel_1", color: "yellow", pos: { x: 9, y: 9 }, drivewayDir: "E" },
    { tick: 0, kind: "destination", id: "hkg_d_yel_1", color: "yellow", pos: { x: 12, y: 9 }, drivewayDir: "S", isTransitHub: "ferry_terminal" },
  ],
  scheduledSpawns: [
    { tick: 30, kind: "house", id: "hkg_h_yel_2", color: "yellow", pos: { x: 8, y: 10 }, drivewayDir: "E" },
    { tick: 65, kind: "house", id: "hkg_h_red_3", color: "red", pos: { x: 14, y: 5 }, drivewayDir: "W" },
    { tick: 100, kind: "house", id: "hkg_h_blu_1", color: "blue", pos: { x: 15, y: 5 }, drivewayDir: "E" },
    { tick: 115, kind: "destination", id: "hkg_d_blu_1", color: "blue", pos: { x: 17, y: 9 }, drivewayDir: "S", isTransitHub: "ferry_terminal" },
    { tick: 155, kind: "house", id: "hkg_h_blu_2", color: "blue", pos: { x: 19, y: 5 }, drivewayDir: "W" },
    { tick: 195, kind: "house", id: "hkg_h_yel_3", color: "yellow", pos: { x: 15, y: 10 }, drivewayDir: "W" },
    { tick: 235, kind: "destination", id: "hkg_d_red_2", color: "red", pos: { x: 7, y: 10 }, drivewayDir: "N" },
    { tick: 275, kind: "house", id: "hkg_h_tea_1", color: "teal", pos: { x: 11, y: 13 }, drivewayDir: "E" },
    { tick: 310, kind: "destination", id: "hkg_d_tea_1", color: "teal", pos: { x: 14, y: 6 }, drivewayDir: "W" },
    { tick: 350, kind: "house", id: "hkg_h_tea_2", color: "teal", pos: { x: 14, y: 14 }, drivewayDir: "N" },
    { tick: 390, kind: "house", id: "hkg_h_blu_3", color: "blue", pos: { x: 12, y: 0 }, drivewayDir: "E" },
    { tick: 430, kind: "destination", id: "hkg_d_yel_2", color: "yellow", pos: { x: 18, y: 5 }, drivewayDir: "N" },
    { tick: 470, kind: "house", id: "hkg_h_pur_1", color: "purple", pos: { x: 20, y: 11 }, drivewayDir: "W" },
    { tick: 505, kind: "destination", id: "hkg_d_pur_1", color: "purple", pos: { x: 9, y: 4 }, drivewayDir: "S" },
    { tick: 550, kind: "house", id: "hkg_h_pur_2", color: "purple", pos: { x: 21, y: 13 }, drivewayDir: "W" },
    { tick: 595, kind: "house", id: "hkg_h_red_4", color: "red", pos: { x: 3, y: 3 }, drivewayDir: "E" },
    { tick: 640, kind: "destination", id: "hkg_d_blu_2", color: "blue", pos: { x: 19, y: 10 }, drivewayDir: "E" },
    { tick: 685, kind: "house", id: "hkg_h_tea_3", color: "teal", pos: { x: 16, y: 0 }, drivewayDir: "E" },
    { tick: 730, kind: "house", id: "hkg_h_yel_4", color: "yellow", pos: { x: 22, y: 4 }, drivewayDir: "W" },
    { tick: 775, kind: "house", id: "hkg_h_pur_3", color: "purple", pos: { x: 7, y: 13 }, drivewayDir: "E" },
    { tick: 820, kind: "destination", id: "hkg_d_tea_2", color: "teal", pos: { x: 20, y: 14 }, drivewayDir: "W" },
    { tick: 870, kind: "house", id: "hkg_h_red_5", color: "red", pos: { x: 5, y: 1 }, drivewayDir: "E" },
    { tick: 910, kind: "house", id: "hkg_h_blu_4", color: "blue", pos: { x: 24, y: 12 }, drivewayDir: "W" },
  ],
  transitLines: [{
    id: "hong_kong_star_ferry",
    kind: "ferry",
    name: "Star Ferry Victoria Harbour",
    path: buildOrthoPath([{ x: 9, y: 7 }, { x: 18, y: 7 }, { x: 18, y: 8 }, { x: 9, y: 8 }]),
    stationStops: [
      { pos: { x: 11, y: 7 }, pulsePins: 2 },
      { pos: { x: 12, y: 8 }, pulsePins: 2 },
      { pos: { x: 17, y: 8 }, pulsePins: 2 },
    ],
    periodTicks: 46,
    stepTicks: 2,
    trainLengthTiles: 1,
  }],
};

export const MM_ORIGINAL_CITIES                                = [
  WELLINGTON_HARBOR_CITY,
  ZURICH_RAIL_CITY,
  ISTANBUL_BOSPHORUS_CITY,
  TOKYO_METROPOLIS_CITY,
  LONDON_THAMES_CITY,
  COPENHAGEN_SOUND_CITY,
  NEW_YORK_HARBOR_CITY,
  VANCOUVER_INLET_CITY,
  LISBON_TAGUS_CITY,
  MUMBAI_ISLAND_CITY,
  RIO_GUANABARA_CITY,
  HONG_KONG_HARBOR_CITY,
];

                                   
                  
                     
                   
                   
                               
                      
                         
                           

                                          
                                     
                        
                               
                                                             
                                     
                                   
                                                                  
                                 
 

                                  
                               
                                                    
                                 
                        
                          
                                           
                                          
                                                       
                         
                               
                                                             
                                     
                                   
                                                                  
                                
 

export const MM_CHALLENGE_MODIFIER_CATALOG           
                                                        
  = {
  no_motorways: {
    id: "no_motorways",
    name: "Surface Streets Only",
    description: "Motorways are banned from initial stock and weekly upgrades.",
    inventoryOverrides: { motorways: 0 },
    pinRateMultiplier: 1,
    permanentRoads: false,
    blockedUpgrades: ["motorway"],
  },
  permanent_roads: {
    id: "permanent_roads",
    name: "Cast in Concrete",
    description: "Placed roads lock permanently after the grace period (Expert rules).",
    pinRateMultiplier: 1,
    permanentRoads: true,
    blockedUpgrades: [],
  },
  tunnel_vision: {
    id: "tunnel_vision",
    name: "Tunnel Vision",
    description: "Start with 3 tunnels, but bridges are completely unavailable.",
    inventoryOverrides: { tunnels: 3, bridges: 0 },
    pinRateMultiplier: 1,
    permanentRoads: false,
    blockedUpgrades: ["bridge"],
  },
  bridge_bounty: {
    id: "bridge_bounty",
    name: "Bridge Bounty",
    description: "Begin with 4 bridges to span rivers and straits immediately.",
    inventoryOverrides: { bridges: 4 },
    pinRateMultiplier: 1,
    permanentRoads: false,
    blockedUpgrades: [],
  },
  roundabout_only_junctions: {
    id: "roundabout_only_junctions",
    name: "Circular Flow",
    description: "Start with 3 roundabouts; traffic lights are removed from upgrades.",
    inventoryOverrides: { roundabouts: 3, trafficLights: 0 },
    pinRateMultiplier: 1,
    permanentRoads: false,
    blockedUpgrades: ["traffic_light"],
  },
  rush_hour_demand: {
    id: "rush_hour_demand",
    name: "Peak Rush Hour",
    description: "Destinations generate demand pins 35% faster across the map.",
    pinRateMultiplier: 1.35,
    permanentRoads: false,
    blockedUpgrades: [],
  },
  compact_road_budget: {
    id: "compact_road_budget",
    name: "Tight Road Budget",
    description: "Initial road tile supply is trimmed down to 18 tiles.",
    inventoryOverrides: { roadTiles: 18 },
    pinRateMultiplier: 1,
    permanentRoads: false,
    blockedUpgrades: [],
  },
  double_commute_fleet: {
    id: "double_commute_fleet",
    name: "Double Fleet",
    description: "Each house dispatches up to 4 commuters instead of 2.",
    pinRateMultiplier: 1,
    permanentRoads: false,
    blockedUpgrades: [],
    carsPerHouse: 4,
  },
};

const ALL_MODIFIER_IDS                                   = [
  "no_motorways",
  "permanent_roads",
  "tunnel_vision",
  "bridge_bounty",
  "roundabout_only_junctions",
  "rush_hour_demand",
  "compact_road_budget",
  "double_commute_fleet",
];

const BLOCKABLE_UPGRADE_ORDER                                    = [
  "motorway",
  "bridge",
  "tunnel",
  "roundabout",
  "traffic_light",
];

const DEFAULT_CITY_IDS                    = MM_ORIGINAL_CITIES.map((c) => c.id);

function isMutuallyExclusiveModifier(
  a                       ,
  b                       ,
)          {
  return (
    (a === "tunnel_vision" && b === "bridge_bounty") ||
    (a === "bridge_bounty" && b === "tunnel_vision")
  );
}

function pickModifiers(
  rng           ,
  count        ,
)                                   {
  const pool = [...ALL_MODIFIER_IDS];
  const chosen                          = [];
  while (chosen.length < count && pool.length > 0) {
    const idx = rng.nextInt(pool.length);
    const candidate = pool.splice(idx, 1)[0];
    if (chosen.some((existing) => isMutuallyExclusiveModifier(existing, candidate))) {
      continue;
    }
    chosen.push(candidate);
  }
  return chosen;
}

function composeModifiers(modifierIds                                  )   
                                                       
                                                             
                                     
                                   
                                                                  
                                
  {
  const uniqueModifiers                          = [];
  for (const id of modifierIds) {
    if (!uniqueModifiers.includes(id)) {
      uniqueModifiers.push(id);
    }
  }

  let pinRateMultiplier = 1;
  let permanentRoads = false;
  let carsPerHouse = 2;
  const blockedSet = new Set                        ();
  const mergedInventory                                                     = {};

  for (const id of uniqueModifiers) {
    const meta = MM_CHALLENGE_MODIFIER_CATALOG[id];
    pinRateMultiplier = Math.round(pinRateMultiplier * meta.pinRateMultiplier * 10000) / 10000;
    if (meta.permanentRoads) {
      permanentRoads = true;
    }
    if (meta.carsPerHouse !== undefined && meta.carsPerHouse > carsPerHouse) {
      carsPerHouse = meta.carsPerHouse;
    }
    for (const blocked of meta.blockedUpgrades) {
      blockedSet.add(blocked);
    }
    if (meta.inventoryOverrides) {
      for (const [k, v] of Object.entries(meta.inventoryOverrides)) {
        if (v !== undefined) {
          mergedInventory[k                             ] = v;
        }
      }
    }
  }

  const blockedUpgrades = BLOCKABLE_UPGRADE_ORDER.filter((u) => blockedSet.has(u));
  const hasInventoryOverrides = Object.keys(mergedInventory).length > 0;

  return {
    modifiers: uniqueModifiers,
    ...(hasInventoryOverrides ? { inventoryOverrides: mergedInventory } : {}),
    pinRateMultiplier,
    permanentRoads,
    blockedUpgrades,
    carsPerHouse,
  };
}

function resolveCityPool(availableCityIds                    )                    {
  if (availableCityIds && availableCityIds.length > 0) {
    return availableCityIds;
  }
  return DEFAULT_CITY_IDS;
}

function formatModifierSummary(modifiers                                  )         {
  if (modifiers.length === 0) {
    return "Standard rules with no active modifiers.";
  }
  return modifiers
    .map((id) => `${MM_CHALLENGE_MODIFIER_CATALOG[id].name}: ${MM_CHALLENGE_MODIFIER_CATALOG[id].description}`)
    .join(" ");
}

export function generateDailyChallenge(
  dateIso        ,
  availableCityIds                    ,
)                  {
  const hex = fnv1aHex(`mm-daily:${dateIso}`);
  const seed = parseInt(hex, 16) >>> 0;
  const rng = new SeededRng(seed);
  const cityPool = resolveCityPool(availableCityIds);
  const cityId = cityPool[rng.nextInt(cityPool.length)];
  const modifiers = pickModifiers(rng, 2);
  const composed = composeModifiers(modifiers);
  const rulesMode                       = composed.permanentRoads ? "expert" : "classic";

  return {
    challengeId: `daily-${dateIso}-${hex.slice(0, 6)}`,
    kind: "daily",
    dateOrWeekKey: dateIso,
    seed,
    cityId,
    rulesMode,
    singleAttemptOfficial: true,
    modifiers: composed.modifiers,
    title: `Daily Challenge (${dateIso})`,
    description: formatModifierSummary(composed.modifiers),
    ...(composed.inventoryOverrides ? { inventoryOverrides: composed.inventoryOverrides } : {}),
    pinRateMultiplier: composed.pinRateMultiplier,
    permanentRoads: composed.permanentRoads,
    blockedUpgrades: composed.blockedUpgrades,
    carsPerHouse: composed.carsPerHouse,
  };
}

export function generateWeeklyChallenge(
  weekIso        ,
  availableCityIds                    ,
)                  {
  const hex = fnv1aHex(`mm-weekly:${weekIso}`);
  const seed = parseInt(hex, 16) >>> 0;
  const rng = new SeededRng(seed);
  const cityPool = resolveCityPool(availableCityIds);
  const cityId = cityPool[rng.nextInt(cityPool.length)];
  const modifiers = pickModifiers(rng, 3);
  const composed = composeModifiers(modifiers);
  const rulesMode                       = composed.permanentRoads ? "expert" : "classic";

  return {
    challengeId: `weekly-${weekIso}-${hex.slice(0, 6)}`,
    kind: "weekly",
    dateOrWeekKey: weekIso,
    seed,
    cityId,
    rulesMode,
    singleAttemptOfficial: false,
    modifiers: composed.modifiers,
    title: `Weekly Challenge (${weekIso})`,
    description: formatModifierSummary(composed.modifiers),
    ...(composed.inventoryOverrides ? { inventoryOverrides: composed.inventoryOverrides } : {}),
    pinRateMultiplier: composed.pinRateMultiplier,
    permanentRoads: composed.permanentRoads,
    blockedUpgrades: composed.blockedUpgrades,
    carsPerHouse: composed.carsPerHouse,
  };
}

export function createCityChallenge(
  cityId        ,
  modifierIds                                  ,
  seed        ,
)                  {
  const normalizedSeed = seed >>> 0;
  const composed = composeModifiers(modifierIds);
  const keyInput = `mm-custom:${cityId}:${normalizedSeed}:${composed.modifiers.join(",")}`;
  const hex = fnv1aHex(keyInput);
  const rulesMode                       = composed.permanentRoads ? "expert" : "classic";

  return {
    challengeId: `custom-${cityId}-${hex.slice(0, 6)}`,
    kind: "custom_city",
    dateOrWeekKey: `custom-${normalizedSeed}`,
    seed: normalizedSeed,
    cityId,
    rulesMode,
    singleAttemptOfficial: false,
    modifiers: composed.modifiers,
    title: `City Challenge (${cityId})`,
    description: formatModifierSummary(composed.modifiers),
    ...(composed.inventoryOverrides ? { inventoryOverrides: composed.inventoryOverrides } : {}),
    pinRateMultiplier: composed.pinRateMultiplier,
    permanentRoads: composed.permanentRoads,
    blockedUpgrades: composed.blockedUpgrades,
    carsPerHouse: composed.carsPerHouse,
  };
}


// --- SOURCE: mmCarMotion.ts ---

export function defaultMotorwayArc(from           , to           , ts        )                        {
  const fx = (from.x + 0.5) * ts;
  const fy = (from.y + 0.5) * ts;
  const tx = (to.x + 0.5) * ts;
  const ty = (to.y + 0.5) * ts;
  const mx = (fx + tx) * 0.5;
  const my = (fy + ty) * 0.5 - Math.max(ts * 0.9, Math.hypot(tx - fx, ty - fy) * 0.18);
  return { fx, fy, tx, ty, ctrlX: mx, ctrlY: my };
}

export function lerpAngle(a        , b        , t        )         {
  let diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function clamp01CarMotion(v        )         {
  if (!Number.isFinite(v)) return 0;
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

/** Smooth parking/braking deceleration curve (monotonically decreasing speed). */
export function easeOutParking(t        )         {
  const u = 1 - clamp01CarMotion(t);
  return 1 - u * u * u;
}

/** Smooth driveway pull-out acceleration curve (monotonically increasing speed). */
export function easeInDeparture(t        )         {
  const x = clamp01CarMotion(t);
  return x * (0.35 + 0.65 * x);
}

function cloneCar(c                  )                   {
  return {
    id: c.id,
    houseId: c.houseId,
    destinationId: c.destinationId,
    color: c.color,
    phase: c.phase,
    from: { x: c.from.x, y: c.from.y },
    to: { x: c.to.x, y: c.to.y },
    progress: c.progress,
  };
}

function toCarMap(cars                             )                                {
  const map = new Map                          ();
  for (const c of cars) {
    map.set(c.id, cloneCar(c));
  }
  return map;
}

function isMotorwaySegment(
  from           ,
  to           ,
  isDiagonalRoad                                          ,
)          {
  const dist = manhattan(from, to);
  if (dist <= 1) return false;
  if (isDiagonalRoad && isDiagonalRoad(from, to)) return false;
  // Fallback diagonal check: (|dx|===1 && |dy|===1) has manhattan 2
  if (!isDiagonalRoad && Math.abs(from.x - to.x) === 1 && Math.abs(from.y - to.y) === 1) return false;
  return true;
}

function evalSegment(
  from           ,
  to           ,
  tRaw        ,
  ts        ,
  opts                     ,
)                                                               {
  const t = clamp01CarMotion(tRaw);
  const onMotorway = isMotorwaySegment(from, to, opts?.isDiagonalRoad);
  if (onMotorway) {
    const arcFn = opts?.getMotorwayArc ?? defaultMotorwayArc;
    const { fx, fy, tx, ty, ctrlX, ctrlY } = arcFn(from, to, ts);
    const omt = 1 - t;
    const x = omt * omt * fx + 2 * omt * t * ctrlX + t * t * tx;
    const y = omt * omt * fy + 2 * omt * t * ctrlY + t * t * ty;
    const dxdt = 2 * omt * (ctrlX - fx) + 2 * t * (tx - ctrlX);
    const dydt = 2 * omt * (ctrlY - fy) + 2 * t * (ty - ctrlY);
    return { x, y, angle: Math.atan2(dydt, dxdt), onMotorway: true };
  }

  const fx = (from.x + 0.5) * ts;
  const fy = (from.y + 0.5) * ts;
  const tx = (to.x + 0.5) * ts;
  const ty = (to.y + 0.5) * ts;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const off = ts * (opts?.laneOffsetFrac ?? 0.09);
  const x = fx + (tx - fx) * t - uy * off;
  const y = fy + (ty - fy) * t + ux * off;
  const angle = dx === 0 && dy === 0 ? 0 : Math.atan2(dy, dx);
  return { x, y, angle, onMotorway: false };
}

/**
 * Fixed-timestep snapshot interpolator for Mini Motorways cars.
 *
 * Interpolates smoothly between the previous simulation tick's car state and the
 * current simulation tick's car state using subTickAlpha in [0, 1] (derived from
 * tickAccumulatorMs / msPerTick). Preserves 100% deterministic simulation state,
 * keeps cars strictly on road/motorway geometry, freezes cleanly on pause, and
 * snaps immediately on seek, reset, or level switch.
 */
export class MmCarMotionInterpolator {
          prevTick                = null;
          currTick                = null;
          levelId                = null;
          prevCars                                = new Map();
          currCars                                = new Map();
          prevStoppedIds              = new Set();

  clear()       {
    this.prevTick = null;
    this.currTick = null;
    this.levelId = null;
    this.prevCars = new Map();
    this.currCars = new Map();
    this.prevStoppedIds.clear();
  }

  /** Immediately snap visual state to obs with zero lag or post-seek drift. */
  snapTo(obs                          )       {
    const snap = toCarMap(obs.cars);
    this.prevTick = obs.tick;
    this.currTick = obs.tick;
    this.levelId = obs.levelId;
    this.prevCars = snap;
    this.currCars = toCarMap(obs.cars);
    this.prevStoppedIds.clear();
  }

  /** Synchronize snapshot ring with the latest observation. */
  syncObservation(obs                          )       {
    if (
      this.currTick === null ||
      this.levelId !== obs.levelId ||
      obs.tick < this.currTick ||
      obs.tick > this.currTick + 1
    ) {
      this.snapTo(obs);
      return;
    }
    if (obs.tick === this.currTick + 1) {
      const hadRealPrevTick = this.prevTick !== this.currTick;
      const nextStopped = new Set        ();
      for (const [id, c] of this.currCars.entries()) {
        const pp = hadRealPrevTick ? this.prevCars.get(id) : undefined;
        const wasBlocked =
          Boolean(pp) &&
          coordsEqual(pp .from, c.from) &&
          coordsEqual(pp .to, c.to) &&
          Math.abs(c.progress - pp .progress) < 1e-6;
        if (wasBlocked || c.progress >= 0.99) nextStopped.add(id);
      }
      this.prevStoppedIds = nextStopped;
      this.prevTick = this.currTick;
      this.prevCars = this.currCars;
      this.currTick = obs.tick;
      this.currCars = toCarMap(obs.cars);
      return;
    }
    // Same tick: refresh currCars in case of same-tick state mutation without shifting prev
    this.currCars = toCarMap(obs.cars);
  }

  getTrackedTick()                {
    return this.currTick;
  }

  /**
   * Compute interpolated car poses for the current render frame.
   * @param obs Current deterministic simulation observation
   * @param subTickAlpha Fraction [0, 1] of elapsed time within the current sim tick
   * @param tileSize Current tile size in CSS pixels
   * @param opts Optional geometry overrides (diagonal road test, motorway arc, lane offset)
   */
  samplePoses(
    obs                          ,
    subTickAlpha        ,
    tileSize        ,
    opts                     ,
  )                    {
    this.syncObservation(obs);
    const alpha = clamp01CarMotion(subTickAlpha);
    const isSnapped = this.prevTick === this.currTick;
    const poses                    = [];
    const handledIds = new Set        ();

    for (const curr of obs.cars) {
      handledIds.add(curr.id);
      const prev = this.prevCars.get(curr.id);

      if (curr.phase === "dwelling") {
        if (!isSnapped && prev && prev.phase !== "dwelling" && alpha < 0.995) {
          const arrAlpha = opts?.reducedMotion ? alpha : easeOutParking(alpha);
          const p = evalSegment(prev.from, prev.to, prev.progress + (1 - prev.progress) * arrAlpha, tileSize, opts);
          const fadeAlpha = alpha > 0.82 ? Math.max(0.12, (1 - alpha) / 0.18) : 1.0;
          poses.push({
            id: prev.id,
            color: prev.color,
            phase: prev.phase,
            x: p.x,
            y: p.y,
            angle: p.angle,
            onMotorway: p.onMotorway,
            fadeAlpha,
          });
        }
        continue;
      }

      if (isSnapped || !prev || prev.phase === "dwelling") {
        const departing = !isSnapped && (!prev || prev.phase === "dwelling");
        const depAlpha = opts?.reducedMotion ? alpha : easeInDeparture(alpha);
        const t = departing ? curr.progress * depAlpha : curr.progress;
        const p = evalSegment(curr.from, curr.to, t, tileSize, opts);
        const fadeAlpha = departing && !prev && alpha < 0.28 ? Math.min(1, 0.35 + (alpha / 0.28) * 0.65) : undefined;
        poses.push({
          id: curr.id,
          color: curr.color,
          phase: curr.phase,
          x: p.x,
          y: p.y,
          angle: p.angle,
          onMotorway: p.onMotorway,
          ...(fadeAlpha !== undefined ? { fadeAlpha } : {}),
        });
        continue;
      }

      // Case 1: Same segment (in-progress multi-tick edge or braking into a stopped/congested stop line)
      if (coordsEqual(prev.from, curr.from) && coordsEqual(prev.to, curr.to)) {
        const isBrakingToStop = !opts?.reducedMotion && curr.progress > prev.progress && curr.progress >= 0.99;
        const isLaunchingFromStop = !opts?.reducedMotion && !isBrakingToStop && curr.progress > prev.progress && this.prevStoppedIds.has(curr.id);
        const segAlpha = isBrakingToStop ? easeOutParking(alpha) : isLaunchingFromStop ? easeInDeparture(alpha) : alpha;
        const t = prev.progress + (curr.progress - prev.progress) * segAlpha;
        const p = evalSegment(curr.from, curr.to, t, tileSize, opts);
        poses.push({
          id: curr.id,
          color: curr.color,
          phase: curr.phase,
          x: p.x,
          y: p.y,
          angle: p.angle,
          onMotorway: p.onMotorway,
        });
        continue;
      }

      // Case 2: Advanced 1 segment cleanly (prev.to === curr.from)
      if (coordsEqual(prev.to, curr.from)) {
        const d1 = Math.max(0, 1 - prev.progress);
        const d2 = Math.max(0, curr.progress);
        const total = d1 + d2;
        if (total <= 1e-6) {
          const p = evalSegment(curr.from, curr.to, curr.progress, tileSize, opts);
          poses.push({
            id: curr.id,
            color: curr.color,
            phase: curr.phase,
            x: p.x,
            y: p.y,
            angle: p.angle,
            onMotorway: p.onMotorway,
          });
          continue;
        }

        const isLaunchingFromStop = !opts?.reducedMotion && this.prevStoppedIds.has(curr.id);
        const dist = (isLaunchingFromStop ? easeInDeparture(alpha) : alpha) * total;
        if (dist <= d1) {
          const t1 = prev.progress + dist;
          const p1 = evalSegment(prev.from, prev.to, t1, tileSize, opts);
          const pNextStart = evalSegment(curr.from, curr.to, 0, tileSize, opts);
          const dx1 = prev.to.x - prev.from.x;
          const dy1 = prev.to.y - prev.from.y;
          const len1 = Math.hypot(dx1, dy1) || 1;
          const ux1 = dx1 / len1;
          const uy1 = dy1 / len1;
          const dx2 = curr.to.x - curr.from.x;
          const dy2 = curr.to.y - curr.from.y;
          const len2 = Math.hypot(dx2, dy2) || 1;
          const ux2 = dx2 / len2;
          const uy2 = dy2 / len2;
          const isTurn = Math.abs(ux1 - ux2) > 1e-4 || Math.abs(uy1 - uy2) > 1e-4;

          if (!p1.onMotorway && !pNextStart.onMotorway && isTurn && t1 > 0.60) {
            const s = clamp01CarMotion((t1 - 0.60) / 0.40);
            const p0 = evalSegment(prev.from, prev.to, 0.60, tileSize, opts);
            const p3 = pNextStart;
            const chord = Math.hypot(p3.x - p0.x, p3.y - p0.y);
            const handle = Math.max(tileSize * 0.08, chord * 0.40);
            const c1x = p0.x + ux1 * handle;
            const c1y = p0.y + uy1 * handle;
            const c2x = p3.x - ux2 * handle;
            const c2y = p3.y - uy2 * handle;
            const oms = 1 - s;
            const x = oms * oms * oms * p0.x + 3 * oms * oms * s * c1x + 3 * oms * s * s * c2x + s * s * s * p3.x;
            const y = oms * oms * oms * p0.y + 3 * oms * oms * s * c1y + 3 * oms * s * s * c2y + s * s * s * p3.y;
            const tx = 3 * oms * oms * (c1x - p0.x) + 6 * oms * s * (c2x - c1x) + 3 * s * s * (p3.x - c2x);
            const ty = 3 * oms * oms * (c1y - p0.y) + 6 * oms * s * (c2y - c1y) + 3 * s * s * (p3.y - c2y);
            const angle = Math.hypot(tx, ty) > 1e-5 ? Math.atan2(ty, tx) : lerpAngle(p0.angle, p3.angle, s);
            poses.push({ id: curr.id, color: curr.color, phase: curr.phase, x, y, angle, onMotorway: false });
          } else {
            poses.push({ id: curr.id, color: curr.color, phase: curr.phase, x: p1.x, y: p1.y, angle: p1.angle, onMotorway: p1.onMotorway });
          }
        } else {
          const t2 = dist - d1;
          const p2 = evalSegment(curr.from, curr.to, t2, tileSize, opts);
          poses.push({
            id: curr.id,
            color: curr.color,
            phase: curr.phase,
            x: p2.x,
            y: p2.y,
            angle: p2.angle,
            onMotorway: p2.onMotorway,
          });
        }
        continue;
      }

      // Case 3: Discontinuous jump (e.g. reroute) -> stay strictly on current valid segment
      const p = evalSegment(curr.from, curr.to, curr.progress, tileSize, opts);
      poses.push({
        id: curr.id,
        color: curr.color,
        phase: curr.phase,
        x: p.x,
        y: p.y,
        angle: p.angle,
        onMotorway: p.onMotorway,
      });
    }

    if (!isSnapped && alpha < 0.995) {
      const arrAlpha = opts?.reducedMotion ? alpha : easeOutParking(alpha);
      for (const prev of this.prevCars.values()) {
        if (handledIds.has(prev.id) || prev.phase === "dwelling") continue;
        const p = evalSegment(prev.from, prev.to, prev.progress + (1 - prev.progress) * arrAlpha, tileSize, opts);
        const fadeAlpha = alpha > 0.82 ? Math.max(0.12, (1 - alpha) / 0.18) : 1.0;
        poses.push({
          id: prev.id,
          color: prev.color,
          phase: prev.phase,
          x: p.x,
          y: p.y,
          angle: p.angle,
          onMotorway: p.onMotorway,
          fadeAlpha,
        });
      }
    }

    return poses;
  }
}


// --- SOURCE: mmCameraFraming.ts ---
                                                                

                                
                
             
             
                       
                       
                         
 

                                
                         
                            
                           
                           
                              
                              
                              
                              
 

                                 
                         
                      
                      
 

export function createInitialCameraState()                {
  return { scale: 1.0, cx: 0, cy: 0, minScaleSeen: 1.56, initialized: false, levelId: null };
}

/**
 * Compute the auto-framing target scale and center for a city observation.
 * Shared directly by MmCanvasRenderer and standalone camera parity stepping:
 * - Creative mode frames full board at 1.0x
 * - Progressive bounds frames active frontier
 * - Standard mode frames houses, destinations, and non-pendingDelete roads
 */
export function computeCityCameraTarget(
  obs                          ,
  opts                                                                 = {},
)                 {
  if (opts.gameMode === "creative") {
    return { scale: 1.0, cx: obs.width * 0.5, cy: obs.height * 0.5 };
  }
  const prevMinScale = opts.prevMinScale ?? 1.56;
  const pb = obs.playableBounds;
  if (pb && pb.enabled) {
    const bMinX = Math.max(0, pb.minX - 1.35);
    const bMaxX = Math.min(obs.width, pb.maxX + 2.35);
    const bMinY = Math.max(0, pb.minY - 1.15);
    const bMaxY = Math.min(obs.height, pb.maxY + 2.15);
    const rawScale = Math.min(
      1.56,
      Math.max(1.0, Math.min(obs.width / Math.max(9.0, bMaxX - bMinX), obs.height / Math.max(6.5, bMaxY - bMinY))),
    );
    return { scale: Math.min(prevMinScale, rawScale), cx: (bMinX + bMaxX) * 0.5, cy: (bMinY + bMaxY) * 0.5 };
  }

  let minX = obs.width;
  let maxX = -1;
  let minY = obs.height;
  let maxY = -1;
  const include = (x        , y        )       => {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };
  for (const h of obs.houses) include(h.pos.x, h.pos.y);
  for (const d of obs.destinations) include(d.pos.x, d.pos.y);
  for (const t of obs.tiles) {
    if (t.hasRoad && !t.pendingDelete) include(t.pos.x, t.pos.y);
  }
  if (maxX < minX || maxY < minY) {
    return { scale: 1.0, cx: obs.width * 0.5, cy: obs.height * 0.5 };
  }

  const bMinX = Math.max(0, minX - 2.6);
  const bMaxX = Math.min(obs.width, maxX + 3.0);
  const bMinY = Math.max(0, minY - 2.1);
  const bMaxY = Math.min(obs.height, maxY + 2.6);
  const rawScale = Math.min(
    1.52,
    Math.max(1.0, Math.min(obs.width / Math.max(8.5, bMaxX - bMinX), obs.height / Math.max(6.0, bMaxY - bMinY))),
  );
  return { scale: Math.min(prevMinScale, rawScale), cx: (bMinX + bMaxX) * 0.5, cy: (bMinY + bMaxY) * 0.5 };
}

export function clampSafeDpr(rawDpr        )         {
  if (!Number.isFinite(rawDpr) || rawDpr <= 0) return 1;
  return Math.min(2, Math.max(0.5, rawDpr));
}

export function clampCameraOrigin(
  cssW        ,
  cssH        ,
  gridW        ,
  gridH        ,
  tileSize        ,
  cx        ,
  cy        ,
  panX = 0,
  panY = 0,
  clampToViewport = true,
)   
                           
                           
                              
                              
                              
                              
  {
  const safeW = Number.isFinite(cssW) && cssW > 0 ? cssW : 260;
  const safeH = Number.isFinite(cssH) && cssH > 0 ? cssH : 200;
  const safeGridW = Number.isFinite(gridW) && gridW > 0 ? gridW : 1;
  const safeGridH = Number.isFinite(gridH) && gridH > 0 ? gridH : 1;
  const safeTile = Number.isFinite(tileSize) && tileSize > 0 ? tileSize : 10;
  const safeCx = Number.isFinite(cx) ? cx : safeGridW * 0.5;
  const safeCy = Number.isFinite(cy) ? cy : safeGridH * 0.5;
  const safePanX = Number.isFinite(panX) ? panX : 0;
  const safePanY = Number.isFinite(panY) ? panY : 0;
  const marginX = safeW < 640 ? 6 : 16;
  const marginY = safeH < 520 ? 12 : 20;
  const rawOriginX = safeW * 0.5 - safeCx * safeTile + safePanX;
  const rawOriginY = safeH * 0.5 - safeCy * safeTile + safePanY;
  const minOriginX = Math.min(marginX, safeW - safeGridW * safeTile - marginX);
  const maxOriginX = Math.max(marginX, safeW - safeGridW * safeTile - marginX);
  const minOriginY = Math.min(marginY, safeH - safeGridH * safeTile - marginY);
  const maxOriginY = Math.max(marginY, safeH - safeGridH * safeTile - marginY);
  const originX = clampToViewport ? Math.max(minOriginX, Math.min(maxOriginX, rawOriginX)) : rawOriginX;
  const originY = clampToViewport ? Math.max(minOriginY, Math.min(maxOriginY, rawOriginY)) : rawOriginY;
  return { originX, originY, minOriginX, maxOriginX, minOriginY, maxOriginY };
}

/**
 * Smooth city-growth auto-framing matching Mini Motorways:
 * - Excludes pendingDelete ghost roads from city bounds
 * - Latches monotonic zoom-out per level (never bouncing back in when roads are erased)
 * - Caps dtMs (<=80ms) so background-tab stalls never snap the zoom
 * - Clamps originX/originY strictly within viewport bounds so off-center starter clusters never expose void
 */
export function stepCityCamera(
  state               ,
  obs                          ,
  cssW        ,
  cssH        ,
  dtMs        ,
  isPaused = false,
  isDragging = false,
)                                                 {
  const safeCssW = Number.isFinite(cssW) && cssW > 0 ? cssW : 260;
  const safeCssH = Number.isFinite(cssH) && cssH > 0 ? cssH : 200;
  const safeObsW = Math.max(1, Number.isFinite(obs.width) ? obs.width : 1);
  const safeObsH = Math.max(1, Number.isFinite(obs.height) ? obs.height : 1);
  const marginX = safeCssW < 640 ? 6 : 16;
  const marginY = safeCssH < 520 ? 12 : 20;
  const availW = Math.max(180, safeCssW - marginX * 2);
  const availH = Math.max(150, safeCssH - marginY * 2);
  const baseTileSize = Math.max(12, Math.min(availW / safeObsW, availH / safeObsH));

  const levelChanged = state.levelId !== obs.levelId;
  const prevMinScale = levelChanged ? 1.56 : state.minScaleSeen;
  const target = computeCityCameraTarget(obs, { prevMinScale });

  let scale = state.scale;
  let cx = state.cx;
  let cy = state.cy;
  if (!state.initialized || levelChanged) {
    scale = target.scale;
    cx = target.cx;
    cy = target.cy;
  } else if (!isPaused && !isDragging) {
    const safeDt = Number.isFinite(dtMs) ? Math.min(80, Math.max(0, dtMs)) : 0;
    const alpha = 1 - Math.exp(-safeDt / 1050);
    scale += (target.scale - scale) * alpha;
    cx += (target.cx - cx) * alpha;
    cy += (target.cy - cy) * alpha;
  }

  const tileSize = Math.max(10, baseTileSize * (Number.isFinite(scale) && scale > 0 ? scale : 1));
  const clamped = clampCameraOrigin(safeCssW, safeCssH, safeObsW, safeObsH, tileSize, cx, cy, 0, 0, true);

  return {
    state: { scale, cx, cy, minScaleSeen: target.scale, initialized: true, levelId: obs.levelId },
    frame: { scale, tileSize, ...clamped },
  };
}


// --- SOURCE: mmAnimationDirector.ts ---

export function clamp01(v        )         {
  if (!Number.isFinite(v)) return 0;
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

export function easeOutCubic(t        )         {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

export function easeOutBack(t        , overshoot = 1.45)         {
  const x = clamp01(t) - 1;
  return 1 + (overshoot + 1) * x * x * x + overshoot * x * x;
}

export function stepCriticallyDampedSpring(
  pos        ,
  vel        ,
  target        ,
  omega        ,
  dtSec        ,
)                               {
  if (dtSec <= 0 || !Number.isFinite(dtSec)) return { pos, vel };
  const dt = Math.min(0.06, dtSec);
  const x0 = pos - target;
  const expTerm = Math.exp(-omega * dt);
  const c1 = vel + omega * x0;
  const nextX = (x0 + c1 * dt) * expTerm;
  const nextV = (vel - c1 * omega * dt) * expTerm;
  if (Math.abs(nextX) < 1e-5 && Math.abs(nextV) < 1e-5) {
    return { pos: target, vel: 0 };
  }
  return { pos: target + nextX, vel: nextV };
}

                           
                          
                              
                              
                                  
                                    
                                      
 

                           
                          
                          
                             
                               
                         
                                     
 

export class MmAnimationDirector {
          reducedMotionOverride                 = null;
          mediaQueryReduced = false;
          trackedLevelId                = null;
          trackedTick                = null;
          knownRoads                               = new Map();
          knownMotorways              = new Set();
          knownHouses              = new Set();
          prevDests                               = new Map();
          currDests                               = new Map();

           dragTileEnteredAtMs                      = new Map();
           roadSettles                                = new Map();
           roadRetracts                                 = new Map();
           motorwaySettles                                                       = new Map();
           buildingSpawns                                   = new Map();
           destUpgrades                                                                                       = new Map();
           pinSpawns                                                       = new Map();
           pinResolves                      = [];

  scoreBumpStartMs = -10000;
           dockPulseStartMs                      = new Map();

  camScale = 1.0;
  camScaleVel = 0;
  camTargetScale = 1.0;
  camCx = -1;
  camCxVel = 0;
  camTargetCx = -1;
  camCy = -1;
  camCyVel = 0;
  camTargetCy = -1;
          camInitialized = false;
          lastCamMs = 0;

          frontierStage = -1;
          frontierCur                                                                    = null;
          frontierFrom                                                                    = null;
          frontierTarget                                                                    = null;
          frontierTransitionStartMs = -10000;

           counters = {
    roadSettles: 0,
    roadRetracts: 0,
    motorwaySettles: 0,
    houseSpawns: 0,
    destSpawns: 0,
    destUpgrades: 0,
    pinSpawns: 0,
    pinResolves: 0,
    cameraExpansions: 0,
    frontierExpansions: 0,
    sundayModalOpens: 0,
    sundayCardSelections: 0,
  };

  constructor() {
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      try {
        const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
        this.mediaQueryReduced = mq.matches;
        mq.addEventListener?.("change", (ev) => {
          this.mediaQueryReduced = ev.matches;
        });
      } catch {
        // Non-browser environment
      }
    }
  }

  setReducedMotionOverride(val                )       {
    this.reducedMotionOverride = val;
  }

  isReducedMotion()          {
    return this.reducedMotionOverride !== null ? this.reducedMotionOverride : this.mediaQueryReduced;
  }

  recordSundayModalOpen()       {
    this.counters.sundayModalOpens++;
  }

  recordSundayCardSelection(toolKey         , nowMs = 0)       {
    this.counters.sundayCardSelections++;
    if (toolKey) this.dockPulseStartMs.set(toolKey, nowMs);
    this.dockPulseStartMs.set("road", nowMs);
  }

  notifyLiveDragStroke(stroke                      , nowMs        )       {
    if (stroke.length === 0) {
      this.dragTileEnteredAtMs.clear();
      return;
    }
    const activeKeys = new Set        ();
    for (const pt of stroke) {
      const k = tileKey(pt);
      activeKeys.add(k);
      if (!this.dragTileEnteredAtMs.has(k)) this.dragTileEnteredAtMs.set(k, nowMs);
    }
    for (const k of Array.from(this.dragTileEnteredAtMs.keys())) {
      if (!activeKeys.has(k)) this.dragTileEnteredAtMs.delete(k);
    }
  }

  snapToObservation(
    obs                          ,
    roadDirsFn                                           ,
  )       {
    this.trackedLevelId = obs.levelId;
    this.trackedTick = obs.tick;
    this.knownRoads = this.captureRoadMap(obs.tiles, roadDirsFn);
    this.knownMotorways = new Set(obs.motorways.map((m) => m.id));
    this.knownHouses = new Set(obs.houses.map((h) => h.id));
    this.prevDests = this.captureDestMap(obs);
    this.currDests = this.captureDestMap(obs);

    this.dragTileEnteredAtMs.clear();
    this.roadSettles.clear();
    this.roadRetracts.clear();
    this.motorwaySettles.clear();
    this.buildingSpawns.clear();
    this.destUpgrades.clear();
    this.pinSpawns.clear();
    this.pinResolves.length = 0;

    this.camInitialized = false;
    this.camScaleVel = 0;
    this.camCxVel = 0;
    this.camCyVel = 0;

    const pb = obs.playableBounds;
    if (pb && pb.enabled) {
      this.frontierStage = pb.stage;
      this.frontierCur = { minX: pb.minX, maxX: pb.maxX, minY: pb.minY, maxY: pb.maxY };
      this.frontierFrom = { ...this.frontierCur };
      this.frontierTarget = { ...this.frontierCur };
    } else {
      this.frontierStage = -1;
      this.frontierCur = null;
      this.frontierFrom = null;
      this.frontierTarget = null;
    }
  }

  syncObservation(
    obs                          ,
    nowMs        ,
    roadDirsFn                                           ,
  )       {
    if (
      this.trackedLevelId === null ||
      this.trackedLevelId !== obs.levelId ||
      this.trackedTick === null ||
      obs.tick < this.trackedTick ||
      obs.tick > this.trackedTick + 16
    ) {
      this.snapToObservation(obs, roadDirsFn);
      return;
    }

    const reduced = this.isReducedMotion();
    const tickAdvanced = obs.tick > this.trackedTick;
    this.trackedTick = obs.tick;

    const nextRoads = this.captureRoadMap(obs.tiles, roadDirsFn);
    let newRoadIdx = 0;
    for (const [k, snap] of nextRoads.entries()) {
      const prev = this.knownRoads.get(k);
      if (!prev) {
        const kind               = snap.hasRoundabout
          ? "roundabout"
          : snap.hasBridge
            ? "bridge"
            : snap.hasTunnel
              ? "tunnel"
              : snap.hasTrafficLight
                ? "traffic_light"
                : "road";
        this.counters.roadSettles++;
        if (!reduced) {
          const staggerMs = Math.min(140, newRoadIdx * 18);
          const dur = kind === "roundabout" || kind === "bridge" ? 275 : 225;
          this.roadSettles.set(k, { key: k, pos: snap.pos, kind, startMs: nowMs + staggerMs, durationMs: dur });
          this.roadRetracts.delete(k);
          this.dockPulseStartMs.set(kind, nowMs);
        }
        newRoadIdx++;
      } else if (!prev.hasRoundabout && snap.hasRoundabout) {
        this.counters.roadSettles++;
        if (!reduced) {
          this.roadSettles.set(k, { key: k, pos: snap.pos, kind: "roundabout", startMs: nowMs, durationMs: 280 });
          this.dockPulseStartMs.set("roundabout", nowMs);
        }
      } else if (!prev.hasTrafficLight && snap.hasTrafficLight) {
        this.counters.roadSettles++;
        if (!reduced) {
          this.roadSettles.set(k, { key: k, pos: snap.pos, kind: "traffic_light", startMs: nowMs, durationMs: 240 });
          this.dockPulseStartMs.set("traffic_light", nowMs);
        }
      }
    }

    for (const [k, prev] of this.knownRoads.entries()) {
      if (!nextRoads.has(k)) {
        this.counters.roadRetracts++;
        if (!reduced) {
          this.roadRetracts.set(k, {
            key: k,
            pos: prev.pos,
            dirs: prev.dirs,
            hasBridge: prev.hasBridge,
            hasTunnel: prev.hasTunnel,
            startMs: nowMs,
            durationMs: 185,
          });
          this.roadSettles.delete(k);
          this.dockPulseStartMs.set("road", nowMs);
        }
      }
    }
    this.knownRoads = nextRoads;

    const nextMw = new Set        ();
    for (const mw of obs.motorways) {
      nextMw.add(mw.id);
      if (!this.knownMotorways.has(mw.id)) {
        this.counters.motorwaySettles++;
        if (!reduced) {
          this.motorwaySettles.set(mw.id, { startMs: nowMs, durationMs: 340 });
          this.dockPulseStartMs.set("motorway", nowMs);
        }
      }
    }
    this.knownMotorways = nextMw;

    const nextHouses = new Set        ();
    let houseStagger = 0;
    for (const h of obs.houses) {
      nextHouses.add(h.id);
      if (!this.knownHouses.has(h.id)) {
        this.counters.houseSpawns++;
        if (!reduced) {
          this.buildingSpawns.set(h.id, {
            id: h.id,
            kind: "house",
            pos: { x: h.pos.x, y: h.pos.y },
            color: h.color,
            startMs: nowMs + houseStagger * 45,
            durationMs: 300,
          });
          houseStagger++;
        }
      }
    }
    this.knownHouses = nextHouses;

    const nextDests = this.captureDestMap(obs);
    if (tickAdvanced) this.prevDests = this.currDests;
    for (const [id, cur] of nextDests.entries()) {
      const prev = this.currDests.get(id);
      if (!prev) {
        this.counters.destSpawns++;
        if (!reduced) {
          this.buildingSpawns.set(id, {
            id,
            kind: "destination",
            pos: cur.pos,
            color: cur.color,
            startMs: nowMs,
            durationMs: 360,
          });
          for (let s = 0; s < Math.min(9, cur.totalPins); s++) {
            this.pinSpawns.set(`${id}:${s}`, { startMs: nowMs + 140 + s * 35, durationMs: 220 });
          }
        }
        continue;
      }
      if (prev.shape !== cur.shape && cur.shape === "circle") {
        this.counters.destUpgrades++;
        if (!reduced) this.destUpgrades.set(id, { startMs: nowMs, durationMs: 380, pos: cur.pos, color: cur.color });
      }
      const resolvedDelta = cur.servedCount - prev.servedCount;
      if (resolvedDelta > 0) {
        this.counters.pinResolves += resolvedDelta;
        this.scoreBumpStartMs = nowMs;
        if (!reduced) {
          for (let r = 0; r < Math.min(3, resolvedDelta); r++) {
            const slotIdx = Math.max(0, Math.min(8, cur.totalPins + r));
            this.pinResolves.push({
              destId: id,
              pos: cur.pos,
              slotIndex: slotIdx,
              color: cur.color,
              startMs: nowMs + r * 30,
              durationMs: 255,
            });
          }
        }
      }
      const addedPins = cur.totalPins - prev.totalPins + Math.max(0, resolvedDelta);
      if (addedPins > 0 && cur.totalPins > 0) {
        this.counters.pinSpawns += addedPins;
        if (!reduced) {
          const startSlot = Math.max(0, cur.totalPins - addedPins);
          for (let s = startSlot; s < Math.min(9, cur.totalPins); s++) {
            this.pinSpawns.set(`${id}:${s}`, { startMs: nowMs + (s - startSlot) * 35, durationMs: 225 });
          }
        }
      }
    }
    this.currDests = nextDests;

    const pb = obs.playableBounds;
    if (pb && pb.enabled) {
      const nextRect = { minX: pb.minX, maxX: pb.maxX, minY: pb.minY, maxY: pb.maxY };
      if (!this.frontierCur || this.frontierStage < 0) {
        this.frontierStage = pb.stage;
        this.frontierCur = nextRect;
        this.frontierFrom = nextRect;
        this.frontierTarget = nextRect;
      } else if (
        pb.stage !== this.frontierStage ||
        nextRect.minX !== this.frontierTarget?.minX ||
        nextRect.maxX !== this.frontierTarget?.maxX ||
        nextRect.minY !== this.frontierTarget?.minY ||
        nextRect.maxY !== this.frontierTarget?.maxY
      ) {
        this.frontierStage = pb.stage;
        this.counters.frontierExpansions++;
        if (reduced) {
          this.frontierCur = nextRect;
          this.frontierFrom = nextRect;
          this.frontierTarget = nextRect;
        } else {
          this.frontierFrom = { ...this.frontierCur };
          this.frontierTarget = nextRect;
          this.frontierTransitionStartMs = nowMs;
        }
      }
    } else {
      this.frontierStage = -1;
      this.frontierCur = null;
      this.frontierFrom = null;
      this.frontierTarget = null;
    }
    this.pruneCompleted(nowMs);
  }

  updateCameraFraming(
    target                     ,
    nowMs        ,
    opts                                                           ,
  )                      {
    const reduced = this.isReducedMotion();
    if (!this.camInitialized || opts.snap) {
      this.camScale = target.scale;
      this.camCx = target.cx;
      this.camCy = target.cy;
      this.camTargetScale = target.scale;
      this.camTargetCx = target.cx;
      this.camTargetCy = target.cy;
      this.camScaleVel = 0;
      this.camCxVel = 0;
      this.camCyVel = 0;
      this.camInitialized = true;
      this.lastCamMs = nowMs;
      return { scale: this.camScale, cx: this.camCx, cy: this.camCy };
    }
    if (reduced) {
      if (!opts.isDragging) {
        const nextScale = Math.min(this.camTargetScale, target.scale);
        const scaleShift = Math.abs(nextScale - this.camTargetScale);
        const centerShift = Math.hypot(target.cx - this.camTargetCx, target.cy - this.camTargetCy);
        if (scaleShift > 0.015 || centerShift > 0.25) this.counters.cameraExpansions++;
        this.camTargetScale = nextScale;
        this.camTargetCx = target.cx;
        this.camTargetCy = target.cy;
      }
      this.camScale = this.camTargetScale;
      this.camCx = this.camTargetCx;
      this.camCy = this.camTargetCy;
      this.camScaleVel = 0;
      this.camCxVel = 0;
      this.camCyVel = 0;
      this.lastCamMs = nowMs;
      return { scale: this.camScale, cx: this.camCx, cy: this.camCy };
    }
    if (!opts.isDragging) {
      const nextScale = Math.min(this.camTargetScale, target.scale);
      const scaleShift = Math.abs(nextScale - this.camTargetScale);
      const centerShift = Math.hypot(target.cx - this.camTargetCx, target.cy - this.camTargetCy);
      if (scaleShift > 0.015 || centerShift > 0.25) this.counters.cameraExpansions++;
      this.camTargetScale = nextScale;
      this.camTargetCx = target.cx;
      this.camTargetCy = target.cy;
    }
    if (opts.isPaused) {
      this.lastCamMs = nowMs;
      return { scale: this.camScale, cx: this.camCx, cy: this.camCy };
    }
    const dtSec = this.lastCamMs > 0 ? Math.min(0.08, Math.max(0, (nowMs - this.lastCamMs) / 1000)) : 1 / 60;
    this.lastCamMs = nowMs;
    const omega = 5.2;
    const sStep = stepCriticallyDampedSpring(this.camScale, this.camScaleVel, this.camTargetScale, omega, dtSec);
    const xStep = stepCriticallyDampedSpring(this.camCx, this.camCxVel, this.camTargetCx, omega, dtSec);
    const yStep = stepCriticallyDampedSpring(this.camCy, this.camCyVel, this.camTargetCy, omega, dtSec);
    this.camScale = sStep.pos;
    this.camScaleVel = sStep.vel;
    this.camCx = xStep.pos;
    this.camCxVel = xStep.vel;
    this.camCy = yStep.pos;
    this.camCyVel = yStep.vel;
    return { scale: this.camScale, cx: this.camCx, cy: this.camCy };
  }

  getFrontierVisualBounds(obs                          , nowMs        )                                {
    const pb = obs.playableBounds;
    if (!pb || !pb.enabled) return null;
    if (this.isReducedMotion() || !this.frontierFrom || !this.frontierTarget) {
      if (pb.buildableTiles >= pb.totalTiles) return null;
      return { minX: pb.minX, maxX: pb.maxX, minY: pb.minY, maxY: pb.maxY, flashAlpha: 0 };
    }
    const elapsed = nowMs - this.frontierTransitionStartMs;
    const dur = 640;
    const u = easeOutCubic(elapsed / dur);
    const cur = {
      minX: this.frontierFrom.minX + (this.frontierTarget.minX - this.frontierFrom.minX) * u,
      maxX: this.frontierFrom.maxX + (this.frontierTarget.maxX - this.frontierFrom.maxX) * u,
      minY: this.frontierFrom.minY + (this.frontierTarget.minY - this.frontierFrom.minY) * u,
      maxY: this.frontierFrom.maxY + (this.frontierTarget.maxY - this.frontierFrom.maxY) * u,
    };
    this.frontierCur = cur;
    if (pb.buildableTiles >= pb.totalTiles && elapsed >= dur) return null;
    const flashAlpha = elapsed >= 0 && elapsed < dur ? (1 - clamp01(elapsed / dur)) * 0.45 : 0;
    return { ...cur, flashAlpha };
  }

  getRoadSettleFactor(key        , nowMs        )                                                    {
    const anim = this.roadSettles.get(key);
    if (!anim) return null;
    const raw = (nowMs - anim.startMs) / anim.durationMs;
    if (raw < 0) return { widthScale: 0.56, sheenAlpha: 0.75 };
    if (raw >= 1) return null;
    return { widthScale: 0.56 + 0.44 * easeOutBack(raw, 1.55), sheenAlpha: (1 - easeOutCubic(raw)) * 0.65 };
  }

  getDragTilePopScale(key        , nowMs        )         {
    if (this.isReducedMotion()) return 1.0;
    const start = this.dragTileEnteredAtMs.get(key);
    if (start === undefined) return 1.0;
    const raw = (nowMs - start) / 145;
    return raw >= 1 ? 1.0 : 0.64 + 0.36 * easeOutBack(raw, 1.4);
  }

  getMotorwaySweepProgress(id        , nowMs        )         {
    const anim = this.motorwaySettles.get(id);
    if (!anim) return 1.0;
    const raw = (nowMs - anim.startMs) / anim.durationMs;
    return raw >= 1 ? 1.0 : Math.max(0.08, easeOutCubic(raw));
  }

  getBuildingSpawnState(id        , nowMs        )                                                                         {
    const anim = this.buildingSpawns.get(id);
    if (!anim) return { lotScale: 1, roofScale: 1, rippleProgress: null };
    const elapsed = nowMs - anim.startMs;
    if (elapsed < 0) return { lotScale: 0.01, roofScale: 0.01, rippleProgress: 0 };
    if (elapsed >= anim.durationMs) return { lotScale: 1, roofScale: 1, rippleProgress: null };
    if (anim.kind === "house") {
      const s = 0.14 + 0.86 * easeOutBack(elapsed / anim.durationMs, 1.5);
      return { lotScale: s, roofScale: s, rippleProgress: clamp01(elapsed / 260) };
    }
    const lotT = clamp01(elapsed / (anim.durationMs * 0.72));
    const roofT = clamp01((elapsed - 42) / (anim.durationMs - 42));
    return {
      lotScale: 0.2 + 0.8 * easeOutBack(lotT, 1.25),
      roofScale: elapsed < 42 ? 0.08 : 0.08 + 0.92 * easeOutBack(roofT, 1.45),
      rippleProgress: clamp01(elapsed / 320),
    };
  }

  getDestUpgradeRipple(id        , nowMs        )                {
    const anim = this.destUpgrades.get(id);
    if (!anim) return null;
    const raw = (nowMs - anim.startMs) / anim.durationMs;
    return raw < 0 || raw >= 1 ? null : raw;
  }

  getPinPopScale(destId        , slotIndex        , nowMs        )         {
    const anim = this.pinSpawns.get(`${destId}:${slotIndex}`);
    if (!anim) return 1.0;
    const raw = (nowMs - anim.startMs) / anim.durationMs;
    if (raw < 0) return 0.01;
    return raw >= 1 ? 1.0 : 0.15 + 0.85 * easeOutBack(raw, 1.7);
  }

  getSmoothedOvercrowdingTicks(destId        , currentTicks        , subTickAlpha        )         {
    if (this.isReducedMotion()) return currentTicks;
    const prev = this.prevDests.get(destId);
    if (!prev) return currentTicks;
    return Math.max(0, prev.overcrowdingTicks + (currentTicks - prev.overcrowdingTicks) * clamp01(subTickAlpha));
  }

  getTelemetry(nowMs        ) {
    this.pruneCompleted(nowMs);
    return {
      reducedMotion: this.isReducedMotion(),
      counters: { ...this.counters },
      active: {
        roadSettles: this.roadSettles.size,
        roadRetracts: this.roadRetracts.size,
        buildingSpawns: this.buildingSpawns.size,
        pinSpawns: this.pinSpawns.size,
        pinResolves: this.pinResolves.length,
      },
      camera: {
        scale: Number(this.camScale.toFixed(4)),
        targetScale: Number(this.camTargetScale.toFixed(4)),
        cx: Number(this.camCx.toFixed(4)),
        targetCx: Number(this.camTargetCx.toFixed(4)),
        cy: Number(this.camCy.toFixed(4)),
        targetCy: Number(this.camTargetCy.toFixed(4)),
        scaleVel: Number(this.camScaleVel.toFixed(4)),
      },
    };
  }

          pruneCompleted(nowMs        )       {
    for (const [k, a] of this.roadSettles.entries()) if (nowMs - a.startMs >= a.durationMs) this.roadSettles.delete(k);
    for (const [k, a] of this.roadRetracts.entries()) if (nowMs - a.startMs >= a.durationMs) this.roadRetracts.delete(k);
    for (const [k, a] of this.motorwaySettles.entries()) if (nowMs - a.startMs >= a.durationMs) this.motorwaySettles.delete(k);
    for (const [k, a] of this.buildingSpawns.entries()) if (nowMs - a.startMs >= a.durationMs) this.buildingSpawns.delete(k);
    for (const [k, a] of this.destUpgrades.entries()) if (nowMs - a.startMs >= a.durationMs) this.destUpgrades.delete(k);
    for (const [k, a] of this.pinSpawns.entries()) if (nowMs - a.startMs >= a.durationMs) this.pinSpawns.delete(k);
    for (let i = this.pinResolves.length - 1; i >= 0; i--) {
      if (nowMs - this.pinResolves[i] .startMs >= this.pinResolves[i] .durationMs) this.pinResolves.splice(i, 1);
    }
  }

          captureRoadMap(
    tiles                              ,
    roadDirsFn                                           ,
  )                               {
    const tileByKey = new Map                           ();
    for (const t of tiles) tileByKey.set(tileKey(t.pos), t);
    const out = new Map                         ();
    for (const t of tiles) {
      if (!t.hasRoad) continue;
      const dirs              = [];
      if (roadDirsFn) {
        for (const d of roadDirsFn(t.pos)) {
          const nt = tileByKey.get(tileKey({ x: t.pos.x + d.x, y: t.pos.y + d.y }));
          if (nt && (nt.hasRoad || nt.buildingId !== null)) dirs.push({ x: d.x, y: d.y });
        }
      }
      out.set(tileKey(t.pos), {
        pos: { x: t.pos.x, y: t.pos.y },
        hasBridge: t.hasBridge,
        hasTunnel: t.hasTunnel,
        hasRoundabout: t.hasRoundabout,
        hasTrafficLight: t.hasTrafficLight,
        dirs,
      });
    }
    return out;
  }

          captureDestMap(obs                          )                               {
    const out = new Map                         ();
    for (const d of obs.destinations) {
      out.set(d.id, {
        pos: { x: d.pos.x, y: d.pos.y },
        color: d.color,
        totalPins: d.pendingPins + d.assignedPins,
        servedCount: d.servedCount,
        shape: d.shape,
        overcrowdingTicks: d.overcrowdingTicks,
      });
    }
    return out;
  }
}


export function cityScenarioToLevel(spec) {
  return {
    id: spec.id,
    name: spec.name,
    width: spec.width,
    height: spec.height,
    ticksPerDay: spec.ticksPerDay,
    realSecondsPerDay1x: spec.realSecondsPerDay1x,
    overcrowdingLimitTicks: spec.overcrowdingLimitTicks,
    initialInventory: { ...spec.initialInventory },
    terrainOverrides: spec.terrainOverrides,
    initialSpawns: spec.initialSpawns,
    scheduledSpawns: spec.scheduledSpawns,
    allowedUpgrades: spec.allowedUpgrades,
    transitLines: spec.transitLines,
    physics: LOS_ANGELES_EMPIRICAL_PHYSICS,
  };
}
