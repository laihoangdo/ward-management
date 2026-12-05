import React, { useState } from 'react';
import { Move, Camera, PanelRight, Maximize2, Layers, ShieldAlert, Check, CheckCircle2, ArrowRight } from 'lucide-react';
import { ResponsiveDialog } from '../../shared/ui';
import { Button, Checkbox, Label } from '../../shared/ui/primitives';

interface MapQuickGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const MapQuickGuideModal: React.FC<MapQuickGuideModalProps> = ({ isOpen, onClose }) => {
  const [dontShowAgain, setDontShowAgain] = useState<boolean>(true);
  const [activeFeatureIndex, setActiveFeatureIndex] = useState<number>(0);

  if (!isOpen) return null;

  const handleFinish = () => {
    if (dontShowAgain) {
      try {
        localStorage.setItem('map_quick_guide_seen_v1', 'true');
      } catch (e) {
        console.warn('LocalStorage not available:', e);
      }
    }
    onClose();
  };

  const guideItems = [
    {
      id: 'edit-coords',
      icon: Move,
      color: 'amber',
      badgeBg: 'bg-amber-500',
      tagColor: 'text-amber-700 bg-amber-50 border-amber-200',
      title: 'Đổi tọa độ nhà (Kéo thả thực địa)',
      buttonPreview: (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-500 text-white rounded-lg text-xs font-bold shadow-xs">
          <Move className="w-3.5 h-3.5" /> Đổi tọa độ nhà
        </span>
      ),
      description:
        'Nhấp để kích hoạt chế độ chỉnh sửa. Toàn bộ ghim nhà trên bản đồ sẽ cho phép nhấp giữ và kéo thả trực tiếp đến vị trí thực tế chính xác.',
      step: 'Bước 1: Bấm nút "Đổi tọa độ nhà" → Bước 2: Kéo ghim nhà đến vị trí mới → Bước 3: Bấm nút "Hoàn thành" màu xanh để đồng bộ lên hệ thống.',
      tip: 'Ghim đã đổi vị trí sẽ hiển thị nhãn "✓ Đã dời" và viền xanh ngọc bích để bạn dễ kiểm tra trước khi lưu.', // taste-skill-ignore: trích nguyên nhãn trạng thái hiện có, không phải icon trang trí
    },
    {
      id: 'capture-map',
      icon: Camera,
      color: 'blue',
      badgeBg: 'bg-blue-600',
      tagColor: 'text-blue-700 bg-blue-50 border-blue-200',
      title: 'Chụp ảnh & Xuất báo cáo nhanh',
      buttonPreview: (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-600 text-white rounded-lg text-xs font-bold shadow-xs">
          <Camera className="w-3.5 h-3.5" /> Chụp ảnh
        </span>
      ),
      description:
        'Chụp lại hiện trạng bản đồ số kèm các bộ lọc, vùng đệm an ninh và thông tin hộ gia đình đang hiển thị chỉ với 1 cú nhấp.',
      step: 'Sau khi chụp, hệ thống mở hộp thoại cho phép Tải ảnh PNG chất lượng cao, Sao chép ảnh vào bộ nhớ tạm hoặc In báo cáo trực tiếp.',
      tip: 'Hỗ trợ chia sẻ nhanh qua Zalo, văn bản báo cáo tuần tra chỉ huy địa bàn.',
    },
    {
      id: 'toggle-panel',
      icon: PanelRight,
      color: 'slate',
      badgeBg: 'bg-slate-700',
      tagColor: 'text-slate-700 bg-slate-100 border-slate-200',
      title: 'Ẩn / Hiện bảng chi tiết hộ gia đình',
      buttonPreview: (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-bold shadow-xs">
          <PanelRight className="w-3.5 h-3.5" /> Ẩn bảng / Hiện bảng
        </span>
      ),
      description:
        'Thu gọn thanh bên phải để mở rộng 100% không gian quan sát bản đồ số, hoặc mở lại để tra cứu hồ sơ nhân khẩu và số điện thoại.',
      step: 'Nhấp trực tiếp vào bất kỳ ghim nhà nào trên bản đồ để bảng chi tiết tự động hiển thị đầy đủ thông tin chủ hộ, hộ khẩu và cảnh báo hồ sơ.',
      tip: 'Bảng chi tiết bao gồm nút gửi nhắc nhở giấy tờ, cập nhật ghi chú an ninh và điều hướng qua các phân hệ.',
    },
    {
      id: 'fullscreen',
      icon: Maximize2,
      color: 'indigo',
      badgeBg: 'bg-slate-900',
      tagColor: 'text-slate-700 bg-slate-100 border-slate-200',
      title: 'Chế độ toàn màn hình (Full Screen)',
      buttonPreview: (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-900 text-white rounded-lg text-xs font-bold shadow-xs">
          <Maximize2 className="w-3.5 h-3.5" /> Toàn màn hình
        </span>
      ),
      description:
        'Tối đa hóa khung nhìn bản đồ, ẩn các thanh tiêu đề trên trang web, thích hợp cho màn hình lớn phòng trực chỉ huy hoặc máy tính bảng tuần tra.',
      step: 'Ở chế độ toàn màn hình, thanh công cụ điều khiển chuyên dụng sẽ xuất hiện ở phía trên cùng để bạn vẫn thao tác đầy đủ các chức năng.',
      tip: 'Nhấn nút "Thu nhỏ" hoặc phím ESC bất kỳ lúc nào để quay lại giao diện thông thường.',
    },
    {
      id: 'layer-switcher',
      icon: Layers,
      color: 'emerald',
      badgeBg: 'bg-emerald-600',
      tagColor: 'text-emerald-700 bg-emerald-50 border-emerald-200',
      title: 'Đổi lớp bản đồ (Vệ tinh / Giao thông)',
      buttonPreview: (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-white text-slate-800 border border-slate-300 rounded-lg text-xs font-bold shadow-xs">
          <Layers className="w-3.5 h-3.5 text-emerald-600" /> Vệ tinh / OSM / Topo
        </span>
      ),
      description:
        'Chuyển đổi linh hoạt giữa Bản đồ không ảnh vệ tinh chi tiết (Google Satellite) và Bản đồ giao thông tiêu chuẩn (OpenStreetMap / CartoDB).',
      step: 'Bấm nút biểu tượng lớp bản đồ nổi ở góc phải màn hình để chọn lớp nền hiển thị phù hợp nhất với điều kiện địa hình.',
      tip: 'Ảnh vệ tinh giúp nhận diện chính xác hình dáng mái nhà, cây cối và ngõ hẻm thực tế.',
    },
    {
      id: 'security-zones',
      icon: ShieldAlert,
      color: 'rose',
      badgeBg: 'bg-rose-600',
      tagColor: 'text-rose-700 bg-rose-50 border-rose-200',
      title: 'Vùng cảnh báo an ninh & Bộ lọc',
      buttonPreview: (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold shadow-xs">
          <ShieldAlert className="w-3.5 h-3.5 text-rose-600" /> Vùng an ninh (45m - 70m)
        </span>
      ),
      description:
        'Bật hiển thị bán kính an ninh tự động quanh các cơ sở kinh doanh nhạy cảm hoặc hộ có tài liệu tạm trú/căn cước hết hạn.',
      step: 'Kết hợp cùng thanh bộ lọc để lọc theo Ấp 1, Ấp 2, tuyến đường hoặc tìm kiếm nhanh theo số nhà/tên chủ hộ.',
      tip: 'Bán kính đỏ (70m) biểu thị đối tượng cần lưu ý trọng điểm, bán kính vàng (45m) biểu thị trường hợp cần nhắc nhở giấy tờ.',
    },
  ];

