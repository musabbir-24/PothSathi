import type {
  HazardCategory,
  HazardPin,
  MapLayerKey,
  RoutePoint,
  SafeRouteOption,
  SensorTelemetry,
  SeverityLevel,
  TrackedReport,
} from '../types/pothsathi';

export const SAMPLE_HAZARD_PHOTO =
  '/src/assets/images/dhaka_street_manhole_hazard_1796361373646.jpg';

export const MIRPUR_10_CENTER = { lat: 23.8069, lng: 90.3687 };
export const FARMGATE_CENTER = { lat: 23.7561, lng: 90.3872 };

export const AREA_PRESETS: Array<{ id: string; labelBn: string; lat: number; lng: number }> = [
  { id: 'mirpur-10', labelBn: 'মিরপুর-১০', lat: 23.8069, lng: 90.3687 },
  { id: 'shewrapara', labelBn: 'শেওড়াপাড়া', lat: 23.7916, lng: 90.3746 },
  { id: 'agargaon', labelBn: 'আগারগাঁও', lat: 23.7776, lng: 90.3802 },
  { id: 'farmgate', labelBn: 'ফার্মগেট', lat: 23.7561, lng: 90.3872 },
  { id: 'shahbagh', labelBn: 'শাহবাগ', lat: 23.7389, lng: 90.3958 },
  { id: 'dhanmondi', labelBn: 'ধানমন্ডি', lat: 23.7461, lng: 90.3742 },
  { id: 'uttara', labelBn: 'উত্তরা', lat: 23.8759, lng: 90.3795 },
  { id: 'gulshan-2', labelBn: 'গুলশান-২', lat: 23.7949, lng: 90.4143 },
];

export const DHAKA_ROUTE_LOCATIONS: RoutePoint[] = [
  { labelBn: 'মিরপুর-১০ গোলচত্বর', lat: 23.8069, lng: 90.3687 },
  { labelBn: 'মিরপুর-১২ বাস স্ট্যান্ড', lat: 23.8282, lng: 90.3641 },
  { labelBn: 'কাজীপাড়া মেট্রো স্টেশন', lat: 23.7991, lng: 90.3718 },
  { labelBn: 'শেওড়াপাড়া', lat: 23.7916, lng: 90.3746 },
  { labelBn: 'আগারগাঁও', lat: 23.7776, lng: 90.3802 },
  { labelBn: 'বিজয় সরণি', lat: 23.7654, lng: 90.3886 },
  { labelBn: 'ফার্মগেট', lat: 23.7561, lng: 90.3872 },
  { labelBn: 'কারওয়ান বাজার', lat: 23.7509, lng: 90.3929 },
  { labelBn: 'শাহবাগ মোড়', lat: 23.7389, lng: 90.3958 },
  { labelBn: 'ধানমন্ডি-২৭', lat: 23.7544, lng: 90.3736 },
  { labelBn: 'মহাখালী', lat: 23.7778, lng: 90.4055 },
  { labelBn: 'বনানী', lat: 23.7937, lng: 90.4066 },
  { labelBn: 'গুলশান-২', lat: 23.7949, lng: 90.4143 },
  { labelBn: 'উত্তরা (জসীমউদ্দীন)', lat: 23.8606, lng: 90.4003 },
  { labelBn: 'মতিঝিল শাপলা চত্বর', lat: 23.7259, lng: 90.4216 },
];

export interface HazardCategoryMeta {
  id: HazardCategory;
  labelBn: string;
  layer: MapLayerKey;
  defaultSeverity: SeverityLevel;
  severityLabelBn: string;
  agencyBn: string;
  slaBn: string;
}

