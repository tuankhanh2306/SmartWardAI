import { useEffect, useState, type FormEvent } from 'react';
import {
  loadWardContactDrafts, saveWardContact, setWardContactPublication,
  type ContactCategory, type WardContact, type WardContactDraft,
} from '../../api/modules/wardContacts.api';

const categories: Record<ContactCategory, string> = { MEDICAL: 'Y tế', POLICE: 'Công an', RESCUE: 'PCCC và cứu nạn' };
const fields: Array<{ key: keyof WardContact; label: string; type?: string; max?: number }> = [
  { key: 'unit', label: 'Tên đơn vị', max: 160 },
  { key: 'phone', label: 'Số công khai', type: 'tel', max: 20 },
  { key: 'address', label: 'Địa chỉ', max: 240 },
  { key: 'source', label: 'Tên nguồn', max: 240 },
  { key: 'sourceUrl', label: 'Liên kết nguồn chính thức', type: 'url', max: 1000 },
  { key: 'verifiedOn', label: 'Ngày đối chiếu', type: 'date' },
];

export function WardContactsPanel({ onClose }: { onClose: () => void }) {
  const [drafts, setDrafts] = useState<WardContactDraft[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    loadWardContactDrafts(controller.signal).then(setDrafts).catch(() => {
      if (!controller.signal.aborted) setError('Không tải được danh bạ. Hãy mở lại để thử lại.');
    });
    return () => controller.abort();
  }, []);

  const run = async (change: () => Promise<WardContactDraft[]>) => {
    setBusy(true);
    setError('');
    try { setDrafts(await change()); }
    catch { setError('Chưa lưu được. Kiểm tra thông tin hoặc mở lại danh bạ nếu có người vừa cập nhật.'); }
    finally { setBusy(false); }
  };

  return (
    <section className="mx-auto my-4 max-w-7xl rounded-xl border border-slate-200 bg-white p-4" aria-label="Danh bạ địa bàn">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-bold">Danh bạ địa bàn</h2>
        <button type="button" onClick={onClose} className="rounded-lg border px-3 py-1">Đóng</button>
      </div>
      {error && <p role="alert" className="mb-3 text-sm text-red-800">{error}</p>}
      {!drafts && !error && <p role="status">Đang tải danh bạ…</p>}
      <div className="grid gap-3 lg:grid-cols-3">
        {drafts && (Object.keys(categories) as ContactCategory[]).map((category) => {
          const draft = drafts.find((item) => item.category === category);
          const save = (event: FormEvent<HTMLFormElement>) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const contact = Object.fromEntries(fields.map(({ key }) => [key, String(data.get(key) ?? '')])) as unknown as WardContact;
            void run(() => saveWardContact(category, contact, draft?.revision ?? 0));
          };
          return (
            <form key={`${category}-${draft?.revision ?? 0}`} onSubmit={save} className="rounded-xl border p-3">
              <fieldset disabled={busy} className="grid gap-2">
                <legend className="font-semibold">{categories[category]}</legend>
                <p className="text-xs text-slate-600">{draft?.published ? 'Có bản công bố' : 'Chưa công bố'}</p>
                {fields.map(({ key, label, type, max }) => (
                  <label key={key} className="grid gap-1 text-xs">
                    {label}
                    <input name={key} type={type ?? 'text'} required={key !== 'address'} maxLength={max}
                      className="rounded-md border px-2 py-1.5 text-sm" defaultValue={draft?.contact[key] ?? ''} />
                  </label>
                ))}
                <div className="flex flex-wrap gap-2 text-sm">
                  <button className="rounded-md border px-2 py-1">Lưu nháp</button>
                  {draft && <button type="button" className="rounded-md border px-2 py-1"
                    onClick={() => void run(() => setWardContactPublication(category, draft.revision, true))}>Công bố bản đã lưu</button>}
                  {draft?.published && <button type="button" className="rounded-md border px-2 py-1"
                    onClick={() => void run(() => setWardContactPublication(category, draft.revision, false))}>Rút công bố</button>}
                </div>
              </fieldset>
            </form>
          );
        })}
      </div>
    </section>
  );
}
