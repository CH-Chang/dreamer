const paths = {
  calendar: 'M16 4a8.5 8.5 0 1 0 4 12a7 7 0 0 1 -4 -12',
  explore: 'M12 3.5a8.5 8.5 0 1 0 .1 0M15.5 8l-2 5.5l-5 2.5l2 -5.5Z',
  feed: 'M3 13q4 -7 9 -7t9 7q-4 5 -9 5t-9 -5M12 9q3 3 0 6q-3 -3 0 -6',
  me: 'M12 4a4 4 0 1 0 .1 0M4.5 20q1 -6 7.5 -6t7.5 6',
  login: 'M12 3q4 5 4 8a4 4 0 0 1 -8 0q0 -3 4 -8M9 19h6M10 16v5h4v-5',
  comment: 'M4 5q8 -2 16 0q1 6 0 11q-5 1 -8 1l-5 4v-4q-2 0 -3 -1q-1 -5 0 -11Z',
  message: 'M4 6h16v12H4ZM4 7l8 6.5l8 -6.5',
  attach: 'M8 12l6 -6a3 3 0 0 1 4.5 4.5l-8 8a5 5 0 0 1 -7 -7l7.5 -7.5',
  send: 'M4 12l16 -8l-5 16l-4 -7ZM11 13l9 -9',
  stop: 'M7 7h10v10H7Z',
  image: 'M4 5h16v14H4ZM4 16l5 -5l4 4l3 -3l4 4M15 8.5v1',
  share: 'M12 15V3M8 7l4 -4l4 4M6 11H5v10h14V11h-1',
  open: 'M5 4h9v16H5ZM14 7l5 1v13l-9 -1M8 8h3M8 11h3',
  sound: 'M4 10v4h3l5 4V6L7 10ZM15 9q2 3 0 6M18 7q4 5 0 10',
  mute: 'M4 10v4h3l5 4V6L7 10ZM16 10l4 4M20 10l-4 4',
  back: 'M10 6l-6 6l6 6M4 12h16',
  prev: 'M14.5 6l-6 6l6 6',
  next: 'M9.5 6l6 6l-6 6',
  up: 'M6 15l6 -6l6 6',
  down: 'M6 9l6 6l6 -6',
  close: 'M6 6l12 12M18 6l-12 12',
  plus: 'M12 4q-1 8 0 16M4 12q8 1 16 -1',
  check: 'M5 13l4.5 5q3 -8 9.5 -12',
  eye: 'M3 12q4 -6 9 -6t9 6q-4 6 -9 6t-9 -6M12 9a3 3 0 1 0 .1 0',
  lock: 'M6 11h12v9H6ZM8 11V8q1 -4 4 -4t4 4v3',
  night: 'M17 4a9 9 0 1 0 3 13a7 7 0 0 1 -3 -13',
  nap: 'M4 16h16M7 16a5 5 0 0 1 10 0M12 4v4M4 8l3 3M20 8l-3 3',
  edit: 'M4 20l1.5 -5L16 4.5q2 -1 3.5 .5t.5 3.5L9 18.5ZM14 7l3 3',
  trash: 'M5 7q7 -1 14 0M9 7V4h6v3M7 7l1 13h8l1 -13M10.5 11v5M13.5 11v5',
  search: 'M10.5 4a6.5 6.5 0 1 0 .1 0M15.5 15.5l5 5',
  mic: 'M12 3a3 3 0 0 0 -3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0 -3 -3M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6',
  play: 'M8 5q6 3 11 7q-5 4 -11 7Z',
  pause: 'M9 5v14M15 5v14',
  comic: 'M4 4h7v9H4ZM13 4h7v5h-7ZM13 11h7v9h-7ZM4 15h7v5H4Z',
  video: 'M4 6h16v12H4ZM10 9.5v5l4.5 -2.5Z',
  text: 'M6 5h12M6 10h12M6 15h7',
  history: 'M5 8a8 8 0 1 1 -1 5M5 3v5h5M12 8v4.5l3 2',
  settings: 'M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4M4 12h16',
  more: 'M6 11.5v1M12 11.5v1M18 11.5v1',
}

export type IconName = keyof typeof paths

export const Icon = ({ name }: { name: IconName }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={paths[name]} />
  </svg>
)