export const HAZARD_CATEGORIES: HazardCategoryMeta[] = [
  {
    id: 'fire',
    labelBn: 'আগুন / অগ্নিকাণ্ড',
    layer: 'emergency',
    defaultSeverity: 'high',
    severityLabelBn: 'জরুরি বিপদ',
    agencyBn: 'ফায়ার সার্ভিস ও সিভিল ডিফেন্স (৯৯৯)',
    slaBn: 'SLA: ১৫ মিনিট',
  },
  {
    id: 'road_accident',
    labelBn: 'সড়ক দুর্ঘটনা',
    layer: 'emergency',
    defaultSeverity: 'high',
    severityLabelBn: 'গুরুতর',
    agencyBn: 'ঢাকা ট্রাফিক পুলিশ ও জরুরি সেবা',
    slaBn: 'SLA: ২০ মিনিট',
  },
  {
    id: 'movement_protest',
    labelBn: 'আন্দোলন / অবরোধ',
    layer: 'traffic',
    defaultSeverity: 'high',
    severityLabelBn: 'রাস্তা বন্ধ',
    agencyBn: 'ঢাকা মেট্রোপলিটন পুলিশ (ট্রাফিক)',
    slaBn: 'SLA: ১ ঘণ্টা',
  },
  {
    id: 'police_blockade',
    labelBn: 'পুলিশ ব্যারিকেড',
    layer: 'traffic',
    defaultSeverity: 'medium',
    severityLabelBn: 'ডাইভারশন',
    agencyBn: 'ঢাকা মেট্রোপলিটন পুলিশ (DMP)',
    slaBn: 'SLA: ২ ঘণ্টা',
  },
  {
    id: 'open_manhole',
    labelBn: 'খোলা ম্যানহোল',
    layer: 'hazard',
    defaultSeverity: 'high',
    severityLabelBn: 'ঝুঁকিপূর্ণ',
    agencyBn: 'ঢাকা উত্তর সিটি কর্পোরেশন (DNCC)',
    slaBn: 'SLA: ৪ ঘণ্টা',
  },
  {
    id: 'waterlogging',
    labelBn: 'জলাবদ্ধতা',
    layer: 'waterlogging',
    defaultSeverity: 'medium',
    severityLabelBn: 'পানি জমেছে',
    agencyBn: 'ঢাকা উত্তর সিটি কর্পোরেশন (DNCC)',
    slaBn: 'SLA: ৪ ঘণ্টা',
  },
  {
    id: 'broken_footpath',
    labelBn: 'ভাঙা ফুটপাথ',
    layer: 'hazard',
    defaultSeverity: 'medium',
    severityLabelBn: 'সতর্কতা',
    agencyBn: 'সিটি কর্পোরেশন প্রকৌশল বিভাগ',
    slaBn: 'SLA: ২৪ ঘণ্টা',
  },
  {
    id: 'broken_light',
    labelBn: 'নষ্ট লাইট',
    layer: 'light',
    defaultSeverity: 'medium',
    severityLabelBn: 'অন্ধকার জোন',
    agencyBn: 'DNCC বিদ্যুৎ বিভাগ',
    slaBn: 'SLA: ১২ ঘণ্টা',
  },
  {
    id: 'encroachment',
    labelBn: 'ফুটপাথ দখল',
    layer: 'hazard',
    defaultSeverity: 'low',
    severityLabelBn: 'বাধাগ্রস্ত',
    agencyBn: 'আঞ্চলিক নির্বাহী কর্মকর্তা, DNCC',
    slaBn: 'SLA: ২৪ ঘণ্টা',
  },
  {
    id: 'unsafe_crossing',
    labelBn: 'অনিরাপদ ক্রসিং',
    layer: 'hazard',
    defaultSeverity: 'medium',
    severityLabelBn: 'ঝুঁকিপূর্ণ ক্রসিং',
    agencyBn: 'ঢাকা ট্রাফিক ও রোড সেফটি',
    slaBn: 'SLA: ১২ ঘণ্টা',
  },
  {
    id: 'fallen_tree',
    labelBn: 'গাছ / খুঁটি পড়া',
    layer: 'traffic',
    defaultSeverity: 'high',
    severityLabelBn: 'রাস্তা অবরুদ্ধ',
    agencyBn: 'সিটি কর্পোরেশন ও ফায়ার সার্ভিস',
    slaBn: 'SLA: ২ ঘণ্টা',
  },
  {
    id: 'gas_power_hazard',
    labelBn: 'গ্যাস লিক / তার ছেঁড়া',
    layer: 'emergency',
    defaultSeverity: 'high',
    severityLabelBn: 'অতি ঝুঁকিপূর্ণ',
    agencyBn: 'তিতাস গ্যাস / ডেসকো জরুরি দল',
    slaBn: 'SLA: ৩০ মিনিট',
  },
];

