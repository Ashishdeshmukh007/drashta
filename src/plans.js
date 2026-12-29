// Sums and written content for Savings, Leaks, Income map, Side hustle and Salary. No screen code.
const LG = typeof module !== 'undefined' ? require('./logic.js') : { cash, feels, coin };
const inr = LG.cash;
const round100 = n => {
  const step = LG.coin.size < 0.5 ? 10 : 100;
  return Math.floor(n / step) * step;
};

// ---- savings ----
const GOALS = {
  emergency: 'Emergency fund',
  travel: 'Travel',
  investment: 'Investment',
  home: 'Home',
  debt: 'Clear debt',
};
const WITH_AMOUNT = ['travel', 'investment', 'home']; // goals that need their own amount
const ACCOUNTS = [
  [
    'Emergency money',
    'A separate savings account with sweep-in deposit, or a liquid fund',
    'Out within a day, but not on your UPI app',
  ],
  ['Travel', 'A recurring deposit that matures before the trip', 'Fixed date, fixed amount'],
  ['Investment', 'A SIP in your own name; PPF or NPS for retirement', 'Long term, 5 years or more'],
  ['Home', 'Fixed or recurring deposit while the date is near', 'Do not risk a down payment in shares'],
  ['Debt', 'A standing instruction to the loan, the day after salary', 'Check for prepayment charges first'],
];
const RULES = [
  'Move the money the day after salary comes, before you can spend it.',
  'Keep emergency money in another bank, with no card and no UPI.',
  'Use it only for job loss, health, or an urgent repair. A sale is not an emergency.',
  'Wait 48 hours before any withdrawal and tell your partner.',
  'If you use it, refill it before any other goal.',
];

// debtPay = EMIs and minimums, committed = money already promised elsewhere (safe to spend, SIPs), goal = the user's own goal:
// it comes after three months of safety money and before six, and never shares a rupee with them.
// wait = months in which loans need this money first. In those months: early = what is still left for saving, or null = save only until one month of costs is there.
function savingsPlan({ income, fixed, debtPay, committed = 0, saved, stepUp, wait = 0, early = null, goal = 0 }) {
  const spare = Math.max(income - fixed - debtPay - committed, 0),
    needs = fixed + debtPay;
  const speeds = [
    ['small', 'Small', 10, 0.5],
    ['moderate', 'Moderate', 20, 0.8],
    ['aggressive', 'Aggressive', 35, 1],
  ].map(([key, name, pct, part]) => {
    const monthly = round100(Math.min((income * pct) / 100, spare * part)); // part: so the three stay three when little is spare
    const path = [saved];
    let now = monthly;
    // shortcut: 3 years ahead, no interest counted, so nothing here promises a return.
    for (let month = 1; month <= 36; month++) {
      const n = month - wait,
        had = path[month - 1];
      if (stepUp && n > 1 && (n - 1) % 6 === 0) now = Math.min(round100(now * 1.1), spare);
      path.push(had + (n > 0 ? now : early === null ? (had < needs ? now : 0) : Math.min(now, early)));
    }
    const reach = target => {
      const i = path.findIndex(v => v >= target);
      return i < 0 ? null : i;
    };
    return { key, name, pct, part, monthly, path, reach, capped: (income * pct) / 100 > spare * part };
  });
  const { monthly } = speeds[1];
  return {
    spare,
    speeds,
    recommended: { monthly, pct: income ? Math.round((monthly / income) * 100) : 0 },
    targets: { starter: needs, three: 3 * needs, main: 3 * needs + goal, six: 6 * needs + goal },
  };
}

// How full each step of the savings ladder is. The money fills them in order, so no rupee stands on two steps.
function ladder(cash, needs, goal) {
  const three = 3 * needs,
    rest = Math.max(cash - three - goal, 0),
    part = (have, want) => (want > 0 ? Math.min(Math.max(have / want, 0), 1) : 0);
  return {
    starter: part(cash, needs),
    three: part(cash, three),
    main: part(cash - three, goal),
    six: part(Math.min(cash, three) + rest, 6 * needs),
  };
}

