// Writes family.js: the made-up family for the checks, the pictures and the example report. It is not in the app. Run after make.js.
const { writeFileSync } = require('node:fs');
const path = require('node:path');
const { load } = require('./load.js');
const s = require('../src/sense.js');
const { parseData } = require('../src/logic.js');
load().then(({ data }) => {
  data.rules = {
    'kaveristudiollp+': 'work',
    'bluepeaklabs+': 'work',
    'neharao+': 'work',
    'laxmibai-': 'home',
    'rkstores-': 'groceries',
  };
  s.fillFromPicture(data, s.picture(data));
  const loans = {
    'SBI Home Loan': [168, 8.5],
    'LIC HFL': [201, 8.8],
    'HDFC Bank Car Loan': [31, 9.4],
    'Bajaj Finance': [19, 16],
  };
  data.debts.forEach(d => {
    if (loans[d.name]) (([d.left, d.rate] = loans[d.name]), (d.leftFrom = '2027-01'));
    if (/Muthoot/.test(d.name)) {
      d.balance = 450000;
      d.rate = 12;
    }
  });
  Object.assign(data, {
    sample: true,
    assets: [
      { name: 'Home we live in', value: 7800000 },
      { name: 'Second flat, on rent', value: 3600000 },
      { name: 'EPF', value: 1120000 },
      { name: 'Fixed deposit', value: 560000 },
      { name: 'Gold', value: 640000 },
    ],
    policies: [
      {
        name: 'Family health plan',
        kind: 'health',
        cover: 1500000,
        premium: 31800,
        renew: '2027-03-10',
        who: 'Whole family',
      },
      { name: 'Term plan', kind: 'term', cover: 15000000, premium: 24600, renew: '2027-02-05', who: 'Amit' },
      { name: 'Car insurance', kind: 'vehicle', cover: 720000, premium: 14200, renew: '2027-06-18', who: 'Car' },
    ],
    capital: 100000,
    hours: 8,
    household: 6,
    ownsProperty: true,
    goal: 'travel',
    goalAmount: 250000,
    stepUp: true,
    budget: 15000,
    skills: 'Excel, reporting, teaching',
    who: 'Amit and Kavya',
    ideas: [
      'Excel training for teams|4 4 4 3 5 3 5 1',
      'Freelance reporting dashboards|3 3 4 4 4 3 4 2',
      'Template shop|4 2 3 4 5 5 4 2',
      'YouTube tutorials|3 1 4 5 3 5 3 3',
      'Resale of used gadgets|4 4 3 4 2 2 2 4',
    ].map(x => {
      const [name, n] = x.split('|');
      return {
        name,
        scores: Object.fromEntries(
          ['ease', 'speed', 'demand', 'competition', 'margin', 'scale', 'skills', 'risk'].map((k, i) => [
            k,
            +n.split(' ')[i],
          ]),
        ),
      };
    }),
    salary: { role: 'Senior Analyst', industry: 'IT services', years: 14, current: 3000000, target: 3600000 },
  });
  writeFileSync(
    path.join(__dirname, 'family.js'),
    '// Made by samples/build.js: an invented family. Not real people or accounts.\nconst SAMPLE = ' +
      JSON.stringify(parseData(JSON.stringify(data))) +
      ';\n',
  );
});
