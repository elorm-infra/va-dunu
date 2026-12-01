export interface PrincipleItem { id: string; title: string; description: string; }

export const VA_DUNU_PRINCIPLES: PrincipleItem[] = [
  {
    id: 'VD-P001',
    title: 'Food is welcome',
    description:
      'Begin by making people feel received, not by displaying what the host accomplished.',
  },
  {
    id: 'VD-P002',
    title: 'Generosity needs structure',
    description:
      'Abundance is planned through portions, holding, serving vessels, and leftovers rather than adding random dishes.',
  },
  {
    id: 'VD-P003',
    title: 'The host must remain present',
    description:
      'A menu that traps the host in the kitchen is operationally broken.',
  },
  {
    id: 'VD-P004',
    title: 'One live-fire hero',
    description:
      'Only one item should demand continuous high-attention grilling near service.',
  },
  {
    id: 'VD-P005',
    title: 'Freshness on every plate',
    description:
      'Rich food needs something crisp, green, acidic, or freshly cut.',
  },
  {
    id: 'VD-P006',
    title: 'Heat needs relief',
    description:
      'Pepper should create appetite, not exhaust the palate.',
  },
  {
    id: 'VD-P007',
    title: 'Condiments tune the meal',
    description:
      'Offer enough choice for adjustment, but rarely more than three condiments.',
  },
  {
    id: 'VD-P008',
    title: 'Make-ahead is hospitality',
    description:
      'Early preparation creates time to welcome guests calmly.',
  },
  {
    id: 'VD-P009',
    title: 'Eighty percent ready',
    description:
      'Thirty minutes before arrival, the meal should be substantially complete.',
  },
  {
    id: 'VD-P010',
    title: 'A clear anchor steadies the menu',
    description:
      'Choose the rice, yam, plantain, kenkey, banku, or beans base before adding supporting dishes.',
  },
  {
    id: 'VD-P011',
    title: 'Every dish needs a role',
    description:
      'Anchor, hero, balance, condiment, welcome, dessert, or drink; otherwise remove it.',
  },
  {
    id: 'VD-P012',
    title: 'Do not confuse complexity with care',
    description:
      'The simplest menu that feels generous is often the better one.',
  },
  {
    id: 'VD-P013',
    title: 'Taste at transitions',
    description:
      'Taste after the aromatics, after the tomato, before the starch, and before service.',
  },
  {
    id: 'VD-P014',
    title: 'Use sensory checkpoints',
    description:
      'Time is guidance; color, aroma, texture, and sound determine readiness.',
  },
  {
    id: 'VD-P015',
    title: 'Plan tomorrow’s meal',
    description:
      'Leftovers are an intended second service, not evidence of failure.',
  },
  {
    id: 'VD-P016',
    title: 'Children can own part of the table',
    description:
      'Give younger cooks a defined, real responsibility rather than ceremonial participation.',
  },
  {
    id: 'VD-P017',
    title: 'Adapt honestly',
    description:
      'Substitution is welcome when it is named and the consequence is explained.',
  },
  {
    id: 'VD-P018',
    title: 'Protect the defining character',
    description:
      'Modernize presentation or workflow without erasing the dish’s essential taste and structure.',
  },
  {
    id: 'VD-P019',
    title: 'Record what happened',
    description:
      'A good meal becomes a system only when quantities, timing, and failures are captured.',
  },
  {
    id: 'VD-P020',
    title: 'Gather often',
    description:
      'The system succeeds when it makes shared meals easier to repeat.',
  },
];

export const KITCHEN_EQUIPMENT = [
  {
    name: 'Heavy stew pot',
    purpose: 'For long frying, reduction, and even heat without scorching tomato paste or shito.',
  },
  {
    name: 'High-powered blender',
    purpose: 'For seasoning bases, pepper sauces, and smooth tomato bases with minimal added water.',
  },
  {
    name: 'Pressure cooker',
    purpose: 'For goat, dried black-eyed peas, and time-efficient family cooking.',
  },
  {
    name: 'Large covered Dutch oven',
    purpose: 'For controlled oven-finished party jollof with even steam distribution.',
  },
  {
    name: 'Fine-mesh strainer',
    purpose: 'For clean sobolo infusions, lamugin, and silky broths.',
  },
  {
    name: 'Wire racks and sheet pans',
    purpose: 'For draining fried plantain and kelewele in a single layer without steaming.',
  },
  {
    name: 'Two-zone grill setup',
    purpose: 'For chichinga skewers, Ghana-style grilled chicken, and whole coastal fish.',
  },
  {
    name: 'Digital scale and instant-read thermometer',
    purpose: 'For repeatable family standards and conservative food-safety verification.',
  },
  {
    name: 'Asanka and tapoli (earthenware grinding bowl)',
    purpose: 'Traditional ribbed clay bowl and wooden pestle for fresh kpakpo shito and table pepper.',
  },
  {
    name: 'Heavy flat wooden spatula (banku ta)',
    purpose: 'Broad paddle for driving and kneading banku, akple, and tuo zaafi smoothly against the pot wall.',
  },
];

export const VA_DUNU_COMPASS = [
  {
    question: 'Is it true?',
    answer: 'Respect the tradition and label adaptation honestly.',
  },
  {
    question: 'Is it dependable?',
    answer: 'A home cook can reproduce it from the page.',
  },
  {
    question: 'Is it generous?',
    answer: 'It improves the table and the experience of gathering.',
  },
  {
    question: 'Is it repeatable?',
    answer: 'Measurements, checkpoints, and recovery guidance make it usable again months later.',
  },
];

export const KIDS_KITCHEN_ROLES = [
  {
    stage: 'Ages 4 to 7',
    roles: 'Wash produce, strip thyme and cilantro leaves, rinse rice until clear, arrange serving napkins, and label freezer containers.',
  },
  {
    stage: 'Ages 8 to 12',
    roles: 'Weigh dry spices on the digital scale, blend the zero-proof sobolo dilution, press roasted peanuts into trays, and taste salad dressing for brightness.',
  },
  {
    stage: 'Teens',
    roles: 'Own a complete station such as the welcome drink bar, kelewele frying under supervision, or runner duties during guest arrival.',
  },
];
