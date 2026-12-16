import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useWard } from '../context/WardContext';
import { OfficerDashboardDrawers } from '../features/officer-dashboard/OfficerDashboardDrawers';
import {
  classifyUrgencyReason,
  hasAnyInjuryWarning,
  isUrgentUnclaimedIncident,
} from '../features/officer-dashboard/officerIncidentUtils';
import { useRole } from '../context/RoleContext';
import { getOfficerDeskAccess } from '../utils/officerDeskAccess';
import { AN_GIANG_WARDS, type WardItem } from '../data/anGiangWards';
import { calculateHaversineMeters, toLeafletLatLng } from '../utils/geoUtils';
import Pagination from '../components/Pagination';
import { OfficerAgentPanel } from '../components/OfficerAgentPanel';
import {
  getDossierStatusLabelVi,
  getHitlQueue,
  resolveHitlItem,
  rebuildSpatialIndex,
  getIssueClusters,
  getOfficerIssueClusterDetail,
  getOfficerUrgentAlerts,
  updateClusterStatus,
  updateLiveDossierStatus,
  updateLiveIncidentStatus,
  sendCitizenEmailNotification,
  viewVaultDocument,
  uploadVaultDocument,
  getOfficerDossiers,
  reviewOfficerDossier,
  type HitlGrayZoneItem,
  type UrgentIncidentAlert,
} from '../api/client';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { addOpenStreetMapBasemap } from '../utils/openStreetMapBasemap';
import {
  MapPin,
  AlertTriangle,
  Radio,
  BrainCircuit,
  CheckCircle2,
  RefreshCw,
  BookOpen,
  X,
  ChevronRight,
  Search,
  ExternalLink,
  PhoneCall,
  Check,
  FileCheck2,
  UserCheck,
} from 'lucide-react';

interface LocalIncident {
  id: string;
  category: string;
  title: string;
  description?: string;
  address: string;
  lat: number;
  lon: number;
  reportedTime: string;
  status: 'PENDING' | 'IN_PROGRESS' | 'RESOLVED';
  urgency: 'HIGH' | 'MEDIUM' | 'LOW';
  duplicatesMerged: number;
  reporterPhone?: string;
  reporterHomeWardName?: string;
  officerNote?: string;
  locationSource?: string;
  locationAccuracyM?: number;
  photoUrls?: string[];
  photoCount?: number;
  version?: number;
  assignedUnit?: string;
  assignedToOfficer?: string;
  assignmentTask?: string;
  assignedByBadge?: string;
  assignedAt?: string;
  resolutionNote?: string;
  externalContactAgency?: string;
  externalContactAt?: string;
  externalContactNote?: string;
  externalContacts?: Array<{
    id?: string;
    timestamp?: string;
    actorBadge?: string;
    agency?: string;
    dialedPhone?: string;
    contactPerson?: string;
    outcome?: string;
    note?: string;
  }>;
  handlingHistory?: Array<{
    timestamp?: string;
    actorBadge?: string;
    action?: string;
    status?: string;
    assignedUnit?: string;
    assignedToOfficer?: string;
    visibility?: string;
    note?: string;
  }>;
  reports?: Array<{
    reportCode: string;
    description: string;
    submittedAt?: string;
    photoUrls?: string[];
    reporterPhone?: string;
    addressText?: string;
    latitude?: number;
    longitude?: number;
  }>;
  is_mock?: boolean;
}

interface QuickDossierItem {
  id: string;
  citizenName: string;
  procedure: string;
  formType: 'CT01' | 'Khai sinh' | 'Kết hôn' | 'Bảo trợ';
  submittedAt: string;
  createdAtIso?: string | null;
  updatedAtIso?: string | null;
  status: 'PENDING' | 'VALID' | 'HAS_ERRORS';
  rawStatus?: string;
  procedureCode?: string;
  receiptVerified?: boolean;
  slaDeadline?: string | null;
  supplementedAt?: string | null;
  supplementCount?: number;
  requestedSupplementItems?: string[];
  cccd: string;
  citizenEmail?: string;
  contactPhone?: string;
  appointmentCode?: string;
  officerFeedback?: string;
  vaultToken?: string;
  vaultDocId?: string;
  vaultViewUsed?: boolean;
  attachments?: Array<{
    documentCode: string;
    oneTimeToken: string;
    docRole?: string;
    docLabel: string;
    pageIndex?: number;
    verified?: boolean;
    group?: 'INITIAL' | 'SUPPLEMENT';
  }>;
  details?: {
    dob?: string;
    gender?: string;
    address?: string;
    sharpnessScore?: number;
    templateMatched?: boolean;
    vaultToken?: string;
    motherName?: string;
    fatherName?: string;
    childBirthPlace?: string;
    birthCertNumber?: string;
    birthCertIssueDate?: string;
    parentsMarried?: string;
    childEthnicity?: string;
  };
}

