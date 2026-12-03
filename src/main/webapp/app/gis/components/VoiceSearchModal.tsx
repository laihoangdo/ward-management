import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  X,
  Volume2,
  Sparkles,
  Check,
  RotateCcw,
  AlertCircle,
  Radio,
  MapPin,
  Building,
  AlertTriangle,
  ExternalLink,
  Edit3,
} from 'lucide-react';
import { ResponsiveDialog } from '../../shared/ui';

interface VoiceSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplySearch: (query: string) => void;
  currentQuery?: string;
  onAutoNavigateHouseholds?: () => void;
}

// Tactical suggested voice keywords for field officers in Xã Bà Điểm
const QUICK_TACTICAL_KEYWORDS = [
  { label: 'Phan Văn Hớn', icon: MapPin, type: 'street' },
  { label: 'Nguyễn Ảnh Thủ', icon: MapPin, type: 'street' },
  { label: 'Ấp Bắc Lân', icon: MapPin, type: 'hamlet' },
  { label: 'Ấp Tiền Lân', icon: MapPin, type: 'hamlet' },
  { label: 'Karaoke', icon: Building, type: 'business' },
  { label: 'Nhà trọ', icon: Building, type: 'business' },
  { label: 'Cảnh báo', icon: AlertTriangle, type: 'warning' },
];

