// ==========================================
// 微文明：帝國崛起 — 貿易・交通・都會完全版資料定義 (繁體中文)
// ==========================================

const GAME_DATA = {
  HEX_SIZE: 42,

  // 地圖大小選項（全面放大 2 倍寬高＝4 倍面積，並搭配視錐剔除與壓縮存檔確保流暢！）
  MAP_SIZES: {
    small:  { id: 'small',  name: '小型大陸 (40×28)', width: 40,  height: 28, aiCount: 2, desc: '1,120 格，節奏緊湊且開闊' },
    medium: { id: 'medium', name: '標準大陸 (52×36)', width: 52,  height: 36, aiCount: 3, desc: '1,872 格，平衡的長期帝國經營' },
    large:  { id: 'large',  name: '廣闊世界 (68×44)', width: 68,  height: 44, aiCount: 4, desc: '2,992 格，適合龐大鐵路網與多城擴張' },
    huge:   { id: 'huge',   name: '超大洲陸 (88×56)', width: 88,  height: 56, aiCount: 4, desc: '4,928 格，多大陸跨海航運與副都經營' },
    giant:  { id: 'giant',  name: '史詩巨圖 (108×68)', width: 108, height: 68, aiCount: 4, desc: '7,344 格，極致超巨世界（已啟用視錐優化）' }
  },

  DIFFICULTIES: {
    easy:   { id: 'easy',   name: '簡單 (新手)', aiMult: 0.80, startGold: 100, aiBonusWarrior: 0, desc: 'AI 發展較慢，初始國庫較充裕' },
    normal: { id: 'normal', name: '普通 (標準)', aiMult: 1.00, startGold: 65,  aiBonusWarrior: 0, desc: '公平競爭的經典體驗' },
    hard:   { id: 'hard',   name: '困難 (進階)', aiMult: 1.25, startGold: 50,  aiBonusWarrior: 1, desc: 'AI 產出 +25%，擴張與攻勢更積極' },
    deity:  { id: 'deity',  name: '神級 (挑戰)', aiMult: 1.50, startGold: 40,  aiBonusWarrior: 2, desc: 'AI 產出 +50% 並擁有額外開局守軍' }
  },

  GAME_SPEEDS: {
    quick:    { id: 'quick',    name: '快速節奏',   timeMult: 1.35, costMult: 0.72, desc: '遠古約 68年/回 → 近代 5年 → 現代半年' },
    standard: { id: 'standard', name: '標準節奏',   timeMult: 1.00, costMult: 1.00, desc: '遠古 50年/回 → 近代 4年 → 現代半年 → 未來 1季' },
    epic:     { id: 'epic',     name: '史詩節奏',   timeMult: 0.65, costMult: 1.35, desc: '遠古 32年/回 → 近代 2年 → 現代 1季' },
    marathon: { id: 'marathon', name: '馬拉松節奏', timeMult: 0.45, costMult: 1.75, desc: '極致史詩，細膩經歷每個年代變遷' }
  },

  ERAS: [
    { id: 0, name: '遠古時代', baseYears: 50 },
    { id: 1, name: '古典時代', baseYears: 30 },
    { id: 2, name: '中古時代', baseYears: 18 },
    { id: 3, name: '啟蒙時代', baseYears: 10 },
    { id: 4, name: '工業近代', baseYears: 4 },
    { id: 5, name: '現代時代', baseYears: 0.5 },
    { id: 6, name: '資訊未來', baseYears: 0.25 }
  ],

  TERRAINS: {
    ocean:     { id: 'ocean',     name: '深海', food: 1, prod: 0, gold: 1, moveCost: 99, defense: 0,    passable: false, naval: true,  color: '#071c3a', accent: '#0e2d5a', desc: '深邃大洋，需航海/羅盤與商船航行。' },
    coast:     { id: 'coast',     name: '近海', food: 2, prod: 0, gold: 1, moveCost: 99, defense: 0,    passable: false, naval: true,  color: '#0891b2', accent: '#22d3ee', desc: '清澈近海淺灘，盛產魚群與螃蟹，可設漁船。' },
    grassland: { id: 'grassland', name: '草原', food: 2, prod: 0, gold: 0, moveCost: 1,  defense: 0,    passable: true,  naval: false, color: '#4d7c3f', accent: '#65994f', desc: '肥沃草原，適合開墾農田與放牧。' },
    plains:    { id: 'plains',    name: '平原', food: 1, prod: 1, gold: 0, moveCost: 1,  defense: 0,    passable: true,  naval: false, color: '#848e42', accent: '#9ea855', desc: '糧食與生產均衡的開闊地帶。' },
    forest:    { id: 'forest',    name: '森林', food: 1, prod: 2, gold: 0, moveCost: 2,  defense: 0.25, passable: true,  naval: false, color: '#275938', accent: '#1b4328', desc: '林木茂密，提供 +25% 防禦與豐富木材。' },
    hills:     { id: 'hills',     name: '丘陵', food: 0, prod: 2, gold: 0, moveCost: 2,  defense: 0.25, passable: true,  naval: false, color: '#78684e', accent: '#968364', desc: '礦藏豐富的高地，提供 +25% 戰鬥防禦。' },
    desert:    { id: 'desert',    name: '沙漠', food: 0, prod: 0, gold: 1, moveCost: 1,  defense: 0,    passable: true,  naval: false, color: '#bfa162', accent: '#d6b978', desc: '炎熱荒漠，蘊藏石油、硝石與金銀礦脈。' },
    mountain:  { id: 'mountain',  name: '山脈', food: 0, prod: 0, gold: 0, moveCost: 99, defense: 0,    passable: false, naval: false, color: '#475569', accent: '#64748b', desc: '險峻高山，天然屏障（僅空中單位可飛越）。' }
  },

  // 三大類資源：加成 (bonus)、奢侈品 (luxury, 全國+4幸福)、戰略 (strategic)
  RESOURCES: {
    // === 加成資源 (10) ===
    banana:   { id: 'banana',   cat: 'bonus',     name: '香蕉', icon: '🍌', food: 2, prod: 0, gold: 0, culture: 0, terrains: ['forest', 'grassland'] },
    cattle:   { id: 'cattle',   cat: 'bonus',     name: '奶牛', icon: '🐄', food: 2, prod: 1, gold: 0, culture: 0, terrains: ['grassland'] },
    deer:     { id: 'deer',     cat: 'bonus',     name: '鹿群', icon: '🦌', food: 1, prod: 1, gold: 0, culture: 0, terrains: ['forest'] },
    fish:     { id: 'fish',     cat: 'bonus',     name: '魚群', icon: '🐟', food: 2, prod: 0, gold: 1, culture: 0, terrains: ['coast'] },
    crab:     { id: 'crab',     cat: 'bonus',     name: '螃蟹', icon: '🦀', food: 2, prod: 0, gold: 2, culture: 0, terrains: ['coast'] },
    sheep:    { id: 'sheep',    cat: 'bonus',     name: '綿羊', icon: '🐑', food: 1, prod: 1, gold: 1, culture: 0, terrains: ['hills', 'plains'] },
    stone:    { id: 'stone',    cat: 'bonus',     name: '石材', icon: '🪨', food: 0, prod: 2, gold: 0, culture: 0, terrains: ['hills', 'plains'] },
    copper:   { id: 'copper',   cat: 'bonus',     name: '銅礦', icon: '🥉', food: 0, prod: 1, gold: 2, culture: 0, terrains: ['hills'] },
    rice:     { id: 'rice',     cat: 'bonus',     name: '稻米', icon: '🍚', food: 2, prod: 0, gold: 0, culture: 0, terrains: ['grassland'] },
    wheat:    { id: 'wheat',    cat: 'bonus',     name: '小麥', icon: '🌾', food: 2, prod: 0, gold: 0, culture: 0, terrains: ['plains', 'grassland'] },

    // === 奢侈品資源 (10 — 每種為全國帶來 +4 幸福度，並可透過貿易分享！) ===
    spices:   { id: 'spices',   cat: 'luxury',    name: '香料', icon: '🌶️', food: 1, prod: 0, gold: 2, culture: 1, terrains: ['forest'] },
    tea:      { id: 'tea',      cat: 'luxury',    name: '茶葉', icon: '🍵', food: 0, prod: 0, gold: 2, culture: 2, terrains: ['hills', 'grassland'] },
    coffee:   { id: 'coffee',   cat: 'luxury',    name: '咖啡', icon: '☕', food: 0, prod: 1, gold: 2, culture: 1, terrains: ['grassland', 'hills'] },
    cocoa:    { id: 'cocoa',    cat: 'luxury',    name: '可可', icon: '🍫', food: 1, prod: 0, gold: 3, culture: 0, terrains: ['forest'] },
    silk:     { id: 'silk',     cat: 'luxury',    name: '絲綢', icon: '🧵', food: 0, prod: 0, gold: 3, culture: 1, terrains: ['forest', 'grassland'] },
    marble:   { id: 'marble',   cat: 'luxury',    name: '大理石', icon: '🏛️', food: 0, prod: 2, gold: 1, culture: 2, terrains: ['hills'] },
    silver:   { id: 'silver',   cat: 'luxury',    name: '白銀', icon: '🥈', food: 0, prod: 0, gold: 3, culture: 1, terrains: ['hills', 'desert'] },
    diamonds: { id: 'diamonds', cat: 'luxury',    name: '鑽石', icon: '💎', food: 0, prod: 0, gold: 4, culture: 1, terrains: ['hills', 'forest'] },
    truffles: { id: 'truffles', cat: 'luxury',    name: '松露', icon: '🍄', food: 1, prod: 0, gold: 3, culture: 1, terrains: ['forest'] },
    wine:     { id: 'wine',     cat: 'luxury',    name: '美酒', icon: '🍷', food: 1, prod: 0, gold: 2, culture: 2, terrains: ['plains', 'grassland'] },

    // === 戰略資源 (7 — 強軍與現代能源核心，可透過貿易分享！) ===
    horses:   { id: 'horses',   cat: 'strategic', name: '駿馬', icon: '🐎', food: 1, prod: 1, gold: 0, culture: 0, terrains: ['grassland', 'plains'] },
    iron:     { id: 'iron',     cat: 'strategic', name: '鐵礦', icon: '⛏️', food: 0, prod: 2, gold: 0, culture: 0, terrains: ['hills', 'plains'] },
    niter:    { id: 'niter',    cat: 'strategic', name: '硝石', icon: '💥', food: 0, prod: 2, gold: 1, culture: 0, terrains: ['desert', 'plains'] },
    coal:     { id: 'coal',     cat: 'strategic', name: '煤炭', icon: '🪨', food: 0, prod: 3, gold: 0, culture: 0, terrains: ['hills'] },
    oil:      { id: 'oil',      cat: 'strategic', name: '石油', icon: '🛢️', food: 0, prod: 2, gold: 3, culture: 0, terrains: ['desert', 'coast', 'plains'] },
    aluminum: { id: 'aluminum', cat: 'strategic', name: '鋁礦', icon: '⚙️', food: 0, prod: 3, gold: 1, culture: 0, terrains: ['hills', 'desert'] },
    uranium:  { id: 'uranium',  cat: 'strategic', name: '鈾礦', icon: '☢️', food: 0, prod: 3, gold: 2, culture: 0, terrains: ['hills', 'desert', 'forest'] }
  },

  IMPROVEMENTS: {
    farm:         { id: 'farm',         name: '農田',   icon: '🌾', food: 2, prod: 0, gold: 0, reqTech: 'agriculture', validTerrains: ['grassland', 'plains'],          desc: '+2 食物（灌溉/封建/化肥加成）' },
    mine:         { id: 'mine',         name: '礦場',   icon: '⚒️', food: 0, prod: 2, gold: 0, reqTech: 'mining',      validTerrains: ['hills'],                        desc: '+2 生產力（高爐/煉鋼後更強）' },
    lumber:       { id: 'lumber',       name: '伐木場', icon: '🪓', food: 0, prod: 1, gold: 1, reqTech: 'mining',      validTerrains: ['forest'],                       desc: '+1 生產力, +1 金幣' },
    trading_post: { id: 'trading_post', name: '貿易站', icon: '⛺', food: 0, prod: 0, gold: 2, reqTech: 'trade',       validTerrains: ['grassland', 'plains', 'desert'], desc: '+2 金幣（會計學/經濟學加成）' },
    fishing_boat: { id: 'fishing_boat', name: '漁船',   icon: '🎣', food: 3, prod: 0, gold: 1, reqTech: 'sailing',     validTerrains: ['coast'],                        desc: '【航海解鎖】近海建漁船：+3 食物、+1 金幣！' }
  },

  // 7 時代・84 項完整科技樹（保留原 53 項 + 完整新增 31 項遠古至未來科技）
  TECHS: {
    // === Era 0: 遠古時代 (8) ===
    agriculture:      { id: 'agriculture',      name: '農業',     era: 0, track: 0, cost: 15,  prereqs: [], unlocksText: '農田改良', desc: '人類定居與糧食耕作的起點。' },
    irrigation:       { id: 'irrigation',       name: '灌溉',     era: 0, track: 0, cost: 22,  prereqs: ['agriculture'], unlocksText: '🌊 水渠、農田額外 +1糧（需小額用水維護）', desc: '引河水灌溉農田，大幅穩定遠古糧食。' },
    pottery:          { id: 'pottery',          name: '製陶術',   era: 0, track: 0, cost: 22,  prereqs: ['agriculture'], unlocksText: '糧倉 (+2糧)', desc: '儲存餘糧以支撐更大城市人口。' },
    mining:           { id: 'mining',           name: '採礦',     era: 0, track: 1, cost: 24,  prereqs: [], unlocksText: '礦場、伐木場', desc: '開採丘陵礦脈與森林資源。' },
    sailing:          { id: 'sailing',          name: '航海',     era: 0, track: 3, cost: 26,  prereqs: ['pottery', 'mining'], unlocksText: '近海探索、淺海地塊食物 +1', desc: '造舟捕魚與沿岸航行，開啟海洋探索。' },
    animal_husbandry: { id: 'animal_husbandry', name: '畜牧',     era: 0, track: 2, cost: 24,  prereqs: [], unlocksText: '駿馬加成、偵察視野 +1', desc: '馴化牲畜並開拓視野。' },
    archery:          { id: 'archery',          name: '箭術',     era: 0, track: 2, cost: 28,  prereqs: [], unlocksText: '弓箭手 / 諸葛連弩', desc: '解鎖遠程火力單位。' },
    mysticism:        { id: 'mysticism',        name: '神秘主義', era: 0, track: 4, cost: 28,  prereqs: [], unlocksText: '神殿、開啟「宗教信仰」、聖人 +2%', desc: '孕育早期信仰、基督教/伊斯蘭教/東方宗教與聖人。', saintBonus: 2 },

    // === Era 1: 古典時代 (10) ===
    wheel:            { id: 'wheel',            name: '輪子',     era: 1, track: 1, cost: 44,  prereqs: ['mining'], unlocksText: '工人鋪設道路', desc: '修築道路令行軍消耗減半。' },
    road_building:    { id: 'road_building',    name: '道路建設', era: 1, track: 1, cost: 48,  prereqs: ['wheel'], unlocksText: '陸路貿易 +15%、軍隊道路移動加速（有維護費）', desc: '系統化修築帝國官道，強化軍政與商貿連通。' },
    bronze_working:   { id: 'bronze_working',   name: '青銅冶煉', era: 1, track: 1, cost: 44,  prereqs: ['mining'], unlocksText: '長槍兵 / 希臘重裝 / 不死軍、兵營', desc: '鑄造青銅武器與正規軍營。' },
    horseback:        { id: 'horseback',        name: '騎術',     era: 1, track: 2, cost: 48,  prereqs: ['animal_husbandry'], unlocksText: '騎兵 / 怯薛騎射手', desc: '組建高速機動的騎兵部隊。' },
    trade:            { id: 'trade',            name: '貿易',     era: 1, track: 3, cost: 42,  prereqs: ['pottery'], unlocksText: '市場、商隊、一般木船、貿易站', desc: '開啟陸上商隊與海上航路，活絡帝國經濟。' },
    currency:         { id: 'currency',         name: '貨幣',     era: 1, track: 3, cost: 48,  prereqs: ['trade'], unlocksText: '所有貿易與航線金幣量 ×1.5！', desc: '鑄造統一貨幣，大幅提升貿易收益。' },
    writing:          { id: 'writing',          name: '文字',     era: 1, track: 4, cost: 44,  prereqs: ['pottery'], unlocksText: '🏫 初級學校、圖書館、外交官', desc: '記錄知識與開辦初級教育。' },
    mathematics:      { id: 'mathematics',      name: '數學',     era: 1, track: 4, cost: 50,  prereqs: ['writing'], unlocksText: '工程與科研效率 +8%，銜接後續科學', desc: '幾何與算術奠定工程、天文與物理基石。' },
    code_of_laws:     { id: 'code_of_laws',     name: '法典',     era: 1, track: 4, cost: 50,  prereqs: ['writing', 'mysticism'], unlocksText: '法院 (治安 +15, 忠誠 +10)', desc: '建立法治秩序與司法治理。' },
    philosophy:       { id: 'philosophy',       name: '哲學',     era: 1, track: 4, cost: 54,  prereqs: ['writing', 'mysticism'], unlocksText: '哲學學院、聖人 +4%、推動民主', desc: '百家爭鳴與思想啟蒙。', saintBonus: 4, demoShift: 6 },

    // === Era 2: 中古時代 (9) ===
    architecture:     { id: 'architecture',     name: '建築學',   era: 2, track: 0, cost: 80,  prereqs: ['engineering'], unlocksText: '🏢 商業中心、單城人口上限 +5', desc: '宏偉石造建築與都市規劃。' },
    engineering:      { id: 'engineering',      name: '工程學',   era: 2, track: 1, cost: 78,  prereqs: ['wheel', 'bronze_working', 'mathematics'], unlocksText: '投石車、城牆、🌊 水壩 (+4糧)', desc: '堅固城防、攻城器械與大型水利水壩。' },
    iron_working:     { id: 'iron_working',     name: '鑄鐵',     era: 2, track: 2, cost: 74,  prereqs: ['bronze_working'], unlocksText: '劍士 / 羅馬軍團', desc: '精鐵鍛造大幅強化重裝步兵。' },
    feudalism:        { id: 'feudalism',        name: '封建制度', era: 2, track: 2, cost: 86,  prereqs: ['iron_working', 'horseback'], unlocksText: '騎士、農田額外 +1糧', desc: '領主騎士體系與農業精耕。' },
    accounting:       { id: 'accounting',       name: '會計學',   era: 2, track: 3, cost: 80,  prereqs: ['currency', 'writing'], unlocksText: '銀行 (+6金)、貿易站 +1金、軍費 -15%', desc: '複式簿記與財政稽核。' },
    compass:          { id: 'compass',          name: '羅盤',     era: 2, track: 3, cost: 84,  prereqs: ['sailing', 'astronomy'], unlocksText: '遠洋探索、跨海貿易收益 +20%！', desc: '磁針定向使商船能自信橫渡大洋。' },
    theology:         { id: 'theology',         name: '神學',     era: 2, track: 4, cost: 82,  prereqs: ['philosophy', 'code_of_laws'], unlocksText: '大教堂 (+4文, 忠誠 +12, 聖人 +3%)', desc: '系統化宗教神學典籍。', saintBonus: 3 },
    astronomy:        { id: 'astronomy',        name: '天文學',   era: 2, track: 4, cost: 88,  prereqs: ['philosophy', 'mathematics'], unlocksText: '🔭 天文台、⛵ 大型帆船、🧭 探險者', desc: '觀測星辰運轉，開啟大航海探索。', saintBonus: 2 },
    university_tech:  { id: 'university_tech',  name: '大學制度', era: 2, track: 4, cost: 86,  prereqs: ['writing', 'philosophy'], unlocksText: '中古大學體制、全國科研 +10%', desc: '系統化高等教育機構，銜接科學方法。', saintBonus: 1.5 },

    // === Era 3: 啟蒙時代 (9) ===
    public_health:    { id: 'public_health',    name: '公共衛生', era: 3, track: 0, cost: 115, prereqs: ['architecture'], unlocksText: '平均壽命 +6歲、擁擠度 -12、幸福 +6', desc: '下水道與防疫衛生體系。' },
    blast_furnace:    { id: 'blast_furnace',    name: '高爐',     era: 3, track: 1, cost: 115, prereqs: ['iron_working', 'engineering'], unlocksText: '礦場 +1生產、全城工業 +10%', desc: '高溫鼓風冶煉技術，開啟重工業序幕。' },
    gunpowder:        { id: 'gunpowder',        name: '火藥',     era: 3, track: 2, cost: 118, prereqs: ['iron_working'], unlocksText: '火槍兵、火砲 (3格射程)', desc: '黑火藥徹底革新戰場火力。' },
    economics:        { id: 'economics',        name: '經濟學',   era: 3, track: 3, cost: 120, prereqs: ['accounting'], unlocksText: '全國金幣 +15%、貿易效率強化', desc: '現代市場理論與資本配置。', demoShift: 5 },
    printing_press:   { id: 'printing_press',   name: '印刷術',   era: 3, track: 4, cost: 116, prereqs: ['theology', 'accounting'], unlocksText: '🏫 中級學校、大劇院、解鎖「意識形態」', desc: '知識普及、中級教育與現代意識形態。', saintBonus: 3, demoShift: 8 },
    constitutionalism:{ id: 'constitutionalism',name: '憲政主義', era: 3, track: 4, cost: 130, prereqs: ['printing_press'], unlocksText: '議會大廈 (+3文 +2科, 民主化)', desc: '確立憲法、法治與現代民主政治。', demoShift: 14 },
    physics:          { id: 'physics',          name: '物理學',   era: 3, track: 4, cost: 122, prereqs: ['astronomy'], unlocksText: '全城科研 +12%、聖人 +2%', desc: '建立經典力學與自然科學法則。', saintBonus: 2 },
    scientific_method:{ id: 'scientific_method',name: '科學方法', era: 3, track: 4, cost: 126, prereqs: ['university_tech', 'printing_press'], unlocksText: '🔬 研究機構 (+6科技)、全國科研 +12%', desc: '以實驗與可重複驗證推動現代科學革命。', saintBonus: 2 },
    chemistry:        { id: 'chemistry',        name: '化學',     era: 3, track: 1, cost: 124, prereqs: ['physics'], unlocksText: '全城工業 +8%，銜接化肥、生物與奈米材料', desc: '解析物質組成與反應，開啟現代化工。' },

    // === Era 4: 工業近代 (15) ===
    medicine:         { id: 'medicine',         name: '醫學',     era: 4, track: 0, cost: 158, prereqs: ['public_health', 'chemistry'], unlocksText: '🏥 醫院 (+8壽命, 減擁擠)、壽命 +8歲', desc: '現代臨床醫學大幅延長國民壽命。' },
    chem_fertilizer:  { id: 'chem_fertilizer',  name: '化學肥料', era: 4, track: 0, cost: 156, prereqs: ['chemistry', 'industrialization'], unlocksText: '農田額外 +2糧食！（增加污染：幸福 -3）', desc: '合成氨與化肥令糧食產量爆發。' },
    steam_engine:     { id: 'steam_engine',     name: '蒸氣機',   era: 4, track: 1, cost: 148, prereqs: ['blast_furnace'], unlocksText: '🚢 蒸氣船、開啟鐵路與工業化', desc: '動力革命！以蒸氣驅動輪船與工廠。' },
    steelmaking:      { id: 'steelmaking',      name: '煉鋼',     era: 4, track: 1, cost: 155, prereqs: ['blast_furnace'], unlocksText: '🚜 工程車（永久不消失，取代工人！）、礦場 +1產', desc: '精煉優質鋼材，邁入重型工程機械時代。' },
    industrialization:{ id: 'industrialization',name: '工業化',   era: 4, track: 1, cost: 162, prereqs: ['steam_engine'], unlocksText: '🏭 現代工廠 (+6工業生產 +3金)', desc: '量產工廠徹底解放工業生產力。' },
    railroad:         { id: 'railroad',         name: '鐵路',     era: 4, track: 1, cost: 160, prereqs: ['steelmaking', 'steam_engine'], unlocksText: '施工升級「鐵路」(貿易×4、移動0.3)', desc: '鋼鐵動脈串聯城市。' },
    electricity:      { id: 'electricity',      name: '電力',     era: 4, track: 1, cost: 164, prereqs: ['industrialization', 'physics'], unlocksText: '全城工業 +8%、解鎖發電廠與流水線', desc: '點亮黑夜！現代電網的基石。' },
    telegraph:        { id: 'telegraph',        name: '電報',     era: 4, track: 3, cost: 156, prereqs: ['electricity'], unlocksText: '跨城忠誠 +6、軍事單位視野 +1', desc: '即時電訊傳遞軍政情報，銜接網際網路。' },
    assembly_line:    { id: 'assembly_line',    name: '流水線',   era: 4, track: 1, cost: 172, prereqs: ['industrialization', 'electricity'], unlocksText: '🏗️ 流水線工廠 (+10工業)、全國工業 +15%！', desc: '標準化大規模量產，工業產能飛躍！' },
    oil_refining:     { id: 'oil_refining',     name: '煉油',     era: 4, track: 2, cost: 166, prereqs: ['industrialization'], unlocksText: '🛢️ 煉油廠、🛳️ 大型油船 (收益×6)', desc: '提煉重油與燃料，開啟現代海運與航空。' },
    combustion:       { id: 'combustion',       name: '內燃機',   era: 4, track: 2, cost: 168, prereqs: ['steelmaking', 'oil_refining'], unlocksText: '全軍移動力 +1、全城工業 +10%（微增能耗）', desc: '汽車與機械化運輸徹底改變機動速度。' },
    joint_stock:      { id: 'joint_stock',      name: '股份制',   era: 4, track: 3, cost: 160, prereqs: ['economics'], unlocksText: '📈 股票交易所（限首都與副都建造！）', desc: '現代資本市場，匯聚全國資金。' },
    fluid_mechanics:  { id: 'fluid_mechanics',  name: '流體力學', era: 4, track: 4, cost: 158, prereqs: ['physics'], unlocksText: '水力發電與航空氣動學基礎', desc: '掌握水流與氣流規律。' },
    hydropower:       { id: 'hydropower',       name: '水力發電廠', era: 4, track: 1, cost: 168, prereqs: ['fluid_mechanics', 'electricity'], unlocksText: '💧 水力發電廠 (+5工業, +3金, 潔淨)', desc: '利用水能穩定發電。' },
    scientific_theory:{ id: 'scientific_theory',name: '科學發現', era: 4, track: 4, cost: 150, prereqs: ['scientific_method', 'physics'], unlocksText: '🎓 大學 (+7科技, +3文, 聖人 +3.5%)', desc: '現代科學實證體系，解鎖最高學府大學。', saintBonus: 3 },

    // === Era 5: 現代時代 (19) ===
    sports_science:   { id: 'sports_science',   name: '運動科學', era: 5, track: 0, cost: 195, prereqs: ['medicine'], unlocksText: '🏟️ 國家體育中心、壽命 +12歲、幸福 +14！', desc: '結合生理學與全民運動，延長壽命與幸福感！', lifespanBonus: 12, happinessBonus: 14 },
    biotech:          { id: 'biotech',          name: '生物技術', era: 5, track: 0, cost: 205, prereqs: ['chemistry', 'medicine'], unlocksText: '疫苗與作物改良：壽命 +8歲、糧食 +10%', desc: '現代生命科學，銜接基因工程。' },
    adv_architecture: { id: 'adv_architecture', name: '高級建築學', era: 5, track: 0, cost: 205, prereqs: ['architecture', 'steelmaking'], unlocksText: '單一城市人口上限大幅 +12！摩天都會', desc: '鋼骨摩天大樓突破人口承載極限。' },
    public_transit:   { id: 'public_transit',   name: '公共交通', era: 5, track: 1, cost: 196, prereqs: ['railroad', 'electricity'], unlocksText: '🚌 公共交通、🚇 捷運系統（大幅減擠+幸福）', desc: '徹底解決大都會擁擠問題！' },
    high_speed_rail:  { id: 'high_speed_rail',  name: '高鐵',     era: 5, track: 1, cost: 210, prereqs: ['railroad', 'fluid_mechanics'], unlocksText: '施工升級「高鐵」(貿易×8)、🚄 高鐵樞紐', desc: '超高速鐵路徹底拉近城市距離！' },
    renewable_energy: { id: 'renewable_energy', name: '再生能源', era: 5, track: 1, cost: 208, prereqs: ['hydropower'], unlocksText: '☀️ 太陽能發電廠 (+6工業, +4金, +8幸福)', desc: '太陽能與綠電科技，潔淨永續發展。' },
    aviation:         { id: 'aviation',         name: '飛機',     era: 5, track: 2, cost: 200, prereqs: ['fluid_mechanics', 'oil_refining'], unlocksText: '✈️ 機場（商業航線賺$$！）、✈️ 戰鬥機', desc: '征服藍天！開啟現代民航與空軍。' },
    rocketry:         { id: 'rocketry',         name: '火箭',     era: 5, track: 2, cost: 220, prereqs: ['aviation'], unlocksText: '開啟衛星與航太工程前導', desc: '突破大氣層的推進科技。' },
    semiconductor:    { id: 'semiconductor',    name: '半導體',   era: 5, track: 4, cost: 200, prereqs: ['electricity', 'scientific_theory'], unlocksText: '電子產業：全國科研 +10%、金幣 +10%', desc: '晶片微縮革命，電腦與 AI 的基石。' },
    computer:         { id: 'computer',         name: '電腦',     era: 5, track: 4, cost: 215, prereqs: ['semiconductor'], unlocksText: '行政、工廠與科研效率全面 +15%！', desc: '數位運算大幅提升帝國運作效率。' },
    internet:         { id: 'internet',         name: '網際網路', era: 5, track: 3, cost: 222, prereqs: ['computer', 'telegraph'], unlocksText: '城市共享科研 +15%、數位貿易 +20%', desc: '全球資訊互聯，開啟數位時代。' },
    digital_payment:  { id: 'digital_payment',  name: '數位支付', era: 5, track: 3, cost: 225, prereqs: ['internet', 'accounting'], unlocksText: '貿易收入 +25%、全國金幣 +15%（需資安）', desc: '高速電子結算令商業流通倍增。' },
    social_media:     { id: 'social_media',     name: '自媒體',   era: 5, track: 3, cost: 220, prereqs: ['internet'], unlocksText: '文化 +22%、觀光 +10%金（謠言致治安 -5）', desc: '放大文化影響力與民意動員，建議搭配平台治理。' },
    cybersecurity:    { id: 'cybersecurity',    name: '資訊安全', era: 5, track: 4, cost: 224, prereqs: ['internet'], unlocksText: '治安 +10、忠誠 +6，降低駭客外洩風險', desc: '守護數位金融與國家關鍵基礎設施。' },
    satellite:        { id: 'satellite',        name: '衛星',     era: 5, track: 2, cost: 228, prereqs: ['rocketry', 'computer'], unlocksText: '揭開大片戰爭迷霧、全單位視野 +2', desc: '軌道衛星觀測氣象與全球通訊。' },
    gps:              { id: 'gps',              name: '全球定位系統', era: 5, track: 2, cost: 230, prereqs: ['satellite', 'computer'], unlocksText: '貿易收益 +15%、軍隊導航精準強化', desc: '精準定位賦能現代物流與無人載具。' },
    drones:           { id: 'drones',           name: '無人機',   era: 5, track: 2, cost: 234, prereqs: ['computer', 'gps'], unlocksText: '🛸 偵察無人機、農業巡檢每城 +1糧', desc: '低空無人偵察、農業巡檢與小型運輸。' },
    autonomous_car:   { id: 'autonomous_car',   name: '無人車',   era: 5, track: 1, cost: 234, prereqs: ['computer', 'gps'], unlocksText: '擁擠度 -10、物流 +12%金（初期治安 -3）', desc: '自動駕駛降低城市物流與通勤成本。' },
    nuclear_energy:   { id: 'nuclear_energy',   name: '核能',     era: 5, track: 4, cost: 215, prereqs: ['scientific_theory', 'electricity'], unlocksText: '☢️ 核能發電廠、⛴️ 新能源商船 (×9)', desc: '駕馭原子核能源與核動力遠洋巨輪。' },

    // === Era 6: 資訊未來 (14) ===
    gene_engineering:  { id: 'gene_engineering',  name: '基因工程',   era: 6, track: 0, cost: 268, prereqs: ['biotech'], unlocksText: '壽命 +12歲、糧食 +20%（倫理爭議：忠誠 -4）', desc: '高產抗病作物與基因醫療突破。' },
    carbon_capture:    { id: 'carbon_capture',    name: '碳捕捉',     era: 6, track: 0, cost: 266, prereqs: ['reusable_rockets', 'renewable_energy'], unlocksText: '🌿 碳捕捉塔（清污染、幸福 +10、壽命 +5）', desc: '主動捕捉大氣碳排，逆轉工業污染。' },
    nanomaterials:     { id: 'nanomaterials',     name: '奈米材料',   era: 6, track: 1, cost: 270, prereqs: ['semiconductor', 'chemistry'], unlocksText: '全城工業 +18%、人口上限 +6、航太材料', desc: '原子級高性能建築、醫療與航太新材。' },
    ai_tech:           { id: 'ai_tech',           name: '人工智能',   era: 6, track: 4, cost: 265, prereqs: ['computer', 'economics'], unlocksText: '🧠 AI 超算中心 (+12科技, +8金, 聖人 +3%)', desc: '人工智慧全面賦能科研與社會運作。', saintBonus: 3 },
    quantum_computing: { id: 'quantum_computing', name: '量子運算',   era: 6, track: 4, cost: 282, prereqs: ['computer', 'ai_tech'], unlocksText: '全國科研 +25%、資訊安全 +8', desc: '量子疊加運算破解高階科學與密碼難題。' },
    auto_research:     { id: 'auto_research',     name: '自主科研系統', era: 6, track: 4, cost: 295, prereqs: ['ai_tech', 'quantum_computing'], unlocksText: '全國科技研發速度 +35%！', desc: 'AI 與量子協同全天候自主實驗發現。' },
    auto_logistics:    { id: 'auto_logistics',    name: '自主物流網', era: 6, track: 3, cost: 278, prereqs: ['autonomous_car', 'drones', 'ai_tech'], unlocksText: '貿易收益 +35%、擁擠度 -12', desc: '全自動無人車與無人機城際配送網絡。' },
    robotics:          { id: 'robotics',          name: '機器人',     era: 6, track: 1, cost: 270, prereqs: ['assembly_line', 'ai_tech'], unlocksText: '🤖 智能機甲 (戰力58)、機器人工廠 (+10工業)', desc: '高度自動化生產與無人智能裝甲部隊。' },
    reusable_rockets:  { id: 'reusable_rockets',  name: '回收火箭',   era: 6, track: 2, cost: 260, prereqs: ['rocketry', 'ai_tech'], unlocksText: '太空船建造成本 -45%、全城科研 +10%', desc: '垂直回收與低成本重複發射！' },
    space_colonization:{ id: 'space_colonization',name: '太空殖民',   era: 6, track: 2, cost: 285, prereqs: ['reusable_rockets', 'nanomaterials'], unlocksText: '解鎖小行星採礦、星際通訊與太空治理公約', desc: '建立月球與火星前哨站，邁向多行星文明。' },
    asteroid_mining:   { id: 'asteroid_mining',   name: '小行星採礦', era: 6, track: 1, cost: 298, prereqs: ['space_colonization', 'robotics'], unlocksText: '稀有資源暴增：全國工業 +25%、金幣 +30%！', desc: '開採近地小行星稀有金屬，突破地球資源限制。' },
    interstellar_comm: { id: 'interstellar_comm', name: '星際通訊',   era: 6, track: 3, cost: 292, prereqs: ['satellite', 'space_colonization'], unlocksText: '科研共享 +25%、全國文化 +20%', desc: '深空雷射通訊串聯星際據點與地球。' },
    nuclear_fusion:    { id: 'nuclear_fusion',    name: '核聚變',     era: 6, track: 4, cost: 280, prereqs: ['nuclear_energy', 'renewable_energy'], unlocksText: '⚡ 核聚變反應爐 (+14工業, +8科技, +8治安)', desc: '人造太陽！終極潔淨無限能源。' },
    space_program:     { id: 'space_program',     name: '太空計畫',   era: 6, track: 2, cost: 315, prereqs: ['reusable_rockets', 'nuclear_fusion', 'robotics'], unlocksText: '🚀 星際太空船（完成即科技勝利！）', desc: '匯聚全人類科技巔峰，啟航邁向星辰大海！' }
  },

  // === 新增「制度／政策」分支（10 項可隨時啟用／停用的國家治理制度） ===
  POLICIES: {
    socialism: {
      id: 'socialism', name: '社會主義', era: '工業／現代', icon: '🚩',
      reqTechs: ['industrialization', 'economics'], reqPolicies: [],
      loyalty: 12, happiness: 12, order: 4, cultureMult: 1.10, goldMult: 0.90, prodMult: 1.08, sciMult: 1.0, tradeMult: 1.0, cityUpkeep: 0, lifespan: 2, demoShift: 0,
      desc: '公共服務與平等度大增（忠誠 +12、幸福 +12、文化 +10%、工業 +8%）；私營投資彈性略降（金幣 -10%）。'
    },
    social_welfare: {
      id: 'social_welfare', name: '社會福利制度', era: '現代', icon: '🩺',
      reqTechs: ['public_health', 'economics'], reqPolicies: [],
      loyalty: 10, happiness: 14, order: 6, cultureMult: 1.05, goldMult: 1.0, prodMult: 1.0, sciMult: 1.0, tradeMult: 1.0, cityUpkeep: 3, lifespan: 4, demoShift: 6,
      desc: '降低不滿與貧困（幸福 +14、忠誠 +10、壽命 +4歲）；每城增加 3 金幣稅收財政支出。'
    },
    united_nations: {
      id: 'united_nations', name: '聯合國', era: '現代', icon: '🇺🇳',
      reqTechs: [], reqEra: 5, reqPolicies: [],
      loyalty: 8, happiness: 6, order: 6, cultureMult: 1.12, goldMult: 1.0, prodMult: 1.0, sciMult: 1.06, tradeMult: 1.20, cityUpkeep: 1, lifespan: 0, demoShift: 8, saintBonus: 2,
      desc: '【進入現代時代解鎖】開啟國際決議與多邊合作：跨國貿易 +20%、文化 +12%、科研 +6%、聖人 +2%。'
    },
    esg_governance: {
      id: 'esg_governance', name: 'ESG 治理', era: '現代', icon: '🌱',
      reqTechs: ['industrialization', 'renewable_energy'], reqPolicies: [],
      loyalty: 8, happiness: 10, order: 8, cultureMult: 1.08, goldMult: 0.94, prodMult: 1.0, sciMult: 1.0, tradeMult: 1.10, cityUpkeep: 1, lifespan: 4, demoShift: 4,
      desc: '降低環境與勞動風險、提升國際信任（幸福 +10、治安 +8、貿易 +10%、壽命 +4歲）；企業合規成本金幣 -6%。'
    },
    digital_rights: {
      id: 'digital_rights', name: '數位人權與隱私', era: '現代', icon: '🔐',
      reqTechs: ['internet', 'code_of_laws'], reqPolicies: [],
      loyalty: 12, happiness: 8, order: 6, cultureMult: 1.06, goldMult: 1.0, prodMult: 1.0, sciMult: 0.95, tradeMult: 1.0, cityUpkeep: 1, lifespan: 0, demoShift: 12,
      desc: '大幅提升民眾信任與公民權利（忠誠 +12、幸福 +8、民主 +12）；資料運用受限（科研 -5%）。'
    },
    platform_gov: {
      id: 'platform_gov', name: '平台治理', era: '現代', icon: '🛡️',
      reqTechs: ['social_media', 'cybersecurity'], reqPolicies: [],
      loyalty: 8, happiness: 6, order: 14, cultureMult: 1.05, goldMult: 1.0, prodMult: 1.0, sciMult: 1.0, tradeMult: 1.05, cityUpkeep: 2, lifespan: 0, demoShift: 0,
      desc: '有效遏止假訊息與網路衝突（治安 +14、忠誠 +8，完全抵銷自媒體謠言）；每城行政成本 2 金。'
    },
    ubi: {
      id: 'ubi', name: 'UBI 全民基本收入', era: '未來', icon: '💵',
      reqTechs: ['ai_tech'], reqPolicies: ['social_welfare'],
      loyalty: 15, happiness: 22, order: 8, cultureMult: 1.12, goldMult: 1.0, prodMult: 1.0, sciMult: 1.05, tradeMult: 1.0, cityUpkeep: 6, lifespan: 4, demoShift: 8,
      desc: '緩解 AI 自動化失業、大幅拉升幸福（幸福 +22、忠誠 +15、文化 +12%）；持續消耗財政（每城 -6 金）。'
    },
    ai_governance: {
      id: 'ai_governance', name: 'AI 治理', era: '未來', icon: '🤖',
      reqTechs: ['ai_tech'], reqPolicies: ['digital_rights'],
      loyalty: 12, happiness: 8, order: 14, cultureMult: 1.04, goldMult: 1.0, prodMult: 1.0, sciMult: 0.94, tradeMult: 1.05, cityUpkeep: 2, lifespan: 2, demoShift: 4,
      desc: '建立安全可控的 AI 法規、消除事故風險（治安 +14、忠誠 +12）；研發速度略緩（科研 -6%）。'
    },
    climate_accord: {
      id: 'climate_accord', name: '全球氣候協定', era: '未來', icon: '🌍',
      reqTechs: ['carbon_capture'], reqPolicies: ['esg_governance'],
      loyalty: 10, happiness: 14, order: 6, cultureMult: 1.10, goldMult: 1.0, prodMult: 0.92, sciMult: 1.12, tradeMult: 1.08, cityUpkeep: 2, lifespan: 8, demoShift: 6,
      desc: '多國共同減排與科研合作（壽命 +8歲、幸福 +14、科研 +12%）；限制高污染產業（工業 -8%）。'
    },
    space_treaty: {
      id: 'space_treaty', name: '太空治理公約', era: '未來', icon: '🛰️',
      reqTechs: ['space_colonization'], reqPolicies: ['united_nations'],
      loyalty: 10, happiness: 8, order: 8, cultureMult: 1.15, goldMult: 1.05, prodMult: 1.05, sciMult: 1.10, tradeMult: 1.10, cityUpkeep: 2, lifespan: 0, demoShift: 6, spaceshipDiscount: 0.15,
      desc: '規範太空資源與軌道領土爭議（太空船成本再 -15%、文化 +15%、科研 +10%、衝突大幅降低）。'
    }
  },

  // 宗教系統（含基督教與伊斯蘭教！）
  RELIGIONS: {
    christianity: {
      id: 'christianity', name: '基督教', icon: '✝️',
      cultureMult: 1.22, loyaltyBonus: 14, orderBonus: 8, saintBonus: 4, foodBonus: 0, goldBonus: 2, tradeMult: 1.0, demoShift: 2,
      desc: '【西方核心一神信仰】文化 +22%、忠誠 +14、治安 +8、每城 +2金、聖人機率 +4%。'
    },
    islam: {
      id: 'islam', name: '伊斯蘭教', icon: '☪️',
      cultureMult: 1.20, loyaltyBonus: 12, orderBonus: 10, saintBonus: 3, foodBonus: 0, goldBonus: 1, tradeMult: 1.18, demoShift: 0,
      desc: '【絲路商貿與科學黃金時代】文化 +20%、貿易收益 +18%、忠誠 +12、治安 +10、聖人 +3%。'
    },
    confucianism: {
      id: 'confucianism', name: '儒家禮教', icon: '📜',
      cultureMult: 1.22, loyaltyBonus: 12, orderBonus: 10, saintBonus: 2.5, foodBonus: 0, goldBonus: 0, tradeMult: 1.0, demoShift: -4,
      desc: '文化 +22%、忠誠 +12、治安 +10、聖人機率 +2.5%，重視禮樂教化與文官治理。'
    },
    buddhism: {
      id: 'buddhism', name: '慈悲佛法', icon: '🪷',
      cultureMult: 1.26, loyaltyBonus: 8, orderBonus: 12, saintBonus: 4, foodBonus: 0, goldBonus: 0, tradeMult: 1.0, demoShift: 4,
      desc: '文化 +26%、治安 +12、聖人機率 +4%，以慈悲智慧安定人心。'
    },
    taoism: {
      id: 'taoism', name: '道家無為', icon: '☯️',
      cultureMult: 1.18, loyaltyBonus: 6, orderBonus: 5, saintBonus: 3, foodBonus: 1, goldBonus: 0, tradeMult: 1.0, demoShift: 8,
      desc: '文化 +18%、每城 +1 食物、民風自由、聖人機率 +3%。'
    },
    animism: {
      id: 'animism', name: '自然靈教', icon: '🌿',
      cultureMult: 1.15, loyaltyBonus: 8, orderBonus: 5, saintBonus: 2, foodBonus: 2, goldBonus: 0, tradeMult: 1.0, demoShift: 2,
      desc: '文化 +15%、每城 +2 食物、人口繁衍迅速。'
    }
  },

  IDEOLOGIES: {
    liberal_democracy:     { id: 'liberal_democracy',     name: '自由民主', icon: '🗽', cultureMult: 1.30, scienceMult: 1.15, prodMult: 1.0,  goldMult: 1.12, loyaltyBonus: 8,  orderBonus: -4, saintBonus: 4, demoTarget: 82, desc: '文化 +30%、科研 +15%、金幣 +12%、聖人 +4%，大幅推向民主端' },
    enlightened_autocracy: { id: 'enlightened_autocracy', name: '開明威權', icon: '👑', cultureMult: 1.10, scienceMult: 1.0,  prodMult: 1.24, goldMult: 1.05, loyaltyBonus: 6,  orderBonus: 16, saintBonus: 1, demoTarget: 22, desc: '生產力 +24%、治安 +16、文化 +10%，強化中央集權' },
    social_equality:       { id: 'social_equality',       name: '社會平等', icon: '⚖️', cultureMult: 1.25, scienceMult: 1.08, prodMult: 1.12, goldMult: 0.96, loyaltyBonus: 15, orderBonus: 8,  saintBonus: 2, demoTarget: 62, desc: '文化 +25%、忠誠 +15、治安 +8、生產 +12%，社會高度凝聚' },
    merchant_republic:     { id: 'merchant_republic',     name: '商業共和', icon: '🏛️', cultureMult: 1.18, scienceMult: 1.06, prodMult: 1.06, goldMult: 1.34, loyaltyBonus: 6,  orderBonus: 4,  saintBonus: 2, demoTarget: 70, desc: '金幣 +34%、文化 +18%、民主偏高，以雄厚財力主導世界' }
  },

  SAINTS: [
    { id: 'confucius',  name: '至聖・孔子',       title: '文化與禮教聖人',     icon: '📜', effectType: 'culture_loyalty', desc: '全城文化爆發 +40、所有城市忠誠 +15、永久聖人文化加成 +2' },
    { id: 'augustine',  name: '聖奧古斯丁',       title: '基督教神學聖人',     icon: '✝️', effectType: 'christian_grace', desc: '全城忠誠 +18、治安 +14、文化 +45，並立即點亮宗教啟示！' },
    { id: 'ibn_sina',   name: '醫聖・伊本西納',   title: '伊斯蘭黃金時代學者', icon: '☪️', effectType: 'islamic_wisdom',  desc: '立即獲得 +90 科研、國庫 +140 金幣、全城幸福與健康大增！' },
    { id: 'sun_tzu',    name: '兵聖・孫子',       title: '軍事戰略聖人',       icon: '⚔️', effectType: 'military',        desc: '全軍立即回滿生命值，並於首都徵召精銳步兵，全國治安 +10' },
    { id: 'buddha',     name: '覺者・釋迦',       title: '宗教與心靈聖人',     icon: '🪷', effectType: 'religion_peace',  desc: '立即開啟宗教靈感，全城治安 +18、忠誠 +15、所有城市擴張 1 塊領土' },
    { id: 'aristotle',  name: '哲聖・亞里斯多德', title: '哲學與科學聖人',     icon: '🦉', effectType: 'science_boost',   desc: '立即獲得 +75 科研進度，並推動公民民主思潮' },
    { id: 'galileo',    name: '科聖・伽利略',     title: '天文與物理聖人',     icon: '🔭', effectType: 'science_huge',    desc: '立即獲得 +120 科研進度，全城科技氣氛高漲' },
    { id: 'newton',     name: '理聖・牛頓',       title: '經典物理與數學聖人', icon: '🍎', effectType: 'science_huge',    desc: '立即獲得 +140 科研進度，並提升帝國工業與科學視野' },
    { id: 'shang_yang', name: '法聖・商鞅',       title: '變法與經濟聖人',     icon: '⚖️', effectType: 'economy_order',   desc: '國庫立即 +180 金幣，全城治安 +15、生產力爆發' },
    { id: 'da_vinci',   name: '藝聖・達文西',     title: '文藝復興通才',       icon: '🎨', effectType: 'renaissance',     desc: '全城文化爆發 +55、立即推進 +65 科研與 +110 金幣' }
  ],

  // 單位定義（新增 prodType: 'pop' 糧食人員生產 | 'industry' 工業值載具生產；新增煉鋼解鎖「工程車」取代工人且永久不消失！）
  UNITS: {
    settler:   { id: 'settler',   name: '移民團',   icon: '🏕️', category: 'civilian', prodType: 'pop', cost: 24,  goldCost: 160, move: 2, strength: 0,  ranged: 0,  range: 0, vision: 2, reqTech: null, desc: '【糧食人員生產】可在適當位置建立新城市並劃定領土。' },
    worker:    { id: 'worker',    name: '工人',     icon: '👷', category: 'civilian', prodType: 'pop', cost: 10,  goldCost: 75,  move: 2, strength: 0,  ranged: 0,  range: 0, vision: 2, charges: 3, reqTech: null, replacedByTech: 'steelmaking', desc: '【糧食人員生產・低消耗】建造地塊改良、漁船與道路（煉鋼後由工程車取代）。' },
    engineer_vehicle: {
      id: 'engineer_vehicle', name: '工程車', icon: '🚜', category: 'civilian', prodType: 'industry',
      isWorker: true, infiniteCharges: true,
      cost: 50, goldCost: 175, move: 3, strength: 0, ranged: 0, range: 0, vision: 2, charges: 999,
      reqTech: 'steelmaking',
      desc: '【煉鋼解鎖・工業生產】取代工人！3 格高機動，施工永不消失（無限建造次數）！'
    },

    // === 貿易、探索與外交單位 ===
    caravan: {
      id: 'caravan', name: '陸上商隊', icon: '🐫', category: 'civilian', prodType: 'pop', isTrader: true, tradeMode: 'land', tradeMult: 1.0,
      cost: 20, goldCost: 130, move: 3, strength: 0, ranged: 0, range: 0, vision: 2,
      reqTech: 'trade', reqBuilding: 'market',
      desc: '【需城市有市場・糧食生產】建立陸上自動貿易路線（鐵路×4、高鐵×8）！'
    },
    wood_ship:        { id: 'wood_ship',        name: '一般木船',   icon: '🚣', category: 'civilian', prodType: 'industry', isTrader: true, tradeMode: 'sea', naval: true, tradeMult: 1.3, cost: 42,  goldCost: 145, move: 3, strength: 0, ranged: 0, range: 0, vision: 3, reqTech: 'trade',          reqBuilding: 'market',   requiresCoast: true, desc: '【沿海城+市場・工業生產】初期海上商船（收益 ×1.3）。' },
    galleon:          { id: 'galleon',          name: '大型帆船',   icon: '⛵', category: 'civilian', prodType: 'industry', isTrader: true, tradeMode: 'sea', naval: true, tradeMult: 2.3, cost: 58,  goldCost: 195, move: 4, strength: 0, ranged: 0, range: 0, vision: 4, reqTech: 'astronomy',      reqBuilding: 'market',   requiresCoast: true, desc: '【工業生產】遠洋大商船（收益 ×2.3）。' },
    steamship:        { id: 'steamship',        name: '蒸氣船',     icon: '🚢', category: 'civilian', prodType: 'industry', isTrader: true, tradeMode: 'sea', naval: true, tradeMult: 3.8, cost: 76,  goldCost: 260, move: 5, strength: 0, ranged: 0, range: 0, vision: 4, reqTech: 'steam_engine',   reqBuilding: 'market',   requiresCoast: true, desc: '【蒸氣機・工業生產】蒸氣商船（收益 ×3.8）。' },
    oil_tanker:       { id: 'oil_tanker',       name: '大型油船',   icon: '🛳️', category: 'civilian', prodType: 'industry', isTrader: true, tradeMode: 'sea', naval: true, tradeMult: 6.0, cost: 96,  goldCost: 330, move: 5, strength: 0, ranged: 0, range: 0, vision: 4, reqTech: 'oil_refining',   reqBuilding: 'refinery', requiresCoast: true, desc: '【煉油廠・工業生產】巨型遠洋油輪（收益 ×6.0）。' },
    nuclear_merchant: { id: 'nuclear_merchant', name: '新能源商船', icon: '⛴️', category: 'civilian', prodType: 'industry', isTrader: true, tradeMode: 'sea', naval: true, tradeMult: 9.0, cost: 120, goldCost: 420, move: 6, strength: 0, ranged: 0, range: 0, vision: 5, reqTech: 'nuclear_energy', reqBuilding: 'market',   requiresCoast: true, desc: '【核能・工業生產】核動力超級貨輪（收益 ×9.0）。' },
    explorer:         { id: 'explorer',         name: '探險者',     icon: '🗺️', category: 'military', prodType: 'pop',      amphibious: true, ignoreTerrain: true, isExplorer: true, cost: 24, goldCost: 150, move: 4, strength: 12, ranged: 0, range: 0, vision: 4, reqTech: 'astronomy', desc: '【糧食人員生產】水陸兩棲探險家，探索迷霧可發現寶藏。' },
    diplomat:         { id: 'diplomat',         name: '外交官',     icon: '🤝', category: 'civilian', prodType: 'pop',      isDiplomat: true, cost: 20, goldCost: 140, move: 3, strength: 0, ranged: 0, range: 0, vision: 3, charges: 3, reqTech: 'writing', desc: '【糧食人員生產】出使他國城市賺取金幣與文化（3次任務）。' },

    // === 軍事單位（含 defense防禦、armorPierce破甲、healRate恢復力、upgradesTo兵種升級路線！） ===
    scout:     { id: 'scout',     name: '偵察兵',   icon: '🧭', category: 'military', prodType: 'pop',      cost: 12,  goldCost: 85,  move: 3, strength: 7,  defense: 6,  armorPierce: 0,  healRate: 14, ranged: 0,  range: 1, vision: 3, ignoreTerrain: true, upgradesTo: 'explorer', upgradeCost: 70, reqTech: null, desc: '不受森林丘陵減速，擅長探索戰爭迷霧。' },
    warrior:   { id: 'warrior',   name: '戰士',     icon: '⚔️', category: 'military', prodType: 'pop',      cost: 15,  goldCost: 100, move: 2, strength: 10, defense: 10, armorPierce: 5,  healRate: 15, ranged: 0,  range: 1, vision: 2, upgradesTo: 'swordsman', upgradeCost: 85, reqTech: null, desc: '基礎近戰步兵，可鎮壓治安與攻城。' },
    archer:    { id: 'archer',    name: '弓箭手',   icon: '🏹', category: 'ranged',   prodType: 'pop',      cost: 18,  goldCost: 120, move: 2, strength: 6,  defense: 6,  armorPierce: 10, healRate: 12, ranged: 12, range: 2, vision: 2, upgradesTo: 'cannon', upgradeCost: 160, reqTech: 'archery', desc: '射程 2 格的遠程部隊，攻擊不受反擊。' },
    spearman:  { id: 'spearman',  name: '長槍兵',   icon: '🔱', category: 'military', prodType: 'pop',      cost: 22,  goldCost: 140, move: 2, strength: 14, defense: 16, armorPierce: 15, healRate: 15, ranged: 0,  range: 1, vision: 2, antiCavalry: true, upgradesTo: 'musketman', upgradeCost: 130, reqTech: 'bronze_working', desc: '堅固步兵，對騎兵有額外 35% 戰力加成。' },
    horseman:  { id: 'horseman',  name: '騎兵',     icon: '🐴', category: 'military', prodType: 'pop',      cost: 26,  goldCost: 165, move: 4, strength: 16, defense: 13, armorPierce: 12, healRate: 14, ranged: 0,  range: 1, vision: 3, isCavalry: true, upgradesTo: 'knight', upgradeCost: 110, reqTech: 'horseback', desc: '高機動近戰騎兵，擅長快速突襲。' },
    swordsman: { id: 'swordsman', name: '劍士',     icon: '🗡️', category: 'military', prodType: 'pop',      cost: 28,  goldCost: 185, move: 2, strength: 21, defense: 20, armorPierce: 18, healRate: 16, ranged: 0,  range: 1, vision: 2, upgradesTo: 'musketman', upgradeCost: 120, reqTech: 'iron_working', desc: '中古時代精銳主力步兵。' },
    catapult:  { id: 'catapult',  name: '投石車',   icon: '🪨', category: 'ranged',   prodType: 'industry', cost: 62,  goldCost: 210, move: 2, strength: 8,  defense: 7,  armorPierce: 35, healRate: 10, ranged: 22, range: 2, vision: 2, siegeBonus: true, upgradesTo: 'cannon', upgradeCost: 130, reqTech: 'engineering', desc: '【工業生產】攻城遠程武器，高破甲，對城市 +50% 傷害！' },
    knight:    { id: 'knight',    name: '騎士',     icon: '🛡️', category: 'military', prodType: 'pop',      cost: 36,  goldCost: 250, move: 4, strength: 28, defense: 26, armorPierce: 25, healRate: 16, ranged: 0,  range: 1, vision: 3, isCavalry: true, upgradesTo: 'mech', upgradeCost: 260, reqTech: 'feudalism', desc: '重裝突擊騎兵，兼具高機動與高戰力。' },
    musketman: { id: 'musketman', name: '火槍兵',   icon: '🔫', category: 'military', prodType: 'pop',      cost: 40,  goldCost: 290, move: 2, strength: 35, defense: 32, armorPierce: 30, healRate: 16, ranged: 0,  range: 1, vision: 2, upgradesTo: 'mech', upgradeCost: 240, reqTech: 'gunpowder', desc: '火藥時代的主力正規軍，具強大破甲火力。' },
    cannon:    { id: 'cannon',    name: '火砲',     icon: '💣', category: 'ranged',   prodType: 'industry', cost: 100, goldCost: 330, move: 2, strength: 12, defense: 10, armorPierce: 45, healRate: 10, ranged: 38, range: 3, vision: 3, siegeBonus: true, upgradesTo: 'fighter', upgradeCost: 190, reqTech: 'gunpowder', desc: '【工業生產】射程 3 格的重型火砲，超高破甲！' },
    fighter:   { id: 'fighter',   name: '戰鬥機',   icon: '✈️', category: 'ranged',   prodType: 'industry', cost: 125, goldCost: 420, move: 6, strength: 24, defense: 22, armorPierce: 40, healRate: 14, ranged: 46, range: 3, vision: 4, ignoreTerrain: true, amphibious: true, siegeBonus: true, reqTech: 'aviation', desc: '【工業生產】6 格無視地形，3 格精準空襲！' },
    drone:     { id: 'drone',     name: '偵察無人機', icon: '🛸', category: 'ranged', prodType: 'industry', cost: 92,  goldCost: 310, move: 7, strength: 14, defense: 12, armorPierce: 25, healRate: 15, ranged: 32, range: 3, vision: 6, ignoreTerrain: true, amphibious: true, reqTech: 'drones', desc: '【無人機解鎖・工業生產】7 格極速與 6 格超遠視野偵察打擊！' },
    mech:      { id: 'mech',      name: '智能機甲', icon: '🤖', category: 'military', prodType: 'industry', cost: 155, goldCost: 520, move: 4, strength: 58, defense: 55, armorPierce: 50, healRate: 22, ranged: 0,  range: 1, vision: 3, autoHeal: 10, reqTech: 'robotics', desc: '【工業生產】未來自動化重裝機甲，戰力 58 並自修復！' },

    // === 國家特殊兵種 ===
    chu_ko_nu: { id: 'chu_ko_nu', name: '諸葛連弩', icon: '🎯', category: 'ranged',   prodType: 'pop', uniqueFor: 'china',  replaces: 'archer',    cost: 20, goldCost: 125, move: 2, strength: 9,  defense: 9,  armorPierce: 18, healRate: 14, ranged: 17, range: 2, vision: 2, upgradesTo: 'cannon', upgradeCost: 150, reqTech: 'archery', desc: '【華夏專屬】取代弓箭手，連發弩箭威力高達 17！' },
    legion:    { id: 'legion',    name: '羅馬軍團', icon: '🦅', category: 'military', prodType: 'pop', uniqueFor: 'rome',   replaces: 'swordsman', cost: 30, goldCost: 190, move: 2, strength: 26, defense: 27, armorPierce: 22, healRate: 18, ranged: 0,  range: 1, vision: 2, upgradesTo: 'musketman', upgradeCost: 110, reqTech: 'iron_working', desc: '【羅馬專屬】取代劍士，鐵紀重步兵戰力高達 26！' },
    immortal:  { id: 'immortal',  name: '波斯不死軍', icon: '🦁', category: 'military', prodType: 'pop', uniqueFor: 'persia', replaces: 'spearman',  cost: 24, goldCost: 145, move: 2, strength: 18, defense: 19, armorPierce: 18, healRate: 24, ranged: 0,  range: 1, vision: 2, antiCavalry: true, autoHeal: 12, upgradesTo: 'musketman', upgradeCost: 120, reqTech: 'bronze_working', desc: '【波斯專屬】取代長槍兵，每回合自動回血 12！' },
    hoplite:   { id: 'hoplite',   name: '希臘重裝步兵', icon: '🏛️', category: 'military', prodType: 'pop', uniqueFor: 'greece', replaces: 'spearman',  cost: 22, goldCost: 140, move: 2, strength: 19, defense: 22, armorPierce: 18, healRate: 16, ranged: 0,  range: 1, vision: 2, antiCavalry: true, upgradesTo: 'musketman', upgradeCost: 120, reqTech: 'bronze_working', desc: '【希臘專屬】取代長槍兵，方陣戰力高達 19！' },
    keshik:    { id: 'keshik',    name: '怯薛騎射手', icon: '🏹', category: 'ranged',   prodType: 'pop', uniqueFor: 'mongol', replaces: 'horseman',  cost: 28, goldCost: 170, move: 5, strength: 14, defense: 13, armorPierce: 20, healRate: 15, ranged: 19, range: 2, vision: 3, isCavalry: true, upgradesTo: 'knight', upgradeCost: 100, reqTech: 'horseback', desc: '【蒙古專屬】取代騎兵，5 格機動＋2 格奔射！' }
  },

  // 城市建築參數已拆分為獨立檔案：js/buildings_standard.js（一般建築與奇觀）與 js/buildings_unique.js（各文明特色建築）
  // 由 BuildingLoader.ensureLoaded() 於需要時自動按需載入並合併至此處！
  BUILDINGS: {},

  // === 官員內閣系統（可由聖人、軍事英雄或名臣擔任！） ===
  OFFICIAL_ROLES: [
    { id: 'monarch',     name: '👑 君主',     group: '核心', desc: '全城忠誠 +10、全國文化 +12%、聖人機率 +1.5%' },
    { id: 'general',     name: '⚔️ 大將軍',   group: '核心', desc: '全軍攻擊與防禦 +18%、全軍基礎士氣 +15%' },
    { id: 'premier',     name: '🏛️ 行政總理', group: '核心', desc: '全國金幣與工業產出 +12%、擁擠度 -6' },
    { id: 'min_justice', name: '⚖️ 司法部長', group: '部會', desc: '（總理轄下）全城治安 +14、忠誠 +6' },
    { id: 'min_edu',     name: '🎓 教育部長', group: '部會', desc: '（總理轄下）全國科研 +16%、聖人機率 +2%' },
    { id: 'min_agri',    name: '🌾 農業部長', group: '部會', desc: '（總理轄下）每城食物 +3、壽命 +3歲' },
    { id: 'min_prod',    name: '⚒️ 生產部長', group: '部會', desc: '（總理轄下）全城工業生產 +18%' }
  ],

  // === 歷史隨機事件庫（依難度調整正負機率！） ===
  EVENTS: [
    // 負面事件
    { id: 'stock_crash', type: 'bad',  icon: '📉', name: '股市暴跌', desc: '金融市場劇烈震盪，國庫蒸發 22% 金幣，各城忠誠暫時下滑！', effect: 'stock_crash' },
    { id: 'drought',     type: 'bad',  icon: '☀️', name: '嚴重乾旱', desc: '久旱不雨導致糧倉減半，各城幸福與人口成長受阻！', effect: 'drought' },
    { id: 'great_flood', type: 'bad',  icon: '🌊', name: '特大洪水', desc: '河水氾濫沖毀沿岸設施，緊急賑災耗費 55 金幣！', effect: 'flood' },
    { id: 'epidemic',    type: 'bad',  icon: '🦠', name: '流行疫病', desc: '城市爆發傳染病，治安與忠誠暫降，醫院與公共衛生可減輕衝擊！', effect: 'epidemic' },
    { id: 'labor_strike',type: 'bad',  icon: '✊', name: '工業罷工潮', desc: '勞工抗議工時與污染，各城工業進度略微停滯。', effect: 'strike' },
    // 正面事件
    { id: 'bumper_crop', type: 'good', icon: '🌾', name: '五穀豐登', desc: '風調雨順大豐收！所有城市立即獲得 +18 食物儲備！', effect: 'bumper_crop' },
    { id: 'gold_rush',   type: 'good', icon: '💰', name: '商隊大豐收・淘金熱', desc: '商路大開與礦脈豐產，國庫立即進帳 +120 金幣！', effect: 'gold_rush' },
    { id: 'renaissance', type: 'good', icon: '🎨', name: '文化黃金浪潮', desc: '藝術與思潮百花齊放，所有城市文化 +30、幸福大升！', effect: 'renaissance_ev' },
    { id: 'eureka',      type: 'good', icon: '💡', name: '科學靈感突破', desc: '學者們取得重大突破，目前科技進度立即推進 +45！', effect: 'eureka' },
    { id: 'festival',    type: 'good', icon: '🎉', name: '國泰民安大慶典', desc: '舉國歡騰，所有城市忠誠 +12、治安 +10！', effect: 'festival' }
  ],

  CIVS: [
    { id: 'china',  name: '華夏帝國',   icon: '🐉', color: '#3b82f6', borderColor: '#60a5fa', fillTint: 'rgba(59, 130, 246, 0.22)', summary: '歷史悠久的農耕與禮樂古國，擅長人口發展、基礎建設與文化聖人輩出。', bonusTitle: '農耕水利・百家爭鳴', bonusDesc: '農田額外 +1 食物、工人建造次數 +1（共 4 次）、聖人出現機率額外 +2%。', uniqueUnitId: 'chu_ko_nu', uniqueBuildingId: 'shuyuan', cityNames: ['長安', '洛陽', '開封', '金陵', '成都', '杭州', '幽州', '廣陵', '咸陽', '姑蘇', '長沙', '泉州'] },
    { id: 'rome',   name: '羅馬共和國', icon: '🦅', color: '#ef4444', borderColor: '#f87171', fillTint: 'rgba(239, 68, 68, 0.22)', summary: '以鐵血紀律與宏偉工程聞名的地中海霸主，擅長快速擴張、法治與基督教傳承。', bonusTitle: '條條大路通羅馬', bonusDesc: '新建城市免費附贈「紀念碑」、軍隊維護費減半、全城治安額外 +6。', uniqueUnitId: 'legion', uniqueBuildingId: 'roman_bath', cityNames: ['羅馬', '龐貝', '米蘭', '那不勒斯', '拉文納', '佛羅倫斯', '安提阿', '阿奎萊亞', '維羅納', '熱那亞'] },
    { id: 'persia', name: '波斯帝國',   icon: '🦁', color: '#a855f7', borderColor: '#c084fc', fillTint: 'rgba(168, 85, 247, 0.22)', summary: '橫跨歐亞的萬王之王帝國，絲路商業繁盛、文化寬容且軍隊極具韌性。', bonusTitle: '萬王黃金大道', bonusDesc: '貿易站與市場額外 +2 金幣、所有城市忠誠度額外 +8、文化產出 +12%。', uniqueUnitId: 'immortal', uniqueBuildingId: 'caravanserai', cityNames: ['波斯波利斯', '蘇薩', '巴比倫', '埃克巴坦那', '大馬士革', '薩第斯', '木鹿', '泰西封', '巴格達', '撒馬爾罕'] },
    { id: 'greece', name: '希臘城邦',   icon: '🦉', color: '#06b6d4', borderColor: '#22d3ee', fillTint: 'rgba(6, 182, 212, 0.22)', summary: '西方哲學、科學與公民民主的搖籃，擁有無可匹敵的科研與思想優勢。', bonusTitle: '雅典學園・公民大會', bonusDesc: '全國科研產出 +20%、聖人出現機率額外 +3.5%、城市初始民主度更高。', uniqueUnitId: 'hoplite', uniqueBuildingId: 'acropolis', cityNames: ['雅典', '斯巴達', '科林斯', '底比斯', '羅德島', '敘拉古', '米利都', '阿爾戈斯', '帖撒羅尼迦', '以弗所'] },
    { id: 'mongol', name: '蒙古汗國',   icon: '🐎', color: '#f59e0b', borderColor: '#fbbf24', fillTint: 'rgba(245, 158, 11, 0.22)', summary: '席捲歐亞大草原的鐵騎帝國，以閃電般的機動戰與強大攻城能力震撼世界。', bonusTitle: '蒼狼白鹿・草原鐵騎', bonusDesc: '所有騎兵單位移動力 +1、軍事單位戰鬥力 +15%、攻陷城市獲得額外 80 金幣戰利品。', uniqueUnitId: 'keshik', uniqueBuildingId: 'ger_stable', cityNames: ['哈拉和林', '上都', '大都', '撒馬爾罕', '薩萊', '大不里士', '烏蘭巴托', '阿力麻里', '喀什', '布哈拉'] }
  ]
};