export function getHazardCategoryMeta(category: string): HazardCategoryMeta {
  return (
    HAZARD_CATEGORIES.find((c) => c.id === category) ??
    HAZARD_CATEGORIES.find((c) => c.id === 'open_manhole')!
  );
}

export const INITIAL_SENSOR: SensorTelemetry = {
  deviceId: 'ESP32-M10-04',
  areaBn: 'মিরপুর-১০',
  waterDepthCm: 12,
  pm25: 148,
  aqiLabelBn: 'মাঝারি-অস্বাস্থ্যকর',
  updatedAtBn: 'লাইভ',
};

export const INITIAL_HAZARDS: HazardPin[] = [
  {
    id: 'haz-482',
    reportId: '#PS-482',
    category: 'open_manhole',
    layer: 'hazard',
    titleBn: 'মিরপুর-১০ গোলচত্বর · খোলা ম্যানহোল',
    shortLabelBn: 'খোলা ম্যানহোল',
    locationBn: 'মিরপুর-১০ গোলচত্বর (উত্তর পাশে)',
    lat: 23.8064,
    lng: 90.3685,
    severity: 'high',
    severityLabelBn: 'ঝুঁকিপূর্ণ',
    timeAgoBn: '২ মিনিট আগে',
    confirmations: 6,
    descriptionBn: 'গোলচত্বরের উত্তর পাশে ম্যানহোলের ঢাকনা খোলা আছে।',
    photoUrl: SAMPLE_HAZARD_PHOTO,
  },
  {
    id: 'haz-481',
    reportId: '#PS-481',
    category: 'open_manhole',
    layer: 'hazard',
    titleBn: 'কাজীপাড়া বাস স্টপ · খোলা ম্যানহোল',
    shortLabelBn: 'খোলা ম্যানহোল',
    locationBn: 'কাজীপাড়া পশ্চিম ফুটপাথ',
    lat: 23.7988,
    lng: 90.3719,
    severity: 'high',
    severityLabelBn: 'ঝুঁকিপূর্ণ',
    timeAgoBn: '৮ মিনিট আগে',
    confirmations: 4,
    descriptionBn: 'মেট্রো পিলারের পাশে ড্রেনের স্ল্যাব ভেঙে গর্ত তৈরি হয়েছে।',
  },
  {
    id: 'haz-480',
    reportId: '#PS-480',
    category: 'fire',
    layer: 'emergency',
    titleBn: 'মিরপুর-১০ ফায়ার সার্ভিস রোড · আগুন',
    shortLabelBn: 'আগুন',
    locationBn: 'মিরপুর-১০ বৈদ্যুতিক খুঁটি সংলগ্ন',
    lat: 23.8045,
    lng: 90.3694,
    severity: 'high',
    severityLabelBn: 'জরুরি বিপদ',
    timeAgoBn: '৫ মিনিট আগে',
    confirmations: 9,
    descriptionBn: 'ট্রান্সফরমারে শর্ট সার্কিট থেকে ধোঁয়া ও আগুনের ফুলকি দেখা গেছে।',
  },
  {
    id: 'haz-479',
    reportId: '#PS-479',
    category: 'waterlogging',
    layer: 'waterlogging',
    titleBn: 'মিরপুর রোড পশ্চিম লেন · জলাবদ্ধতা',
    shortLabelBn: 'জলাবদ্ধতা',
    locationBn: 'মিরপুর-১০, ফায়ার সার্ভিস সংলগ্ন',
    lat: 23.8072,
    lng: 90.3663,
    severity: 'medium',
    severityLabelBn: 'পানি ১২ সেমি',
    timeAgoBn: '১২ মিনিট আগে',
    confirmations: 5,
    descriptionBn: 'বৃষ্টির পানি জমে হাঁটা ও রিকশা চলাচলে সমস্যা হচ্ছে।',
  },
  {
    id: 'haz-478',
    reportId: '#PS-478',
    category: 'waterlogging',
    layer: 'waterlogging',
    titleBn: 'শেওড়াপাড়া বাজার · জলাবদ্ধতা',
    shortLabelBn: 'জলাবদ্ধতা',
    locationBn: 'শেওড়াপাড়া প্রধান সড়ক',
    lat: 23.7918,
    lng: 90.3745,
    severity: 'medium',
    severityLabelBn: 'পানি ১৫ সেমি',
    timeAgoBn: '১৮ মিনিট আগে',
    confirmations: 7,
    descriptionBn: 'ড্রেন উপচে মূল রাস্তায় হাঁটুপানি জমে আছে।',
  },
  {
    id: 'haz-477',
    reportId: '#PS-477',
    category: 'road_accident',
    layer: 'emergency',
    titleBn: 'আগারগাঁও সিগন্যাল · সড়ক দুর্ঘটনা',
    shortLabelBn: 'সড়ক দুর্ঘটনা',
    locationBn: 'আগারগাঁও তালতলা মোড়',
    lat: 23.7782,
    lng: 90.3801,
    severity: 'high',
    severityLabelBn: 'গুরুতর',
    timeAgoBn: '১৫ মিনিট আগে',
    confirmations: 8,
    descriptionBn: 'বাস ও সিএনজি সংঘর্ষে বাম লেন বন্ধ হয়ে যানজট সৃষ্টি হয়েছে।',
  },
  {
    id: 'haz-476',
    reportId: '#PS-476',
    category: 'police_blockade',
    layer: 'traffic',
    titleBn: 'বিজয় সরণি ক্রসিং · পুলিশ ব্যারিকেড',
    shortLabelBn: 'পুলিশ ব্যারিকেড',
    locationBn: 'বিজয় সরণি মোড়',
    lat: 23.7654,
    lng: 90.3886,
    severity: 'medium',
    severityLabelBn: 'ডাইভারশন',
    timeAgoBn: '২২ মিনিট আগে',
    confirmations: 5,
    descriptionBn: 'নিরাপত্তা চেকপোস্টের কারণে যানবাহন ধীরে চলছে।',
  },
  {
    id: 'haz-475',
    reportId: '#PS-475',
    category: 'broken_light',
    layer: 'light',
    titleBn: 'শাহ আলী প্লাজা রোড · নষ্ট বাতি',
    shortLabelBn: 'নষ্ট বাতি',
    locationBn: 'শাহ আলী প্লাজা পূর্ব পাশে',
    lat: 23.8079,
    lng: 90.3711,
    severity: 'medium',
    severityLabelBn: 'অন্ধকার জোন',
    timeAgoBn: '৩৫ মিনিট আগে',
    confirmations: 2,
    descriptionBn: 'সন্ধ্যার পর ৩টি স্ট্রিটলাইট জ্বলছে না।',
  },
  {
    id: 'haz-474',
    reportId: '#PS-474',
    category: 'movement_protest',
    layer: 'traffic',
    titleBn: 'শাহবাগ মোড় · আন্দোলন ও অবরোধ',
    shortLabelBn: 'আন্দোলন',
    locationBn: 'শাহবাগ জাতীয় জাদুঘরের সামনে',
    lat: 23.7389,
    lng: 90.3958,
    severity: 'high',
    severityLabelBn: 'রাস্তা বন্ধ',
    timeAgoBn: '১০ মিনিট আগে',
    confirmations: 11,
    descriptionBn: 'সড়ক অবরোধের কারণে ফার্মগেট–শাহবাগ রুটে গাড়ি চলাচল বন্ধ।',
  },
  {
    id: 'haz-473',
    reportId: '#PS-473',
    category: 'fallen_tree',
    layer: 'traffic',
    titleBn: 'ফার্মগেট আনন্দ সিনেমা · গাছ পড়া',
    shortLabelBn: 'গাছ পড়া',
    locationBn: 'ফার্মগেট পার্ক সংলগ্ন',
    lat: 23.7575,
    lng: 90.3881,
    severity: 'high',
    severityLabelBn: 'রাস্তা অবরুদ্ধ',
    timeAgoBn: '৪০ মিনিট আগে',
    confirmations: 3,
    descriptionBn: 'ঝড়ে বড় ডাল ভেঙে সার্ভিস লেন আটকে গেছে।',
  },
];