  const footer = (
    <div className="flex w-full flex-col items-center justify-between gap-3 sm:flex-row">
      <div className="flex items-center gap-2 text-sm">
        <Checkbox id="cb-dont-show-map-guide-again" checked={dontShowAgain} onCheckedChange={value => setDontShowAgain(value === true)} />
        <Label htmlFor="cb-dont-show-map-guide-again" className="font-normal">
          Không tự động hiển thị lại khi mở bản đồ
        </Label>
      </div>
      <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
        <Button id="btn-close-map-guide-later" variant="ghost" onClick={handleFinish}>
          Đóng
        </Button>
        <Button id="btn-confirm-map-guide-start" onClick={handleFinish}>
          Bắt đầu sử dụng bản đồ
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );

  return (
    <ResponsiveDialog open={isOpen} onClose={handleFinish} title="Hướng dẫn nhanh các nút trên bản đồ" size="xl" footer={footer}>
      <div id="modal-map-quick-guide-content" className="flex flex-col">
        {/* Navigation Tabs (Quick selector for items) */}
        <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 overflow-x-auto scrollbar-none flex items-center gap-2 shrink-0">
          <span className="text-xs font-semibold text-slate-500 shrink-0 mr-1 hidden md:inline">Xem tính năng:</span>
          {guideItems.map((item, idx) => {
            const Icon = item.icon;
            const isActive = activeFeatureIndex === idx;
            return (
              <button
                key={item.id}
                onClick={() => setActiveFeatureIndex(idx)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-xs'
                    : 'bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-slate-200'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-amber-400' : 'text-slate-400'}`} />
                <span>{item.title.split('(')[0].trim()}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Main Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1 bg-slate-50/50">
          {/* Active Highlight Banner */}
          {(() => {
            const active = guideItems[activeFeatureIndex];
            const Icon = active.icon;
            return (
              <div className="p-5 bg-white rounded-2xl border border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl ${active.badgeBg} text-white flex items-center justify-center shadow-md shrink-0`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <span className={`text-[12px] font-bold px-2 py-0.5 rounded-md border ${active.tagColor}`}>
                        Tính năng {activeFeatureIndex + 1}/{guideItems.length}
                      </span>
                      <h3 className="text-base font-bold text-slate-900 mt-0.5">{active.title}</h3>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400 hidden sm:inline">Mẫu nút bấm:</span>
                    {active.buttonPreview}
                  </div>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed font-medium">{active.description}</p>

                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/80 text-xs text-slate-700 space-y-1.5">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <ArrowRight className="w-3.5 h-3.5 text-blue-600" />
                    <span>Quy trình thao tác:</span>
                  </div>
                  <p className="pl-5 text-slate-600">{active.step}</p>

                  <div className="font-bold text-emerald-800 flex items-center gap-1.5 pt-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Mẹo thực tế:</span>
                  </div>
                  <p className="pl-5 text-emerald-700">{active.tip}</p>
                </div>
              </div>
            );
          })()}

          {/* Grid Overview of all 6 Features */}
          <div>
            <h4 className="text-sm font-semibold text-slate-600 mb-3 flex items-center gap-1.5">
              <span>Danh mục toàn bộ các công cụ bản đồ</span>
              <span className="text-[12px] bg-slate-200 text-slate-700 px-1.5 py-0.2 rounded-full font-bold">6 công cụ</span>
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {guideItems.map((item, idx) => {
                const Icon = item.icon;
                const isSelected = activeFeatureIndex === idx;
                return (
                  <div
                    key={item.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    onClick={() => setActiveFeatureIndex(idx)}
                    onKeyDown={event => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setActiveFeatureIndex(idx);
                      }
                    }}
                    className={`p-4 rounded-2xl border transition-colors cursor-pointer text-left relative flex flex-col justify-between ${
                      isSelected
                        ? 'bg-white border-blue-500 ring-2 ring-blue-200'
                        : 'bg-white border-slate-200 hover:border-slate-300 hover:shadow-sm'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <div className={`w-8 h-8 rounded-lg ${item.badgeBg} text-white flex items-center justify-center shrink-0`}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <span className="text-xs font-bold text-slate-900">{item.title}</span>
                        </div>
                        {isSelected && (
                          <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-[12px]">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2 mt-1 leading-relaxed">{item.description}</p>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[12px]">
                      <span className="text-slate-400">Vị trí nút:</span>
                      {item.buttonPreview}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </ResponsiveDialog>
  );
};