export const PerWardDashboard: React.FC = () => {
  const { wardCode } = useParams<{ wardCode: string }>();
  const navigate = useNavigate();
  const { currentWard, setWard } = useWard();
  const { logoutToCitizen, officerProfile, isOfficer } = useRole();
  const [confirmCitizenSwitchOpen, setConfirmCitizenSwitchOpen] = useState(false);

  const lockedOfficerWardCode =
    isOfficer && officerProfile.wardCode && officerProfile.wardCode !== 'AG_PROVINCE'
      ? officerProfile.wardCode
      : null;

  // Find ward from locked officer ward, param, or context
  const ward: WardItem =
    AN_GIANG_WARDS.find((w) => w.code === (lockedOfficerWardCode || wardCode)) || currentWard;

  // SEC-09: Enforce officer ward lock on URL and sync with WardContext
  useEffect(() => {
    if (lockedOfficerWardCode && wardCode && wardCode.toUpperCase() !== lockedOfficerWardCode.toUpperCase()) {
      navigate(`/officer/ward/${lockedOfficerWardCode}`, { replace: true });
      return;
    }
    if (ward.code !== currentWard.code) {
      setWard(ward);
    }
  }, [lockedOfficerWardCode, wardCode, ward, currentWard.code, setWard, navigate]);

  const { canUseDossierDesk, canUseIncidentDesk } = getOfficerDeskAccess(officerProfile.deskScope);
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab');
  const tab = urlTab?.toUpperCase();
  const defaultDeskTab = canUseDossierDesk ? 'FORMS' : 'INCIDENTS';
  const allowedTabs = [
    ...(canUseDossierDesk ? ['FORMS', 'HITL'] as const : []),
    ...(canUseIncidentDesk ? ['INCIDENTS', 'MAP'] as const : []),
  ];
  const activeTab = allowedTabs.find((allowedTab) => allowedTab === tab) ?? defaultDeskTab;
  const isDossierWorkspace = canUseDossierDesk && (activeTab === 'FORMS' || activeTab === 'HITL');
  const isIncidentWorkspace = canUseIncidentDesk && (activeTab === 'INCIDENTS' || activeTab === 'MAP');

  const handleTabChange = (nextTab: 'INCIDENTS' | 'HITL' | 'FORMS' | 'MAP') => {
    if (allowedTabs.includes(nextTab)) {
      setSearchParams({ tab: nextTab });
    }
  };

  useEffect(() => {
    if (urlTab && urlTab !== activeTab && (canUseDossierDesk || canUseIncidentDesk)) {
      setSearchParams({ tab: activeTab }, { replace: true });
    }
  }, [activeTab, canUseDossierDesk, canUseIncidentDesk, setSearchParams, urlTab]);

  // Search & Filter States
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'IN_PROGRESS' | 'RESOLVED'>('ALL');
  const [searchKeyword, setSearchKeyword] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(5);

  // Progressive Disclosure: Drawer / Modal States (Only open when needed!)
  const [officerAgentOpen, setOfficerAgentOpen] = useState<boolean>(false);
  const [selectedIncident, setSelectedIncident] = useState<LocalIncident | null>(null);
  const [incidentDetailRefreshing, setIncidentDetailRefreshing] = useState<boolean>(false);
  const [urgentAlerts, setUrgentAlerts] = useState<UrgentIncidentAlert[]>([]);
  const [expandedClusterId, setExpandedClusterId] = useState<string | null>(null);
  const [selectedHitlItem, setSelectedHitlItem] = useState<HitlGrayZoneItem | null>(null);
  const [selectedDossier, setSelectedDossier] = useState<QuickDossierItem | null>(null);
  const [vaultDocumentIsPdf, setVaultDocumentIsPdf] = useState(false);
  const [showVaultScan, setShowVaultScan] = useState<boolean>(false);
  const [vaultTokenConsumed, setVaultTokenConsumed] = useState<boolean>(false);
  const [vaultImageBlobUrl, setVaultImageBlobUrl] = useState<string | null>(null);
  const [vaultLoading, setVaultLoading] = useState<boolean>(false);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [vaultStatus, setVaultStatus] = useState<'IDLE' | 'LOADING' | 'VIEWING' | 'CONSUMED_410' | 'ERROR'>('IDLE');
  const [consumedVaultTokens, setConsumedVaultTokens] = useState<Record<string, boolean>>({});

  // Reset Vault One-Time Token (OTT) state and cleanup blob URL whenever Officer switches selectedDossier
  useEffect(() => {
    if (vaultImageBlobUrl) {
      URL.revokeObjectURL(vaultImageBlobUrl);
      setVaultImageBlobUrl(null);
    }
    setVaultLoading(false);
    setVaultError(null);
    setShowVaultScan(false);

    if (selectedDossier) {
      if (selectedDossier.vaultViewUsed) {
        setVaultStatus('CONSUMED_410');
        setVaultTokenConsumed(true);
      } else {
        setVaultStatus('IDLE');
        setVaultTokenConsumed(false);
      }
    } else {
      setVaultStatus('IDLE');
      setVaultTokenConsumed(false);
    }
  }, [selectedDossier?.id]);

  const handleOpenVaultDocument = async (tokenOverride?: string) => {
    if (!selectedDossier) return;

    let token = tokenOverride || selectedDossier.vaultToken || selectedDossier.details?.vaultToken;

    // Fallback for legacy demo dossiers without any vault token
    if (!token && !tokenOverride) {
      try {
        setVaultLoading(true);
        const canvas = document.createElement('canvas');
        canvas.width = 400;
        canvas.height = 250;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(0, 0, 400, 250);
          ctx.fillStyle = '#0f2942';
          ctx.font = 'bold 16px sans-serif';
          ctx.fillText(`TỜ KHAI HÀNH CHÍNH - ${selectedDossier.formType}`, 20, 40);
          ctx.font = '12px sans-serif';
          ctx.fillText(`Họ tên: ${selectedDossier.citizenName}`, 20, 80);
          ctx.fillText(`Số CCCD: ${selectedDossier.cccd}`, 20, 110);
          ctx.fillText(`Mã hồ sơ: ${selectedDossier.id}`, 20, 140);
          ctx.fillText(`UBND ${ward.name}`, 20, 170);
        }
        const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b || new Blob()), 'image/png'));
        const formData = new FormData();
        formData.append('file', blob, 'sample_dossier_scan.png');
        formData.append('documentType', 'CIVIC_DOCUMENT');
        const uploadRes = await uploadVaultDocument(formData);
        token = uploadRes.oneTimeToken;
        selectedDossier.vaultToken = token;
      } catch (err: any) {
        setVaultLoading(false);
        setVaultStatus('ERROR');
        setVaultError('Không thể tạo phiên xem bảo mật cho hồ sơ này.');
        return;
      }
    }

    if (!token) {
      setVaultStatus('ERROR');
      setVaultError('Trang đính kèm này không có mã xem 1 lần hợp lệ.');
      return;
    }

    setVaultLoading(true);
    setVaultError(null);

    try {
      // Call GET /api/v1/vault/view/{token}
      const imageBlob = await viewVaultDocument(token);

      if (vaultImageBlobUrl) {
        URL.revokeObjectURL(vaultImageBlobUrl);
      }

      // Create object URL displaying decrypted image with Java2D watermark
      const objectUrl = URL.createObjectURL(imageBlob);
      setVaultDocumentIsPdf(imageBlob.type === 'application/pdf');
      setVaultImageBlobUrl(objectUrl);
      setShowVaultScan(true);
      setVaultStatus('VIEWING');
      setConsumedVaultTokens((prev) => ({ ...prev, [token as string]: true }));
      if (!tokenOverride || tokenOverride === selectedDossier.vaultToken) {
        setVaultTokenConsumed(true);
        selectedDossier.vaultViewUsed = true;
      }
    } catch (err: any) {
      // Catch HTTP 410 GONE (Atomic Self-Destruction via Redis GETDEL)
      if (err?.response?.status === 410 || err?.status === 410) {
        setConsumedVaultTokens((prev) => ({ ...prev, [token as string]: true }));
        setVaultStatus('CONSUMED_410');
        if (!tokenOverride || tokenOverride === selectedDossier.vaultToken) {
          setVaultTokenConsumed(true);
        }
        setShowVaultScan(false);
        if (vaultImageBlobUrl) {
          URL.revokeObjectURL(vaultImageBlobUrl);
          setVaultImageBlobUrl(null);
        }
        setVaultError('Tài liệu bảo mật đã tự hủy sau 1 lần xem theo Luật Bảo vệ DLCN 91/2025/QH15 & NĐ 356/2025/NĐ-CP.');
      } else {
        setVaultStatus('ERROR');
        setVaultError(err?.message || 'Không thể truy xuất tài liệu từ kho Zero-Trust.');
      }
    } finally {
      setVaultLoading(false);
    }
  };

  const handleCloseVaultDocument = () => {
    if (vaultImageBlobUrl) {
      URL.revokeObjectURL(vaultImageBlobUrl);
      setVaultImageBlobUrl(null);
    }
    setShowVaultScan(false);
    const hasRemainingUnread =
      Array.isArray(selectedDossier?.attachments) &&
      selectedDossier.attachments.some((att) => att.oneTimeToken && !consumedVaultTokens[att.oneTimeToken]);
    if (hasRemainingUnread) {
      setVaultStatus('IDLE');
    } else {
      setVaultStatus('CONSUMED_410');
      setVaultTokenConsumed(true);
      if (selectedDossier) {
        selectedDossier.vaultViewUsed = true;
      }
    }
  };

  // Dossier Filters, Search & Sort
  type DossierStatusFilter = 'PENDING' | 'SUPPLEMENTED' | 'SUPPLEMENT_REQUIRED' | 'IN_PROGRESS' | 'COMPLETED' | 'ALL';
  type DossierTimeFilter = 'ALL' | 'TODAY' | 'LAST_7_DAYS' | 'LAST_30_DAYS';
  type DossierFormTypeFilter = 'ALL' | QuickDossierItem['formType'];
  type DossierSortMode = 'NEWEST' | 'OLDEST' | 'RECENTLY_UPDATED' | 'SUPPLEMENTED_FIRST' | 'SLA_ASC';

  const [dossierFilter, setDossierFilter] = useState<DossierStatusFilter>('PENDING');
  const [dossierTimeFilter, setDossierTimeFilter] = useState<DossierTimeFilter>('ALL');
  const [dossierFormTypeFilter, setDossierFormTypeFilter] = useState<DossierFormTypeFilter>('ALL');
  const [dossierSort, setDossierSort] = useState<DossierSortMode>('NEWEST');
  const [dossierSearch, setDossierSearch] = useState<string>('');

  // HITL Gray-Zone Queue State & Spatial Warm-up State
  const [hitlItems, setHitlItems] = useState<HitlGrayZoneItem[]>([]);
  const [hitlStatusFilter, setHitlStatusFilter] = useState<'PENDING' | 'APPROVED' | 'ALL'>('PENDING');
  const [hitlLoading, setHitlLoading] = useState<boolean>(false);
  const [hitlError, setHitlError] = useState<string | null>(null);
  const [draftAnswers, setDraftAnswers] = useState<Record<string, string>>({});
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [geoSyncing, setGeoSyncing] = useState<boolean>(false);
  const [toastBanner, setToastBanner] = useState<string | null>(null);

  const loadHitlQueue = async (preserveError = false) => {
    if (!isDossierWorkspace) return;
    setHitlLoading(true);
    if (!preserveError) {
      setHitlError(null);
    }
    try {
      const items = await getHitlQueue();
      setHitlItems(items);
      setDraftAnswers((prev) => {
        const next = { ...prev };
        items.forEach((it) => {
          if (it.status === 'APPROVED' || next[it.id] === undefined) {
            next[it.id] = it.suggestedAnswer;
          }
        });
        return next;
      });
      setSelectedHitlItem((prev) =>
        prev ? items.find((it) => it.id === prev.id) ?? prev : null
      );
    } catch (err: any) {
      const status = err?.response?.status;
      setHitlError(
        status === 403
          ? 'Tài khoản hiện tại không có quyền truy cập hàng đợi câu hỏi của bàn hồ sơ.'
          : err?.response?.data?.message || 'Không thể tải danh sách câu hỏi cần rà soát. Vui lòng thử tải lại.'
      );
    } finally {
      setHitlLoading(false);
    }
  };

  useEffect(() => {
    if (!isDossierWorkspace) return;
    void loadHitlQueue();
  }, [isDossierWorkspace, officerProfile.badgeId]);

  const handleApproveHitl = async (item: HitlGrayZoneItem) => {
    if (!isDossierWorkspace || resolvingId || item.status === 'APPROVED') return;
    const editedAnswer = (draftAnswers[item.id] ?? item.suggestedAnswer).trim();
    if (!editedAnswer) return;
    setResolvingId(item.id);
    setHitlError(null);
    try {
      const updated = await resolveHitlItem(item.id, editedAnswer, item.version);
      setHitlItems((prev) =>
        prev.map((it) => (it.id === item.id ? { ...it, ...updated, status: 'APPROVED' } : it))
      );
      setToastBanner(
        `Đã phê duyệt nội dung hướng dẫn cho câu hỏi ${item.id} và cập nhật vào hệ thống giải đáp tự động.`
      );
      setSelectedHitlItem(null);
      setTimeout(() => setToastBanner(null), 5000);
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 409) {
        const msg =
          err?.response?.data?.message ||
          `Câu hỏi ${item.id} vừa được cán bộ khác duyệt đồng thời. Danh sách đang được tải lại.`;
        setHitlError(msg);
        setToastBanner(msg);
        setSelectedHitlItem(null);
        await loadHitlQueue(true);
      } else if (status === 403) {
        const msg = `Không có quyền phê duyệt câu hỏi ${item.id} (khác địa bàn hoặc sai bàn nghiệp vụ).`;
        setHitlError(msg);
        setToastBanner(msg);
      } else {
        const msg = err?.response?.data?.message || `Không thể phê duyệt HITL ${item.id} do lỗi kết nối máy chủ.`;
        setHitlError(msg);
        setToastBanner(msg);
      }
      setTimeout(() => setToastBanner(null), 5000);
    } finally {
      setResolvingId(null);
    }
  };

  const handleRebuildGeoIndex = async () => {
    setGeoSyncing(true);
    try {
      await rebuildSpatialIndex();
      setToastBanner(`Đã cập nhật dữ liệu vị trí sự cố trên bản đồ địa bàn ${ward.name}.`);
      setTimeout(() => setToastBanner(null), 5000);
    } catch {
      setToastBanner(`Không đồng bộ được chỉ mục Redis GEO (cần quyền Quản trị viên hoặc kiểm tra kết nối).`);
      setTimeout(() => setToastBanner(null), 5000);
    } finally {
      setGeoSyncing(false);
    }
  };

  // Incidents Dataset fetched dynamically from Backend Clusters API + live citizen submissions (no static mock generator)
  const [incidentSyncError, setIncidentSyncError] = useState(false);
  const [incidents, setIncidents] = useState<LocalIncident[]>([]);

  const [dossiers, setDossiers] = useState<QuickDossierItem[]>([]);
  const [dossierLoadError, setDossierLoadError] = useState(false);
  const [dossierLoading, setDossierLoading] = useState(false);
  const [dossierReload, setDossierReload] = useState(0);
  const [officerCustomNote, setOfficerCustomNote] = useState('');
  const [dossierReviewSaving, setDossierReviewSaving] = useState(false);
  const [dossierReviewError, setDossierReviewError] = useState<string | null>(null);

  useEffect(() => {
    if (!isDossierWorkspace) return;
    let mounted = true;
    const loadDossiers = () => getOfficerDossiers(ward.code)
      .then((dbDossiers) => {
        if (!mounted) return;
        setDossierLoadError(false);
        const mapped: QuickDossierItem[] = dbDossiers.map((s) => {
          const rawFt = String((s.formData as any)?.formType || '').trim().toUpperCase();
          const formType: QuickDossierItem['formType'] =
            rawFt === 'TK-KS'
              ? 'Khai sinh'
              : rawFt === 'TK-KH'
              ? 'Kết hôn'
              : rawFt === 'TK-BTXH'
              ? 'Bảo trợ'
              : rawFt === 'CT01'
              ? 'CT01'
              : s.procedureCode.includes('HT-01')
              ? 'Khai sinh'
              : s.procedureCode.includes('HT-02') || s.procedureCode.includes('HT-11')
              ? 'Kết hôn'
              : s.procedureCode.includes('BT')
              ? 'Bảo trợ'
              : 'CT01';

          const vaultDocIdsList = Array.isArray(s.vaultDocIds) ? s.vaultDocIds : [];
          const vaultToken = vaultDocIdsList.length > 0 ? vaultDocIdsList[0] : undefined;
          const fd = (s.formData as Record<string, any>) || {};
          const rawSuppHistory = Array.isArray(fd.supplementHistory) ? fd.supplementHistory : [];
          const supplementTokenSet = new Set<string>();
          rawSuppHistory.forEach((entry: any) => {
            if (Array.isArray(entry?.additionalVaultDocIds)) {
              entry.additionalVaultDocIds.forEach((id: unknown) => {
                const clean = String(id || '').trim();
                if (clean) supplementTokenSet.add(clean);
              });
            }
          });
          const rawAttachments = Array.isArray(fd.attachedDocuments) ? fd.attachedDocuments : [];
          const labeledAttachments: NonNullable<QuickDossierItem['attachments']> =
            rawAttachments.map((item: any, idx: number) => {
              const token = String(item.oneTimeToken || vaultDocIdsList[idx] || '');
              const docRole = item.docRole ? String(item.docRole) : undefined;
              const isSupplement =
                docRole?.toUpperCase() === 'SUPPLEMENT_DOC' || supplementTokenSet.has(token);
              return {
                documentCode: String(item.documentCode || ''),
                oneTimeToken: token,
                docRole,
                docLabel: String(item.docLabel || (isSupplement ? 'Tệp bổ sung #' + (idx + 1) : 'Tài liệu đính kèm ' + (idx + 1))),
                pageIndex: Number(item.pageIndex) > 0 ? Number(item.pageIndex) : undefined,
                verified: typeof item.verified === 'boolean' ? item.verified : undefined,
                group: isSupplement ? 'SUPPLEMENT' : 'INITIAL',
              };
            });
          const listedReferences = new Set(labeledAttachments.flatMap((item) => [item.documentCode, item.oneTimeToken]));
          const attachments = [
            ...labeledAttachments,
            ...vaultDocIdsList.flatMap((reference: string, index: number) =>
              listedReferences.has(reference) ? [] : [{
                documentCode: reference.startsWith('DOC_') ? reference : '',
                oneTimeToken: reference,
                docLabel: supplementTokenSet.has(reference) ? 'Tệp bổ sung #' + (index + 1) : 'Tài liệu đính kèm ' + (index + 1),
                group: (supplementTokenSet.has(reference) ? 'SUPPLEMENT' : 'INITIAL') as 'INITIAL' | 'SUPPLEMENT',
              }]
            ),
          ];

          return {
            id: s.dossierCode,
            citizenName: s.citizenName || fd.fullName || fd.childName || 'Công dân nộp hồ sơ',
            procedure: s.procedureName || s.procedureCode,
            formType,
            submittedAt: s.createdAt
              ? new Date(s.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) +
                ' ' +
                new Date(s.createdAt).toLocaleDateString('vi-VN')
              : 'Vừa nộp',
            createdAtIso: s.createdAt ?? null,
            updatedAtIso: s.updatedAt ?? s.supplementedAt ?? s.createdAt ?? null,
            status:
              s.status === 'APPROVED'
                ? 'VALID'
                : s.status === 'SUPPLEMENT_REQUIRED' || s.status === 'REJECTED'
                ? 'HAS_ERRORS'
                : 'PENDING',
            rawStatus: s.status,
            procedureCode: s.procedureCode,
            receiptVerified: s.receiptVerified,
            slaDeadline: s.slaDeadline ?? null,
            supplementedAt: s.supplementedAt ?? null,
            supplementCount: s.supplementCount ?? 0,
            requestedSupplementItems: Array.isArray(s.requestedSupplementItems) ? s.requestedSupplementItems : [],
            cccd: s.citizenCccd,
            citizenEmail: fd.email || fd.citizenEmail || '',
            contactPhone: fd.phone || fd.phoneNumber || '',
            appointmentCode: s.appointmentCode,
            officerFeedback: s.officerFeedback,
            vaultToken,
            vaultDocId: vaultToken,
            attachments,
            details: {
              ...fd,
              dob: fd.dob || fd.ngaySinh || 'Chưa cung cấp',
              gender: fd.gender || fd.gioiTinh || 'Chưa xác định',
              address: fd.address || fd.diaChi || undefined,
              sharpnessScore: typeof fd.sharpnessScore === 'number' ? fd.sharpnessScore : undefined,
              templateMatched: typeof fd.templateMatched === 'boolean' ? fd.templateMatched : undefined,
              vaultToken,
              motherName: fd.motherName || undefined,
              fatherName: fd.fatherName || undefined,
              childBirthPlace: fd.childBirthPlace || undefined,
              birthCertNumber: fd.birthCertNumber || undefined,
              birthCertIssueDate: fd.birthCertIssueDate || undefined,
              parentsMarried: fd.parentsMarried || undefined,
              childEthnicity: fd.childEthnicity || undefined,
            },
          };
        });
        setDossiers(mapped);
      })
      .catch(() => {
        if (mounted) setDossierLoadError(true);
      });

    setDossiers([]);
    setDossierLoadError(false);
    setDossierLoading(true);
    void loadDossiers().finally(() => {
      if (mounted) setDossierLoading(false);
    });
    const pollDossiers = () => {
      if (document.hidden) return;
      void loadDossiers();
    };
    const onDossierVisibilityChange = () => {
      if (!document.hidden) void loadDossiers();
    };
    const interval = window.setInterval(pollDossiers, 15000);
    document.addEventListener('visibilitychange', onDossierVisibilityChange);
    return () => {
      mounted = false;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onDossierVisibilityChange);
    };
  }, [dossierReload, isDossierWorkspace, officerProfile.badgeId, ward.code, ward.name]);

  const IN_PROGRESS_DOSSIER_STATUSES = useMemo(
    () =>
      new Set([
        'APPROVED',
        'OFFICIALLY_ACCEPTED',
        'UNDER_APPRAISAL',
        'PENDING_UBND_SIGNATURE',
        'CENTER_SIGNED',
        'TRANSFERRED_AWAITING_DECISION',
        'READY_FOR_RETURN',
      ]),
    []
  );

  const dossierCounts = useMemo(() => {
    const counts: Record<DossierStatusFilter, number> = {
      PENDING: 0,
      SUPPLEMENTED: 0,
      SUPPLEMENT_REQUIRED: 0,
      IN_PROGRESS: 0,
      COMPLETED: 0,
      ALL: dossiers.length,
    };
    for (const d of dossiers) {
      const raw = (d.rawStatus || '').toUpperCase();
      if (raw === 'PENDING' || raw === 'SUPPLEMENTED') counts.PENDING += 1;
      if (raw === 'SUPPLEMENTED') counts.SUPPLEMENTED += 1;
      if (raw === 'SUPPLEMENT_REQUIRED') counts.SUPPLEMENT_REQUIRED += 1;
      if (IN_PROGRESS_DOSSIER_STATUSES.has(raw)) counts.IN_PROGRESS += 1;
      if (raw === 'COMPLETED' || raw === 'REJECTED') counts.COMPLETED += 1;
    }
    return counts;
  }, [dossiers, IN_PROGRESS_DOSSIER_STATUSES]);

  const hasCustomDossierFilters =
    dossierFilter !== 'PENDING' ||
    dossierTimeFilter !== 'ALL' ||
    dossierFormTypeFilter !== 'ALL' ||
    dossierSort !== 'NEWEST' ||
    dossierSearch.trim().length > 0;

  const resetDossierFilters = () => {
    setDossierFilter('PENDING');
    setDossierTimeFilter('ALL');
    setDossierFormTypeFilter('ALL');
    setDossierSort('NEWEST');
    setDossierSearch('');
  };

  // Filtered & sorted dossiers (status, time window, form type, search & sort mode)
  const filteredDossiers = useMemo(() => {
    const parseTimestampMs = (iso?: string | null): number | null => {
      if (!iso) return null;
      const ms = Date.parse(iso);
      return Number.isFinite(ms) ? ms : null;
    };

    const now = new Date();
    const nowMs = now.getTime();
    const q = dossierSearch.trim().toLowerCase();

    const matched = dossiers.filter((d) => {
      const raw = (d.rawStatus || '').toUpperCase();
      let matchStatus = false;
      switch (dossierFilter) {
        case 'ALL':
          matchStatus = true;
          break;
        case 'SUPPLEMENTED':
          matchStatus = raw === 'SUPPLEMENTED';
          break;
        case 'SUPPLEMENT_REQUIRED':
          matchStatus = raw === 'SUPPLEMENT_REQUIRED';
          break;
        case 'IN_PROGRESS':
          matchStatus = IN_PROGRESS_DOSSIER_STATUSES.has(raw);
          break;
        case 'COMPLETED':
          matchStatus = raw === 'COMPLETED' || raw === 'REJECTED';
          break;
        case 'PENDING':
        default:
          matchStatus = raw === 'PENDING' || raw === 'SUPPLEMENTED';
          break;
      }

      let matchTime = true;
      if (dossierTimeFilter !== 'ALL') {
        const refMs = parseTimestampMs(d.createdAtIso ?? d.updatedAtIso);
        if (refMs === null) {
          matchTime = false;
        } else if (dossierTimeFilter === 'TODAY') {
          const refDate = new Date(refMs);
          matchTime =
            refDate.getFullYear() === now.getFullYear() &&
            refDate.getMonth() === now.getMonth() &&
            refDate.getDate() === now.getDate();
        } else if (dossierTimeFilter === 'LAST_7_DAYS') {
          matchTime = nowMs - refMs <= 7 * 86_400_000;
        } else if (dossierTimeFilter === 'LAST_30_DAYS') {
          matchTime = nowMs - refMs <= 30 * 86_400_000;
        }
      }

      const matchFormType =
        dossierFormTypeFilter === 'ALL' || d.formType === dossierFormTypeFilter;

      const matchSearch =
        !q ||
        d.citizenName.toLowerCase().includes(q) ||
        d.cccd.toLowerCase().includes(q) ||
        d.id.toLowerCase().includes(q) ||
        d.procedure.toLowerCase().includes(q) ||
        (d.procedureCode || '').toLowerCase().includes(q);

      return matchStatus && matchTime && matchFormType && matchSearch;
    });

    const getCreatedMs = (d: QuickDossierItem) => parseTimestampMs(d.createdAtIso) ?? 0;
    const getUpdatedMs = (d: QuickDossierItem) =>
      parseTimestampMs(d.updatedAtIso) ??
      parseTimestampMs(d.supplementedAt) ??
      parseTimestampMs(d.createdAtIso) ??
      0;

    return [...matched].sort((a, b) => {
      switch (dossierSort) {
        case 'OLDEST': {
          const diff = getCreatedMs(a) - getCreatedMs(b);
          return diff !== 0 ? diff : a.id.localeCompare(b.id);
        }
        case 'RECENTLY_UPDATED': {
          const uDiff = getUpdatedMs(b) - getUpdatedMs(a);
          if (uDiff !== 0) return uDiff;
          const cDiff = getCreatedMs(b) - getCreatedMs(a);
          return cDiff !== 0 ? cDiff : b.id.localeCompare(a.id);
        }
        case 'SUPPLEMENTED_FIRST': {
          const aSupp = (a.rawStatus || '').toUpperCase() === 'SUPPLEMENTED' ? 1 : 0;
          const bSupp = (b.rawStatus || '').toUpperCase() === 'SUPPLEMENTED' ? 1 : 0;
          if (bSupp !== aSupp) return bSupp - aSupp;
          const uDiff = getUpdatedMs(b) - getUpdatedMs(a);
          if (uDiff !== 0) return uDiff;
          return b.id.localeCompare(a.id);
        }
        case 'SLA_ASC': {
          const aSla = parseTimestampMs(a.slaDeadline);
          const bSla = parseTimestampMs(b.slaDeadline);
          if (aSla !== null && bSla !== null && aSla !== bSla) return aSla - bSla;
          if (aSla !== null && bSla === null) return -1;
          if (aSla === null && bSla !== null) return 1;
          const cDiff = getCreatedMs(b) - getCreatedMs(a);
          return cDiff !== 0 ? cDiff : b.id.localeCompare(a.id);
        }
        case 'NEWEST':
        default: {
          const cDiff = getCreatedMs(b) - getCreatedMs(a);
          return cDiff !== 0 ? cDiff : b.id.localeCompare(a.id);
        }
      }
    });
  }, [
    dossiers,
    dossierFilter,
    dossierTimeFilter,
    dossierFormTypeFilter,
    dossierSort,
    dossierSearch,
    IN_PROGRESS_DOSSIER_STATUSES,
  ]);

  const handleApproveDossier = async (dossierId: string) => {
    const target = dossiers.find((d) => d.id === dossierId);
    const reviewer = `${officerProfile.name} (${officerProfile.badgeId} • TTPVHCC ${ward.name})`;
    const feedback =
      officerCustomNote.trim() ||
      `Bản nháp hồ sơ đã được cán bộ TTPVHCC ${ward.name} kiểm tra trước HỢP LỆ. Mời công dân mang bản chính giấy tờ đến TTPVHCC ${ward.name} để đối chiếu, tiếp nhận chính thức và cấp biên nhận theo quy định.`;
    const appointmentCode = `LH-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
    const recipientEmail = target?.citizenEmail || '';

    try {
      await reviewOfficerDossier(dossierId, {
        status: 'APPROVED',
        officerFeedback: feedback,
        appointmentCode,
      });
    } catch (err) {
      setDossierReviewError('Máy chủ chưa xác nhận kết quả kiểm tra sơ bộ. Vui lòng thử lại.');
      return;
    }

    updateLiveDossierStatus(dossierId, 'VALID', feedback, reviewer, appointmentCode);
    sendCitizenEmailNotification({
      dossierId,
      recipientEmail,
      citizenName: target?.citizenName || 'CÔNG DÂN',
      subject: `[UBND ${ward.name}] Kết quả Sơ duyệt Hồ sơ ${dossierId}: HỢP LỆ - Cấp Phiếu Hẹn Mã QR (${appointmentCode})`,
      status: 'APPROVED',
      wardName: ward.name,
      reviewerName: reviewer,
      feedbackText: feedback,
      appointmentCode,
    });

    setDossiers((prev) =>
      prev.map((d) =>
        d.id === dossierId
          ? { ...d, status: 'VALID', rawStatus: 'APPROVED', officerFeedback: feedback, appointmentCode }
          : d
      )
    );
    setOfficerCustomNote('');
    setToastBanner(
      recipientEmail
        ? `Đã sơ duyệt HỢP LỆ hồ sơ ${dossierId}, cấp Mã QR ${appointmentCode} và gửi Email thông báo tới ${recipientEmail}!`
        : `Đã sơ duyệt HỢP LỆ hồ sơ ${dossierId} và cấp Mã QR ${appointmentCode}!`
    );
    setTimeout(() => setToastBanner(null), 5000);
    setSelectedDossier(null);
  };

  const handleRequestSupplement = async (dossierId: string, requestedItems?: string[]) => {
    if (!isDossierWorkspace || dossierReviewSaving) return;
    const target = dossiers.find((d) => d.id === dossierId);
    const reviewer = `${officerProfile.name} (${officerProfile.badgeId} • TTPVHCC ${ward.name})`;
    const cleanItems = requestedItems?.map((item) => item.trim()).filter(Boolean) ?? [];
    const note = officerCustomNote.trim();
    if (cleanItems.length === 0 && !note) {
      setDossierReviewError('Chọn giấy tờ cần bổ sung hoặc nhập nội dung cần bổ sung.');
      return;
    }
    const feedback = note || `Đề nghị công dân bổ sung: ${cleanItems.join(', ')}.`;
    const recipientEmail = target?.citizenEmail || '';
    setDossierReviewError(null);
    setDossierReviewSaving(true);
    try {
      await reviewOfficerDossier(dossierId, {
        status: 'SUPPLEMENT_REQUIRED',
        officerFeedback: feedback,
        requestedItems: cleanItems.length > 0 ? cleanItems : undefined,
      });
    } catch {
      setDossierReviewError('Máy chủ chưa xác nhận yêu cầu bổ sung. Nội dung đã nhập vẫn được giữ để bạn thử lại.');
      return;
    } finally {
      setDossierReviewSaving(false);
    }

    updateLiveDossierStatus(dossierId, 'HAS_ERRORS', feedback, reviewer);
    sendCitizenEmailNotification({
      dossierId,
      recipientEmail,
      citizenName: target?.citizenName || 'CÔNG DÂN',
      subject: `[UBND ${ward.name}] Thông báo cần chỉnh sửa/bổ sung Hồ sơ sơ duyệt ${dossierId}`,
      status: 'SUPPLEMENT_REQUIRED',
      wardName: ward.name,
      reviewerName: reviewer,
      feedbackText: feedback,
    });

    setDossiers((prev) =>
      prev.map((d) =>
        d.id === dossierId
          ? {
              ...d,
              status: 'HAS_ERRORS',
              rawStatus: 'SUPPLEMENT_REQUIRED',
              requestedSupplementItems: cleanItems,
              officerFeedback: feedback,
            }
          : d
      )
    );
    setOfficerCustomNote('');
    setToastBanner(`Đã lưu yêu cầu bổ sung cho hồ sơ ${dossierId}. Người dân có thể xem trong Hồ sơ của tôi.`);
    setTimeout(() => setToastBanner(null), 5000);
    setSelectedDossier(null);
    setDossierReload((revision) => revision + 1);
  };

  const handleTransitionDossierStatus = async (
    dossierId: string,
    nextStatus:
      | 'OFFICIALLY_ACCEPTED'
      | 'UNDER_APPRAISAL'
      | 'PENDING_UBND_SIGNATURE'
      | 'CENTER_SIGNED'
      | 'TRANSFERRED_AWAITING_DECISION'
      | 'READY_FOR_RETURN'
      | 'COMPLETED',
    extra?: { receivingAgency?: string; officialReceiptNo?: string }
  ) => {
    const reviewer = `${officerProfile.name} (${officerProfile.badgeId} • TTPVHCC ${ward.name})`;
    const defaultNoteMap: Record<string, string> = {
      OFFICIALLY_ACCEPTED: `Đã xác nhận tiếp nhận hồ sơ tại ${extra?.receivingAgency || `TTPVHCC ${ward.name}`} (Biên nhận: ${extra?.officialReceiptNo || ''}) — ${reviewer}.`,
      UNDER_APPRAISAL: 'Hồ sơ đã chuyển công chức chuyên môn UBND thẩm định.',
      PENDING_UBND_SIGNATURE: 'Đã thẩm định đạt, trình Lãnh đạo UBND ký duyệt.',
      CENTER_SIGNED: 'Đã ký theo quyết định ủy quyền tại Trung tâm Phục vụ Hành chính công.',
      TRANSFERRED_AWAITING_DECISION: 'Đã gửi văn bản đề nghị sang cơ sở trợ giúp, chờ quyết định tiếp nhận.',
      READY_FOR_RETURN: `Hồ sơ đã có kết quả giải quyết tại TTPVHCC ${ward.name} — chờ trả công dân.`,
      COMPLETED: 'Công dân đã nhận kết quả giải quyết TTHC.',
    };
    const feedback = officerCustomNote.trim() || defaultNoteMap[nextStatus] || 'Đã cập nhật trạng thái xử lý.';

    try {
      const updated = await reviewOfficerDossier(dossierId, {
        status: nextStatus,
        officerFeedback: feedback,
        receivingAgency: extra?.receivingAgency,
        officialReceiptNo: extra?.officialReceiptNo,
      });
      setDossiers((prev) =>
        prev.map((d) =>
          d.id === dossierId
            ? {
                ...d,
                status: nextStatus === 'READY_FOR_RETURN' || nextStatus === 'COMPLETED' || nextStatus === 'OFFICIALLY_ACCEPTED' ? 'VALID' : d.status,
                rawStatus: updated?.status || nextStatus,
                officerFeedback: feedback,
                receivingAgency: updated?.receivingAgency ?? extra?.receivingAgency ?? (d as any).receivingAgency,
                officialReceiptNo: updated?.officialReceiptNo ?? extra?.officialReceiptNo ?? (d as any).officialReceiptNo,
                receiptVerified: updated?.receiptVerified ?? d.receiptVerified,
              }
            : d
        )
      );
      setOfficerCustomNote('');
      setToastBanner(`Đã cập nhật hồ sơ ${dossierId} -> ${nextStatus}!`);
      setTimeout(() => setToastBanner(null), 5000);
      setSelectedDossier(null);
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Không thể cập nhật trạng thái hồ sơ lúc này.';
      setToastBanner(`Lỗi: ${msg}`);
      setTimeout(() => setToastBanner(null), 5000);
    }
  };

  // Filtered incidents based on status & search
  const urgentUnclaimedIncidents = useMemo(
    () => incidents.filter((item) => isUrgentUnclaimedIncident(item)),
    [incidents]
  );

  const filteredIncidents = useMemo(() => {
    return incidents.filter((item) => {
      const matchStatus = statusFilter === 'ALL' || item.status === statusFilter;
      const matchSearch =
        !searchKeyword.trim() ||
        item.title.toLowerCase().includes(searchKeyword.toLowerCase()) ||
        item.address.toLowerCase().includes(searchKeyword.toLowerCase()) ||
        item.id.toLowerCase().includes(searchKeyword.toLowerCase());
      return matchStatus && matchSearch;
    });
  }, [incidents, statusFilter, searchKeyword]);

  // Paginated slice
  const totalPages = Math.max(1, Math.ceil(filteredIncidents.length / pageSize));
  const paginatedIncidents = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredIncidents.slice(start, start + pageSize);
  }, [filteredIncidents, currentPage, pageSize]);

  // Reset page when filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, pageSize, searchKeyword]);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const [tilesUnavailable, setTilesUnavailable] = useState(false);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  // Initialize Leaflet map container when MAP tab is active, with ResizeObserver to prevent gray partial tiles
  useEffect(() => {
    if (activeTab !== 'MAP' || !mapContainerRef.current) {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markersLayerRef.current = null;
      }
      return;
    }

    const container = mapContainerRef.current;

    if (!mapInstanceRef.current) {
      const map = L.map(container, {
        zoomControl: false,
        preferCanvas: true,
      }).setView([ward.lat, ward.lon], 15);

      L.control.zoom({ position: 'bottomright' }).addTo(map);

      setTilesUnavailable(false);
      addOpenStreetMapBasemap(map, setTilesUnavailable);
      const markersLayer = L.layerGroup().addTo(map);

      mapInstanceRef.current = map;
      markersLayerRef.current = markersLayer;
    }

    const map = mapInstanceRef.current;

    // Multi-stage invalidateSize + ResizeObserver so container dimensions are always 100% accurate
    const rafId = requestAnimationFrame(() => {
      map.invalidateSize({ animate: false });
    });
    const t1 = setTimeout(() => map.invalidateSize({ animate: false }), 100);
    const t2 = setTimeout(() => map.invalidateSize({ animate: false }), 350);
    const t3 = setTimeout(() => map.invalidateSize({ animate: false }), 700);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        if (mapInstanceRef.current) {
          mapInstanceRef.current.invalidateSize({ animate: false });
        }
      });
      resizeObserver.observe(container);
    }

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
    };
  }, [activeTab]);

  // Update map camera & incident markers whenever ward or incidents change (without destroying the map!)
  useEffect(() => {
    if (activeTab !== 'MAP' || !mapInstanceRef.current || !markersLayerRef.current) return;

    const map = mapInstanceRef.current;
    const markersLayer = markersLayerRef.current;

    markersLayer.clearLayers();

    // 0. BƯỚC 5: Render ward administrative boundary polygon & fitBounds to active HQ + incident cluster at street-level zoom
    if (ward.boundary && ward.boundary.length >= 3) {
      const latLngs = ward.boundary.map((coord) => toLeafletLatLng(coord));
      L.polygon(latLngs, {
        color: '#00236F',
        weight: 1.5,
        dashArray: '6, 6',
        fillColor: '#38BDF8',
        fillOpacity: 0.05,
      }).addTo(markersLayer);
    }

    const focusPoints: [number, number][] = [[ward.lat, ward.lon]];
    incidents.forEach((inc) => {
      if (Math.abs(inc.lat - ward.lat) < 0.02 && Math.abs(inc.lon - ward.lon) < 0.02) {
        focusPoints.push([inc.lat, inc.lon]);
      }
    });
    if (focusPoints.length > 1) {
      map.fitBounds(L.latLngBounds(focusPoints), { padding: [40, 40], maxZoom: 16 });
    } else {
      map.setView([ward.lat, ward.lon], 16, { animate: false });
    }
    map.invalidateSize({ animate: false });

    // 1. Add Ward Administrative Coverage Circle & Distinct HQ Marker
    L.circle([ward.lat, ward.lon], {
      radius: 400,
      color: '#00236F',
      weight: 1.5,
      dashArray: '4, 4',
      fillColor: '#38BDF8',
      fillOpacity: 0.06,
    }).addTo(markersLayer);

    const isUnverified = ward.coordSource === 'unverified';
    const hqIcon = L.divIcon({
      className: 'custom-hq-marker',
      html: `
        <div class="flex flex-col items-center">
          <div class="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#00236F] text-white border-2 border-white shadow-xl text-xs font-bold text-center whitespace-nowrap cursor-pointer hover:bg-[#00174F] transition-all">
            <span class="text-sm">🏛️</span>
            <span>UBND ${ward.name}</span>
            ${isUnverified ? '<span class="ml-1 px-1.5 py-0.5 rounded bg-amber-500 text-[9px] font-black uppercase text-black">Tọa độ chưa xác thực</span>' : ''}
          </div>
          <div class="w-2.5 h-2.5 bg-[#00236F] rotate-45 -mt-1 border-r border-b border-white"></div>
        </div>
      `,
      iconSize: [220, 42],
      iconAnchor: [110, 42],
    });

    L.marker([ward.lat, ward.lon], { icon: hqIcon })
      .addTo(markersLayer)
      .bindPopup(
        `<div class="p-2 text-xs font-sans min-w-[200px]">
          <div class="flex items-center gap-1.5 mb-1.5">
            <span class="text-base">🏛️</span>
            <b class="text-[#00236F] text-sm">Trụ sở UBND ${ward.name}</b>
          </div>
          ${isUnverified ? '<div class="p-1 px-2 mb-1.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">⚠️ Tọa độ chưa qua kiểm tra thực địa (unverified)</div>' : ''}
          <span class="text-[#64748B] block mb-1">📍 ${ward.officeAddress}</span>
          <span class="text-[11px] font-bold text-[#00687A] block mb-1">📞 Hotline: ${ward.phoneNumber}</span>
          <span class="text-[10px] text-slate-400 block">Nguồn tọa độ: ${ward.coordSource || 'official_gis'}</span>
        </div>`
      );

    // 2. BƯỚC 5: Spatial Clustering (< 35m) & Spiderfy on click
    const CLUSTER_DISTANCE_METERS = 35;
    interface IncidentCluster {
      id: string;
      centroidLat: number;
      centroidLon: number;
      items: LocalIncident[];
    }

    const clusters: IncidentCluster[] = [];
    incidents.forEach((inc) => {
      let matched: IncidentCluster | null = null;
      for (const cl of clusters) {
        const dist = calculateHaversineMeters(inc.lat, inc.lon, cl.centroidLat, cl.centroidLon);
        if (dist <= CLUSTER_DISTANCE_METERS) {
          matched = cl;
          break;
        }
      }
      if (matched) {
        matched.items.push(inc);
      } else {
        clusters.push({
          id: `cl-${inc.id}`,
          centroidLat: inc.lat,
          centroidLon: inc.lon,
          items: [inc],
        });
      }
    });

    clusters.forEach((cluster) => {
      if (cluster.items.length === 1) {
        // Single isolated incident
        const inc = cluster.items[0];
        const markerColor =
          inc.urgency === 'HIGH' ? '#DC2626' : inc.urgency === 'MEDIUM' ? '#D97706' : '#00687A';

        // R = 25m spatial deduplication ring
        L.circle([inc.lat, inc.lon], {
          radius: 25,
          color: markerColor,
          weight: 1.5,
          fillColor: markerColor,
          fillOpacity: 0.15,
        }).addTo(markersLayer);

        const incIcon = L.divIcon({
          className: 'custom-inc-marker',
          html: `<div style="background-color: ${markerColor}" class="w-7 h-7 rounded-full border-2 border-white shadow-md flex items-center justify-center text-white text-xs font-bold cursor-pointer hover:scale-110 transition-transform">!</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });

        const marker = L.marker([inc.lat, inc.lon], { icon: incIcon })
          .addTo(markersLayer)
          .bindPopup(
            `<div class="p-2 text-xs font-sans">
              <b class="text-[#0F2942] block mb-1">${inc.title}</b>
              <span class="text-[#64748B] block mb-1">${inc.address}</span>
              <div class="flex items-center gap-2 mt-1">
                <span class="px-2 py-0.5 rounded text-[10px] font-bold text-white" style="background:${markerColor}">${inc.urgency}</span>
                <span class="text-[10px] text-[#334155] font-semibold">${inc.duplicatesMerged} phản ánh</span>
                ${(inc.photoCount ?? inc.photoUrls?.length ?? 0) > 0 ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 font-bold">📷 ${inc.photoCount ?? inc.photoUrls?.length} ảnh</span>` : ''}
              </div>
            </div>`
          );

        marker.on('dblclick', () => {
          setSelectedIncident(inc);
        });
      } else {
        // Multi-incident cluster (< 35m)
        const isExpanded = expandedClusterId === cluster.id;
        const count = cluster.items.length;

        const clusterIcon = L.divIcon({
          className: 'custom-cluster-marker',
          html: `
            <div class="relative flex items-center justify-center cursor-pointer group hover:scale-110 transition-transform">
              <div class="w-8 h-8 rounded-full bg-[#BA1A1A] text-white border-2 border-white shadow-xl flex items-center justify-center font-extrabold text-xs ring-2 ring-red-300">
                ${count}
              </div>
              <div class="absolute -bottom-4 px-1.5 py-0.5 rounded-full bg-slate-900/80 text-white text-[8px] font-bold whitespace-nowrap">
                ${isExpanded ? 'Đang mở' : 'Gộp ' + count}
              </div>
            </div>
          `,
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        });

        const clusterMarker = L.marker([cluster.centroidLat, cluster.centroidLon], { icon: clusterIcon })
          .addTo(markersLayer);

        clusterMarker.on('click', () => {
          setExpandedClusterId((prev) => (prev === cluster.id ? null : cluster.id));
        });

        if (isExpanded) {
          // Bung nan hoa (radial spiderfy)
          const spiderRadiusDeg = 0.00035; // ~38m spread
          cluster.items.forEach((inc, idx) => {
            const angle = (2 * Math.PI * idx) / count - Math.PI / 2;
            const sLat = cluster.centroidLat + spiderRadiusDeg * Math.sin(angle);
            const sLon = cluster.centroidLon + (spiderRadiusDeg * Math.cos(angle)) / Math.cos((cluster.centroidLat * Math.PI) / 180);

            // Connective line to cluster center
            L.polyline([[cluster.centroidLat, cluster.centroidLon], [sLat, sLon]], {
              color: '#DC2626',
              weight: 1.5,
              dashArray: '3, 3',
              opacity: 0.8,
            }).addTo(markersLayer);

            const markerColor =
              inc.urgency === 'HIGH' ? '#DC2626' : inc.urgency === 'MEDIUM' ? '#D97706' : '#00687A';

            const leafIcon = L.divIcon({
              className: 'custom-spider-leaf-marker',
              html: `<div style="background-color: ${markerColor}" class="w-6 h-6 rounded-full border-2 border-white shadow-md flex items-center justify-center text-white text-[10px] font-bold cursor-pointer hover:scale-125 transition-transform">!</div>`,
              iconSize: [24, 24],
              iconAnchor: [12, 12],
            });

            const leafMarker = L.marker([sLat, sLon], { icon: leafIcon })
              .addTo(markersLayer)
              .bindPopup(
                `<div class="p-2 text-xs font-sans">
                  <div class="text-[10px] font-bold text-red-600 mb-0.5">Sự cố trong cụm #${idx + 1}</div>
                  <b class="text-[#0F2942] block mb-1">${inc.title}</b>
                  <span class="text-[#64748B] block mb-1">${inc.address}</span>
                  <div class="flex items-center gap-2 mt-1">
                    <span class="px-2 py-0.5 rounded text-[10px] font-bold text-white" style="background:${markerColor}">${inc.urgency}</span>
                  </div>
                </div>`
              );

            leafMarker.on('dblclick', () => {
              setSelectedIncident(inc);
            });
          });
        } else {
          // Collapsed cluster ring
          L.circle([cluster.centroidLat, cluster.centroidLon], {
            radius: 35,
            color: '#BA1A1A',
            weight: 1.5,
            dashArray: '4, 4',
            fillColor: '#FCA5A5',
            fillOpacity: 0.2,
          }).addTo(markersLayer);
        }
      }
    });
  }, [activeTab, ward.code, ward.lat, ward.lon, ward.name, ward.officeAddress, ward.phoneNumber, ward.boundary, ward.coordSource, incidents, expandedClusterId]);

  // Clean up map instance on component unmount
  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        markersLayerRef.current = null;
      }
    };
  }, []);

  // Both officer clients read the same ward-scoped server queue.
  useEffect(() => {
    let mounted = true;
    let loading = false;
    setIncidents([]);
    setUrgentAlerts([]);
    setSelectedIncident(null);
    setIncidentSyncError(false);
    if (!isOfficer || !isIncidentWorkspace) return;

    const syncServerClusters = async () => {
      if (loading) return;
      loading = true;
      try {
        const [clusters, alerts] = await Promise.all([
          getIssueClusters(ward.code),
          getOfficerUrgentAlerts().catch(() => [] as UrgentIncidentAlert[]),
        ]);
        if (!mounted) return;
        setIncidentSyncError(false);
        setUrgentAlerts(alerts);
        const mappedClusters: LocalIncident[] = clusters.map((c) => {
          const catMap: Record<string, LocalIncident['category']> = {
            ROAD_DAMAGE: 'Cơ sở hạ tầng',
            FLOODING: 'Ngập nước & Thủy lợi',
            ENVIRONMENT: 'Môi trường & Rác thải',
            GARBAGE: 'Môi trường & Rác thải',
            LIGHTING: 'Chiếu sáng đô thị',
            LIGHTING_ELECTRICAL: 'Chiếu sáng đô thị',
            ORDER_SECURITY: 'An ninh trật tự',
            SECURITY: 'An ninh trật tự',
            TRAFFIC_ACCIDENT: 'Tai nạn giao thông',
            TRAFFIC: 'Tai nạn giao thông',
            ACCIDENT: 'Tai nạn giao thông',
          };
          const statusMap: Record<string, LocalIncident['status']> = {
            OPEN: 'PENDING',
            IN_PROGRESS: 'IN_PROGRESS',
            RESOLVED: 'RESOLVED',
          };
          const realReporterPhone = (c.reports || [])
            .slice()
            .reverse()
            .map((r) => r.reporterPhone?.trim())
            .find((p) => Boolean(p && !p.includes('*')));
          const formattedTime = (() => {
            const raw = c.lastReportAt || c.createdAt;
            if (!raw) return 'Vừa cập nhật';
            const d = new Date(raw);
            return Number.isNaN(d.getTime()) ? 'Vừa cập nhật' : d.toLocaleString('vi-VN');
          })();
          return {
            id: c.clusterCode,
            category: catMap[(c.category || '').toUpperCase()] || 'Cơ sở hạ tầng',
            title: c.title,
            description: c.descriptionSummary || c.title,
            address: c.addressText || `${ward.name}, ${ward.province}`,
            lat: c.centroidLatitude,
            lon: c.centroidLongitude,
            reportedTime: formattedTime,
            status: statusMap[c.status] || 'PENDING',
            urgency:
              classifyUrgencyReason(c) !== null || c.reportCount >= 4
                ? 'HIGH'
                : c.reportCount >= 2
                ? 'MEDIUM'
                : 'LOW',
            duplicatesMerged: c.reportCount,
            reporterPhone: realReporterPhone,
            locationSource: c.locationSource,
            locationAccuracyM: c.locationAccuracyM,
            photoUrls: c.photoUrls || [],
            photoCount: c.photoCount ?? (c.photoUrls?.length ?? 0),
            version: c.version ?? 0,
            assignedUnit: c.assignedUnit,
            assignedToOfficer: c.assignedToOfficer,
            assignmentTask: c.assignmentTask,
            assignedByBadge: c.assignedByBadge,
            assignedAt: c.assignedAt,
            resolutionNote: c.resolutionNote,
            externalContactAgency: c.externalContactAgency,
            externalContactAt: c.externalContactAt,
            externalContactNote: c.externalContactNote,
            externalContacts: c.externalContacts || [],
            handlingHistory: c.handlingHistory || [],
            reports: c.reports || [],
            officerNote: c.resolutionNote || `Đã tổng hợp các phản ánh trùng vị trí từ người dân.`,
          };
        });

        const serverById = new Map(mappedClusters.map((mc) => [mc.id, mc]));
        setIncidents(mappedClusters);

        setSelectedIncident((prevSelected) => {
          if (!prevSelected) return prevSelected;
          const fresh = serverById.get(prevSelected.id);
          return fresh ? { ...prevSelected, ...fresh } : null;
        });
      } catch {
        if (mounted) setIncidentSyncError(true);
      } finally {
        loading = false;
      }
    };

    void syncServerClusters();
    const pollClusters = () => {
      if (document.hidden) return;
      void syncServerClusters();
    };
    const onVisibilitySync = () => {
      if (!document.hidden) void syncServerClusters();
    };
    const pollTimer = window.setInterval(pollClusters, 12000);
    const onFocusSync = () => {
      if (!document.hidden) void syncServerClusters();
    };
    window.addEventListener('focus', onFocusSync);
    document.addEventListener('visibilitychange', onVisibilitySync);

    return () => {
      mounted = false;
      window.clearInterval(pollTimer);
      window.removeEventListener('focus', onFocusSync);
      document.removeEventListener('visibilitychange', onVisibilitySync);
    };
  }, [ward.code, ward.name, ward.province, isOfficer, isIncidentWorkspace, officerProfile.badgeId]);

  const refreshIncidentDetail = async (incidentId: string) => {
    if (!incidentId) return;
    setIncidentDetailRefreshing(true);
    try {
      const fresh = await getOfficerIssueClusterDetail(incidentId);
      if (!fresh) return;
      const statusMap: Record<string, LocalIncident['status']> = {
        OPEN: 'PENDING',
        IN_PROGRESS: 'IN_PROGRESS',
        RESOLVED: 'RESOLVED',
      };
      const realReporterPhone = (fresh.reports || [])
        .slice()
        .reverse()
        .map((r) => r.reporterPhone?.trim())
        .find((p) => Boolean(p && !p.includes('*')));
      const applyFresh = (item: LocalIncident): LocalIncident => ({
        ...item,
        status: statusMap[(fresh.status || '').toUpperCase()] || item.status,
        version: fresh.version ?? item.version,
        duplicatesMerged: fresh.reportCount ?? item.duplicatesMerged,
        reporterPhone: realReporterPhone || item.reporterPhone,
        photoUrls: fresh.photoUrls && fresh.photoUrls.length > 0 ? fresh.photoUrls : item.photoUrls,
        photoCount: fresh.photoCount ?? (fresh.photoUrls?.length ?? item.photoCount),
        assignedUnit: fresh.assignedUnit,
        assignedToOfficer: fresh.assignedToOfficer,
        assignmentTask: fresh.assignmentTask,
        assignedByBadge: fresh.assignedByBadge,
        assignedAt: fresh.assignedAt,
        resolutionNote: fresh.resolutionNote,
        officerNote: fresh.resolutionNote ?? item.officerNote,
        externalContactAgency: fresh.externalContactAgency,
        externalContactAt: fresh.externalContactAt,
        externalContactNote: fresh.externalContactNote,
        externalContacts: fresh.externalContacts || [],
        handlingHistory: fresh.handlingHistory || [],
        reports: fresh.reports || item.reports || [],
        urgency:
          (fresh.category || '').toUpperCase() === 'TRAFFIC_ACCIDENT' ||
          hasAnyInjuryWarning(fresh) ||
          (fresh.reportCount ?? 1) >= 4
            ? 'HIGH'
            : (fresh.reportCount ?? 1) >= 2
            ? 'MEDIUM'
            : item.urgency,
      });
      setIncidents((prev) => prev.map((it) => (it.id === incidentId ? applyFresh(it) : it)));
      setSelectedIncident((prev) => (prev && prev.id === incidentId ? applyFresh(prev) : prev));
    } catch {
      // Giữ nguyên dữ liệu hiện có nếu không gọi được detail endpoint (VD: sự cố mẫu cục bộ)
    } finally {
      setIncidentDetailRefreshing(false);
    }
  };

  const handleOpenIncident = (inc: LocalIncident) => {
    setSelectedIncident(inc);
    void refreshIncidentDetail(inc.id);
  };

  const handleOpenUrgentAlertCluster = (alert: UrgentIncidentAlert) => {
    if (activeTab !== 'INCIDENTS') {
      handleTabChange('INCIDENTS');
    }
    const existing = incidents.find((item) => item.id === alert.clusterCode);
    if (existing) {
      handleOpenIncident(existing);
      return;
    }
    const stub: LocalIncident = {
      id: alert.clusterCode,
      category: alert.category || 'Tai nạn giao thông',
      title: alert.title || 'Sự cố khẩn cấp',
      description: alert.title || '',
      address: alert.addressText || ward.name,
      lat: ward.lat,
      lon: ward.lon,
      reportedTime: 'Vừa tiếp nhận',
      status: (alert.status || '').toUpperCase() === 'IN_PROGRESS' ? 'IN_PROGRESS' : 'PENDING',
      urgency: 'HIGH',
      duplicatesMerged: alert.reportCount || 1,
      photoCount: alert.photoCount || 0,
      assignedUnit: alert.assignedUnit,
      assignedToOfficer: alert.assignedToOfficer,
      assignedByBadge: alert.claimedByBadge,
    };
    handleOpenIncident(stub);
  };

  const updateIncidentStatus = async (
    id: string,
    newStatus: 'PENDING' | 'IN_PROGRESS' | 'RESOLVED',
    extra?: {
      actionType?: 'CLAIM' | 'ASSIGN' | 'LOG_EXTERNAL_CONTACT' | 'PROGRESS_UPDATE' | 'RESOLVE' | 'RETURN_TO_QUEUE' | 'REOPEN';
      expectedVersion?: number;
      assignedUnit?: string;
      assignedToOfficer?: string;
      assignmentTask?: string;
      internalProgressNote?: string;
      resolutionNote?: string;
      confirmExternalContact?: boolean;
      externalContactAgency?: string;
      externalContactPhone?: string;
      externalContactPerson?: string;
      externalContactOutcome?: 'NO_ANSWER' | 'SPOKE' | 'CONFIRMED_RECEIVED';
      externalContactNote?: string;
      reason?: string;
    }
  ): Promise<{ ok: boolean; conflict?: boolean; error?: string }> => {
    const currentItem = incidents.find((i) => i.id === id) || selectedIncident;
    const backendStatus = newStatus === 'PENDING' ? 'OPEN' : newStatus;
    const payload = {
      ...extra,
      expectedVersion: extra?.expectedVersion ?? currentItem?.version,
    };

    const noteText =
      extra?.resolutionNote?.trim() ||
      extra?.internalProgressNote?.trim() ||
      extra?.reason?.trim() ||
      (extra?.confirmExternalContact && extra?.externalContactAgency
        ? `Cán bộ ${officerProfile.badgeId} đã ghi nhận liên hệ ${extra.externalContactAgency}${extra.externalContactNote ? ': ' + extra.externalContactNote : ''}.`
        : newStatus === 'RESOLVED'
        ? `UBND ${ward.name} (${officerProfile.name}) đã hoàn tất xử lý và khắc phục hiện trường.`
        : newStatus === 'IN_PROGRESS'
        ? `UBND ${ward.name} đã tiếp nhận và giao ${extra?.assignedToOfficer?.trim() || extra?.assignedUnit?.trim() || 'đơn vị phụ trách'} xử lý.`
        : `Đã trả sự cố về hàng chờ xử lý.`);

    try {
      const serverCluster = await updateClusterStatus(id, backendStatus, payload);
      if (!serverCluster) {
        return { ok: false, error: 'Máy chủ không trả về dữ liệu cập nhật.' };
      }
      const statusMap: Record<string, LocalIncident['status']> = {
        OPEN: 'PENDING',
        IN_PROGRESS: 'IN_PROGRESS',
        RESOLVED: 'RESOLVED',
      };
      const resolvedStatus = statusMap[(serverCluster.status || '').toUpperCase()] || newStatus;
      updateLiveIncidentStatus(id, resolvedStatus, serverCluster.resolutionNote || noteText);

      const mergeServer = (item: LocalIncident): LocalIncident => ({
        ...item,
        status: resolvedStatus,
        version: serverCluster.version ?? item.version,
        assignedUnit: serverCluster.assignedUnit ?? item.assignedUnit,
        assignedToOfficer: serverCluster.assignedToOfficer ?? item.assignedToOfficer,
        assignmentTask: serverCluster.assignmentTask ?? item.assignmentTask,
        assignedByBadge: serverCluster.assignedByBadge,
        assignedAt: serverCluster.assignedAt,
        resolutionNote: serverCluster.resolutionNote ?? item.resolutionNote,
        officerNote: serverCluster.resolutionNote ?? item.officerNote,
        externalContactAgency: serverCluster.externalContactAgency ?? item.externalContactAgency,
        externalContactAt: serverCluster.externalContactAt ?? item.externalContactAt,
        externalContactNote: serverCluster.externalContactNote ?? item.externalContactNote,
        externalContacts: serverCluster.externalContacts ?? item.externalContacts,
        handlingHistory:
          serverCluster.handlingHistory && serverCluster.handlingHistory.length > 0
            ? serverCluster.handlingHistory
            : item.handlingHistory,
      });
      setIncidents((prev) => {
        const updated = prev.map((item) => (item.id === id ? mergeServer(item) : item));
        try {
          localStorage.setItem(`smartward_incidents_${ward.code}`, JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
      setSelectedIncident((prev) => (prev && prev.id === id ? mergeServer(prev) : prev));
      void getOfficerUrgentAlerts()
        .then((alerts) => setUrgentAlerts(alerts))
        .catch(() => {});
      setToastBanner(
        extra?.actionType === 'LOG_EXTERNAL_CONTACT' || extra?.confirmExternalContact
          ? `Đã lưu nhật ký cuộc gọi ${extra?.externalContactAgency} cho sự cố ${id}.`
          : extra?.actionType === 'ASSIGN'
          ? `Đã giao xử lý cho ${extra?.assignedToOfficer || extra?.assignedUnit || 'đơn vị phụ trách'}.`
          : extra?.actionType === 'REOPEN'
          ? `Đã mở lại vụ việc ${id} và ghi nhận lý do vào nhật ký.`
          : extra?.actionType === 'RETURN_TO_QUEUE'
          ? `Đã trả sự cố ${id} về hàng chờ tiếp nhận.`
          : `Đã cập nhật sự cố ${id} thành công.`
      );
      setTimeout(() => setToastBanner(null), 4000);
      return { ok: true };
    } catch (err: any) {
      const httpStatus = err?.response?.status;
      const serverMsg = err?.response?.data?.message;
      if (httpStatus === 409) {
        const conflictMsg =
          serverMsg || 'Sự cố vừa được cán bộ khác cập nhật. Nội dung bạn đang soạn vẫn được giữ nguyên để kiểm tra và gửi lại.';
        setToastBanner(`Xung đột đồng thời (409): ${conflictMsg}`);
        getIssueClusters(ward.code)
          .then((freshList) => {
            const fresh = freshList.find((c) => c.clusterCode === id);
            if (!fresh) return;
            const statusMap: Record<string, LocalIncident['status']> = {
              OPEN: 'PENDING',
              IN_PROGRESS: 'IN_PROGRESS',
              RESOLVED: 'RESOLVED',
            };
            const applyFresh = (item: LocalIncident): LocalIncident => ({
              ...item,
              status: statusMap[(fresh.status || '').toUpperCase()] || item.status,
              version: fresh.version ?? item.version,
              assignedUnit: fresh.assignedUnit,
              assignedToOfficer: fresh.assignedToOfficer,
              assignmentTask: fresh.assignmentTask,
              assignedByBadge: fresh.assignedByBadge,
              assignedAt: fresh.assignedAt,
              resolutionNote: fresh.resolutionNote,
              externalContacts: fresh.externalContacts || [],
              handlingHistory: fresh.handlingHistory || [],
            });
            setIncidents((prev) => prev.map((it) => (it.id === id ? applyFresh(it) : it)));
            setSelectedIncident((prev) => (prev && prev.id === id ? applyFresh(prev) : prev));
          })
          .catch(() => {});
        setTimeout(() => setToastBanner(null), 7000);
        return { ok: false, conflict: true, error: conflictMsg };
      }
      const errMsg =
        serverMsg || `Không đồng bộ được cập nhật sự cố ${id} lên máy chủ Backend. Nội dung bạn nhập vẫn được giữ nguyên.`;
      setToastBanner(errMsg);
      setTimeout(() => setToastBanner(null), 6000);
      return { ok: false, error: errMsg };
    }
  };

  // Calculate high-signal metrics
  const pendingIncidentsCount = incidents.filter((i) => i.status === 'PENDING').length;
  const inProgressCount = incidents.filter((i) => i.status === 'IN_PROGRESS').length;
  const pendingHitlCount = hitlItems.filter((i) => i.status === 'PENDING').length;

  return (
    <div className="flex flex-col w-full pb-20 bg-[#F5F6F8]">
      {/* ========================================================================= */}
      {/* 1. CITIZEN-ALIGNED CRIMSON MASTHEAD (ĐỒNG BỘ MÀU ĐỎ ĐÔ - CHỮ TO RÕ)      */}
      {/* ========================================================================= */}
      <section className="bg-bca-masthead text-white px-4 md:px-8 py-5 border-b-2 border-[#D4A017]/40 shadow-sm">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex flex-col">
              <h1 className="text-xl font-bold sm:text-2xl">
                {isDossierWorkspace ? 'Bàn Hồ sơ TTHC' : isIncidentWorkspace ? 'Bàn Sự cố địa bàn' : 'Bàn cán bộ'}
                <span className="ml-2 text-base font-normal text-white/90">{ward.name}</span>
              </h1>
              <div className="text-sm text-white/90 mt-2 flex flex-wrap items-center gap-3">
                <span className="flex items-center gap-1.5 font-bold">
                  <UserCheck className="w-4 h-4 text-[#FDE047]" />
                  <span>{officerProfile.name}</span>
                  <span className="text-white/75 font-normal">({officerProfile.title})</span>
                </span>
                <span className="hidden sm:inline text-white/40">•</span>
                <span className="flex items-center gap-1.5">
                  <PhoneCall className="w-4 h-4 text-[#FDE047]" />
                  <span className="font-bold">{ward.phoneNumber}</span>
                </span>
              </div>
            </div>
          </div>

          {/* Quick Action Navigation Dock */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setOfficerAgentOpen((prev) => !prev)}
              className="px-4 py-2.5 bg-white text-[#8F0A1B] hover:bg-[#F7EEDF] rounded-xl text-xs sm:text-sm font-extrabold border border-white/30 transition active:scale-95 cursor-pointer flex items-center gap-2 shadow-sm"
              title="Mở Trợ lý AI hỗ trợ xử lý việc tại xã"
            >
              <BrainCircuit className="w-4 h-4 text-[#B90E23]" />
              <span>Trợ lý AI</span>
            </button>
            <button
              onClick={() => setConfirmCitizenSwitchOpen(true)}
              className="px-4 py-2.5 bg-black/25 hover:bg-black/40 text-white rounded-xl text-xs sm:text-sm font-bold border border-white/20 transition active:scale-95 cursor-pointer flex items-center gap-2"
              title="Chuyển sang Cổng Dân Sinh"
            >
              <ExternalLink className="w-4 h-4 text-white/80" />
              <span>Cổng Dân Sinh</span>
            </button>
          </div>
        </div>
      </section>

      {/* Requirement 5: Mandatory Confirmation Modal before logging out to Citizen Portal */}
      {confirmCitizenSwitchOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-citizen-switch-title"
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl p-6 animate-fadeIn">
            <h3 id="confirm-citizen-switch-title" className="text-base font-extrabold text-[#0F2942]">
              Xác nhận kết thúc phiên Cán bộ?
            </h3>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              Bạn đang trong phiên trực công vụ của <strong>{officerProfile.badgeId}</strong> tại{' '}
              <strong>UBND {ward.name}</strong>. Chuyển sang <strong>Cổng Dân Sinh</strong> sẽ đăng xuất và thu hồi
              phiên làm việc cán bộ hiện tại.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmCitizenSwitchOpen(false)}
                className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Hủy — Ở lại bàn cán bộ
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmCitizenSwitchOpen(false);
                  setWard(ward);
                  logoutToCitizen();
                }}
                className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
              >
                Xác nhận đăng xuất & sang Cổng Dân
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. HIGH-SIGNAL METRIC TILES (CHỮ TO RÕ - BỐ CỤC THOÁNG GỌN)              */}
      {/* ========================================================================= */}
      {officerAgentOpen && (
        <OfficerAgentPanel
          wardName={ward.name}
          wardCode={ward.code}
          onClose={() => setOfficerAgentOpen(false)}
        />
      )}
      {/* ========================================================================= */}
      {/* 3. TOAST NOTIFICATION BANNER                                              */}
      {/* ========================================================================= */}
      {toastBanner && (
        <div className="max-w-7xl mx-auto px-4 md:px-8 mt-4 w-full">
          <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#86EFAC] text-[#166534] text-xs sm:text-sm font-bold flex items-center justify-between gap-3 shadow-xs animate-fadeIn">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#16A34A]" />
              <span>{toastBanner}</span>
            </div>
            <button
              onClick={() => setToastBanner(null)}
              className="text-[#166534] hover:text-[#064E3B] p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* TASK-080: Live Emergency Alert Banner for on-duty UBND_INCIDENT officers (stays synced across devices) */}
      {isIncidentWorkspace && urgentAlerts.length > 0 && (
        <div
          data-testid="web-live-urgent-alert-banner"
          className="max-w-7xl mx-auto px-4 md:px-8 mt-4 w-full"
        >
          <div className="p-4 rounded-2xl bg-[#FEF2F2] border-2 border-[#EF4444] shadow-sm flex flex-col gap-2.5 animate-fadeIn">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#991B1B] font-extrabold text-xs sm:text-sm">
                <Radio className="w-4 h-4 text-[#DC2626] animate-pulse shrink-0" />
                <span>Cảnh báo khẩn địa bàn {ward.name} ({urgentAlerts.length})</span>
              </div>
              <span className="text-[11px] font-semibold text-[#7F1D1D]">
                Đồng bộ thời gian thực · Mở sự cố giữ nguyên bản nháp báo cáo khác
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {urgentAlerts.slice(0, 4).map((al) => {
                const isClaimed = (al.status || '').toUpperCase() === 'IN_PROGRESS';
                const claimantLabel =
                  al.claimedByName || al.assignedToOfficer || al.claimedByBadge || 'Cán bộ trực';
                return (
                  <div
                    key={al.clusterCode}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                      isClaimed
                        ? 'bg-[#EFF6FF] border-[#93C5FD]'
                        : 'bg-white border-[#FCA5A5]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-extrabold text-[#991B1B]">
                          {al.clusterCode}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#DC2626] text-white text-[10px] font-bold">
                          {al.urgencyReason}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm font-bold text-slate-900 truncate mt-1">
                        {al.title}
                      </p>
                      <p className="text-[11px] font-semibold mt-0.5 truncate">
                        {isClaimed ? (
                          <span className="text-[#1D4ED8]">
                            ✓ Đã nhận xử lý bởi: {claimantLabel}
                          </span>
                        ) : (
                          <span className="text-[#B91C1C]">
                            ● Chờ cán bộ trực nhận xử lý • {al.addressText || ward.name}
                          </span>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenUrgentAlertCluster(al)}
                      className={`px-3 py-2 rounded-xl text-xs font-extrabold shrink-0 cursor-pointer transition ${
                        isClaimed
                          ? 'bg-[#1D4ED8] hover:bg-[#1E40AF] text-white'
                          : 'bg-[#DC2626] hover:bg-[#B91C1C] text-white shadow-2xs'
                      }`}
                    >
                      {isClaimed ? 'Xem chi tiết' : 'Mở sự cố'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. WORKSPACE CONTROLS: UNIFIED 4 MODULE TABS                              */}
      {/* ========================================================================= */}
      <div className="max-w-7xl mx-auto px-4 md:px-8 mt-7 w-full flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b-2 border-slate-200">
          {canUseDossierDesk && canUseIncidentDesk && (
            <div className="flex gap-1 rounded-xl border border-slate-300 bg-white p-1" aria-label="Chọn bàn nghiệp vụ">
              <button type="button" aria-pressed={isDossierWorkspace} onClick={() => handleTabChange('FORMS')}
                className="rounded-lg px-3 py-2 text-sm font-semibold aria-pressed:bg-slate-900 aria-pressed:text-white gov-focus-ring">
                Hồ sơ hành chính
              </button>
              <button type="button" aria-pressed={isIncidentWorkspace} onClick={() => handleTabChange('INCIDENTS')}
                className="rounded-lg px-3 py-2 text-sm font-semibold aria-pressed:bg-slate-900 aria-pressed:text-white gov-focus-ring">
                Sự cố địa bàn
              </button>
            </div>
          )}
          {/* Segmented Tab Navigator — Enforces TASK-062 desk scope (TTPVHCC vs UBND) */}
          <div className="flex flex-wrap items-center gap-2 p-1.5 bg-slate-200/80 rounded-2xl border border-slate-300 shadow-inner">
            {/* Tab 1: UBND Incidents */}
            {isIncidentWorkspace && (
              <button
                type="button"
                onClick={() => handleTabChange('INCIDENTS')}
                className={`px-4 sm:px-5 py-2.5 rounded-xl text-sm sm:text-base font-extrabold transition-all cursor-pointer flex items-center gap-2.5 ${
                  activeTab === 'INCIDENTS'
                    ? 'bg-[#B90E23] text-white shadow-md'
                    : 'text-slate-700 hover:text-[#B90E23] hover:bg-white/80'
                }`}
              >
                <AlertTriangle className={`w-4 h-4 sm:w-5 sm:h-5 ${activeTab === 'INCIDENTS' ? 'text-[#FDE047]' : 'text-slate-500'}`} />
                <span>Danh sách sự cố</span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-mono font-bold ${
                    activeTab === 'INCIDENTS'
                      ? 'bg-white/25 text-white'
                      : 'bg-white text-slate-700'
                  }`}
                >
                  {incidents.length}
                </span>
              </button>
            )}

            {/* Tab 2: HITL */}
            {isDossierWorkspace && (
              <button
                type="button"
                onClick={() => handleTabChange('HITL')}
                className={`px-4 sm:px-5 py-2.5 rounded-xl text-sm sm:text-base font-extrabold transition-all cursor-pointer flex items-center gap-2.5 ${
                  activeTab === 'HITL'
                    ? 'bg-[#B90E23] text-white shadow-md'
                    : 'text-slate-700 hover:text-[#B90E23] hover:bg-white/80'
                }`}
              >
                <BrainCircuit className={`w-4 h-4 sm:w-5 sm:h-5 ${activeTab === 'HITL' ? 'text-[#FDE047]' : 'text-slate-500'}`} />
                <span>Câu hỏi cần rà soát</span>
                {pendingHitlCount > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#D4A017] text-[#750715]">
                    {pendingHitlCount}
                  </span>
                )}
              </button>
            )}

            {/* Tab 3: TTPVHCC Dossiers */}
            {isDossierWorkspace && (
              <button
                type="button"
                onClick={() => handleTabChange('FORMS')}
                className={`px-4 sm:px-5 py-2.5 rounded-xl text-sm sm:text-base font-extrabold transition-all cursor-pointer flex items-center gap-2.5 ${
                  activeTab === 'FORMS'
                    ? 'bg-[#B90E23] text-white shadow-md'
                    : 'text-slate-700 hover:text-[#B90E23] hover:bg-white/80'
                }`}
              >
                <FileCheck2 className={`w-4 h-4 sm:w-5 sm:h-5 ${activeTab === 'FORMS' ? 'text-[#FDE047]' : 'text-slate-500'}`} />
                <span>Hồ sơ</span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-mono font-bold ${
                    activeTab === 'FORMS'
                      ? 'bg-white/25 text-white'
                      : 'bg-white text-emerald-800'
                  }`}
                >
                  {dossiers.length}
                </span>
              </button>
            )}

            {/* Tab 4: GIS Map (UBND Incident Desk) */}
            {isIncidentWorkspace && (
              <button
                type="button"
                onClick={() => handleTabChange('MAP')}
                className={`px-4 sm:px-5 py-2.5 rounded-xl text-sm sm:text-base font-extrabold transition-all cursor-pointer flex items-center gap-2.5 ${
                  activeTab === 'MAP'
                    ? 'bg-[#B90E23] text-white shadow-md'
                    : 'text-slate-700 hover:text-[#B90E23] hover:bg-white/80'
                }`}
              >
                <Radio className="w-4 h-4 sm:w-5 sm:h-5 text-red-500 animate-pulse" />
                <span>Bản đồ</span>
              </button>
            )}
          </div>

          <span className="text-xs sm:text-sm text-slate-500 font-bold hidden md:inline">
            💡 Nhấp vào dòng để xem hồ sơ và xử lý
          </span>
        </div>

        {/* ========================================================================= */}
        {/* MODULE 1: INCIDENTS MANAGEMENT (CHỮ TO RÕ - BẢNG THOÁNG GỌN)             */}
        {/* ========================================================================= */}
        {isIncidentWorkspace && activeTab === 'INCIDENTS' && (
          <div className="bg-white rounded-2xl border-2 border-slate-200 shadow-sm overflow-hidden flex flex-col">
            {incidentSyncError && (
              <p role="alert" className="px-4 py-3 text-sm text-amber-900 bg-amber-50">
                Chưa đồng bộ được sự cố của {ward.name}. Hệ thống sẽ thử lại sau 12 giây.
              </p>
            )}
            {/* Mobile Parity: Urgent Unclaimed Priority Strip ("Khẩn cấp chưa nhận") */}
            {urgentUnclaimedIncidents.length > 0 && (
              <div
                data-testid="web-urgent-unclaimed-strip"
                className="p-4 sm:p-5 bg-[#FEF2F2] border-b-2 border-[#FCA5A5] flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[#991B1B] font-extrabold text-sm sm:text-base">
                    <AlertTriangle className="w-5 h-5 text-[#DC2626] shrink-0" />
                    <span>Khẩn cấp chưa nhận ({urgentUnclaimedIncidents.length})</span>
                  </div>
                  <span className="text-xs font-semibold text-[#B91C1C]">
                    Tai nạn giao thông / có người bị thương cần mở xem bằng chứng và nhận xử lý ngay
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {urgentUnclaimedIncidents.map((urg) => {
                    const hasInjury = hasAnyInjuryWarning(urg);
                    return (
                      <button
                        key={urg.id}
                        type="button"
                        onClick={() => handleOpenIncident(urg)}
                        className="text-left p-3.5 rounded-xl bg-white hover:bg-[#FFF5F5] border-2 border-[#F87171] shadow-2xs transition cursor-pointer flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-extrabold text-[#991B1B]">
                            {urg.id}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[#DC2626] text-white text-[10px] font-extrabold">
                            {urg.category}
                          </span>
                        </div>
                        <span className="text-xs sm:text-sm font-extrabold text-slate-900 line-clamp-1">
                          {urg.title}
                        </span>
                        <span className="text-[11px] text-slate-600 truncate">
                          {urg.address}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] font-bold">
                          <span className="text-[#991B1B]">{urg.duplicatesMerged} người báo</span>
                          {(urg.photoCount ?? urg.photoUrls?.length ?? 0) > 0 && (
                            <span className="text-amber-800">
                              • 📷 {urg.photoCount ?? urg.photoUrls?.length} ảnh
                            </span>
                          )}
                          {hasInjury && (
                            <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-800 border border-red-300 text-[10px]">
                              ⚠️ Có người bị thương
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Filter and Search Bar */}
            <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/80">
              <div className="flex items-center gap-2 flex-1 max-w-lg relative">
                <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchKeyword}
                  onChange={(e) => setSearchKeyword(e.target.value)}
                  placeholder="Tìm mã số, tên sự cố hoặc tuyến đường..."
                  className="w-full h-11 pl-11 pr-4 text-sm sm:text-base rounded-xl bg-white border border-slate-300 focus:outline-none focus:border-[#B90E23] focus:ring-2 focus:ring-[#B90E23]/20 text-slate-800 font-medium"
                />
                {searchKeyword && (
                  <button
                    onClick={() => setSearchKeyword('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Status Filter Buttons */}
              <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-200/70 rounded-xl border border-slate-300 text-xs sm:text-sm">
                {(
                  [
                    { key: 'ALL', label: 'Tất cả', count: incidents.length },
                    { key: 'PENDING', label: 'Chờ tiếp nhận', count: pendingIncidentsCount },
                    { key: 'IN_PROGRESS', label: 'Đang xử lý', count: inProgressCount },
                    { key: 'RESOLVED', label: 'Đã xong', count: incidents.filter((i) => i.status === 'RESOLVED').length },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusFilter(tab.key)}
                    className={`px-3 sm:px-4 py-2 rounded-lg font-extrabold text-xs sm:text-sm transition cursor-pointer flex items-center gap-1.5 ${
                      statusFilter === tab.key
                        ? 'bg-[#B90E23] text-white shadow-xs'
                        : 'text-slate-700 hover:text-[#B90E23] hover:bg-white/80'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="opacity-80 font-mono text-xs">({tab.count})</span>
                  </button>
                ))}
              </div>
            </div>

            {/* High-Signal Compact Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-800">
                <thead className="bg-slate-100/80 border-b border-slate-200 text-xs sm:text-sm font-extrabold text-slate-700 uppercase tracking-wider">
                  <tr>
                    <th className="p-4 sm:p-5">Mã & Giờ Báo</th>
                    <th className="p-4 sm:p-5">Lĩnh Vực</th>
                    <th className="p-4 sm:p-5">Tiêu Đề & Địa Điểm</th>
                    <th className="p-4 sm:p-5 text-center">Mức Độ</th>
                    <th className="p-4 sm:p-5 text-center">Trạng Thái</th>
                    <th className="p-4 sm:p-5 text-right">Thao Tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {paginatedIncidents.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-10 text-center text-slate-500 font-medium text-base">
                        Không có sự cố nào trong danh sách.
                      </td>
                    </tr>
                  ) : (
                    paginatedIncidents.map((inc) => (
                      <tr
                        key={inc.id}
                        onClick={() => handleOpenIncident(inc)}
                        className={`hover:bg-amber-50/40 transition-colors cursor-pointer ${
                          selectedIncident?.id === inc.id ? 'bg-rose-50/60' : ''
                        }`}
                      >
                        <td className="p-4 sm:p-5 font-mono font-extrabold text-[#750715] text-sm sm:text-base">
                          {inc.id}
                          <span className="block text-xs font-sans text-slate-500 font-semibold mt-0.5">
                            {inc.reportedTime}
                          </span>
                        </td>
                        <td className="p-4 sm:p-5 font-extrabold text-slate-700">
                          <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200">
                            {inc.category}
                          </span>
                        </td>
                        <td className="p-4 sm:p-5 max-w-md">
                          <span className="font-extrabold text-base text-slate-900 block line-clamp-1">
                            {inc.title}
                          </span>
                          <span className="text-sm text-slate-600 flex items-center gap-1.5 mt-1 font-medium">
                            <MapPin className="w-4 h-4 text-[#B90E23] shrink-0" />
                            <span className="truncate">{inc.address}</span>
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700">
                              👥 {inc.duplicatesMerged} phản ánh
                            </span>
                            {(inc.photoCount ?? inc.photoUrls?.length ?? 0) > 0 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800">
                                <span>📷 {inc.photoCount ?? inc.photoUrls?.length} ảnh</span>
                              </span>
                            )}
                            {hasAnyInjuryWarning(inc) && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-100 border border-red-300 text-xs font-extrabold text-red-800">
                                ⚠️ Có người bị thương
                              </span>
                            )}
                            {(inc.assignedToOfficer || inc.assignedUnit) && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 border border-blue-200 text-xs font-bold text-blue-800">
                                👤 {inc.assignedToOfficer || inc.assignedUnit}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-4 sm:p-5 text-center">
                          <span
                            className={`px-3 py-1 rounded-full text-xs sm:text-sm font-extrabold inline-block ${
                              inc.urgency === 'HIGH'
                                ? 'bg-red-100 text-red-800 border border-red-300'
                                : inc.urgency === 'MEDIUM'
                                ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                : 'bg-slate-100 text-slate-700 border border-slate-200'
                            }`}
                          >
                            {inc.urgency === 'HIGH' ? 'Khẩn cấp' : inc.urgency === 'MEDIUM' ? 'Trung bình' : 'Bình thường'}
                          </span>
                        </td>
                        <td className="p-4 sm:p-5 text-center">
                          <span
                            className={`inline-block px-3 py-1.5 rounded-full text-xs sm:text-sm font-extrabold ${
                              inc.status === 'RESOLVED'
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : inc.status === 'IN_PROGRESS'
                                ? 'bg-blue-100 text-blue-800 border border-blue-300'
                                : 'bg-amber-100 text-amber-900 border border-amber-300'
                            }`}
                          >
                            {inc.status === 'RESOLVED'
                              ? 'Đã xong'
                              : inc.status === 'IN_PROGRESS'
                              ? 'Đang xử lý'
                              : 'Chờ nhận'}
                          </span>
                        </td>
                        <td className="p-4 sm:p-5 text-right" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => handleOpenIncident(inc)}
                            className="px-4 py-2 rounded-xl bg-[#B90E23] hover:bg-[#8F0A1B] text-white text-xs sm:text-sm font-extrabold shadow-sm transition active:scale-95 cursor-pointer inline-flex items-center gap-1.5"
                          >
                            <span>Xem & Xử lý</span>
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Phân Trang (Pagination) */}
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={filteredIncidents.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
              pageSizeOptions={[5, 10, 20]}
              labelSingular="sự cố"
              labelPlural="sự cố"
            />
          </div>
        )}

        {/* ========================================================================= */}
        {/* MODULE 2: CITIZEN QUESTION REVIEW & APPROVAL                              */}
        {/* ========================================================================= */}
        {isDossierWorkspace && activeTab === 'HITL' && (() => {
          const pendingItems = hitlItems.filter((it) => it.status === 'PENDING');
          const approvedItems = hitlItems.filter((it) => it.status === 'APPROVED');
          const visibleHitlItems =
            hitlStatusFilter === 'PENDING'
              ? pendingItems
              : hitlStatusFilter === 'APPROVED'
              ? approvedItems
              : hitlItems;

          return (
          <div className="bg-white rounded-2xl border-2 border-slate-200 shadow-sm p-5 sm:p-7 flex flex-col gap-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-[#750715] flex items-center gap-2">
                  <BrainCircuit className="w-6 h-6 text-[#B90E23]" />
                  <span>Câu hỏi cần rà soát</span>
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 font-medium">
                  Phạm vi địa bàn: <strong>{ward.name}</strong> • Câu đã duyệt chỉ mở chế độ xem lại, không ghi đè.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <span className="px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
                  {pendingHitlCount} câu chờ duyệt
                </span>
                <span className="px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                  {approvedItems.length} đã duyệt
                </span>
                <button
                  type="button"
                  onClick={() => void loadHitlQueue()}
                  disabled={hitlLoading}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${hitlLoading ? 'animate-spin' : ''}`} />
                  <span>Tải lại</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { key: 'PENDING', label: `Chờ duyệt (${pendingItems.length})` },
                  { key: 'APPROVED', label: `Đã duyệt (${approvedItems.length})` },
                  { key: 'ALL', label: `Tất cả (${hitlItems.length})` },
                ] as const
              ).map((tabOption) => {
                const active = hitlStatusFilter === tabOption.key;
                return (
                  <button
                    key={tabOption.key}
                    type="button"
                    onClick={() => setHitlStatusFilter(tabOption.key)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                      active
                        ? 'bg-[#0F2942] text-white border-[#0F2942]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {tabOption.label}
                  </button>
                );
              })}
            </div>

            {hitlError && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs sm:text-sm text-rose-900 flex items-center justify-between gap-3"
              >
                <span>{hitlError}</span>
                <button
                  type="button"
                  onClick={() => void loadHitlQueue()}
                  className="px-3 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-bold shrink-0 cursor-pointer"
                >
                  Thử lại
                </button>
              </div>
            )}

            {/* List of Items */}
            <div className="grid grid-cols-1 gap-3.5">
              {visibleHitlItems.map((item) => {
                const isApproved = item.status === 'APPROVED';
                return (
                  <div
                    key={item.id}
                    className={`p-5 rounded-2xl border-2 transition-all cursor-pointer hover:border-[#B90E23] flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      isApproved ? 'bg-slate-50 border-slate-200' : 'bg-white border-slate-200 shadow-xs'
                    }`}
                    onClick={() => setSelectedHitlItem(item)}
                  >
                    <div className="flex flex-col gap-2 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5 text-xs sm:text-sm">
                        <span className="font-mono font-extrabold text-[#750715] bg-rose-50 px-2.5 py-1 rounded-md border border-rose-200">
                          {item.id}
                        </span>
                        <span className="text-slate-700 font-extrabold flex items-center gap-1.5 truncate">
                          <BookOpen className="w-4 h-4 text-[#B90E23] shrink-0" />
                          {item.candidateProcedureName}
                        </span>
                      </div>

                      <p className="text-base sm:text-lg font-bold text-slate-900 line-clamp-2">
                        "{item.query}"
                      </p>
                      <span className="text-xs text-slate-500 font-medium">
                        Gửi lúc: {item.createdAt} • Địa bàn: {item.wardName}
                        {isApproved && item.resolvedBy ? ` • Đã duyệt bởi: ${item.resolvedBy}` : ''}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <span
                        className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-extrabold ${
                          isApproved
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : 'bg-amber-100 text-amber-900 border border-amber-300'
                        }`}
                      >
                        {isApproved ? 'Đã duyệt' : 'Chờ duyệt'}
                      </span>

                      <button
                        type="button"
                        onClick={() => setSelectedHitlItem(item)}
                        className="px-4 py-2.5 rounded-xl bg-[#B90E23] hover:bg-[#8F0A1B] text-white text-xs sm:text-sm font-extrabold transition active:scale-95 cursor-pointer flex items-center gap-1.5 shadow-xs"
                      >
                        <span>{isApproved ? 'Xem lại' : 'Duyệt trả lời'}</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {!hitlLoading && visibleHitlItems.length === 0 && (
                <div className="p-10 text-center text-slate-500 text-base font-medium">
                  {hitlStatusFilter === 'PENDING'
                    ? 'Hiện không có câu hỏi nào đang chờ cán bộ giải đáp trong địa bàn.'
                    : 'Không có mục nào trong bộ lọc hiện tại.'}
                </div>
              )}
            </div>
          </div>
          );
        })()}

        {/* ========================================================================= */}
        {/* MODULE 3: UNIFIED DOSSIER AUDIT WORKSPACE (SƠ DUYỆT TẬP TRUNG TẠI CHỖ)    */}
        {/* ========================================================================= */}
        {isDossierWorkspace && activeTab === 'FORMS' && (
          <div className="bg-white rounded-2xl border-2 border-slate-200 shadow-sm p-5 sm:p-7 flex flex-col gap-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-[#750715] flex items-center gap-2">
                  <FileCheck2 className="w-6 h-6 text-[#B90E23]" />
                  <span>Hàng đợi hồ sơ</span>
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 font-medium">
                  Mở hồ sơ để kiểm tra bản gửi hoặc xem nội dung người dân vừa bổ sung.
                </p>
              </div>

              {/* Status Filter Pills */}
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    ...(['PENDING', 'SUPPLEMENTED', 'ALL'] as const),
                    'SUPPLEMENT_REQUIRED',
                    'IN_PROGRESS',
                    'COMPLETED',
                  ] as const
                ).map((st) => {
                  const labelMap: Record<DossierStatusFilter, string> = {
                    PENDING: `Cần kiểm tra (${dossierCounts.PENDING})`,
                    SUPPLEMENTED: `Vừa bổ sung (${dossierCounts.SUPPLEMENTED})`,
                    SUPPLEMENT_REQUIRED: `Cần bổ sung (${dossierCounts.SUPPLEMENT_REQUIRED})`,
                    IN_PROGRESS: `Đang xử lý (${dossierCounts.IN_PROGRESS})`,
                    COMPLETED: `Hoàn tất (${dossierCounts.COMPLETED})`,
                    ALL: `Tất cả (${dossierCounts.ALL})`,
                  };
                  return (
                    <button
                      key={st}
                      type="button"
                      data-testid={`dossier-status-tab-${st.toLowerCase()}`}
                      onClick={() => setDossierFilter(st)}
                      className={`px-3 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                        st === 'ALL' ? 'order-last' : ''
                      } ${
                        dossierFilter === st
                          ? 'bg-[#B90E23] text-white shadow-xs'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {labelMap[st]}
                    </button>
                  );
                })}
              </div>
            </div>

            {dossierLoadError && (
              <p role="alert" className="text-sm text-red-800">
                Chưa tải được danh sách hồ sơ.{' '}
                <button type="button" className="font-semibold underline" onClick={() => setDossierReload((revision) => revision + 1)}>Tải lại</button>
              </p>
            )}
            {/* Search & Filter / Sort Toolbar */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3 bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5">
                <Search className="w-5 h-5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={dossierSearch}
                  onChange={(e) => setDossierSearch(e.target.value)}
                  placeholder="Tìm họ tên, số CCCD, mã hồ sơ hoặc loại thủ tục..."
                  className="w-full bg-transparent text-sm sm:text-base text-slate-800 font-medium focus:outline-none"
                />
                {dossierSearch && (
                  <button
                    type="button"
                    onClick={() => setDossierSearch('')}
                    className="text-xs sm:text-sm text-slate-500 hover:text-slate-800 font-bold cursor-pointer"
                  >
                    Xóa
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <select
                    aria-label="Lọc theo thời gian"
                    data-testid="dossier-time-filter"
                    value={dossierTimeFilter}
                    onChange={(e) => setDossierTimeFilter(e.target.value as DossierTimeFilter)}
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 focus:outline-none focus:border-[#B90E23]"
                  >
                    <option value="ALL">Mọi thời gian</option>
                    <option value="TODAY">Hôm nay</option>
                    <option value="LAST_7_DAYS">7 ngày qua</option>
                    <option value="LAST_30_DAYS">30 ngày qua</option>
                  </select>

                  <select
                    aria-label="Lọc theo loại thủ tục"
                    data-testid="dossier-type-filter"
                    value={dossierFormTypeFilter}
                    onChange={(e) => setDossierFormTypeFilter(e.target.value as DossierFormTypeFilter)}
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 focus:outline-none focus:border-[#B90E23]"
                  >
                    <option value="ALL">Tất cả thủ tục</option>
                    <option value="Khai sinh">Khai sinh</option>
                    <option value="Kết hôn">Kết hôn</option>
                    <option value="Bảo trợ">Bảo trợ</option>
                    <option value="CT01">CT01</option>
                  </select>

                  <select
                    aria-label="Sắp xếp hồ sơ"
                    data-testid="dossier-sort-select"
                    value={dossierSort}
                    onChange={(e) => setDossierSort(e.target.value as DossierSortMode)}
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 focus:outline-none focus:border-[#B90E23]"
                  >
                    <option value="NEWEST">Mới nhất trước</option>
                    <option value="OLDEST">Cũ nhất trước</option>
                    <option value="RECENTLY_UPDATED">Cập nhật gần nhất</option>
                    <option value="SUPPLEMENTED_FIRST">Ưu tiên vừa bổ sung</option>
                    <option value="SLA_ASC">Sắp đến hạn SLA</option>
                  </select>
                </div>

                <div className="flex items-center gap-3 ml-auto">
                  <span data-testid="dossier-filter-count" className="text-xs sm:text-sm font-semibold text-slate-600">
                    Hiển thị {filteredDossiers.length} / {dossiers.length} hồ sơ
                  </span>
                  {hasCustomDossierFilters && (
                    <button
                      type="button"
                      data-testid="dossier-reset-filters"
                      onClick={resetDossierFilters}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 transition cursor-pointer"
                    >
                      Đặt lại bộ lọc
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Dossiers Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-800">
                <thead className="bg-slate-100/80 border-b border-slate-200 text-xs sm:text-sm font-extrabold text-slate-700 uppercase tracking-wider">
                  <tr>
                    <th className="p-4 sm:p-5">Mã Hồ Sơ</th>
                    <th className="p-4 sm:p-5">Người Nộp</th>
                    <th className="p-4 sm:p-5">Thủ Tục</th>
                    <th className="p-4 sm:p-5">Số CCCD</th>
                    <th className="p-4 sm:p-5 text-center">Kiểm Tra AI</th>
                    <th className="p-4 sm:p-5 text-right">Thao Tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredDossiers.map((d) => (
                    <tr
                      key={d.id}
                      className="hover:bg-amber-50/40 transition"
                    >
                      <td className="p-4 sm:p-5 font-mono font-extrabold text-[#750715] text-sm sm:text-base">
                        {d.id}
                        <span className="block text-xs font-sans text-slate-500 font-semibold">{d.submittedAt}</span>
                        {d.updatedAtIso && d.updatedAtIso !== d.createdAtIso && (
                          <span className="block text-[11px] font-sans text-blue-700 font-medium">
                            Cập nhật: {new Date(d.updatedAtIso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}{' '}
                            {new Date(d.updatedAtIso).toLocaleDateString('vi-VN')}
                          </span>
                        )}
                      </td>
                      <td className="p-4 sm:p-5 font-extrabold text-base text-slate-900">
                        {d.citizenName}
                      </td>
                      <td className="p-4 sm:p-5">
                        <span className="font-extrabold text-slate-800 block text-sm sm:text-base">{d.procedure}</span>
                        <span className="text-xs text-slate-500 font-semibold">Mẫu: {d.formType}</span>
                      </td>
                      <td className="p-4 sm:p-5 font-mono text-sm font-bold text-slate-700">
                        {d.cccd}
                      </td>
                      <td className="p-4 sm:p-5 text-center">
                        {(d.rawStatus || '').toUpperCase() === 'SUPPLEMENTED' ? (
                          <span className="px-3 py-1.5 rounded-full text-xs sm:text-sm font-extrabold bg-blue-100 text-blue-800 border border-blue-300 inline-flex items-center gap-1.5">
                            Vừa bổ sung
                          </span>
                        ) : d.status === 'VALID' ? (
                          <span className="px-3 py-1.5 rounded-full text-xs sm:text-sm font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300 inline-flex items-center gap-1.5">
                            <Check className="w-4 h-4 text-emerald-700" /> Hợp lệ
                          </span>
                        ) : d.status === 'HAS_ERRORS' ? (
                          <span className="px-3 py-1.5 rounded-full text-xs sm:text-sm font-extrabold bg-red-100 text-red-800 border border-red-300 inline-flex items-center gap-1.5">
                            <AlertTriangle className="w-4 h-4 text-red-700" /> {d.rawStatus === 'SUPPLEMENT_REQUIRED' ? 'Cần bổ sung' : 'Đã từ chối'}
                          </span>
                        ) : (
                          <span className="px-3 py-1.5 rounded-full text-xs sm:text-sm font-extrabold bg-amber-100 text-amber-900 border border-amber-300 inline-flex items-center gap-1.5">
                            {d.rawStatus === 'PENDING' ? 'Chờ kiểm tra' : getDossierStatusLabelVi(d.rawStatus, d.receiptVerified)}
                          </span>
                        )}
                      </td>
                      <td className="p-4 sm:p-5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setDossierReviewError(null);
                            setOfficerCustomNote('');
                            setSelectedDossier(d);
                          }}
                          className="px-4 py-2 rounded-xl bg-[#B90E23] hover:bg-[#8F0A1B] text-white text-xs sm:text-sm font-extrabold transition active:scale-95 cursor-pointer inline-flex items-center gap-1.5 ml-auto shadow-sm"
                        >
                          <span>Mở hồ sơ</span>
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}

                  {filteredDossiers.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-10 text-center text-slate-500 text-base font-medium">
                        {dossierLoading ? 'Đang tải hồ sơ…' : dossierLoadError ? 'Danh sách hồ sơ chưa được cập nhật.' : 'Không có hồ sơ phù hợp.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* MODULE 4: INCIDENT MAP                                                    */}
        {/* ========================================================================= */}
        {isIncidentWorkspace && activeTab === 'MAP' && (
          <div className="bg-white rounded-2xl border-2 border-slate-200 shadow-sm p-5 sm:p-7 flex flex-col gap-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <span className="text-base sm:text-lg font-extrabold text-[#750715] flex items-center gap-2">
                <Radio className="w-5 h-5 text-red-500 animate-pulse shrink-0" />
                <span>Bản đồ Sự Cố Tại {ward.name}</span>
              </span>
              <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm font-bold text-slate-700">
                <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-50 border border-red-200 text-red-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-600" /> Khẩn cấp
                </span>
                <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Trung bình
                </span>
                <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" /> Đã xử lý
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (mapInstanceRef.current) {
                      mapInstanceRef.current.invalidateSize({ animate: false });
                      mapInstanceRef.current.flyTo([ward.lat, ward.lon], 15, { duration: 0.8 });
                    }
                  }}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-extrabold text-slate-800 flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                  title="Định tâm lại bản đồ về trụ sở UBND"
                >
                  <MapPin className="w-4 h-4 text-[#B90E23]" />
                  <span>Về Trung Tâm Xã</span>
                </button>
                <button
                  type="button"
                  onClick={handleRebuildGeoIndex}
                  disabled={geoSyncing}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-extrabold text-slate-800 flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                  title="Làm mới dữ liệu vị trí sự cố trên bản đồ"
                >
                  <RefreshCw className={`w-4 h-4 text-slate-600 ${geoSyncing ? 'animate-spin' : ''}`} />
                  <span>{geoSyncing ? 'Đang tải...' : 'Làm Mới'}</span>
                </button>
              </div>
            </div>
            <div className="w-full h-[520px] rounded-2xl overflow-hidden border-2 border-slate-200 relative z-1 shadow-inner bg-slate-100">
              <div ref={mapContainerRef} className="w-full h-full" />
              {tilesUnavailable && (
                <p role="status" className="pointer-events-none absolute bottom-8 left-3 z-[1000] max-w-[calc(100%-4rem)] rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-950 shadow">
                  Nền bản đồ tạm thời không tải được. Các vị trí đã lưu vẫn hiển thị.
                </p>
              )}
            </div>
          </div>
        )}
      </div>


      <OfficerDashboardDrawers
        ward={ward}
        selectedIncident={isIncidentWorkspace ? selectedIncident : null}
        setSelectedIncident={setSelectedIncident}
        updateIncidentStatus={updateIncidentStatus}
        onRefreshIncident={refreshIncidentDetail}
        incidentRefreshing={incidentDetailRefreshing}
        selectedHitlItem={isDossierWorkspace ? selectedHitlItem : null}
        setSelectedHitlItem={setSelectedHitlItem}
        draftAnswers={draftAnswers}
        setDraftAnswers={setDraftAnswers}
        resolvingId={resolvingId}
        handleApproveHitl={handleApproveHitl}
        selectedDossier={isDossierWorkspace ? selectedDossier : null}
        setSelectedDossier={(dossier) => {
          setDossierReviewError(null);
          setSelectedDossier(dossier);
        }}
        dossierReviewSaving={dossierReviewSaving}
        dossierReviewError={dossierReviewError}
        vaultStatus={vaultStatus}
        vaultTokenConsumed={vaultTokenConsumed}
        showVaultScan={showVaultScan}
        vaultLoading={vaultLoading}
        handleCloseVaultDocument={handleCloseVaultDocument}
        handleOpenVaultDocument={handleOpenVaultDocument}
        consumedVaultTokens={consumedVaultTokens}
        vaultImageBlobUrl={vaultImageBlobUrl}
        vaultDocumentIsPdf={vaultDocumentIsPdf}
        vaultError={vaultError}
        officerCustomNote={officerCustomNote}
        setOfficerCustomNote={setOfficerCustomNote}
        handleApproveDossier={handleApproveDossier}
        handleRequestSupplement={handleRequestSupplement}
        handleTransitionDossierStatus={handleTransitionDossierStatus}
      />
    </div>
  );
};

export default PerWardDashboard;
