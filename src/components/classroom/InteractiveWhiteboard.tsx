import React, { useEffect, useRef, useState } from 'react';
import type { NormalizedPoint, WhiteboardStroke, WhiteboardTool } from './types';

interface InteractiveWhiteboardProps {
  isTeacher: boolean;
  userId: string;
  allowStudentsDraw: boolean;
  strokes: WhiteboardStroke[];
  backgroundImage: string | null;
  onAddStroke: (stroke: WhiteboardStroke) => void;
  onClearBoard: () => void;
  onBackgroundChange: (imageDataUrl: string | null) => void;
  onToggleStudentDraw: (allowed: boolean) => void;
}

const PEN_COLORS = [
  { label: 'أسود', hex: '#0F172A' },
  { label: 'أحمر', hex: '#DC2626' },
  { label: 'أزرق', hex: '#1D4ED8' },
  { label: 'أخضر', hex: '#15803D' },
];

const LINE_SIZES = [
  { label: 'رفيع', value: 3 },
  { label: 'متوسط', value: 6 },
  { label: 'عريض', value: 11 },
];

const CANVAS_WIDTH = 1280;
const CANVAS_HEIGHT = 720;

const ALLOWED_IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!ALLOWED_IMAGE_MIME.has(file.type.toLowerCase())) {
      reject(new Error('يرجى اختيار صورة بصيغة PNG أو JPG أو WEBP.'));
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      reject(new Error('حجم الصورة يتجاوز الحد المسموح (6 ميجابايت).'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('تعذر قراءة ملف الصورة.'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxWidth = 1080;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const offscreen = document.createElement('canvas');
        offscreen.width = targetW;
        offscreen.height = targetH;
        const ctx = offscreen.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(offscreen.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = () => reject(new Error('تعذر معالجة الصورة المرفوعة.'));
      img.src = src;
    };
    reader.onerror = () => reject(new Error('فشل تحميل ملف الصورة.'));
    reader.readAsDataURL(file);
  });
}

function drawStrokeOnContext(ctx: CanvasRenderingContext2D, stroke: WhiteboardStroke) {
  if (stroke.points.length === 0) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = stroke.width;

  if (stroke.tool === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = 'rgba(0,0,0,1)';
  } else {
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = stroke.color;
  }

  ctx.beginPath();
  const first = stroke.points[0];
  ctx.moveTo(first.x * CANVAS_WIDTH, first.y * CANVAS_HEIGHT);
  if (stroke.points.length === 1) {
    ctx.lineTo(first.x * CANVAS_WIDTH + 0.1, first.y * CANVAS_HEIGHT + 0.1);
  } else {
    for (let i = 1; i < stroke.points.length; i++) {
      const pt = stroke.points[i];
      ctx.lineTo(pt.x * CANVAS_WIDTH, pt.y * CANVAS_HEIGHT);
    }
  }
  ctx.stroke();
  ctx.restore();
}

export const InteractiveWhiteboard: React.FC<InteractiveWhiteboardProps> = ({
  isTeacher,
  userId,
  allowStudentsDraw,
  strokes,
  backgroundImage,
  onAddStroke,
  onClearBoard,
  onBackgroundChange,
  onToggleStudentDraw,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [tool, setTool] = useState<WhiteboardTool>('pen');
  const [color, setColor] = useState<string>(PEN_COLORS[0].hex);
  const [lineWidth, setLineWidth] = useState<number>(LINE_SIZES[1].value);
  const [uploadError, setUploadError] = useState<string>('');

  const isDrawingRef = useRef(false);
  const activePointsRef = useRef<NormalizedPoint[]>([]);

  const canDraw = isTeacher || allowStudentsDraw;

  // Redraw committed strokes whenever synchronized strokes change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    for (const stroke of strokes) {
      drawStrokeOnContext(ctx, stroke);
    }
  }, [strokes]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): NormalizedPoint => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return { x: Number(x.toFixed(4)), y: Number(y.toFixed(4)) };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormalizedPoint(e);
    isDrawingRef.current = true;
    activePointsRef.current = [pt];

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx) {
      drawStrokeOnContext(ctx, {
        id: 'preview',
        authorId: userId,
        tool,
        color,
        width: tool === 'eraser' ? lineWidth * 2.5 : lineWidth,
        points: [pt],
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !canDraw) return;
    const pt = getNormalizedPoint(e);
    const pts = activePointsRef.current;
    const prev = pts[pts.length - 1];
    pts.push(pt);

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx && prev) {
      drawStrokeOnContext(ctx, {
        id: 'preview-segment',
        authorId: userId,
        tool,
        color,
        width: tool === 'eraser' ? lineWidth * 2.5 : lineWidth,
        points: [prev, pt],
      });
    }
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore release failure
    }

    const points = activePointsRef.current;
    activePointsRef.current = [];
    if (points.length === 0) return;

    onAddStroke({
      id: `stk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      authorId: userId,
      tool,
      color,
      width: tool === 'eraser' ? lineWidth * 2.5 : lineWidth,
      points,
    });
  };

  const handleUploadBackground = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError('');
    try {
      const dataUrl = await compressImageToDataUrl(file);
      onBackgroundChange(dataUrl);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'تعذر رفع الصورة.');
    }
  };

  const isSafeImageUrl =
    typeof backgroundImage === 'string' && backgroundImage.startsWith('data:image/');

  return (
    <div dir="rtl" className="flex flex-col gap-3 p-gutter-md bg-light-surface-container-low">
      {/* Whiteboard Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-2.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant">
        <div className="flex flex-wrap items-center gap-2">
          {/* Pen / Eraser */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-light-surface-container-low">
            <button
              type="button"
              disabled={!canDraw}
              onClick={() => setTool('pen')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md font-label text-label-sm cursor-pointer disabled:opacity-40 ${
                tool === 'pen'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                edit
              </span>
              <span>قلم</span>
            </button>
            <button
              type="button"
              disabled={!canDraw}
              onClick={() => setTool('eraser')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md font-label text-label-sm cursor-pointer disabled:opacity-40 ${
                tool === 'eraser'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                ink_eraser
              </span>
              <span>ممحاة</span>
            </button>
          </div>

          {/* Colors */}
          <div className="flex items-center gap-1.5 px-2 border-r border-light-outline-variant">
            {PEN_COLORS.map((c) => {
              const selected = tool === 'pen' && color === c.hex;
              return (
                <button
                  key={c.hex}
                  type="button"
                  disabled={!canDraw}
                  onClick={() => {
                    setTool('pen');
                    setColor(c.hex);
                  }}
                  aria-label={`لون ${c.label}`}
                  title={c.label}
                  className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer disabled:opacity-40 ${
                    selected ? 'border-light-primary scale-110 ring-2 ring-light-primary/30' : 'border-white'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              );
            })}
          </div>

          {/* Line Sizes */}
          <div className="flex items-center gap-1 px-2 border-r border-light-outline-variant">
            {LINE_SIZES.map((sz) => (
              <button
                key={sz.value}
                type="button"
                disabled={!canDraw}
                onClick={() => setLineWidth(sz.value)}
                className={`px-2 py-1 rounded font-label text-label-sm cursor-pointer disabled:opacity-40 ${
                  lineWidth === sz.value
                    ? 'bg-light-secondary text-light-on-secondary'
                    : 'bg-light-surface-container-low text-light-on-surface-variant'
                }`}
              >
                {sz.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isTeacher ? (
            <>
              <button
                type="button"
                onClick={() => onToggleStudentDraw(!allowStudentsDraw)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-label text-label-sm cursor-pointer whitespace-nowrap ${
                  allowStudentsDraw
                    ? 'bg-success text-on-success'
                    : 'bg-light-surface-container-low text-light-on-surface border border-light-outline-variant'
                }`}
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  {allowStudentsDraw ? 'lock_open' : 'lock'}
                </span>
                <span>{allowStudentsDraw ? 'الرسم متاح للطلاب' : 'السماح للطلاب بالرسم'}</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => void handleUploadBackground(e)}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-light-secondary text-light-on-secondary font-label text-label-sm cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  add_photo_alternate
                </span>
                <span>رفع صورة كخلفية</span>
              </button>

              {isSafeImageUrl && (
                <button
                  type="button"
                  onClick={() => onBackgroundChange(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-light-outline-variant text-light-on-surface-variant hover:text-error font-label text-label-sm cursor-pointer whitespace-nowrap"
                >
                  <span>إزالة الخلفية</span>
                </button>
              )}

              <button
                type="button"
                onClick={onClearBoard}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-error text-error hover:bg-error-container font-label text-label-sm cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  delete_sweep
                </span>
                <span>مسح الكل</span>
              </button>
            </>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant font-label text-label-sm text-light-on-surface-variant">
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                {allowStudentsDraw ? 'draw' : 'lock'}
              </span>
              <span>
                {allowStudentsDraw ? 'مسموح لك بالرسم والتفاعل مع المعلم' : 'السبورة للعرض فقط (مقفلة على المعلم)'}
              </span>
            </div>
          )}
        </div>
      </div>

      {uploadError && (
        <div
          role="alert"
          className="px-3 py-2 rounded-lg bg-error-container text-on-error-container font-label text-label-sm flex items-center justify-between"
        >
          <span>{uploadError}</span>
          <button type="button" onClick={() => setUploadError('')} className="cursor-pointer">
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              close
            </span>
          </button>
        </div>
      )}

      {/* Synchronized Two-Layer Canvas Surface */}
      <div className="relative w-full aspect-video min-h-[340px] max-h-[560px] rounded-lg border border-light-outline-variant bg-white overflow-hidden shadow-inner">
        {isSafeImageUrl && (
          <img
            src={backgroundImage!}
            alt="خلفية الدرس أو ورقة العمل"
            className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none"
          />
        )}
        <canvas
          ref={canvasRef}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className={`relative z-10 w-full h-full touch-none ${
            canDraw ? 'cursor-crosshair' : 'cursor-not-allowed'
          }`}
        />
      </div>
    </div>
  );
};
