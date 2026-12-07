import { useEffect, useState } from 'react';
import { FileText } from 'lucide-react';

export function SupplementImagePreview({ file }: { file: File }) {
  const [previewUrl, setPreviewUrl] = useState<string>();
  const [decodeFailed, setDecodeFailed] = useState(false);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setDecodeFailed(false);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (!previewUrl || decodeFailed) {
    return (
      <p className="flex items-center gap-2 text-sm text-slate-600">
        <FileText aria-hidden="true" className="size-4" />
        {decodeFailed ? 'Không xem trước được ảnh này' : 'Đang chuẩn bị ảnh…'}
      </p>
    );
  }

  return (
    <details className="rounded-lg bg-slate-50">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-lg p-2 text-sm font-medium text-[#881320] gov-focus-ring">
        <img src={previewUrl} alt="" onError={() => setDecodeFailed(true)} className="size-12 shrink-0 rounded border border-slate-200 bg-white object-contain" />
        Xem ảnh
      </summary>
      <img src={previewUrl} alt={'Ảnh đính kèm: ' + file.name} onError={() => setDecodeFailed(true)} className="mx-auto max-h-[65dvh] max-w-full object-contain px-2 pb-2" />
    </details>
  );
}
