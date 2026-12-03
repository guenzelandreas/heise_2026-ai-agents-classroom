// The journal that cases with seed: true start from, as add operations of change_practice_sessions.
// Today in the eval is Thursday 2026-12-03, so last week is 2026-11-23 to 2026-11-29.
export const journal = [
  // This week
  {
    action: 'add',
    date: '2026-12-03',
    start_time: '07:00',
    duration_minutes: 30,
    performance_stars: 3,
    fun_stars: 4,
    note: 'Autumn Leaves, slow tempo',
  },
  { action: 'add', date: '2026-12-01', start_time: '18:30', duration_minutes: 30, performance_stars: 4, fun_stars: 4 },
  // Last week
  {
    action: 'add',
    date: '2026-11-23',
    start_time: '18:00',
    duration_minutes: 45,
    performance_stars: 3,
    fun_stars: 2,
    note: 'II-V-I in all keys',
  },
  { action: 'add', date: '2026-11-24', start_time: '07:30', duration_minutes: 20, fun_stars: 3, note: 'scales' },
  {
    action: 'add',
    date: '2026-11-26',
    start_time: '19:00',
    duration_minutes: 60,
    performance_stars: 4,
    fun_stars: 3,
    note: 'Übung: Giant Steps, half tempo',
  },
  { action: 'add', date: '2026-11-28', start_time: '10:00', duration_minutes: 90, performance_stars: 2, fun_stars: 1 },
  // October
  { action: 'add', date: '2026-10-12', start_time: '18:00', duration_minutes: 40, note: 'Blue Bossa' },
  { action: 'add', date: '2026-10-20', start_time: '07:15', duration_minutes: 15, performance_stars: 5, fun_stars: 5 },
];