export const VoiceSearchModal: React.FC<VoiceSearchModalProps> = ({
  isOpen,
  onClose,
  onApplySearch,
  currentQuery = '',
  onAutoNavigateHouseholds,
}) => {
  const [isListening, setIsListening] = useState<boolean>(false);
  const [transcript, setTranscript] = useState<string>('');
  const [interimText, setInterimText] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPermissionDenied, setIsPermissionDenied] = useState<boolean>(false);

  const recognitionRef = useRef<any>(null);
  const isStartedRef = useRef<boolean>(false);

  // Helper to clean common voice prefixes
  const cleanSpokenQuery = (raw: string): string => {
    let text = raw.trim();
    // Remove punctuation at the end like . , ?
    text = text.replace(/[.,?!]+$/g, '');

    // List of common Vietnamese voice search prefixes
    const prefixes = [
      /^(tìm kiếm hộ dân|tìm kiếm hộ|tìm kiếm cơ sở|tìm kiếm nhà|tìm kiếm)\s+/i,
      /^(tìm hộ dân|tìm hộ|tìm nhà|tìm cơ sở|tìm)\s+/i,
      /^(kiểm tra hộ|kiểm tra nhà|kiểm tra cơ sở|kiểm tra)\s+/i,
      /^(tra cứu hộ|tra cứu cơ sở|tra cứu)\s+/i,
      /^(xem hộ|xem nhà|xem)\s+/i,
      /^(cho tôi xem hộ|cho tôi xem)\s+/i,
      /^(số nhà)\s+/i,
    ];

    for (const prefix of prefixes) {
      if (prefix.test(text)) {
        text = text.replace(prefix, '');
        break;
      }
    }

    return text.trim();
  };

  // Stop listening safely
  const stopListening = () => {
    isStartedRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
  };

  // Start Speech Recognition
  const startListening = () => {
    // Prevent double start
    stopListening();

    setErrorMessage(null);
    setIsPermissionDenied(false);

    const SpeechRecognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition ||
      (window as any).mozSpeechRecognition ||
      (window as any).msSpeechRecognition;

    if (!SpeechRecognition) {
      setErrorMessage(
        'Trình duyệt chưa hỗ trợ Web Speech API trực tiếp hoặc đang chạy trong chế độ bảo mật nghiêm ngặt. Cán bộ có thể gõ nội dung hoặc bấm từ khóa nhanh bên dưới.',
      );
      return;
    }

    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(40);
      }

      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;

      recognition.lang = 'vi-VN';
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        isStartedRef.current = true;
        setIsListening(true);
        setErrorMessage(null);
      };

      recognition.onresult = (event: any) => {
        let currentInterim = '';
        let finalPhrase = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const item = event.results[i];
          if (item.isFinal) {
            finalPhrase += item[0].transcript;
          } else {
            currentInterim += item[0].transcript;
          }
        }

        if (finalPhrase) {
          const cleaned = cleanSpokenQuery(finalPhrase);
          setTranscript(cleaned || finalPhrase);
          setInterimText('');
        } else {
          setInterimText(currentInterim);
        }
      };

      recognition.onerror = (event: any) => {
        const err = event.error;
        console.warn('Speech recognition error event:', err);
        isStartedRef.current = false;
        setIsListening(false);

        if (err === 'not-allowed' || err === 'permission-denied') {
          setIsPermissionDenied(true);
          setErrorMessage(
            'Quyền truy cập Microphone chưa được cấp hoặc bị chặn bởi trình duyệt/iframe. Cán bộ có thể mở ứng dụng trong Tab mới (New Tab) hoặc cấp quyền Micro trên thanh địa chỉ.',
          );
        } else if (err === 'no-speech') {
          setErrorMessage('Chưa nhận diện được âm thanh. Cán bộ vui lòng bấm "Nói lại" và nói rõ ràng vào micro.');
        } else if (err === 'network') {
          setErrorMessage('Lỗi mạng khi kết nối máy chủ nhận diện giọng nói. Vui lòng kiểm tra kết nối.');
        } else if (err === 'aborted') {
          // Normal abort when switching
        } else {
          setErrorMessage(`Lỗi nhận diện (${err}). Vui lòng thử lại hoặc chọn từ khóa nhanh.`);
        }
      };

      recognition.onend = () => {
        isStartedRef.current = false;
        setIsListening(false);
      };

      recognition.start();
    } catch (err: any) {
      console.error('Failed to initialize speech recognition:', err);
      isStartedRef.current = false;
      setIsListening(false);
      setErrorMessage('Không thể khởi động micro: ' + (err?.message || 'Thiết bị hoặc trình duyệt không cho phép.'));
    }
  };

  // Lifecycle when modal opens
  useEffect(() => {
    if (isOpen) {
      setTranscript(currentQuery);
      setInterimText('');
      setErrorMessage(null);
      setIsPermissionDenied(false);

      // Give browser a short tick before starting recognition
      const timer = setTimeout(() => {
        startListening();
      }, 100);

      return () => {
        clearTimeout(timer);
        stopListening();
      };
    } else {
      stopListening();
    }
  }, [isOpen]);

  const handleApply = (finalText: string) => {
    const textToSearch = finalText.trim();
    if (textToSearch) {
      onApplySearch(textToSearch);
      if (onAutoNavigateHouseholds) {
        onAutoNavigateHouseholds();
      }
    }
    stopListening();
    onClose();
  };

  const handleOpenInNewTab = () => {
    try {
      window.open(window.location.href, '_blank');
    } catch (e) {
      console.warn('Cannot open new tab:', e);
    }
  };

  const handleClose = () => {
    stopListening();
    onClose();
  };

  return (
    <ResponsiveDialog
      open={isOpen}
      onClose={handleClose}
      size="sm"
      closeLabel="Đóng cửa sổ"
      className="gis-voice-dialog"
      title={
        <span className="inline-flex items-center gap-2">
          <Mic
            aria-hidden="true"
            className={`w-4 h-4 shrink-0 ${isListening ? 'text-rose-600 dark:text-rose-400' : 'text-[var(--gis-accent-text,#1c4e3a)]'}`}
          />
          <span>Trợ lý giọng nói An ninh Địa bàn</span>
        </span>
      }
      subtitle={
        <span className="inline-flex items-center gap-1.5">
          <Radio
            aria-hidden="true"
            className={`w-3 h-3 ${isListening ? 'animate-spin text-rose-600 dark:text-rose-400' : 'text-[var(--gis-accent-text,#1c4e3a)]'}`}
          />
          <span>{isListening ? 'Đang lắng nghe (Tiếng Việt)' : 'Tìm kiếm giọng nói'}</span>
        </span>
      }
      footer={
        <div className="gis-voice-footer w-full flex items-center justify-between gap-2 flex-nowrap">
          <button
            type="button"
            onClick={startListening}
            className="px-3 py-2 bg-[var(--gis-surface-soft,#f1f5f3)] hover:bg-[var(--gis-selected,#e8f1ec)] text-[var(--gis-text,#172c35)] border border-[var(--gis-border,#dce3e6)] font-semibold rounded-lg text-xs whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer min-h-[40px]"
          >
            <RotateCcw aria-hidden="true" className="w-3.5 h-3.5" />
            <span>Nói lại</span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleClose}
              className="px-3 py-2 text-[var(--gis-muted,#526170)] hover:text-[var(--gis-text,#172c35)] text-xs font-semibold whitespace-nowrap cursor-pointer min-h-[40px]"
            >
              Đóng
            </button>

            <button
              id="btn-voice-confirm-search"
              type="button"
              onClick={() => handleApply(transcript || interimText)}
              disabled={!transcript && !interimText}
              className="px-3.5 py-2 bg-[var(--gis-primary,#1c4e3a)] hover:bg-[var(--gis-primary-hover,#153c2c)] text-white font-semibold rounded-lg text-xs sm:text-sm whitespace-nowrap transition-colors flex items-center gap-1.5 cursor-pointer min-h-[40px] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Check aria-hidden="true" className="w-4 h-4" />
              <span>Áp dụng tìm kiếm</span>
            </button>
          </div>
        </div>
      }
    >
      <div className="gis-voice-body space-y-4">
        {/* Main Visualizer & Mic Button */}
        <div className="flex flex-col items-center justify-center py-2 text-center">
          <div className="relative mb-3">
            <button
              type="button"
              id="btn-voice-toggle-listening"
              onClick={isListening ? stopListening : startListening}
              className={`relative w-20 h-20 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                isListening
                  ? 'bg-rose-600 text-white ring-4 ring-rose-300 dark:ring-rose-900'
                  : 'bg-[var(--gis-primary,#1c4e3a)] hover:bg-[var(--gis-primary-hover,#153c2c)] text-white'
              }`}
              title={isListening ? 'Nhấn để dừng nhận diện' : 'Nhấn vào để bắt đầu nói'}
              aria-label={isListening ? 'Nhấn để dừng nhận diện' : 'Nhấn vào để bắt đầu nói'}
            >
              {isListening ? <Mic aria-hidden="true" className="w-9 h-9" /> : <MicOff aria-hidden="true" className="w-9 h-9" />}
            </button>
          </div>

          {/* Voice Status Text */}
          <div className="space-y-1">
            <h4 className="gis-voice-status text-sm font-semibold text-[var(--gis-muted,#526170)] flex items-center justify-center gap-1.5">
              <Volume2 aria-hidden="true" className={`w-3.5 h-3.5 ${isListening ? 'text-rose-500' : 'text-[var(--gis-muted,#526170)]'}`} />
              <span>
                {isListening
                  ? 'Đang lắng nghe... Nói tên chủ hộ, số nhà, hoặc cơ sở'
                  : transcript
                    ? 'Đã ghi nhận nội dung tìm kiếm'
                    : 'Bấm vào Micro tròn ở trên để bắt đầu nói'}
              </span>
            </h4>
          </div>

          {/* Editable Query Box with Realtime Voice Feedback */}
          <div className="w-full mt-3">
            <div className="relative">
              <input
                type="text"
                aria-label="Từ khóa tìm kiếm bằng giọng nói"
                value={transcript || interimText}
                onChange={e => {
                  setTranscript(e.target.value);
                  setInterimText('');
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleApply(transcript || interimText);
                  }
                }}
                placeholder="Nói vào micro hoặc gõ từ khóa tìm kiếm..."
                className="w-full pl-9 pr-10 py-2.5 text-sm sm:text-base font-semibold bg-[var(--gis-surface-soft,#f1f5f3)] border border-[var(--gis-control-border,#84939c)] rounded-lg focus:outline-none focus:border-[var(--gis-primary,#1c4e3a)] focus:bg-[var(--gis-surface,#ffffff)] text-[var(--gis-text,#172c35)] placeholder-[var(--gis-muted,#526170)] text-center transition-colors"
              />
              <Edit3 aria-hidden="true" className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--gis-muted,#526170)]" />
              {(transcript || interimText) && (
                <button
                  type="button"
                  aria-label="Xóa nhanh"
                  onClick={() => {
                    setTranscript('');
                    setInterimText('');
                  }}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[var(--gis-muted,#526170)] hover:text-[var(--gis-text,#172c35)] p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center cursor-pointer"
                  title="Xóa nhanh"
                >
                  <X aria-hidden="true" className="w-4 h-4" />
                </button>
              )}
            </div>
            {interimText && !transcript && (
              <div className="text-[12px] text-[var(--gis-accent-text,#1c4e3a)] font-medium mt-1">
                Đang nhận dạng thời gian thực: "{interimText}"
              </div>
            )}
          </div>
        </div>

        {/* Error Message & Permission guidance */}
        {errorMessage && (
          <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg text-amber-800 dark:text-amber-200 text-xs space-y-2">
            <div className="flex items-start gap-2">
              <AlertCircle aria-hidden="true" className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
              <div className="flex-1 leading-relaxed">{errorMessage}</div>
            </div>
            {isPermissionDenied && (
              <div className="pt-1 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenInNewTab}
                  className="px-2.5 py-1.5 bg-amber-700 hover:bg-amber-800 text-white rounded-md text-[12px] font-bold flex items-center gap-1 min-h-[40px] cursor-pointer transition-colors"
                >
                  <ExternalLink aria-hidden="true" className="w-3 h-3" />
                  <span>Mở app ở Tab mới để cấp quyền Micro</span>
                </button>
                <button
                  type="button"
                  onClick={startListening}
                  className="px-2.5 py-1.5 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 text-slate-800 dark:text-slate-200 rounded-md text-[12px] font-bold min-h-[40px] cursor-pointer transition-colors"
                >
                  Thử lại
                </button>
              </div>
            )}
          </div>
        )}

        {/* Quick Tactical Keywords for 1-Tap on the Field */}
        <div className="space-y-2 pt-2 border-t border-[var(--gis-border,#dce3e6)]">
          <div className="flex items-center justify-between text-[12px] font-bold text-[var(--gis-muted,#526170)]">
            <span className="flex items-center gap-1">
              <Sparkles aria-hidden="true" className="w-3.5 h-3.5 text-amber-500" />
              Từ khóa thực địa mẫu (nhấn để áp dụng ngay):
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_TACTICAL_KEYWORDS.map(item => {
              const IconComponent = item.icon;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    setTranscript(item.label);
                    handleApply(item.label);
                  }}
                  className="px-2.5 py-1.5 bg-[var(--gis-surface-soft,#f1f5f3)] hover:bg-[var(--gis-selected,#e8f1ec)] hover:text-[var(--gis-on-selected,#153c2c)] border border-[var(--gis-border,#dce3e6)] rounded-lg text-xs font-semibold text-[var(--gis-text,#172c35)] transition-colors flex items-center gap-1.5 cursor-pointer min-h-[40px]"
                >
                  <IconComponent aria-hidden="true" className="w-3 h-3 text-[var(--gis-muted,#526170)]" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </ResponsiveDialog>
  );
};
