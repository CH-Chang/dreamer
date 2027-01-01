import type { OmenKey } from '@dreamer/core'

export type KeepsakeKind = 'book' | 'music' | 'poem' | 'painting' | 'deed'

export interface Keepsake {
  id: string
  omen: OmenKey
  kind: KeepsakeKind
  name: string
  by?: string
  note: string
  // Only for a thing that earns money. It is always labelled, and wins no dream more often.
  partner?: { name: string; href: string }
}

const entry = (
  id: string,
  omen: OmenKey,
  kind: KeepsakeKind,
  name: string,
  by: string | undefined,
  note: string,
): Keepsake => ({ id, omen, kind, name, by, note })

// Changing an id changes which dreams receive that thing.
export const catalog: Keepsake[] = [
  entry('leagues', 'sea', 'book', '海底兩萬里', '儒勒・凡爾納', '給還想再潛下去的人。'),
  entry('la-mer', 'sea', 'music', '海', '德布西', '三段海的樣子，從天亮聽到風起。'),
  entry('night-flight', 'flying', 'book', '夜間飛行', '聖修伯里', '寫的是在黑夜裡飛的人。'),
  entry('look-up', 'flying', 'deed', '抬頭看一分鐘天空', undefined, '今天出門時，找一朵走得比你快的雲。'),
  entry('walden', 'forest', 'book', '湖濱散記', '梭羅', '他真的搬進了樹林裡。'),
  entry('trees', 'forest', 'music', '樹，作品 75', '西貝流士', '五首鋼琴小品，一首一種樹。'),
  entry('clair', 'moon', 'music', '月光', '德布西', '適合關了燈再聽。'),
  entry('shuidiao', 'moon', 'poem', '水調歌頭・明月幾時有', '蘇軾', '他也在夜裡問過月亮。'),
  entry('prince', 'star', 'book', '小王子', '聖修伯里', '讀完以後，星星會不太一樣。'),
  entry('planets', 'star', 'music', '行星組曲', '霍爾斯特', '七顆行星，各有各的脾氣。'),
  entry('raindrop', 'rain', 'music', '雨滴前奏曲', '蕭邦', '同一個音，像雨一直落在屋簷。'),
  entry('night-rain', 'rain', 'poem', '夜雨寄北', '李商隱', '一場下在秋夜裡的雨，和一個還沒到的約定。'),
  entry('snow-country', 'snow', 'book', '雪國', '川端康成', '穿過長長的隧道，就到了。'),
  entry('footprints', 'snow', 'music', '雪上足跡', '德布西', '很慢，像有人剛走過去。'),
  entry('jingting', 'mountain', 'poem', '獨坐敬亭山', '李白', '人和山，互相看了很久。'),
  entry('mountain-king', 'mountain', 'music', '在山魔王的宮殿裡', '葛利格', '從躡手躡腳，到拔腿就跑。'),
  entry('moldau', 'river', 'music', '莫爾道河', '史麥塔納', '從兩道泉水，一路流成大河。'),
  entry('siddhartha', 'river', 'book', '流浪者之歌', '赫曼・赫塞', '故事的最後，他學會聽一條河說話。'),
  entry('galactic', 'train', 'book', '銀河鐵道之夜', '宮澤賢治', '有一班列車，也開在夢裡。'),
  entry('next-stop', 'train', 'deed', '提早一站下車', undefined, '走一段平常只從車窗看見的路。'),
  entry('i-am-a-cat', 'cat', 'book', '我是貓', '夏目漱石', '貓看人，看得很清楚。'),
  entry('cat-greeting', 'cat', 'deed', '慢慢對一隻貓眨眼', undefined, '遇見時試試看，牠也許會眨回來。'),
  entry('lark', 'bird', 'music', '雲雀高飛', '佛漢・威廉士', '小提琴會一直往上，直到看不見。'),
  entry('nightingale', 'bird', 'poem', '夜鶯頌', '濟慈', '最後一句，他也分不清是醒是睡。'),
  entry('trout', 'fish', 'music', '鱒魚五重奏', '舒伯特', '水很清，魚游得很快。'),
  entry('xiaoyao', 'fish', 'book', '逍遙遊', '莊子', '開頭就是一條大得不知道幾千里的魚。'),
  entry('flower-waltz', 'flower', 'music', '花之圓舞曲', '柴可夫斯基', '花在一場夢裡跳舞。'),
  entry('smell', 'flower', 'deed', '記住一種花的味道', undefined, '今天路過時，停下來聞一次。'),
  entry('old-man', 'ship', 'book', '老人與海', '海明威', '一個人，一條小船，很遠的海。'),
  entry('gondola', 'ship', 'music', '威尼斯船歌', '孟德爾頌', '節奏像船身輕輕搖。'),
  entry('cambridge', 'bridge', 'poem', '再別康橋', '徐志摩', '輕輕地來，也輕輕地走。'),
  entry('water-lily', 'bridge', 'painting', '睡蓮池', '莫內', '他在自家花園裡搭了一座橋，畫了許多次。'),
]

// Things of a partner join here. None so far.
export const partnerThings: Keepsake[] = []