export const INITIAL_REPORTS: Record<string, TrackedReport> = {
  '#PS-482': {
    id: '#PS-482',
    category: 'open_manhole',
    titleBn: '#PS-482 · খোলা ম্যানহোল (মিরপুর-১০)',
    locationBn: 'মিরপুর-১০ গোলচত্বর',
    statusLabelBn: 'কাজ চলছে',
    statusTone: 'in_progress',
    agencyBn: 'দায়িত্বপ্রাপ্ত সংস্থা: ঢাকা উত্তর সিটি কর্পোরেশন (DNCC)',
    slaBn: 'SLA: ৪ ঘণ্টা',
    lat: 23.8064,
    lng: 90.3685,
    photoUrl: SAMPLE_HAZARD_PHOTO,
    timeline: [
      {
        stepNumber: 1,
        titleBn: '১. রিপোর্ট গৃহীত (Reported)',
        subtitleBn: 'আজ সকাল ৯:১৫ · অটো-জিপিএস ও OTP যাচাইকৃত',
        status: 'completed',
      },
      {
        stepNumber: 2,
        titleBn: '২. IoT সেন্সর দ্বারা নিশ্চিত',
        subtitleBn: 'ESP32 পানির স্তর ১৮ সেমি নিশ্চিত করেছে',
        status: 'completed',
      },
      {
        stepNumber: 3,
        titleBn: '৩. ক্রু নিযুক্ত (Crew Assigned)',
        subtitleBn: 'DNCC টিম-০৪ ঘটনাস্থলে যাচ্ছে · SLA চালু',
        status: 'active',
      },
      {
        stepNumber: 4,
        titleBn: '৪. সমাধান নিশ্চিতকরণ (Fix Confirm)',
        subtitleBn: 'কাজ শেষে SMS আপডেট ও নাগরিক নিশ্চিতকরণ',
        status: 'pending',
      },
    ],
  },
  '#PS-479': {
    id: '#PS-479',
    category: 'waterlogging',
    titleBn: '#PS-479 · জলাবদ্ধতা (মিরপুর রোড)',
    locationBn: 'মিরপুর-১০ পশ্চিম লেন',
    statusLabelBn: 'পর্যবেক্ষণে',
    statusTone: 'in_progress',
    agencyBn: 'দায়িত্বপ্রাপ্ত সংস্থা: ঢাকা উত্তর সিটি কর্পোরেশন (DNCC)',
    slaBn: 'SLA: ৬ ঘণ্টা',
    lat: 23.8072,
    lng: 90.3663,
    timeline: [
      {
        stepNumber: 1,
        titleBn: '১. রিপোর্ট গৃহীত (Reported)',
        subtitleBn: 'আজ সকাল ৮:৪০ · অটো-জিপিএস ও OTP যাচাইকৃত',
        status: 'completed',
      },
      {
        stepNumber: 2,
        titleBn: '২. IoT সেন্সর দ্বারা নিশ্চিত',
        subtitleBn: 'ESP32 পানির স্তর ১২ সেমি রেকর্ড করেছে',
        status: 'completed',
      },
      {
        stepNumber: 3,
        titleBn: '৩. ক্রু নিযুক্ত (Crew Assigned)',
        subtitleBn: 'ড্রেন পরিষ্কার দল শিডিউল করা হয়েছে',
        status: 'active',
      },
      {
        stepNumber: 4,
        titleBn: '৪. সমাধান নিশ্চিতকরণ (Fix Confirm)',
        subtitleBn: 'কাজ শেষে SMS আপডেট ও নাগরিক নিশ্চিতকরণ',
        status: 'pending',
      },
    ],
  },
  '#PS-475': {
    id: '#PS-475',
    category: 'broken_light',
    titleBn: '#PS-475 · নষ্ট বাতি (শাহ আলী প্লাজা)',
    locationBn: 'মিরপুর-১০ পূর্ব রোড',
    statusLabelBn: 'কাজ চলছে',
    statusTone: 'in_progress',
    agencyBn: 'দায়িত্বপ্রাপ্ত সংস্থা: DNCC বিদ্যুৎ বিভাগ',
    slaBn: 'SLA: ১২ ঘণ্টা',
    lat: 23.8079,
    lng: 90.3711,
    timeline: [
      {
        stepNumber: 1,
        titleBn: '১. রিপোর্ট গৃহীত (Reported)',
        subtitleBn: 'গতকাল রাত ৮:২০ · OTP যাচাইকৃত',
        status: 'completed',
      },
      {
        stepNumber: 2,
        titleBn: '২. IoT সেন্সর দ্বারা নিশ্চিত',
        subtitleBn: 'রাতের আলোর মাত্রা কম শনাক্ত হয়েছে',
        status: 'completed',
      },
      {
        stepNumber: 3,
        titleBn: '৩. ক্রু নিযুক্ত (Crew Assigned)',
        subtitleBn: 'ইলেকট্রিক টিম-০২ অ্যাসাইন করা হয়েছে',
        status: 'active',
      },
      {
        stepNumber: 4,
        titleBn: '৪. সমাধান নিশ্চিতকরণ (Fix Confirm)',
        subtitleBn: 'কাজ শেষে SMS আপডেট ও নাগরিক নিশ্চিতকরণ',
        status: 'pending',
      },
    ],
  },
};

