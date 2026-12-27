// All labels refer to invented applicants and programs.
export const examples = [
  {
    en: 'Six applicants',
    zh: '六人选校',
    profile: {
      seats: [2, 2, 1],
      choices: [
        [0, 1, 2],
        [0, 1, 2],
        [0, 2, 1],
        [1, 0],
        [1, 2],
        [2, 1, 0],
      ],
      tiers: [
        [0, 0, 0, 0, 0, 1],
        [0, 0, 0, 0, 0, 0],
        [0, 0, 0, 1, 0, 0],
      ],
    },
  },
  {
    en: 'One shared place',
    zh: '争取同一席位',
    profile: {
      seats: [1, 1],
      choices: [
        [0, 1],
        [0, 1],
        [1, 0],
      ],
      tiers: [
        [0, 0, 0],
        [0, 0, 0],
      ],
    },
  },
  {
    en: 'Priority groups',
    zh: '优先组',
    profile: {
      seats: [2, 1, 2],
      choices: [
        [0, 1],
        [0, 2],
        [0, 1],
        [0, 2, 1],
        [1, 0, 2],
        [1, 2],
        [2, 0],
      ],
      tiers: [
        [0, 0, 1, 0, 0, 1, 0],
        [1, 0, 1, 0, 0, 1, 1],
        [0, 0, 1, 1, 0, 0, 1],
      ],
    },
  },
]
examples.push({
  en: 'Twelve identical lists',
  zh: '十二份相同志愿',
  profile: {
    choices: Array.from({ length: 12 }, () => [0, 1, 2, 3, 4, 5]),
    seats: [2, 2, 2, 2, 2, 2],
    tiers: Array.from({ length: 6 }, () => Array(12).fill(0)),
  },
})
