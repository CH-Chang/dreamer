export const REGIONS = {
  taipei: '臺北市',
  new_taipei: '新北市',
  keelung: '基隆市',
  taoyuan: '桃園市',
  hsinchu_city: '新竹市',
  hsinchu: '新竹縣',
  miaoli: '苗栗縣',
  taichung: '臺中市',
  changhua: '彰化縣',
  nantou: '南投縣',
  yunlin: '雲林縣',
  chiayi_city: '嘉義市',
  chiayi: '嘉義縣',
  tainan: '臺南市',
  kaohsiung: '高雄市',
  pingtung: '屏東縣',
  yilan: '宜蘭縣',
  hualien: '花蓮縣',
  taitung: '臺東縣',
  penghu: '澎湖縣',
  kinmen: '金門縣',
  lienchiang: '連江縣',
  overseas: '海外',
} as const

export type Region = keyof typeof REGIONS

export const REGION_KEYS = Object.keys(REGIONS) as Region[]
