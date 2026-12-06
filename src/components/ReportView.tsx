import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Car,
  CheckCircle2,
  Droplets,
  Flame,
  Layers,
  Lightbulb,
  MapPin,
  Megaphone,
  Mic,
  RefreshCw,
  Route as RouteIcon,
  Shield,
  ShieldBan,
  Square,
  SwitchCamera,
  Trees,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import {
  AREA_PRESETS,
  HAZARD_CATEGORIES,
  MIRPUR_10_CENTER,
  SAMPLE_HAZARD_PHOTO,
} from '../data/initialData';
import {
  requestBackendMediaSession,
  requestSmsOtp,
  submitHazardReport,
  uploadMediaAsset,
} from '../services/pothsathiApi';
import type { HazardCategory, HazardPin, TrackedReport } from '../types/pothsathi';

interface ReportViewProps {
  defaultPhone?: string;
  onReportCreated: (hazard: HazardPin, report: TrackedReport) => void;
  onTrackReport: (reportId: string) => void;
  onAnnounce: (msg: string) => void;
}

async function compressImageToJpegBase64(dataUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1024;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl.split(',')[1] || '');
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const out = canvas.toDataURL('image/jpeg', 0.82);
      resolve(out.split(',')[1] || '');
    };
    img.onerror = () => resolve(dataUrl.split(',')[1] || '');
    img.src = dataUrl;
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result.split(',')[1] || '');
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export function ReportView({
  defaultPhone,
  onReportCreated,
  onTrackReport,
  onAnnounce,
}: ReportViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<HazardCategory>('open_manhole');
  const [coords, setCoords] = useState(MIRPUR_10_CENTER);
  const [locationLabel, setLocationLabel] = useState('মিরপুর-১০');
  const [gpsLoading, setGpsLoading] = useState(false);

  const [descriptionBn, setDescriptionBn] = useState('');
  const [photoPreview, setPhotoPreview] = useState<string>(SAMPLE_HAZARD_PHOTO);
  const [savedPhotoMediaId, setSavedPhotoMediaId] = useState<string | undefined>(undefined);
  const [photoUploadStatusBn, setPhotoUploadStatusBn] = useState<string | null>(null);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);

  // Camera modal & MediaStream state
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [cameraStatusBn, setCameraStatusBn] = useState<string | null>(null);
  const [cameraErrorBn, setCameraErrorBn] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Voice note state
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [voiceAudioUrl, setVoiceAudioUrl] = useState<string | null>(null);
  const [savedVoiceMediaId, setSavedVoiceMediaId] = useState<string | undefined>(undefined);
  const [voiceStatusBn, setVoiceStatusBn] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<BlobPart[]>([]);
  const voiceSecondsRef = useRef<number>(0);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);
  const voiceTimerRef = useRef<number | null>(null);

  // Phone + Optional SMS confirmation + Submit
  const [phone, setPhone] = useState(defaultPhone || '01912345678');
  const [otp, setOtp] = useState('');
  const [otpReferenceNo, setOtpReferenceNo] = useState('');
  const [otpHintBn, setOtpHintBn] = useState<string | null>(null);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitBanner, setSubmitBanner] = useState<{
    reportId: string;
    messageBn: string;
  } | null>(null);

  const stopCameraStream = () => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
  };

  const stopVoiceStream = () => {
    if (voiceTimerRef.current) {
      window.clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      speechRecRef.current = null;
    }
    if (voiceStreamRef.current) {
      voiceStreamRef.current.getTracks().forEach((t) => t.stop());
      voiceStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      stopCameraStream();
      stopVoiceStream();
    };
  }, []);

  const persistPhotoToDatabase = async (dataUrl: string) => {
    setPhotoPreview(dataUrl);
    setPhotoUploadStatusBn('ছবি ডেটাবেসে সংরক্ষণ হচ্ছে...');
    const base64 = await compressImageToJpegBase64(dataUrl);
    const uploaded = await uploadMediaAsset({
      mediaType: 'image',
      mimeType: 'image/jpeg',
      dataBase64: base64,
    });
    if (uploaded.ok && uploaded.mediaId && uploaded.url) {
      setSavedPhotoMediaId(uploaded.mediaId);
      setPhotoPreview(uploaded.url);
      setPhotoUploadStatusBn('ছবি ডেটাবেসে সংরক্ষিত হয়েছে');
    } else {
      setPhotoUploadStatusBn('ছবি প্রস্তুত আছে (রিপোর্টের সাথে যুক্ত হবে)');
    }
  };

  const handleRefreshGps = () => {
    if (!navigator.geolocation) {
      onAnnounce('ব্রাউজারে জিপিএস সুবিধা নেই, ডিফল্ট মিরপুর-১০ ব্যবহৃত হচ্ছে');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocationLabel('বর্তমান জিপিএস অবস্থান');
        setGpsLoading(false);
        onAnnounce('জিপিএস লোকেশন আপডেট হয়েছে');
      },
      () => {
        setGpsLoading(false);
        onAnnounce('জিপিএস অনুমতি মেলেনি, মিরপুর-১০ লোকেশন রাখা হয়েছে');
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const startDeviceCamera = async (requestedFacing: 'environment' | 'user') => {
    stopCameraStream();
    setCameraErrorBn(null);
    setCameraStatusBn('ক্যামেরা অনুমতি যাচাই হচ্ছে...');

    const session = await requestBackendMediaSession('camera');
    if (!session.authorized) {
      setCameraErrorBn('ক্যামেরা সেশন অনুমোদন দেয়নি।');
      return;
    }

    setCameraStatusBn(session.promptReasonBn);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraErrorBn(
        'এই ব্রাউজারে সরাসরি ক্যামেরা সমর্থিত নয়। নিচে থেকে ছবি আপলোড করুন।'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: requestedFacing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      cameraStreamRef.current = stream;
      setCameraStatusBn('ক্যামেরা চালু আছে — ছবি তুলতে নিচের বোতামে চাপ দিন');
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
    } catch {
      setCameraErrorBn(
        'ক্যামেরা অ্যাক্সেস অনুমোদিত হয়নি বা ক্যামেরা পাওয়া যায়নি। নিচে থেকে ডিভাইসের ছবি বেছে নিন।'
      );
    }
  };

  const handleOpenCamera = async () => {
    setCameraModalOpen(true);
    await startDeviceCamera(facingMode);
  };

  const handleFlipCamera = async () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    await startDeviceCamera(nextFacing);
  };

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    stopCameraStream();
    setCameraModalOpen(false);
    void persistPhotoToDatabase(dataUrl);
    onAnnounce('ক্যামেরা থেকে ছবি তোলা ও সংরক্ষণ সম্পন্ন হয়েছে');
  };

  const handleFilePicked = (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCameraModalOpen(false);
        stopCameraStream();
        void persistPhotoToDatabase(reader.result);
        onAnnounce('ছবি সংযুক্ত করা হয়েছে');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleToggleVoiceNote = async () => {
    if (isRecordingVoice) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      stopVoiceStream();
      setIsRecordingVoice(false);
      setVoiceStatusBn('ভয়েস নোট ডেটাবেসে সংরক্ষণ হচ্ছে...');
      onAnnounce('বাংলা ভয়েস নোট রেকর্ড সম্পন্ন হয়েছে');
      return;
    }

    setVoiceStatusBn('মাইক্রোফোন অনুমতি যাচাই হচ্ছে...');
    const session = await requestBackendMediaSession('audio');
    if (!session.authorized) {
      setVoiceStatusBn('ভয়েস সেশন অনুমোদন দেয়নি');
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceStatusBn('এই ব্রাউজারে মাইক্রোফোন সমর্থিত নয়');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia(session.constraints);
      voiceStreamRef.current = stream;
      voiceChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          voiceChunksRef.current.push(ev.data);
        }
      };
      recorder.onstop = () => {
        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(voiceChunksRef.current, { type: mimeType });
        const localUrl = URL.createObjectURL(blob);
        setVoiceAudioUrl(localUrl);

        void blobToBase64(blob)
          .then((dataBase64) =>
            uploadMediaAsset({
              mediaType: 'audio',
              mimeType,
              dataBase64,
              durationSec: voiceSecondsRef.current,
            })
          )
          .then((uploaded) => {
            if (uploaded.ok && uploaded.mediaId && uploaded.url) {
              setSavedVoiceMediaId(uploaded.mediaId);
              setVoiceAudioUrl(uploaded.url);
              setVoiceStatusBn('ভয়েস নোট ডেটাবেসে স্থায়ীভাবে সংরক্ষিত হয়েছে');
            } else {
              setVoiceStatusBn('ভয়েস নোট প্রস্তুত হয়েছে');
            }
          });
      };

      recorder.start();
      voiceSecondsRef.current = 0;
      setVoiceSeconds(0);
      setIsRecordingVoice(true);
      setVoiceStatusBn('রেকর্ডিং চলছে... বাংলায় বলুন');
      onAnnounce('মাইক্রোফোন চালু হয়েছে, এখন কথা বলুন');

      let elapsed = 0;
      voiceTimerRef.current = window.setInterval(() => {
        elapsed += 1;
        voiceSecondsRef.current = elapsed;
        setVoiceSeconds(elapsed);
        if (elapsed >= session.maxDurationSec) {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
          }
          stopVoiceStream();
          setIsRecordingVoice(false);
        }
      }, 1000);

      const win = window as unknown as {
        SpeechRecognition?: new () => {
          lang: string;
          continuous: boolean;
          interimResults: boolean;
          onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
          start: () => void;
          stop: () => void;
        };
        webkitSpeechRecognition?: new () => {
          lang: string;
          continuous: boolean;
          interimResults: boolean;
          onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
          start: () => void;
          stop: () => void;
        };
      };
      const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (SpeechCtor) {
        const rec = new SpeechCtor();
        rec.lang = 'bn-BD';
        rec.continuous = true;
        rec.interimResults = false;
        rec.onresult = (event) => {
          const lastIdx = event.results.length - 1;
          const transcript = event.results[lastIdx]?.[0]?.transcript?.trim();
          if (transcript) {
            setDescriptionBn((prev) => (prev ? `${prev} ${transcript}` : transcript));
          }
        };
        rec.start();
        speechRecRef.current = rec;
      }
    } catch {
      setVoiceStatusBn('মাইক্রোফোন অনুমতি দেওয়া হয়নি। নিচের বক্সে বাংলায় লিখুন।');
      onAnnounce('মাইক্রোফোন অ্যাক্সেস বাতিল করা হয়েছে');
    }
  };

  const handleSendOtp = async () => {
    setSendingOtp(true);
    const res = await requestSmsOtp(phone);
    setSendingOtp(false);
    if (!res.ok) {
      setOtpHintBn(res.error || 'OTP পাঠানো যায়নি।');
      return;
    }
    if (res.referenceNo) {
      setOtpReferenceNo(res.referenceNo);
    }
    const msg = res.dispatch?.messageBn || 'OTP পাঠানো হয়েছে।';
    setOtpHintBn(msg);
    if (!otp && res.demoOtp) {
      setOtp(res.demoOtp);
    }
    onAnnounce(msg);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const res = await submitHazardReport({
      category: selectedCategory,
      locationBn: locationLabel.trim() || 'মিরপুর-১০',
      lat: coords.lat,
      lng: coords.lng,
      descriptionBn:
        descriptionBn.trim() ||
        `${locationLabel.trim() || 'মিরপুর-১০'} এলাকায় সমস্যা শনাক্ত হয়েছে।`,
      phone: phone.trim() || '01912345678',
      otp: otp || '4821',
      referenceNo: otpReferenceNo || undefined,
      photoUrl: photoPreview,
      photoMediaId: savedPhotoMediaId,
      voiceMediaId: savedVoiceMediaId,
      voiceNoteAttached: Boolean(voiceAudioUrl || savedVoiceMediaId),
    });
    setSubmitting(false);
    if (!res.ok || !res.hazard || !res.report) {
      setOtpHintBn(res.error || 'রিপোর্ট পাঠানো যায়নি।');
      return;
    }
    onReportCreated(res.hazard, res.report);
    const msg = res.dispatch?.messageBn || `${res.report.id} সফলভাবে সংরক্ষিত হয়েছে।`;
    setSubmitBanner({
      reportId: res.report.id,
      messageBn: msg,
    });
    onAnnounce(`${res.report.id} সফলভাবে পাঠানো হয়েছে`);
  };

  const renderCategoryIcon = (cat: HazardCategory) => {
    switch (cat) {
      case 'fire':
        return <Flame className="h-5 w-5 text-red-600" aria-hidden="true" />;
      case 'road_accident':
        return <Car className="h-5 w-5 text-rose-600" aria-hidden="true" />;
      case 'movement_protest':
        return <Megaphone className="h-5 w-5 text-purple-700" aria-hidden="true" />;
      case 'police_blockade':
        return <ShieldBan className="h-5 w-5 text-indigo-700" aria-hidden="true" />;
      case 'open_manhole':
        return <AlertTriangle className="h-5 w-5 text-[#DC2626]" aria-hidden="true" />;
      case 'waterlogging':
        return <Droplets className="h-5 w-5 text-[#2563EB]" aria-hidden="true" />;
      case 'broken_footpath':
        return <Layers className="h-5 w-5 text-[#D97706]" aria-hidden="true" />;
      case 'broken_light':
        return <Lightbulb className="h-5 w-5 text-[#D97706]" aria-hidden="true" />;
      case 'encroachment':
        return <Shield className="h-5 w-5 text-[#0F766E]" aria-hidden="true" />;
      case 'unsafe_crossing':
        return <RouteIcon className="h-5 w-5 text-[#0F766E]" aria-hidden="true" />;
      case 'fallen_tree':
        return <Trees className="h-5 w-5 text-emerald-700" aria-hidden="true" />;
      case 'gas_power_hazard':
        return <Zap className="h-5 w-5 text-orange-600" aria-hidden="true" />;
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
      {/* Left column: 12 Hazard Categories + Area/GPS + Camera/Voice + Description */}
      <div className="space-y-4 lg:col-span-7">
        <fieldset className="space-y-2.5">
          <legend className="text-sm font-bold text-slate-900">
            ১. সমস্যার ধরন বেছে নিন (১২টি ক্যাটাগরি)
          </legend>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
            {HAZARD_CATEGORIES.map((item) => {
              const selected = selectedCategory === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedCategory(item.id)}
                  aria-pressed={selected}
                  className={`flex min-h-[78px] flex-col items-center justify-center gap-1.5 rounded-2xl border p-2.5 text-center transition-all ${
                    selected
                      ? 'border-[#0F766E] bg-[#CCFBF1]/60 text-[#0F766E] shadow-xs ring-1 ring-[#0F766E]'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  {renderCategoryIcon(item.id)}
                  <span className="text-xs font-semibold leading-tight">{item.labelBn}</span>
                </button>
              );
            })}
          </div>
        </fieldset>

        {/* Area Picker & Auto-GPS Bar */}
        <div className="rounded-2xl border border-[#CCFBF1] bg-[#F0FDFA] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2 text-xs text-slate-800">
              <MapPin className="h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
              <span className="truncate font-mono-nums font-semibold">
                {coords.lat.toFixed(4)}° N, {coords.lng.toFixed(4)}° E
              </span>
            </div>
            <button
              type="button"
              onClick={handleRefreshGps}
              disabled={gpsLoading}
              aria-label="জিপিএস আপডেট করুন"
              className="flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-xl bg-white px-3 py-1 text-xs font-semibold text-[#0F766E] border border-[#CCFBF1] hover:bg-slate-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${gpsLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>অটো-জিপিএস</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <label htmlFor="report-area-preset" className="block text-[11px] font-medium text-slate-600">
                এলাকা নির্বাচন করুন
              </label>
              <select
                id="report-area-preset"
                value={AREA_PRESETS.find((a) => a.labelBn === locationLabel)?.id || ''}
                onChange={(e) => {
                  const found = AREA_PRESETS.find((a) => a.id === e.target.value);
                  if (found) {
                    setLocationLabel(found.labelBn);
                    setCoords({ lat: found.lat, lng: found.lng });
                  }
                }}
                className="mt-1 min-h-[40px] w-full rounded-xl border border-[#99F6E4] bg-white px-2.5 text-xs font-semibold text-slate-800"
              >
                <option value="">এলাকা বাছুন বা নিচে লিখুন</option>
                {AREA_PRESETS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.labelBn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="report-location-text" className="block text-[11px] font-medium text-slate-600">
                নির্দিষ্ট স্থান / রাস্তার নাম
              </label>
              <input
                id="report-location-text"
                type="text"
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
                placeholder="যেমন: মিরপুর-১০ গোলচত্বর"
                className="mt-1 min-h-[40px] w-full rounded-xl border border-[#99F6E4] bg-white px-3 text-xs font-semibold text-slate-900 focus:border-[#0F766E] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Camera & Bangla Voice Note triggers */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleOpenCamera}
            className="flex min-h-[78px] flex-col items-center justify-center gap-1 rounded-2xl border border-slate-200 bg-white px-3 py-3 text-center shadow-xs transition-colors hover:border-[#0F766E] hover:bg-[#F0FDFA]"
          >
            <Camera className="h-5 w-5 text-[#0F766E]" aria-hidden="true" />
            <span className="text-sm font-bold text-slate-900">ছবি তুলুন / আপলোড</span>
            <span className="text-[11px] text-slate-500">স্থায়ীভাবে সংরক্ষিত হবে</span>
          </button>

          <button
            type="button"
            onClick={handleToggleVoiceNote}
            aria-pressed={isRecordingVoice}
            className={`flex min-h-[78px] flex-col items-center justify-center gap-1 rounded-2xl border px-3 py-3 text-center shadow-xs transition-colors ${
              isRecordingVoice
                ? 'border-[#DC2626] bg-rose-50 text-[#991B1B]'
                : 'border-slate-200 bg-white hover:border-[#0F766E] hover:bg-[#F0FDFA]'
            }`}
          >
            {isRecordingVoice ? (
              <Square className="h-5 w-5 text-[#DC2626]" aria-hidden="true" />
            ) : (
              <Mic className="h-5 w-5 text-[#0F766E]" aria-hidden="true" />
            )}
            <span className="text-sm font-bold text-slate-900">
              {isRecordingVoice ? `রেকর্ডিং বন্ধ (${voiceSeconds}s)` : 'বাংলা ভয়েস নোট'}
            </span>
            <span className="text-[11px] text-slate-500">
              {isRecordingVoice ? 'ট্যাপ করে থামান' : 'অডিও রেকর্ড করুন'}
            </span>
          </button>
        </div>

        {voiceStatusBn && (
          <div className="rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-xs text-slate-700">
            <p className="font-semibold text-[#0F766E]">{voiceStatusBn}</p>
            {voiceAudioUrl && (
              <audio
                controls
                src={voiceAudioUrl}
                className="mt-2 h-9 w-full"
                aria-label="রেকর্ড করা বাংলা ভয়েস নোট"
              />
            )}
          </div>
        )}

        {/* Bangla Description */}
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
          <label htmlFor="hazard-description" className="block text-xs font-medium text-slate-500">
            ঘটনার সংক্ষিপ্ত বিবরণ (বাংলায় লিখুন)
          </label>
          <textarea
            id="hazard-description"
            rows={2}
            value={descriptionBn}
            onChange={(e) => setDescriptionBn(e.target.value)}
            placeholder="যেমন: মূল রাস্তার ডান পাশে হাঁটুপানি জমে আছে বা রাস্তায় দুর্ঘটনা ঘটেছে..."
            className="mt-1.5 w-full resize-none bg-transparent text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
        </div>
      </div>

      {/* Right column: Photo Preview + Optional SMS Verification + Submit */}
      <div className="space-y-4 lg:col-span-5">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingPhoto(true);
          }}
          onDragLeave={() => setIsDraggingPhoto(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingPhoto(false);
            handleFilePicked(e.dataTransfer.files?.[0]);
          }}
          className={`relative overflow-hidden rounded-3xl border bg-slate-100 transition-colors ${
            isDraggingPhoto ? 'border-[#0F766E] ring-2 ring-[#0F766E]' : 'border-slate-200'
          }`}
        >
          <img
            src={photoPreview}
            alt="রিপোর্ট করা বিপদের ছবি প্রিভিউ"
            referrerPolicy="no-referrer"
            className="aspect-[16/10] w-full object-cover"
          />
          {photoUploadStatusBn && (
            <div className="bg-slate-900/80 px-3 py-1.5 text-[11px] font-semibold text-emerald-300 backdrop-blur-sm">
              {photoUploadStatusBn}
            </div>
          )}
          <div className="absolute bottom-2.5 right-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={handleOpenCamera}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-slate-900/80 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm hover:bg-slate-900"
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              <span>ক্যামেরা</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-slate-800 backdrop-blur-sm hover:bg-white"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>বদলান</span>
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFilePicked(e.target.files?.[0])}
          />
        </div>

        {/* SMS Receipt Phone + Optional OTP */}
        <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-slate-900">
              ২. নিশ্চিতকরণ SMS নম্বর
            </span>
            <span className="text-xs font-semibold text-[#0F766E]">রিয়েল-টাইম SMS</span>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <label htmlFor="report-phone" className="sr-only">
              মোবাইল নম্বর
            </label>
            <input
              id="report-phone"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="019XXXXXXXX"
              className="font-mono-nums min-h-[44px] min-w-[140px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-900"
            />
            <button
              type="button"
              onClick={handleSendOtp}
              disabled={sendingOtp}
              className="min-h-[44px] rounded-xl border border-[#0F766E] bg-white px-3 text-xs font-bold text-[#0F766E] hover:bg-[#F0FDFA]"
            >
              {sendingOtp ? 'পাঠাচ্ছে...' : 'OTP পাঠান'}
            </button>
            <label htmlFor="report-otp" className="sr-only">
              OTP কোড
            </label>
            <input
              id="report-otp"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              placeholder="ঐচ্ছিক OTP"
              className="font-mono-nums min-h-[44px] w-28 rounded-xl border border-slate-200 bg-slate-50 px-3 text-center text-sm font-semibold text-slate-900"
            />
          </div>
          {otpHintBn && (
            <p className="mt-2 text-xs font-medium text-[#0F766E]">{otpHintBn}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-5 py-3.5 text-base font-semibold text-white shadow-sm transition-colors hover:bg-[#0D5F58] active:scale-[0.99] disabled:opacity-60"
        >
          {submitting ? 'সংরক্ষণ হচ্ছে...' : 'রিপোর্ট সংরক্ষণ ও প্রকাশ করুন'}
        </button>

        {submitBanner && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              <span className="font-semibold">{submitBanner.messageBn}</span>
            </div>
            <button
              type="button"
              onClick={() => onTrackReport(submitBanner.reportId)}
              className="font-bold text-[#0F766E] underline"
            >
              {submitBanner.reportId} ট্র্যাক করুন →
            </button>
          </div>
        )}
      </div>

      {/* Live Device Camera Modal */}
      {cameraModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="camera-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <h2 id="camera-modal-title" className="text-base font-bold text-slate-900">
                ডিভাইস ক্যামেরা (বিপদের ছবি)
              </h2>
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  setCameraModalOpen(false);
                }}
                aria-label="ক্যামেরা বন্ধ করুন"
                className="flex h-10 w-10 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              {cameraStatusBn && (
                <p className="text-xs font-medium text-[#0F766E]">{cameraStatusBn}</p>
              )}

              <div className="relative overflow-hidden rounded-2xl bg-slate-900 aspect-video">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
                {cameraErrorBn && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-900/90 p-5 text-center text-white">
                    <Camera className="h-8 w-8 text-teal-300" aria-hidden="true" />
                    <p className="text-xs leading-relaxed text-slate-200">{cameraErrorBn}</p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-xl bg-[#0F766E] px-4 py-2 text-xs font-bold text-white hover:bg-[#0D5F58]"
                    >
                      ডিভাইস থেকে ছবি বেছে নিন
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleFlipCamera}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <SwitchCamera className="h-4 w-4" aria-hidden="true" />
                  <span>ক্যামেরা ঘোরান</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    <span>গ্যালারি</span>
                  </button>
                  {!cameraErrorBn && (
                    <button
                      type="button"
                      onClick={handleCapturePhoto}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F766E] px-5 py-2 text-sm font-bold text-white hover:bg-[#0D5F58]"
                    >
                      <Camera className="h-4 w-4" aria-hidden="true" />
                      <span>ছবি তুলুন</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
