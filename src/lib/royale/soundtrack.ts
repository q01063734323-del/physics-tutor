export const soundtrack = {
  menu: { title: 'Once Upon a Time (loop)', author: 'TAD', license: 'CC0 1.0', page: 'once-upon-a-time-loop', file: 'once-upon-a-time.m4a' },
  arena: { title: 'Hope (Orchestral battle music)', author: 'MintoDog', license: 'CC0 1.0', page: 'hopeorchestral-battle-music', file: 'hope.m4a' },
  win: { title: 'Just a Random Fanfare', author: 'Julie Damsgaard / Spring Spring / Spring Enterprises', license: 'CC0 1.0', page: 'just-a-random-fanfare', file: 'fanfare.m4a' },
  loss: { title: 'Lose Music #1 (variation 1)', author: 'remaxim · commissioned by OpenGameArt', license: 'CC BY-SA 3.0', page: 'lose-music-1', file: 'lose-music-1.m4a' },
} as const;

export type Track = keyof typeof soundtrack;
export const soundtrackPath = '/royale/audio/';
export const soundtrackLicense = (track: Track) => track === 'loss'
  ? 'https://creativecommons.org/licenses/by-sa/3.0/'
  : 'https://creativecommons.org/publicdomain/zero/1.0/';