export const INITIAL_SAFE_ROUTES: SafeRouteOption[] = [
  {
    id: 'bus',
    modeBn: 'বাস / মেট্রো (Transit) · সেরা রুট',
    durationBn: '২২ মিনিট',
    isBest: true,
    score: 92,
    scoreLabelBn: 'স্কোর ৯২/১০০',
    scoreTone: 'good',
    detailsBn: 'প্রধান সড়ক · আলো ও নিরাপত্তা ভালো',
    accessibilityNoteBn: 'লো-ফ্লোর বাস স্টপ ও র‍্যাম্প সুবিধাযুক্ত মেইন রোড করিডোর',
    travelMode: 'TRANSIT',
    waypoints: [
      { lat: 23.8069, lng: 90.3687 },
      { lat: 23.7916, lng: 90.3746 },
      { lat: 23.7765, lng: 90.3812 },
      { lat: 23.7561, lng: 90.3872 },
    ],
  },
  {
    id: 'rickshaw',
    modeBn: 'রিকশা / সাইড লেন (Rickshaw)',
    durationBn: '১৮ মিনিট',
    score: 78,
    scoreLabelBn: 'স্কোর ৭৮/১০০',
    scoreTone: 'good',
    detailsBn: 'বিকল্প বাইপাস লেন · জ্যাম কম',
    accessibilityNoteBn: 'সাইড লেন হয়ে সরাসরি ড্রপ-অফ, ফুটওভারব্রিজ সিঁড়ি এড়ানো হয়েছে',
    travelMode: 'BICYCLING',
    waypoints: [
      { lat: 23.8069, lng: 90.3687 },
      { lat: 23.7985, lng: 90.3712 },
      { lat: 23.7782, lng: 90.3794 },
      { lat: 23.7561, lng: 90.3872 },
    ],
  },
  {
    id: 'walk',
    modeBn: 'হাঁটা (Walk / Footpath)',
    durationBn: '৩৫ মিনিট',
    score: 64,
    scoreLabelBn: 'স্কোর ৬৪/১০০',
    scoreTone: 'caution',
    detailsBn: 'ফুটপাথ পথ · বিপদ দেখে চলুন',
    accessibilityNoteBn: 'পূর্ব দিকের প্রশস্ত ফুটপাথ ব্যবহার করুন · সতর্কতা ভয়েস গাইড সক্রিয়',
    travelMode: 'WALKING',
    waypoints: [
      { lat: 23.8069, lng: 90.3687 },
      { lat: 23.8001, lng: 90.3702 },
      { lat: 23.7745, lng: 90.3821 },
      { lat: 23.7561, lng: 90.3872 },
    ],
  },
];

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function pointToSegmentMeters(
  p: { lat: number; lng: number },
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const meanLat = ((a.lat + b.lat) / 2) * (Math.PI / 180);
  const cosLat = Math.cos(meanLat);
  const ax = a.lng * cosLat;
  const ay = a.lat;
  const bx = b.lng * cosLat;
  const by = b.lat;
  const px = p.lng * cosLat;
  const py = p.lat;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  let t = 0;
  if (lenSq > 0) {
    t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  }
  const projLat = a.lat + t * (b.lat - a.lat);
  const projLng = a.lng + t * (b.lng - a.lng);
  return haversineMeters(p.lat, p.lng, projLat, projLng);
}

