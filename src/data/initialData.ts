import type {
  HazardCategory,
  HazardPin,
  SafeRouteOption,
  SensorTelemetry,
  TrackedReport,
} from '../types/pothsathi';

export const SAMPLE_HAZARD_PHOTO =
  '/src/assets/images/dhaka_street_manhole_hazard_1796361373646.jpg';

export const MIRPUR_10_CENTER = { lat: 23.8069, lng: 90.3687 };
export const FARMGATE_CENTER = { lat: 23.7561, lng: 90.3872 };

export const AREA_PRESETS: Array<{ id: string; labelBn: string; lat: number; lng: number }> = [
  { id: 'mirpur-10', labelBn: 'মিরপুর-১০', lat: 23.8069, lng: 90.3687 },
  { id: 'shewrapara', labelBn: 'শেওড়াপাড়া', lat: 23.7916, lng: 90.3746 },
  { id: 'farmgate', labelBn: 'ফার্মগেট', lat: 23.7561, lng: 90.3872 },
];

export const HAZARD_CATEGORIES: Array<{
  id: HazardCategory;
  labelBn: string;
  layer: 'hazard' | 'waterlogging' | 'light';
}> = [
  { id: 'broken_footpath', labelBn: 'ভাঙা ফুটপাথ', layer: 'hazard' },
  { id: 'open_manhole', labelBn: 'খোলা ম্যানহোল', layer: 'hazard' },
  { id: 'waterlogging', labelBn: 'জলাবদ্ধতা', layer: 'waterlogging' },
  { id: 'broken_light', labelBn: 'নষ্ট লাইট', layer: 'light' },
  { id: 'encroachment', labelBn: 'দখল', layer: 'hazard' },
  { id: 'unsafe_crossing', labelBn: 'অনিরাপদ ক্রসিং', layer: 'hazard' },
];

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
    confirmations: 3,
    descriptionBn: 'গোলচত্বরের উত্তর পাশে ম্যানহোলের ঢাকনা খোলা আছে।',
    photoUrl: SAMPLE_HAZARD_PHOTO,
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
];

export const INITIAL_REPORTS: Record<string, TrackedReport> = {
  '#PS-482': {
    id: '#PS-482',
    category: 'waterlogging',
    titleBn: '#PS-482 · জলাবদ্ধতা (মিরপুর-১০)',
    locationBn: 'মিরপুর-১০ গোলচত্বর',
    statusLabelBn: 'কাজ চলছে',
    statusTone: 'in_progress',
    agencyBn: 'দায়িত্বপ্রাপ্ত সংস্থা: ঢাকা উত্তর সিটি কর্পোরেশন (DNCC)',
    slaBn: 'SLA: ৪ ঘণ্টা',
    lat: 23.8064,
    lng: 90.3685,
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
    modeBn: 'বাস (Bus) · ২২ মিনিট · সেরা রুট',
    durationBn: '২২ মিনিট',
    isBest: true,
    score: 92,
    scoreLabelBn: 'স্কোর ৯২/১০০',
    scoreTone: 'good',
    detailsBn: 'আলো: ভালো · জলাবদ্ধতা: নেই · AQI: ১২৮ · নিরাপদ ফুটপাথ',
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
    modeBn: 'রিকশা (Rickshaw) · ১৮ মিনিট',
    durationBn: '১৮ মিনিট',
    score: 78,
    scoreLabelBn: 'স্কোর ৭৮/১০০',
    scoreTone: 'good',
    detailsBn: 'আলো: মাঝারি · ১টি ভাঙা ফুটপাথ এড়ানো হয়েছে · AQI: ১৪২',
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
    modeBn: 'হাঁটা (Walk) · ৩৫ মিনিট',
    durationBn: '৩৫ মিনিট',
    score: 64,
    scoreLabelBn: 'স্কোর ৬৪/১০০',
    scoreTone: 'caution',
    detailsBn: 'সতর্কতা: খোলা ম্যানহোল ও ২টি নষ্ট বাতি পথে রয়েছে',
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