// ---- spending leaks ----
// cut = share of the spend that can usually go; effort and impact on life run 1 (low) to 3 (high).
const CATEGORIES = {
  home: {
    name: 'Rent and home',
    cut: 0,
    effort: 3,
    impact: 3,
    tip: '',
    match:
      /\brent\b|landlord|society|socy|\bchs\b|maintenance|nobroker|home rent|\bmiete\b|\bhuur\b|hausgeld|\bloyer\b|\balquiler\b|\baffitto\b/i,
  },
  help: {
    name: 'House help and repairs',
    cut: 0,
    effort: 3,
    impact: 2,
    tip: '',
    match:
      /\bmaid\b|house ?help|hardware|plumb|electrician|carpent|\bpaint|urban ?(company|clap)|\bcook\b|\bdriver\b|laundry|dry ?clean|\bpress ?wala|repair(?!.*(car|bike))|pest|handwerker|cleaning|reinigung/i,
  },
  groceries: {
    name: 'Groceries',
    cut: 0,
    effort: 3,
    impact: 3,
    tip: '',
    match:
      /grocer|d[- ]?mart|big ?basket|blinkit|zepto|instamart|kirana|\bmilk|dairy|vegetable|\bfruit|reliance (fresh|smart)|spencer|super ?mar|provision|general st|\bflour|chakki|\bmart\b|\bdudh|\brewe\b|edeka|\baldi\b|\blidl\b|kaufland|netto marken|\brossmann|dm[- ]drogerie|carrefour|auchan|monoprix|leclerc|intermarch|albert heijn|delhaize|mercadona|esselunga|\bmigros\b|\bspar\b|biedronka|\bica (super|kvantum|nära|maxi)|\btesco\b|sainsbury|\basda\b|morrisons|waitrose|\bwalmart|\bkroger\b|whole ?foods|trader joe|costco/i,
  },
  kids: {
    name: 'School and kids',
    cut: 0,
    effort: 3,
    impact: 3,
    tip: '',
    match:
      /school|tuition|college|vidya|academy|\bkids?\b|toys|creche|daycare|kindergarten|\bkita\b|nursery|childcare|kinderopvang/i,
  },
  health: {
    name: 'Health',
    cut: 0,
    effort: 3,
    impact: 3,
    tip: '',
    match:
      /hospital|pharma|medic|apollo|\b1mg\b|clinic|diagnos|doctor|dental|\bdr\.? [a-z]{3,}|pharmeasy|\bdrug|chemist|\bhos(p|$)|\beye\b|\bscan|\bx-?ray|patholog|apotheke|apotheek|pharmacie|farmacia|\barzt|zahnarzt|krankenhaus|tandarts|huisarts|walgreens|\bcvs\b/i,
  },
  care: {
    name: 'Salon and personal care',
    cut: 20,
    effort: 2,
    impact: 2,
    tip: 'Stretch the gap between visits by a week or two.',
    match: /salon|\bspa\b|parlou?r|barber|\bhair|beauty|cosmetic|friseur|kapper/i,
  },
  learning: {
    name: 'Courses and books',
    cut: 0,
    effort: 2,
    impact: 3,
    tip: '',
    match: /udemy|coursera|byju|unacademy|\bcourse|\bbooks?\b|stationer|kindle|training|\bexam\b/i,
  },
  pets: {
    name: 'Pets',
    cut: 0,
    effort: 3,
    impact: 3,
    tip: '',
    match: /\bpets?\b|\bvet\b|veterin|heads up for tails|supertails|dog food|cat food|fressnapf|tierarzt|petsmart/i,
  },
  family: {
    name: 'Family support',
    cut: 0,
    effort: 3,
    impact: 3,
    tip: '',
    match: /parent|\bmom\b|\bmum\b|\bdad\b|\bpapa\b|mummy|family/i,
  },
  tax: {
    name: 'Tax',
    cut: 0,
    effort: 3,
    impact: 3,
    tip: '',
    match:
      /income ?tax|advance ?tax|\btds\b|\bgst\b|cbdt|property tax|finanzamt|belasting|\bhmrc\b|\birs\b|council tax|steuerkasse|\bimp[oô]ts?\b/i,
  },
  official: {
    name: 'Government, fines and legal',
    cut: 0,
    effort: 3,
    impact: 2,
    tip: '',
    match:
      /passport|\bvisa (fee|appl)|\bvfs\b|stamp ?duty|registrat|notary|advocate|lawyer|legal|\bcourt\b|challan|municipal/i,
  },
  insurance: {
    name: 'Insurance',
    cut: 10,
    effort: 2,
    impact: 1,
    tip: 'Compare prices at renewal. Never drop cover you need.',
    match:
      /insur|premium|policy|\blic\b|hdfc ?standard|hdfc ?life|sbi ?life|max ?life|icici ?pru|star ?health|versicherung|verzekering|assurance|assicuraz|allianz|\baxa\b|krankenkasse|zorgverz|mutuelle/i,
  },
  subscriptions: {
    name: 'Subscriptions',
    cut: 50,
    effort: 1,
    impact: 1,
    tip: 'Cancel anything not opened in 30 days. Share a family plan.',
    match:
      /netflix|prime ?video|amazon prime|spotify|youtube|hotstar|subscription|icloud|google one|google pla|playstore|app ?store|\bapple\b|\bgym\b|cult|\bott\b|membership|sony ?liv|zee5|audible|linkedin|chatgpt|openai|claude|disney|\bdazn\b|deezer|\bhbo\b|patreon/i,
  },
  delivery: {
    name: 'Food delivery and eating out',
    cut: 50,
    effort: 2,
    impact: 2,
    tip: 'Set two delivery days a week. Delete the saved card.',
    match:
      /swiggy|zomato|food delivery|eating out|restaurant|dining|pizza|domino|mcdonald|\bkfc\b|\bcafe\b|barbeque|biryani|eatclub|\bsnac|\bswee(ts?|$)|wade?wa|vada ?pav|cater|misal|dhaba|bikaner|\bfoods?\b|kitchen|ice ?cream|tiffin|chaat|bhojnalay|upahar|uber ?\*? ?eats|deliveroo|just ?eat|lieferando|thuisbezorgd|\bglovo|\bwolt\b|doordash|grubhub|starbucks|burger king|\bsubway\b/i,
  },
  clothes: {
    name: 'Clothes and shoes',
    cut: 30,
    effort: 2,
    impact: 2,
    tip: 'Buy one good thing, not three cheap ones. Wait for the sale.',
    match:
      /clothes|garment|fashion|myntra|\bajio\b|\bzara\b|\bh ?& ?m\b|westside|pantaloon|manyavar|arvind lif|\bbata\b|\bshoes?\b|footwear|\bnike\b|adidas|primark|zalando|uniqlo|reliance trend|tailor|textile|saree|\bc ?& ?a\b|\basos\b|\bshein\b/i,
  },
  gadgets: {
    name: 'Electronics and appliances',
    cut: 20,
    effort: 2,
    impact: 2,
    tip: 'Repair first. If you must buy, compare three prices.',
    match:
      /gadget|\bcroma\b|vijay sales|reliance digital|electronics|media ?markt|\bcurrys\b|best ?buy|appliance|laptop|computer/i,
  },
  homethings: {
    name: 'Furniture and home things',
    cut: 20,
    effort: 2,
    impact: 2,
    tip: 'Measure, sleep on it, then buy.',
    match:
      /furnitur|\bikea\b|pepperfry|urban ladder|home ?(centre|center|town)|mattress|curtain|utensil|hornbach|\bbauhaus\b|leroy merlin|home depot|wayfair/i,
  },
  fitness: {
    name: 'Sports and fitness',
    cut: 10,
    effort: 2,
    impact: 3,
    tip: 'Pay by the month until the habit is real.',
    match:
      /decathlon|\bsports?\b|\byoga\b|swimming|badminton|cricket|\bturf\b|fitness|\bmcfit\b|basic[- ]?fit|puregym|fitness ?first/i,
  },
  impulse: {
    name: 'Online and other shopping',
    cut: 40,
    effort: 2,
    impact: 2,
    tip: 'Put it in the cart and wait 48 hours.',
    match:
      /amazon|amzn|flipkart|shopping|impulse|meesho|nykaa|lifestyle|tanishq|\bebay\b|\betsy\b|aliexpress|\btemu\b|\bbol\.com/i,
  },
  bills: {
    name: 'Phone, internet and TV',
    cut: 20,
    effort: 2,
    impact: 1,
    tip: 'Compare plans once a year and drop unused add-ons.',
    match:
      /mobile|\bphone\b|broadband|internet|\bwi-?fi\b|recharge|\bdth\b|\b(my)?jio\b|airtel|\bvi\b|vodafone|\bact fib|tata ?play|telekom|\bo2\b|\bkpn\b|\bziggo\b|proximus|swisscom|movistar|bouygues|verizon|t-mobile|comcast|xfinity|rundfunk|tv licen[cs]e/i,
  },
  fees: {
    name: 'Bank fees and interest',
    cut: 90,
    effort: 1,
    impact: 1,
    tip: 'Pay card bills in full by auto-debit. Ask the bank to reverse charges.',
    match:
      /\bfees?\b|charges?\b|penalty|\blate\b|\binterest\b|\brtn\b|bounce|min(imum)? bal|kontof(ü|ue)hrung|geb(ü|ue)hr|overdraft|sollzins|bankkosten/i,
  },
  energy: {
    name: 'Electricity, gas and water',
    cut: 15,
    effort: 2,
    impact: 1,
    tip: 'AC at 25°, geyser timer, switch off standby.',
    match:
      /electric|msedcl|mahavitaran|bescom|tata power|adani e|power bill|\bgas\b|cylinder|\bwater\b|energy|torrent power|vattenfall|\be\.on\b|\benel\b|\bengie\b|\bedf\b|eneco|\bessent\b|stadtwerke|\bstrom|\benbw\b|iberdrola|endesa|thames water/i,
  },
  transport: {
    name: 'Fuel and travel to work',
    cut: 20,
    effort: 3,
    impact: 2,
    tip: 'Pool, use the metro twice a week, plan trips together.',
    match:
      /\buber\b|\bola\b|rapido|\bcabs?\b|taxi|petrol|diesel|\bfuel\b|parking|\btoll\b|metro|fastag|\bhpcl?\b|\bbpcl?\b|\biocl?\b|indian ?oil|bharat pet|hindustan pet|\bshell\b|\brbml|\bauto\b|\bdb (bahn|vertrieb)|\bns reizigers|\btfl\b|\blyft\b|\baral\b|\besso\b|totalenergies|deutsche bahn|\bbvg\b|\bmvg\b|\bsncf\b|\bratp\b|\bov[- ]chip|trainline|flixbus|tankstelle/i,
  },
  vehicle: {
    name: 'Vehicle service and repairs',
    cut: 10,
    effort: 2,
    impact: 2,
    tip: 'Get a second quote before a big repair.',
    match:
      /\btyres?\b|\bhonda\b|\bmotors?\b|garage|\bautomobiles?\b|\bautos\b|car wash|car service|bike service|\bpuc\b/i,
  },
  travel: {
    name: 'Trips and holidays',
    cut: 30,
    effort: 2,
    impact: 3,
    tip: 'Book early and travel outside school holidays.',
    match:
      /makemytrip|\birctc\b|indigo|airbnb|\boyo\b|goibibo|hotel|booking\.?com|\bflight|airline|air ?india|vistara|akasa|\btrip\b|holiday|cleartrip|yatra|ryanair|easyjet|expedia|resort|lufthansa|eurowings|\bklm\b|\btui\b|hostel|marriott|hilton/i,
  },
  gifts: {
    name: 'Gifts, weddings and festivals',
    cut: 20,
    effort: 2,
    impact: 3,
    tip: 'Decide the amount before the season starts.',
    match: /\bgifts?\b|wedding|shaadi|birthday|diwali|rakhi|festival|florist|\bferns/i,
  },
  giving: {
    name: 'Donations and prayer',
    cut: 0,
    effort: 3,
    impact: 3,
    tip: '',
    match:
      /donat|temple|mandir|\btrust\b|charit|\bngo\b|church|masjid|gurudwara|sansthan|unicef|ketto|milaap|spende|red cross|\bwwf\b/i,
  },
  habits: {
    name: 'Alcohol, tobacco and lottery',
    cut: 50,
    effort: 3,
    impact: 1,
    tip: 'Halve it first. That is easier than stopping in one day.',
    match:
      /\bwines?\b|liquor|\bbeer\b|\bbar\b|cigarette|tobacco|\bpaan\b|lottery|\bbet(ting)?\b|dream11|rummy|casino|\blotto\b|bet365|\btabak/i,
  },
  entertainment: {
    name: 'Movies, parties and fun',
    cut: 30,
    effort: 2,
    impact: 3,
    tip: 'Keep one treat you love, drop the ones you just drift into.',
    match:
      /movie|cinema|\bpvr\b|inox|bookmyshow|bigtree|\bparty|\bdrinks|\bgames?\b|outing|concert|theat(re|er)|museum|\bkino\b|eventim|ticketmaster|playstation|nintendo|\bxbox\b|\bsteam ?(games|purchase)/i,
  },
  small: {
    name: 'Small daily spends',
    cut: 40,
    effort: 2,
    impact: 2,
    tip: 'Give yourself a weekly cash amount for these.',
    match: /\btea\b|coffee|chai|snack|juice|bakery|daily|b(ä|ae)ckerei|boulangerie/i,
  },
  business: {
    name: 'Business and work costs',
    cut: 0,
    effort: 2,
    impact: 2,
    tip: '',
    match: /office|cowork|\bhosting\b|godaddy|\baws\b|google ads|facebook ads|courier|\bvendor/i,
  },
  lent: { name: 'Lent to someone', cut: 0, effort: 2, impact: 2, tip: '', match: /\blent\b|hand ?loan|\budhar\b/i },
  shops: { name: 'Local shops and stalls', cut: 0, effort: 2, impact: 2, tip: '', match: /$^/ },
  cash: {
    name: 'Cash taken out',
    cut: 0,
    effort: 2,
    impact: 2,
    tip: '',
    match:
      /\batm\b|\batw\b|\bnwd\b|\beaw\b|cash w|\bcash\b|geldautomat|bargeld|geldopname|\bretrait\b|cash machine|cashpoint/i,
  },
  cardbill: { name: 'Card bill, not opened up', cut: 0, effort: 2, impact: 1, tip: '', match: /$^/ },
  essential: { name: 'Other must-pay', cut: 0, effort: 3, impact: 3, tip: '', match: /\bemi\b|\bloan\b|\bsip\b/i },
  other: {
    name: 'Other people and shops',
    cut: 0,
    effort: 2,
    impact: 2,
    tip: 'Ask: would I buy this again today?',
    match: /$^/,
  },
};
// Things a home cannot skip next month. The rest is what "safe to spend" covers.
const MUST = [
  'home',
  'help',
  'groceries',
  'kids',
  'health',
  'family',
  'pets',
  'tax',
  'official',
  'insurance',
  'bills',
  'energy',
  'business',
  'essential',
];
// Names the user adds. Up to 20, stored as own1, own2, ...
function nameOwn(names) {
  Object.keys(CATEGORIES)
    .filter(k => /^own\d/.test(k))
    .forEach(k => delete CATEGORIES[k]);
  names.forEach((name, i) => {
    CATEGORIES[`own${i + 1}`] = {
      name: name.replace(/[&<>"']/g, ''),
      cut: 0,
      effort: 2,
      impact: 2,
      tip: '',
      match: /$^/,
    };
  });
}

// ---- everything a person can own (or owe without an EMI) ----
// [name, group, guess from the name]
const ASSETS = {
  cash: ['Cash at home', 'Cash and bank', /\bcash\b/i],
  bank: ['Bank account not in a file', 'Cash and bank', /savings? a|current a|bank bal/i],
  wallet: ['Wallet or prepaid card', 'Cash and bank', /wallet|paytm|prepaid|sodexo|pluxee/i],
  broker: ['Money with a broker or trading app', 'Cash and bank', /broker|trading (a|bal)/i],
  forex: ['Foreign money or travel card', 'Cash and bank', /forex|foreign (cash|money|curr)|travel card/i],
  fd: ['Fixed deposit', 'Deposits', /fixed dep|\bfd\b|term dep/i],
  rd: ['Recurring deposit', 'Deposits', /recurring|\brd\b/i],
  post: ['Post office, NSC, KVP, SCSS', 'Deposits', /post office|\bnsc\b|\bkvp\b|\bscss\b|kisan/i],
  chit: ['Chit fund or committee', 'Deposits', /\bchit|bhishi|committee/i],
  epf: ['EPF, gratuity or company pension', 'Retirement', /\be?pf\b|provident|gratuity|superann/i],
  ppf: ['PPF', 'Retirement', /\bppf\b/i],
  nps: ['NPS or other pension', 'Retirement', /\bnps\b|pension|401|\bira\b|annuity/i],
  ssy: ['Sukanya Samriddhi', 'Retirement', /sukanya|\bssy\b/i],
  fund: ['Mutual fund', 'Funds and shares', /mutual|\bfund\b|\bsip\b/i],
  etf: ['ETF', 'Funds and shares', /\betfs?\b|\bbees\b/i],
  shares: ['Shares', 'Funds and shares', /shares?\b|stocks?\b|equity|demat/i],
  abroad: ['Foreign shares or funds', 'Funds and shares', /\bus (stock|share)|foreign|nasdaq|vested|indmoney/i],
  esop: ['Company shares (ESOP, RSU)', 'Funds and shares', /\besops?\b|\brsus?\b|\bespp\b/i],
  bonds: ['Bonds and debentures', 'Funds and shares', /bond|debenture|\bncd\b|g-?sec|t-?bill|treasury/i],
  pms: ['PMS or AIF', 'Funds and shares', /\bpms\b|\baif\b/i],
  reit: ['REIT or InvIT', 'Funds and shares', /\breits?\b|\binvits?\b/i],
  crypto: ['Crypto', 'Funds and shares', /crypto|bitcoin|\bbtc\b|ethereum|\beth\b/i],
  lending: ['Peer-to-peer lending', 'Funds and shares', /\bp2p\b|peer/i],
  startup: ['Start-up or unlisted shares', 'Funds and shares', /start-?up|unlisted|\bangel\b/i],
  otherinv: ['Another investment', 'Funds and shares', /$^/],
  gold: ['Gold and jewellery', 'Gold and silver', /gold|jewel/i],
  sgb: ['Gold bonds (SGB) or digital gold', 'Gold and silver', /\bsgb\b|sovereign|digital gold/i],
  silver: ['Silver', 'Gold and silver', /silver/i],
  home: ['House or flat', 'Property', /home|house|flat|apartment|\bvilla\b/i],
  land: ['Land or plot', 'Property', /land|plot|farm/i],
  shop: ['Shop or office', 'Property', /shop|office|commercial|godown/i],
  part: ['Part-owned property', 'Property', /fraction|part.?owned/i],
  policy: [
    'Insurance policy with a value (LIC, ULIP)',
    'Other things of value',
    /\blic\b|ulip|endowment|policy|surrender/i,
  ],
  lent: ['Money I lent, to come back', 'Other things of value', /\blent\b|loan to|to receive/i],
  deposit: ['Deposit I paid (rent, school)', 'Other things of value', /deposit/i],
  business: ['Share in a business', 'Other things of value', /business|partnership|\bfirm\b/i],
  vehicle: ['Car or bike', 'Other things of value', /\bcar\b|bike|scooter|vehicle/i],
  valuables: ['Art, watches, other valuables', 'Other things of value', /\bart\b|watch|antique|collect|painting/i],
  refund: ['Refund or claim to come', 'Other things of value', /refund|claim|reimburse/i],
  other: ['Something else', 'Other things of value', /$^/],
  owetax: ['Tax to pay', 'You owe', /tax (to pay|due)/i],
  oweperson: ['Borrowed from family or friend', 'You owe', /borrowed|owe /i],
  owedeposit: ['Deposit to give back', 'You owe', /give back/i],
  owebill: ['Unpaid bill', 'You owe', /unpaid|bill due/i],
};
// Specific words first: "gold bonds" is not a bond and "deposit" alone is not a fixed deposit.
const GUESS_FIRST = [
  'owetax',
  'oweperson',
  'owedeposit',
  'owebill',
  'ppf',
  'ssy',
  'sgb',
  'nps',
  'epf',
  'esop',
  'reit',
  'etf',
  'abroad',
  'rd',
  'fd',
  'post',
  'land',
  'vehicle',
  'broker',
  'forex',
  'startup',
  'part',
];
const INDIA_ONLY = ['ppf', 'ssy']; // shown to others only if they already have one
const guessAsset = name => [...GUESS_FIRST, ...Object.keys(ASSETS)].find(k => ASSETS[k][2].test(name)) || 'other';
const assetType = a => (ASSETS[a.type] ? a.type : guessAsset(a.name));
const READY = ['cash', 'bank', 'wallet']; // can be spent today, so it counts as safety money
// Which fill-in table a thing belongs to.
const tableOf = type =>
  ({ Property: 'things', 'Other things of value': 'things', 'You owe': 'owe' })[ASSETS[type][1]] || 'invest';
const COVERS = {
  health: 'Health',
  term: 'Life, pays only on death (term)',
  life: 'Life with savings (LIC, ULIP)',
  illness: 'Critical illness',
  accident: 'Accident',
  vehicle: 'Car or bike',
  home: 'Home',
  travel: 'Travel',
  other: 'Something else',
};

// Life cover for each person, because only that person's policy pays: what is left after every loan, and how many years of must-pay costs that is.
const lifeCovers = (policies, owed, must) =>
  Object.values(
    Object.groupBy(
      policies.filter(p => ['term', 'life'].includes(p.kind)),
      p => p.who.trim().toLowerCase(),
    ),
  ).map(l => {
    const cover = l.reduce((s, p) => s + p.cover, 0),
      left = cover - owed;
    return { who: l[0].who, cover, left, years: must ? left / must / 12 : 0 };
  });
// How long money lasts, rounded the usual way, so a calculator gives the same.
const lasting = n => (n >= 24 ? `${Math.round(n / 1.2) / 10} years` : `${(Math.round(n * 10) / 10).toFixed(1)} months`);
const howLong = years =>
  years < 1 ? `${Math.floor(years * 12)} months` : `${Math.floor(years)} year${Math.floor(years) === 1 ? '' : 's'}`;
const NOT_INVESTED = ['Cash and bank', 'Other things of value', 'You owe'];

// The first match wins, so 'school fees' is not a bank fee and 'LIC premium' is not shopping.
const guessCategory = name => Object.keys(CATEGORIES).find(k => CATEGORIES[k].match.test(name)) || 'other';

// Each line becomes a spend or comes back in `missed`, so nothing disappears quietly.
function parseExpenses(text) {
  const rows = [],
    missed = [],
    { readMoney: money } = typeof module !== 'undefined' ? require('./read.js') : { readMoney };
  String(text)
    .replace(/(\d)[ \u00a0\u202f](?=\d{3}[.,]\d{1,2}(?!\d))/g, '$1')
    .split('\n')
    .map(l => l.trim())
    .filter(Boolean)
    .slice(0, 200)
    .forEach(line => {
      const yearly = /\b(year(ly)?|annual(ly)?|p\.?a\.?)\b/i.test(line),
        quarterly = /\bquarter(ly)?\b/i.test(line);
      const numbers = [
        ...line.matchAll(/(?<![\w@.])(?:[₹€$£¥]|rs\.?\s?|inr\s?)?(\d(?:[\d,.’']*\d)?)(?![\w@%/-])/gi),
      ].filter(m => !/^\d{9,}$/.test(m[1]) && money(m[1]));
      const m = numbers.find(x => /[.,]\d\d$/.test(x[1])) || numbers.at(-1);
      const amount = m ? money(m[1]).n : 0;
      const name =
        m &&
        (line.slice(0, m.index) + ' ' + line.slice(m.index + m[0].length))
          .replace(
            /\b(year(ly)?|annual(ly)?|quarter(ly)?|per month|monthly|dr|cr)\b\.?|\d{1,2}[/-]\d{1,2}([/-]\d{2,4})?|@\w+|\b(upi|pos|neft|imps)\b/gi,
            ' ',
          )
          .replace(/[-–:=/₹€$£¥]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
      if (!name || !(amount > 0)) return missed.push(line);
      rows.push({
        name: name.slice(0, 80),
        spend: Math.round((amount / (yearly ? 12 : quarterly ? 3 : 1)) * 100) / 100,
        category: guessCategory(name),
      });
    });
  return { rows, missed };
}

function rankLeaks(rows) {
  const list = rows
    .map(r => {
      const c = CATEGORIES[r.category] || CATEGORIES.other;
      return { ...r, ...c, name: r.name, label: c.name, saving: Math.round((r.spend * c.cut) / 100) };
    })
    .filter(r => r.saving > 0)
    .sort((a, b) => b.saving / (b.effort * b.impact) - a.saving / (a.effort * a.impact));
  list.forEach((r, i) => {
    r.priority = i < Math.ceil(list.length / 3) ? 'High' : i < Math.ceil((list.length * 2) / 3) ? 'Medium' : 'Low';
  });
  return list;
}

// ---- income streams ----
// Costs, months and hours are rough planning figures, not quotes.
const STREAMS = [
  {
    key: 'salary',
    name: 'Grow your salary',
    what: 'A raise, a better job or a paid certificate',
    difficulty: 2,
    cost: 0,
    months: 6,
    risk: 'Low',
    scale: 2,
    hours: 3,
    steps: ['List 3 wins with numbers', 'Check market pay', 'Ask for a review'],
  },
  {
    key: 'services',
    name: 'Freelance services',
    what: 'Sell the skill you already use at work (check your job contract first)',
    difficulty: 2,
    cost: 5000,
    months: 2,
    risk: 'Low',
    scale: 3,
    hours: 6,
    steps: ['Write one clear offer', 'Ask 10 people you know', 'Deliver one paid job'],
  },
  {
    key: 'investments',
    name: 'Investments (SIP)',
    what: 'Monthly index or flexi-cap fund; grows over years, not monthly pay',
    difficulty: 1,
    cost: 1000,
    months: 12,
    risk: 'Medium',
    scale: 4,
    hours: 0.5,
    steps: ['Finish emergency fund', 'Start a small SIP', 'Raise it each year'],
  },
  {
    key: 'digital',
    name: 'Digital product',
    what: 'A template, short course or guide you make once and sell many times',
    difficulty: 3,
    cost: 10000,
    months: 4,
    risk: 'Medium',
    scale: 5,
    hours: 6,
    steps: ['Pre-sell to 10 people', 'Build the smallest version', 'Publish and collect feedback'],
  },
  {
    key: 'affiliate',
    name: 'Affiliate marketing',
    what: 'Honest reviews with referral links, on a topic you know',
    difficulty: 3,
    cost: 5000,
    months: 6,
    risk: 'Medium',
    scale: 4,
    hours: 5,
    steps: ['Pick one narrow topic', 'Publish 12 useful posts', 'Add only products you use'],
  },
  {
    key: 'dividends',
    name: 'Dividends',
    what: 'Shares or funds that pay out; yields are small, so it needs large capital',
    difficulty: 1,
    cost: 100000,
    months: 12,
    risk: 'Medium',
    scale: 3,
    hours: 0.5,
    steps: ['Learn tax on dividends', 'Choose a diversified fund', 'Reinvest at first'],
  },
  {
    key: 'rental',
    name: 'Rental income',
    what: 'Rent from a flat, room or parking you own',
    difficulty: 4,
    cost: 500000,
    months: 6,
    risk: 'Medium',
    scale: 2,
    hours: 2,
    steps: ['Check local rent', 'Fix and list', 'Police verification and agreement'],
  },
];
const START_MONTHS = [1, 2, 3, 5, 7, 9, 11];

function planStreams(capital, hours, ownsProperty) {
  const weight = s =>
    (s.fits ? 0 : 100) +
    s.difficulty * 3 +
    s.months +
    ['Low', 'Medium', 'High'].indexOf(s.risk) * 3 +
    s.cost / LG.feels(100000);
  return STREAMS.map(s => {
    const own = {
      ...s,
      cost: LG.feels(s.cost),
      ...(s.key === 'rental' && ownsProperty ? { cost: LG.feels(25000), months: 2, difficulty: 2 } : {}),
    };
    return {
      ...own,
      fits: capital >= own.cost && hours >= own.hours,
      lack: { money: Math.max(own.cost - capital, 0), hours: Math.max(own.hours - hours, 0) },
    };
  })
    .sort((a, b) => weight(a) - weight(b))
    .map((s, i) => ({ ...s, order: i + 1, start: START_MONTHS[i] }));
}

// Twelve months, each with the steps to do in it. A step moves on one month at a time; what does not fit yet becomes "get ready".
function roadmap(streams) {
  const months = Array.from({ length: 12 }, () => []);
  streams.forEach(s => {
    if (!s.fits)
      return months[s.start - 1].push({
        key: `road-${s.key}-ready`,
        name: s.name,
        text: [
          s.lack.money && `save ${inr(s.lack.money)} more for it`,
          s.lack.hours && `free ${s.lack.hours} more hours a week`,
        ]
          .filter(Boolean)
          .join(' and '),
      });
    s.steps.forEach((text, k) =>
      months[Math.min(s.start + k, 12) - 1].push({ key: `road-${s.key}-${k}`, name: s.name, text }),
    );
  });
  return months;
}

const RESILIENCE = [
  ['fund', 'Emergency fund covers 6 months'],
  ['term', 'Term life insurance in place'],
  ['health', 'Health cover that does not end with the job'],
  ['nominee', 'Nominee on every account and policy'],
  ['second', 'A second income, any size'],
  ['skill', 'One new skill this year'],
  ['costly', 'No debt above 15% interest'],
  ['papers', 'Family knows where the papers are'],
  ['cv', 'CV updated, 5 recruiters you can call'],
  ['auto', 'Savings move by themselves'],
];

// ---- side hustle ----
const CRITERIA = [
  ['ease', 'Easy to start'],
  ['speed', 'Fast first money'],
  ['demand', 'Demand'],
  ['competition', 'Competition'],
  ['margin', 'Profit margin'],
  ['scale', 'Can grow'],
  ['skills', 'Fits your skills'],
  ['risk', 'Risk'],
];
const REVERSED = ['competition', 'risk'];
const better = (scores, key) => (REVERSED.includes(key) ? 6 - scores[key] : scores[key]);
const rankIdeas = ideas =>
  ideas
    .map((idea, index) => ({ ...idea, index, total: CRITERIA.reduce((sum, [k]) => sum + better(idea.scores, k), 0) }))
    .sort((a, b) => b.total - a.total);

function launchPlan(name, hours, budget) {
  return [
    [
      'Days 1 to 7: prove someone wants it',
      [
        `Write one sentence: who ${name} helps and with what`,
        'Talk to 10 likely buyers; write down their words',
        'Find 3 people already selling it and their price',
      ],
    ],
    [
      'Days 8 to 14: make the offer',
      [
        'Set one package and one price',
        `Make the smallest sample you can show (spend under ${inr(budget * 0.3)})`,
        'Set up a way to take payment',
      ],
    ],
    [
      'Days 15 to 21: ask for money',
      [
        'Message 20 people with the offer',
        'Offer a founder price to the first 3',
        `Block ${Math.max(Math.round(hours), 1)} hours this week only for selling`,
      ],
    ],
    [
      'Days 22 to 30: deliver and decide',
      [
        'Deliver the first order well',
        'Ask for a review and one referral',
        'Continue only if at least one person paid',
      ],
    ],
  ];
}

// ---- salary ----
const ALTERNATIVES = [
  'One-time joining or performance bonus',
  'Two remote days a week',
  'Paid certification or training budget',
  'Extra paid leave',
  'Stock or long-term incentive',
  'A written salary review in 90 days with clear targets',
];
const RESEARCH = [
  'Pay for your title and city on AmbitionBox and Glassdoor',
  'Job ads that show a pay range, on Naukri and LinkedIn',
  'Ask 2 recruiters what they are placing people at',
  'Ask 2 peers you trust',
  'Your own results in numbers: money saved, risk removed, people led',
];
const PRACTICE = [
  [10, 'Write your target, your lowest yes and your walk-away point'],
  [10, 'Note 3 wins with numbers'],
  [15, 'Say the opening aloud 5 times and record it'],
  [15, 'Partner plays the manager and throws every objection'],
  [5, 'Practise staying silent for 5 seconds after you ask'],
  [5, 'Listen to the recording and fix one thing'],
];

function salaryScripts(s) {
  const role = s.role || '[your role]',
    industry = s.industry || '[your industry]';
  const years = s.years ? `${s.years} years` : '[number] years';
  const now = s.current ? inr(s.current) : '[current pay]',
    want = s.target ? inr(s.target) : '[target pay]';
  return {
    raise: {
      title: 'Ask for a raise',
      argument: `My work as ${role} has grown. Pay should match the value and the market.`,
      lines: [
        ['Open', 'I would like 20 minutes to talk about my role and pay.'],
        ['Your case', `I have ${years} in ${industry}. This year I [win 1 with a number] and [win 2].`],
        ['Ask', `Based on this and market pay, I am asking to move from ${now} to ${want}.`],
        ['Then', 'Stop talking. Wait for the answer.'],
      ],
      objections: [
        [
          'It is not the review cycle.',
          'I understand. Can we agree the amount now and apply it at the cycle, with the date in writing?',
        ],
        ['Others at your level earn this.', 'I am asking on my results. Which result would justify the higher figure?'],
        ['You need to do more first.', 'Happy to. What exactly, by when, and will that release the raise?'],
      ],
    },
    counter: {
      title: 'Counter an offer',
      argument: `I want to join. ${want} matches what this ${role} role needs.`,
      lines: [
        ['Open', 'Thank you. I am excited about the role and the team.'],
        ['Your case', `With ${years} in ${industry}, I can deliver [first 90 day result].`],
        ['Ask', `If you can reach ${want}, I am ready to accept.`],
        ['Then', 'Ask when they can confirm. Do not fill the silence.'],
      ],
      objections: [
        [
          'This is our best offer.',
          `I respect that. Is there room in joining bonus or variable pay to close the gap to ${want}?`,
        ],
        ['What is your current salary?', 'I would rather price this role. My expectation is ' + want + '.'],
        ['We need an answer today.', 'I want to say yes properly. I will confirm by tomorrow evening.'],
      ],
    },
    nobudget: {
      title: 'When they say "no budget"',
      argument: 'A no today can still become a date, a number and a benefit.',
      lines: [
        ['Open', 'I understand budgets are tight. I still want to find a way.'],
        ['Your case', `The gap between ${now} and ${want} reflects the work I now do.`],
        ['Ask', `Can we fix a review in 90 days, with targets, to move to ${want}?`],
        ['Then', 'Ask for two alternatives from the list below, and confirm by email.'],
      ],
      objections: [
        ['We cannot promise anything.', 'Can we write down what would make it possible, and check it on a set date?'],
        ['There is a company-wide freeze.', 'Then which non-salary items are open: training, leave or remote days?'],
        ['Maybe next year.', `Which month? I will bring results then and expect to discuss ${want}.`],
      ],
    },
  };
}

// ---- prompts to paste into Claude ----
const living = () => (LG.coin.code === 'INR' ? 'I live in India.' : `My money is in ${LG.coin.name}.`);
const list = rows => rows.filter(Boolean).join('; ') || '[none]';
function askText(tool, d, debtPay = 0) {
  const income = d.incomes.reduce((sum, i) => sum + i.amount, 0);
  if (tool === 'income')
    return `Analyze my current income sources: ${list(d.incomes.map(i => `${i.name} ${inr(i.amount)} a month`))}. Available capital: ${inr(d.capital)}. Available time per week: ${d.hours} hours.
Design 7 potential income streams for my situation, including salary, investments, a side business, dividends, rental income, digital products, affiliate marketing, or services. For each include difficulty of getting started, initial cost, time to generate income, risk, scalability and recommended order. Then create a 12-month roadmap and a checklist to make my finances more resilient. ${living()} Use simple English.`;
  if (tool === 'leaks')
    return `Act as a personal spending auditor. Analyze these monthly expenses: ${list(d.leaks.map(l => `${l.name} ${inr(l.spend)}`))}. Household size: ${d.household || '[number]'}. Monthly income: ${inr(income)}.
Look for leaks in forgotten subscriptions, food delivery, impulse purchases, overpriced bills, bank fees, insurance, energy, transportation, entertainment and recurring small expenses. Classify each by potential savings, difficulty, impact on quality of life and priority. Give me a 30-day reduction plan without turning my life into a financial prison. ${living()} Use simple English.`;
  if (tool === 'savings')
    return `Act as a personal financial planner. Create an automated savings system that does not rely on willpower. Monthly net income: ${inr(income)}. Fixed expenses: ${inr(d.expenses + debtPay)}. Current savings: ${inr(d.saved)}. Main goal: ${GOALS[d.goal]}${d.goalAmount ? ` (${inr(d.goalAmount)})` : ''}.
Design a savings hierarchy with an initial emergency goal, a 3 to 6 month target, a savings percentage, transfer frequency, the ideal account for each goal, rules to avoid touching the money and a plan to increase savings. Include small, moderate and aggressive simulations. ${living()} Use simple English.`;
  if (tool === 'hustle')
    return `Act as an expert in generating additional income. My skills: ${d.skills || '[list]'}. Hours per week: ${d.hours}. Initial budget: ${inr(d.budget)}. Ideas: ${list(d.ideas.map(i => i.name))}.
Evaluate 5 ideas in a matrix: ease of starting, speed of first income, demand, competition, profit margin, scalability, required skills and risk. Choose the best and design a 30-day launch plan to get the first customer. ${living()} Use simple English.`;
  const s = d.salary;
  return `Act as a salary negotiation expert. Position: ${s.role || '[role]'}. Company or industry: ${s.industry || '[industry]'}. Experience: ${s.years || '[number]'} years. Current salary or offer: ${s.current ? inr(s.current) : '[amount]'}. Target: ${s.target ? inr(s.target) : '[amount]'}.
Create 3 scripts: a raise, a counteroffer, and replying to "there is no budget". Include the main argument, market data to research, exact phrases, likely objections with responses, and alternatives. Finish with a 1-hour practice routine. ${living()} Use simple English.`;
}

if (typeof module !== 'undefined')
  module.exports = {
    WITH_AMOUNT,
    NOT_INVESTED,
    lifeCovers,
    howLong,
    lasting,
    round100,
    roadmap,
    RESILIENCE,
    ladder,
    COVERS,
    tableOf,
    INDIA_ONLY,
    nameOwn,
    ASSETS,
    guessAsset,
    assetType,
    READY,
    inr,
    GOALS,
    CATEGORIES,
    STREAMS,
    CRITERIA,
    PRACTICE,
    savingsPlan,
    MUST,
    guessCategory,
    parseExpenses,
    rankLeaks,
    planStreams,
    rankIdeas,
    launchPlan,
    salaryScripts,
    askText,
  };
