import type { Player } from "../types/player.js";

export const otherClubPlayers: Player[] = [
  // Aston Villa — bridges to Man City via Grealish
  {
    id: "ollie-watkins",
    name: "Ollie Watkins",
    nationality: "England",
    popularity: 17.5,
    clubs: [
      { club: "Aston Villa", seasons: ["2020-21", "2021-22", "2022-23", "2023-24", "2024-25", "2025-26"], competition: "GB1" },
    ],
  },
  {
    id: "emi-martinez",
    name: "Emiliano Martínez",
    nationality: "Argentina",
    popularity: 17.6,
    clubs: [
      { club: "Arsenal", seasons: ["2019-20"], competition: "GB1" },
      { club: "Aston Villa", seasons: ["2020-21", "2021-22", "2022-23", "2023-24", "2024-25", "2025-26"], competition: "GB1" },
    ],
  },
  {
    id: "john-mcginn",
    name: "John McGinn",
    nationality: "Scotland",
    popularity: 16.7,
    clubs: [
      { club: "Aston Villa", seasons: ["2019-20", "2020-21", "2021-22", "2022-23", "2023-24", "2024-25", "2025-26"], competition: "GB1" },
    ],
  },

  // West Ham — bridges to Arsenal via Rice
  {
    id: "jarrod-bowen",
    name: "Jarrod Bowen",
    nationality: "England",
    popularity: 17.0,
    clubs: [
      { club: "West Ham", seasons: ["2019-20", "2020-21", "2021-22", "2022-23", "2023-24", "2024-25", "2025-26"], competition: "GB1" },
    ],
  },
  {
    id: "michail-antonio",
    name: "Michail Antonio",
    nationality: "Jamaica",
    popularity: 16.5,
    clubs: [
      { club: "West Ham", seasons: ["2019-20", "2020-21", "2021-22", "2022-23", "2023-24"], competition: "GB1" },
    ],
  },
  {
    id: "tomas-soucek",
    name: "Tomáš Souček",
    nationality: "Czech Republic",
    popularity: 16.4,
    clubs: [
      { club: "West Ham", seasons: ["2019-20", "2020-21", "2021-22", "2022-23", "2023-24", "2024-25"], competition: "GB1" },
    ],
  },

  // Brighton — bridges to Liverpool via Mac Allister, to Tottenham via Bissouma, to Chelsea via Caicedo
  {
    id: "lewis-dunk",
    name: "Lewis Dunk",
    nationality: "England",
    popularity: 16.6,
    clubs: [
      { club: "Brighton", seasons: ["2019-20", "2020-21", "2021-22", "2022-23", "2023-24", "2024-25", "2025-26"], competition: "GB1" },
    ],
  },
  {
    id: "pascal-gross",
    name: "Pascal Groß",
    nationality: "Germany",
    popularity: 16.3,
    clubs: [
      { club: "Brighton", seasons: ["2019-20", "2020-21", "2021-22", "2022-23", "2023-24"], competition: "GB1" },
    ],
  },

  // Everton — bridges to Tottenham via Richarlison
  {
    id: "dominic-calvert-lewin",
    name: "Dominic Calvert-Lewin",
    nationality: "England",
    popularity: 16.5,
    clubs: [
      { club: "Everton", seasons: ["2019-20", "2020-21", "2021-22", "2022-23", "2023-24", "2024-25"], competition: "GB1" },
    ],
  },
  {
    id: "jordan-pickford",
    name: "Jordan Pickford",
    nationality: "England",
    popularity: 17.1,
    clubs: [
      { club: "Everton", seasons: ["2019-20", "2020-21", "2021-22", "2022-23", "2023-24", "2024-25"], competition: "GB1" },
    ],
  },

  // Leicester — bridges to Tottenham via Maddison, to Chelsea via Kanté/Chilwell
  {
    id: "jamie-vardy",
    name: "Jamie Vardy",
    nationality: "England",
    popularity: 17.7,
    clubs: [
      { club: "Leicester", seasons: ["2019-20", "2020-21", "2021-22", "2022-23", "2023-24"], competition: "GB1" },
    ],
  },
  {
    id: "youri-tielemans",
    name: "Youri Tielemans",
    nationality: "Belgium",
    popularity: 16.4,
    clubs: [
      { club: "Leicester", seasons: ["2019-20", "2020-21", "2021-22", "2022-23"], competition: "GB1" },
      { club: "Aston Villa", seasons: ["2023-24", "2024-25", "2025-26"], competition: "GB1" },
    ],
  },

  // Crystal Palace — bridges to Chelsea via Gallagher
  {
    id: "wilfried-zaha",
    name: "Wilfried Zaha",
    nationality: "Ivory Coast",
    popularity: 16.8,
    clubs: [
      { club: "Crystal Palace", seasons: ["2019-20", "2020-21", "2021-22", "2022-23"], competition: "GB1" },
    ],
  },
  {
    id: "eberechi-eze",
    name: "Eberechi Eze",
    nationality: "England",
    popularity: 17.3,
    clubs: [
      { club: "Crystal Palace", seasons: ["2020-21", "2021-22", "2022-23", "2023-24", "2024-25", "2025-26"], competition: "GB1" },
    ],
  },

  // Wolves — bridges to Liverpool via Jota
  {
    id: "ruben-neves",
    name: "Rúben Neves",
    nationality: "Portugal",
    popularity: 16.7,
    clubs: [
      { club: "Wolverhampton", seasons: ["2019-20", "2020-21", "2021-22", "2022-23"], competition: "GB1" },
    ],
  },
  {
    id: "adama-traore",
    name: "Adama Traoré",
    nationality: "Spain",
    popularity: 16.5,
    clubs: [
      { club: "Wolverhampton", seasons: ["2019-20", "2020-21", "2021-22", "2022-23"], competition: "GB1" },
    ],
  },

  // Brentford — bridges to Arsenal via Raya
  {
    id: "ivan-toney",
    name: "Ivan Toney",
    nationality: "England",
    popularity: 17.0,
    clubs: [
      { club: "Brentford", seasons: ["2021-22", "2022-23", "2023-24", "2024-25"], competition: "GB1" },
    ],
  },
  {
    id: "bryan-mbeumo",
    name: "Bryan Mbeumo",
    nationality: "Cameroon",
    popularity: 17.2,
    clubs: [
      { club: "Brentford", seasons: ["2021-22", "2022-23", "2023-24", "2024-25", "2025-26"], competition: "GB1" },
    ],
  },

  // Newcastle
  {
    id: "alexander-isak",
    name: "Alexander Isak",
    nationality: "Sweden",
    popularity: 17.9,
    clubs: [
      { club: "Newcastle", seasons: ["2022-23", "2023-24", "2024-25", "2025-26"], competition: "GB1" },
    ],
  },
  {
    id: "bruno-guimaraes",
    name: "Bruno Guimarães",
    nationality: "Brazil",
    popularity: 17.4,
    clubs: [
      { club: "Newcastle", seasons: ["2021-22", "2022-23", "2023-24", "2024-25", "2025-26"], competition: "GB1" },
    ],
  },
  {
    id: "kieran-trippier",
    name: "Kieran Trippier",
    nationality: "England",
    popularity: 17.2,
    clubs: [
      { club: "Newcastle", seasons: ["2021-22", "2022-23", "2023-24", "2024-25"], competition: "GB1" },
    ],
  },
  {
    id: "allan-saint-maximin",
    name: "Allan Saint-Maximin",
    nationality: "France",
    popularity: 16.3,
    clubs: [
      { club: "Newcastle", seasons: ["2019-20", "2020-21", "2021-22", "2022-23"], competition: "GB1" },
    ],
  },

  // Southampton — bridges to Arsenal via Ramsdale... but let's add more connections
  {
    id: "james-ward-prowse",
    name: "James Ward-Prowse",
    nationality: "England",
    popularity: 16.6,
    clubs: [
      { club: "Southampton", seasons: ["2019-20", "2020-21", "2021-22", "2022-23"], competition: "GB1" },
      { club: "West Ham", seasons: ["2023-24", "2024-25"], competition: "GB1" },
    ],
  },
];