/**
 * Finds all hazards prevailing along a polyline route corridor (within maxMeters).
 */
export function findHazardsAlongRoute(
  hazardsList: HazardPin[],
  waypoints: Array<{ lat: number; lng: number }>,
  maxMeters = 400
): HazardPin[] {
  if (!waypoints || waypoints.length < 2) return [];

  const matched: HazardPin[] = [];
  for (const haz of hazardsList) {
    let minDist = Infinity;
    for (let i = 0; i < waypoints.length - 1; i++) {
      const dist = pointToSegmentMeters(
        { lat: haz.lat, lng: haz.lng },
        waypoints[i],
        waypoints[i + 1]
      );
      if (dist < minDist) {
        minDist = dist;
      }
    }
    if (minDist <= maxMeters) {
      matched.push({
        ...haz,
        distanceMeters: Math.round(minDist),
      });
    }
  }

  // Order by proximity from route start
  const start = waypoints[0];
  return matched.sort((a, b) => {
    const da = haversineMeters(start.lat, start.lng, a.lat, a.lng);
    const db = haversineMeters(start.lat, start.lng, b.lat, b.lng);
    return da - db;
  });
}

export function buildDynamicRoutesBetween(
  origin: RoutePoint,
  dest: RoutePoint,
  allHazards: HazardPin[]
): SafeRouteOption[] {
  const distKm = Math.max(
    0.5,
    haversineMeters(origin.lat, origin.lng, dest.lat, dest.lng) / 1000
  );
  const midLat = (origin.lat + dest.lat) / 2;
  const midLng = (origin.lng + dest.lng) / 2;

  const busWaypoints = [
    { lat: origin.lat, lng: origin.lng },
    { lat: (origin.lat + midLat) / 2, lng: (origin.lng + midLng) / 2 },
    { lat: midLat, lng: midLng },
    { lat: (midLat + dest.lat) / 2, lng: (midLng + dest.lng) / 2 },
    { lat: dest.lat, lng: dest.lng },
  ];

  // Slight eastern/western parallel offset for rickshaw & walking alternatives
  const rickshawWaypoints = [
    { lat: origin.lat, lng: origin.lng },
    { lat: midLat + 0.0018, lng: midLng - 0.0022 },
    { lat: dest.lat, lng: dest.lng },
  ];

  const walkWaypoints = [
    { lat: origin.lat, lng: origin.lng },
    { lat: midLat - 0.0014, lng: midLng + 0.0019 },
    { lat: dest.lat, lng: dest.lng },
  ];

  const calcScore = (waypoints: Array<{ lat: number; lng: number }>, base: number) => {
    const hits = findHazardsAlongRoute(allHazards, waypoints, 400);
    const penalty = hits.reduce(
      (sum, h) => sum + (h.severity === 'high' ? 11 : h.severity === 'medium' ? 6 : 3),
      0
    );
    const score = Math.max(25, Math.min(98, base - penalty));
    return { score, hits };
  };

  const busStats = calcScore(busWaypoints, 96);
  const rickStats = calcScore(rickshawWaypoints, 88);
  const walkStats = calcScore(walkWaypoints, 82);

  const busMins = Math.max(8, Math.round(distKm * 4.2));
  const rickMins = Math.max(6, Math.round(distKm * 3.8));
  const walkMins = Math.max(10, Math.round(distKm * 12));

  const toBn = (n: number) =>
    String(n).replace(/\d/g, (d) => ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'][Number(d)] ?? d);

  const options: SafeRouteOption[] = [
    {
      id: 'bus',
      modeBn: `বাস / মেট্রো (Transit) · ${toBn(busMins)} মিনিট`,
      durationBn: `${toBn(busMins)} মিনিট`,
      score: busStats.score,
      scoreLabelBn: `স্কোর ${toBn(busStats.score)}/১০০`,
      scoreTone: busStats.score >= 70 ? 'good' : 'caution',
      detailsBn: `রুটে ${toBn(busStats.hits.length)}টি সমস্যা শনাক্ত · দূরত্ব ${toBn(Number(distKm.toFixed(1)))} কিমি`,
      accessibilityNoteBn: 'লো-ফ্লোর বাস স্টপ ও র‍্যাম্প সুবিধাযুক্ত প্রধান সড়ক',
      travelMode: 'TRANSIT',
      waypoints: busWaypoints,
    },
    {
      id: 'rickshaw',
      modeBn: `রিকশা / সাইড লেন (Rickshaw) · ${toBn(rickMins)} মিনিট`,
      durationBn: `${toBn(rickMins)} মিনিট`,
      score: rickStats.score,
      scoreLabelBn: `স্কোর ${toBn(rickStats.score)}/১০০`,
      scoreTone: rickStats.score >= 70 ? 'good' : 'caution',
      detailsBn: `বিকল্প লেন · রুটে ${toBn(rickStats.hits.length)}টি সমস্যা শনাক্ত`,
      accessibilityNoteBn: 'সাইড লেন হয়ে সরাসরি ড্রপ-অফ, ফুটওভারব্রিজ সিঁড়ি এড়ানো হয়েছে',
      travelMode: 'BICYCLING',
      waypoints: rickshawWaypoints,
    },
    {
      id: 'walk',
      modeBn: `হাঁটা (Walk) · ${toBn(walkMins)} মিনিট`,
      durationBn: `${toBn(walkMins)} মিনিট`,
      score: walkStats.score,
      scoreLabelBn: `স্কোর ${toBn(walkStats.score)}/১০০`,
      scoreTone: walkStats.score >= 70 ? 'good' : 'caution',
      detailsBn: `ফুটপাথ পথ · রুটে ${toBn(walkStats.hits.length)}টি সমস্যা শনাক্ত`,
      accessibilityNoteBn: 'সমতল ফুটপাথ ব্যবহার করুন · সতর্কতা ভয়েস গাইড সক্রিয়',
      travelMode: 'WALKING',
      waypoints: walkWaypoints,
    },
  ];

  // Mark the highest-scoring route as best
  const bestIdx = options.reduce(
    (bestI, curr, idx, arr) => (curr.score > arr[bestI].score ? idx : bestI),
    0
  );
  options[bestIdx] = {
    ...options[bestIdx],
    isBest: true,
    modeBn: `${options[bestIdx].modeBn} · সেরা রুট`,
  };
  return options;
}
