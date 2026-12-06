export type AppTab = 'map' | 'report' | 'route' | 'track-alerts' | 'login';
export type TrackAlertsSubTab = 'tracker' | 'alerts';

export type SubscriptionStatus =
  | 'INITIAL'
  | 'REG_PENDING'
  | 'TRIAL'
  | 'REGISTERED'
  | 'UNREGISTERED'
  | 'TEMPORARY_BLOCKED';

export interface UserSession {
  uid?: string;
  email?: string;
  phone: string;
  name: string;
  homeArea: string;
  wardSmsConsent: boolean;
  subscriptionStatus?: SubscriptionStatus;
  authProvider?: 'google' | 'otp';
  token: string;
}

export type HazardCategory =
  | 'fire'
  | 'road_accident'
  | 'movement_protest'
  | 'police_blockade'
  | 'open_manhole'
  | 'waterlogging'
  | 'broken_footpath'
  | 'broken_light'
  | 'encroachment'
  | 'unsafe_crossing'
  | 'fallen_tree'
  | 'gas_power_hazard';

export type MapLayerKey =
  | 'hazard'
  | 'waterlogging'
  | 'aqi'
  | 'light'
  | 'emergency'
  | 'traffic';

export type SeverityLevel = 'high' | 'medium' | 'low';

export interface HazardPin {
  id: string;
  reportId: string;
  category: HazardCategory;
  layer: MapLayerKey;
  titleBn: string;
  shortLabelBn: string;
  locationBn: string;
  lat: number;
  lng: number;
  severity: SeverityLevel;
  severityLabelBn: string;
  timeAgoBn: string;
  confirmations: number;
  descriptionBn?: string;
  photoUrl?: string;
  photoMediaId?: string;
  voiceNoteAttached?: boolean;
  voiceNoteUrl?: string;
  voiceMediaId?: string;
  channel?: 'web' | 'ussd' | 'sms';
  distanceMeters?: number;
}

export interface SensorTelemetry {
  deviceId: string;
  areaBn: string;
  waterDepthCm: number;
  pm25: number;
  aqiLabelBn: string;
  updatedAtBn: string;
}

export interface TimelineStep {
  stepNumber: number;
  titleBn: string;
  subtitleBn: string;
  status: 'completed' | 'active' | 'pending';
}

export interface TrackedReport {
  id: string;
  category: HazardCategory;
  titleBn: string;
  locationBn: string;
  statusLabelBn: string;
  statusTone: 'in_progress' | 'resolved' | 'reopened';
  agencyBn: string;
  slaBn: string;
  lat: number;
  lng: number;
  photoUrl?: string;
  voiceNoteUrl?: string;
  timeline: TimelineStep[];
}

export interface RoutePoint {
  labelBn: string;
  lat: number;
  lng: number;
}

export interface SafeRouteOption {
  id: 'bus' | 'rickshaw' | 'walk';
  modeBn: string;
  durationBn: string;
  isBest?: boolean;
  score: number;
  scoreLabelBn: string;
  scoreTone: 'good' | 'caution';
  detailsBn: string;
  accessibilityNoteBn: string;
  travelMode: 'TRANSIT' | 'BICYCLING' | 'WALKING';
  waypoints: Array<{ lat: number; lng: number }>;
}

export interface SavedCustomRoute {
  id: number;
  nameBn: string;
  originLabel: string;
  originLat: number;
  originLng: number;
  destLabel: string;
  destLat: number;
  destLng: number;
  travelMode: 'TRANSIT' | 'BICYCLING' | 'WALKING';
  waypoints: Array<{ lat: number; lng: number }>;
  createdAt?: string;
}

export interface MediaSessionResponse {
  sessionId: string;
  mediaType: 'camera' | 'audio';
  authorized: boolean;
  requestDevicePermission: boolean;
  maxDurationSec: number;
  promptReasonBn: string;
  constraints: MediaStreamConstraints;
}

export interface ApiDispatchStatus {
  mode: 'live-gateway' | 'netlify-ready-stub';
  service?: 'otp' | 'sms' | 'ussd' | 'subscription' | 'caas';
  statusCode?: string;
  statusDetail?: string;
  requestId?: string;
  referenceNo?: string;
  messageBn: string;
  timestamp: string;
}
