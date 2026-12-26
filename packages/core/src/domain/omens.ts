// What to look for in a dream. The order breaks ties, so new ones go last.
export const OMENS = {
  sea: { name: '海', words: ['海', '浪', '沙灘', '沙滩', 'ocean', 'beach', 'waves'] },
  flying: { name: '飛行', words: ['飛行', '飛起', '飛翔', '飛過', '飛到', '在飛', '飛上', '会飞', '飞行', '飞起', '漂浮', 'flying', 'i flew'] },
  falling: { name: '墜落', words: ['墜落', '掉下', '摔下', '跌落', '坠落', '下墜', 'falling', 'i fell'] },
  chase: { name: '追逐', words: ['追趕', '追逐', '被追', '追我', '追殺', '逃跑', '追赶', '追杀', 'chasing', 'chased'] },
  teeth: { name: '牙齒', words: ['牙齒', '掉牙', '牙齿', 'teeth', 'tooth'] },
  school: { name: '學校', words: ['學校', '教室', '同學', '老師', '学校', '同学', '老师', 'school', 'classroom'] },
  exam: { name: '考試', words: ['考試', '考卷', '考试', '測驗', 'exam'] },
  lost: { name: '迷路', words: ['迷路', '迷宮', '找不到路', '迷宫', 'got lost', 'maze'] },
  snake: { name: '蛇', words: ['蛇', '蟒', 'snake'] },
  cat: { name: '貓', words: ['貓', '猫', ' cat ', 'kitten'] },
  dog: { name: '狗', words: ['狗', ' dog ', 'puppy'] },
  fire: { name: '火', words: ['火災', '著火', '火焰', '大火', '燃燒', '火灾', '着火', '燃烧', 'burning', 'on fire'] },
  water: { name: '水', words: ['水裡', '水中', '淹水', '洪水', '游泳', '水里', '溺', 'flood', 'swimming', 'underwater'] },
  elevator: { name: '電梯', words: ['電梯', '电梯', 'elevator'] },
  departed: { name: '逝去的親人', words: ['過世', '去世', '已故', '往生', '过世', 'passed away', 'late grandmother', 'late grandfather'] },
  oldhome: { name: '舊居', words: ['老家', '舊家', '以前住', '小時候的家', '旧家', '小时候的家', 'childhood home', 'old house'] },
  train: { name: '列車', words: ['火車', '列車', '捷運', '車站', '高鐵', '火车', '地铁', '车站', ' train', 'subway'] },
  forest: { name: '森林', words: ['森林', '樹林', '树林', 'forest', ' woods'] },
  moon: { name: '月亮', words: ['月亮', '月光', '滿月', '满月', ' moon'] },
  star: { name: '星空', words: ['星空', '星星', '銀河', '流星', '银河', ' stars', 'galaxy'] },
  rain: { name: '雨', words: ['下雨', '大雨', '暴雨', '雨中', ' rain'] },
  snow: { name: '雪', words: ['下雪', '雪地', '大雪', '雪山', ' snow'] },
  mountain: { name: '山', words: ['爬山', '山上', '山頂', '高山', '山顶', '懸崖', '悬崖', 'mountain', 'cliff'] },
  river: { name: '河流', words: ['河流', '河邊', '溪', '瀑布', '河边', ' river', 'waterfall'] },
  bridge: { name: '橋', words: ['橋', '桥', 'bridge'] },
  door: { name: '門', words: ['一扇門', '門後', '開門', '打開門', '一扇门', '门后', ' door'] },
  mirror: { name: '鏡子', words: ['鏡子', '镜子', 'mirror'] },
  stairs: { name: '樓梯', words: ['樓梯', '階梯', '楼梯', '阶梯', 'stairs', 'staircase'] },
  car: { name: '車', words: ['開車', '汽車', '車禍', '開著車', '开车', '汽车', '车祸', ' car ', ' driving'] },
  plane: { name: '飛機', words: ['飛機', '飞机', '機場', '机场', 'airplane', 'airport'] },
  ship: { name: '船', words: ['船', ' boat', ' ship '] },
  bird: { name: '鳥', words: ['鳥', '鸟', ' bird'] },
  fish: { name: '魚', words: ['魚', '鱼', '鯨', '鲸', ' fish', 'whale'] },
  insect: { name: '蟲', words: ['蟲', '蝴蝶', '蜘蛛', '蟑螂', '虫', 'insect', 'spider', 'butterfly'] },
  ghost: { name: '鬼', words: ['鬼', '幽靈', '幽灵', 'ghost'] },
  monster: { name: '怪物', words: ['怪物', '怪獸', '怪兽', '殭屍', '僵尸', 'monster', 'zombie'] },
  death: { name: '死亡', words: ['死掉', '死亡', '我死了', '葬禮', '葬礼', 'funeral', 'i died'] },
  wedding: { name: '婚禮', words: ['婚禮', '結婚', '婚礼', '结婚', 'wedding'] },
  baby: { name: '嬰兒', words: ['嬰兒', '寶寶', '懷孕', '婴儿', '宝宝', '怀孕', ' baby', 'pregnant'] },
  flower: { name: '花', words: ['花園', '花海', '花朵', '開花', '花园', 'flower', 'garden'] },
  food: { name: '食物', words: ['吃飯', '好吃', '蛋糕', '餐廳', '吃饭', '餐厅', ' eating', 'restaurant'] },
  money: { name: '錢', words: ['撿到錢', '很多錢', '中獎', '鈔票', '中奖', '钞票', ' money', 'lottery'] },
  apocalypse: { name: '末日', words: ['末日', '地震', '海嘯', '爆炸', '海啸', 'earthquake', 'tsunami', 'explosion'] },
} as const satisfies Record<string, { name: string; words: readonly string[] }>

export type OmenKey = keyof typeof OMENS
export type OmenCounts = Partial<Record<OmenKey, number>>

export const OMEN_KEYS = Object.keys(OMENS) as OmenKey[]

export function findOmens(text: string): OmenKey[] {
  const searched = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `
  return OMEN_KEYS.filter((key) => OMENS[key].words.some((word) => searched.includes(word)))
}

export function countOmens(lists: readonly OmenKey[][]): OmenCounts {
  const counts: OmenCounts = {}
  for (const key of lists.flat()) counts[key] = (counts[key] ?? 0) + 1
  return counts
}

export const topOmens = (counts: OmenCounts, limit: number): OmenKey[] =>
  OMEN_KEYS.filter((key) => counts[key])
    .sort((a, b) => counts[b]! - counts[a]!)
    .slice(0, limit)
