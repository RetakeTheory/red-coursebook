// Shared by the offline apps, the website, and its aggregate progress reports.
export const courses = {
  xi:      {name: '习概',   file: 'bank.json',    total: 100, full: false},
  mao:     {name: '毛概',   file: 'mao.json',     total: 340, full: true},
  history: {name: '近代史', file: 'history.json', total: 500, full: true},
  sixiu:   {name: '思修',   file: 'sixiu.json',   total: 278, full: true, sequential: true}
};

// Keep the original unprefixed keys used since version 1.0.
export const coursePrefix = id => id === 'xi' ? '' : id + '_';
