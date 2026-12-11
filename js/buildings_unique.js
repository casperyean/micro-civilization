// ==========================================
// 各文明專屬「特色建築」獨立資料檔（該文明每座城市皆可建造！）
// ==========================================

window.UNIQUE_BUILDINGS_DATA = {
  shuyuan: {
    id: 'shuyuan', name: '皇家書院', icon: '🏮', uniqueFor: 'china',
    cost: 42, goldCost: 145, reqTech: 'writing',
    food: 12, prod: 0, gold: 15, science: 10, culture: 15, defense: 5,
    order: 4, loyalty: 6, saintChance: 6.0, demoShift: 2, lifespan: 10, happiness: 20, crowdReduce: 0, popCapBonus: 1,
    desc: '【華夏專屬・每城可建】+4 科技、+3 文化、+6 忠誠、聖人機率 +3%，弘揚禮樂與科舉文風！'
  },
  roman_bath: {
    id: 'roman_bath', name: '羅馬大浴場', icon: '🛁', uniqueFor: 'rome',
    cost: 48, goldCost: 165, reqTech: 'engineering',
    food: 2, prod: 0, gold: 1, science: 0, culture: 2, defense: 0,
    order: 6, loyalty: 8, saintChance: 0.5, demoShift: 3, lifespan: 5, happiness: 12, crowdReduce: 14, pollutionDelta: -8, popCapBonus: 2,
    desc: '【羅馬專屬・每城可建】+2 食物、+12 幸福、壽命 +5歲、減擠 -14、減污染 -8！'
  },
  caravanserai: {
    id: 'caravanserai', name: '絲路驛站', icon: '🕌', uniqueFor: 'persia',
    cost: 44, goldCost: 150, reqTech: 'trade',
    food: 1, prod: 1, gold: 7, science: 0, culture: 3, defense: 0,
    order: 4, loyalty: 6, saintChance: 1.0, demoShift: 2, lifespan: 0, happiness: 7, crowdReduce: 0, popCapBonus: 1,
    desc: '【波斯專屬・每城可建】+7 金幣、+3 文化、+7 幸福，吸引四方商旅雲集！'
  },
  acropolis: {
    id: 'acropolis', name: '衛城劇場', icon: '🏛️', uniqueFor: 'greece',
    cost: 50, goldCost: 170, reqTech: 'philosophy',
    food: 0, prod: 0, gold: 1, science: 4, culture: 5, defense: 4,
    order: 4, loyalty: 8, saintChance: 3.5, demoShift: 10, lifespan: 1, happiness: 8, crowdReduce: 0, popCapBonus: 1,
    desc: '【希臘專屬・每城可建】+5 文化、+4 科技、+4 防禦、聖人 +3.5%、大幅推動民主！'
  },
  ger_stable: {
    id: 'ger_stable', name: '草原大馬場', icon: '🏇', uniqueFor: 'mongol',
    cost: 42, goldCost: 145, reqTech: 'horseback',
    food: 2, prod: 4, gold: 2, science: 0, culture: 1, defense: 2,
    order: 6, loyalty: 6, saintChance: 0, demoShift: -2, lifespan: 1, happiness: 6, crowdReduce: 4, popCapBonus: 1,
    desc: '【蒙古專屬・每城可建】+4 工業生產、+2 食物、+2 金幣、+6 治安，源源不絕供應草原鐵騎！'
  }
};
