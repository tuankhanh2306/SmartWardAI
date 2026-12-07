import { useEffect, useRef, useState } from 'react';
import {
  getLiveSubmittedDossiers,
  trackDossier,
  type DossierTrackingResponse,
  type LiveFormDossier,
} from '../../api/client';
import { dossierTrackingSchema, extractZodFieldErrors } from '../../schemas/formValidation';

export function useDossierTrackingHook(
  setMyDossiers: React.Dispatch<React.SetStateAction<LiveFormDossier[]>>
) {
  const [trackingDossierCode, setTrackingDossierCode] = useState<string>('');
  const [trackingLast4Cccd, setTrackingLast4Cccd] = useState<string>('');
  const [trackingLoading, setTrackingLoading] = useState<boolean>(false);
  const [trackingError, setTrackingError] = useState<string | null>(null);
  const [trackingFieldErrors, setTrackingFieldErrors] = useState<Record<string, string>>({});
  const [trackingResult, setTrackingResult] = useState<DossierTrackingResponse | null>(null);

  const [activeQuery, setActiveQuery] = useState<{ dossierCode: string; last4Cccd: string } | null>(null);
  const requestVersion = useRef(0);

  const handleTrackDossier = async (
    e?: React.FormEvent,
    selected = { dossierCode: trackingDossierCode, last4Cccd: trackingLast4Cccd },
  ) => {
    e?.preventDefault();
    const version = ++requestVersion.current;
    setActiveQuery(null);
    setTrackingResult(null);
    const parsed = dossierTrackingSchema.safeParse(selected);
    if (!parsed.success) {
      const errs = extractZodFieldErrors(parsed.error);
      setTrackingLoading(false);
      setTrackingFieldErrors(errs);
      setTrackingError(errs.dossierCode || errs.last4Cccd || 'Vui lòng kiểm tra lại thông tin tra cứu.');
      return;
    }
    setTrackingFieldErrors({});
    setTrackingLoading(true);
    setTrackingError(null);
    const query = { dossierCode: parsed.data.dossierCode, last4Cccd: parsed.data.last4Cccd.slice(-4) };
    try {
      const res = await trackDossier(query.dossierCode, query.last4Cccd);
      if (version !== requestVersion.current) return;
      setActiveQuery(query);
      setTrackingResult(res);
    } catch (err: any) {
      if (version !== requestVersion.current) return;
      const msg =
        err.response?.data?.message || 'Không tìm thấy hồ sơ hoặc 4 số cuối CCCD không trùng khớp.';
      setTrackingError(msg);
    } finally {
      if (version === requestVersion.current) setTrackingLoading(false);
    }
  };

  useEffect(() => {
    if (!activeQuery) return;

    let isMounted = true;
    const pollInterval = setInterval(async () => {
      const version = requestVersion.current;
      try {
        const res = await trackDossier(activeQuery.dossierCode, activeQuery.last4Cccd);
        if (isMounted && version === requestVersion.current && res) {
          setTrackingResult(res);
          if (res.appointmentCode) {
            const currentDossiers = getLiveSubmittedDossiers();
            let changed = false;
            const updated = currentDossiers.map((d) => {
              if (d.id === res.dossierCode && !d.appointmentCode) {
                changed = true;
                return {
                  ...d,
                  appointmentCode: res.appointmentCode,
                  status: (res.status === 'APPROVED' ? 'VALID' : d.status) as any,
                  officerFeedback: res.officerFeedback || d.officerFeedback,
                  reviewedBy: d.reviewedBy || 'Bộ phận Một cửa',
                };
              }
              return d;
            });
            if (changed) {
              localStorage.setItem('smartward_live_dossiers_v1', JSON.stringify(updated));
              setMyDossiers(updated);
            }
          }
        }
      } catch {
        // Silent polling catch
      }
    }, 30000);

    return () => {
      isMounted = false;
      clearInterval(pollInterval);
    };
  }, [activeQuery, setMyDossiers]);

  const resultVersion = requestVersion.current;
  return {
    trackingDossierCode,
    setTrackingDossierCode,
    trackingLast4Cccd,
    setTrackingLast4Cccd,
    trackingLoading,
    trackingError,
    trackingFieldErrors,
    setTrackingFieldErrors,
    trackingResult,
    verifiedLast4Cccd: activeQuery?.last4Cccd || '',
    acceptSupplementResult: (updated: DossierTrackingResponse) => {
      if (resultVersion !== requestVersion.current || updated.dossierCode !== trackingResult?.dossierCode) return;
      requestVersion.current += 1;
      setTrackingResult(updated);
    },
    openRecentDossier: (dossier: LiveFormDossier) => {
      const last4Cccd = (dossier.cccd || '').slice(-4);
      setTrackingDossierCode(dossier.id);
      setTrackingLast4Cccd(last4Cccd);
      void handleTrackDossier(undefined, { dossierCode: dossier.id, last4Cccd });
    },
    handleTrackDossier,
  };
}
