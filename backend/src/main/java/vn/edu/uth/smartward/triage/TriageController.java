package vn.edu.uth.smartward.triage;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import vn.edu.uth.smartward.common.ApiResponse;
import vn.edu.uth.smartward.common.BusinessException;
import vn.edu.uth.smartward.common.ClientIpResolver;
import vn.edu.uth.smartward.common.ErrorCode;
import vn.edu.uth.smartward.common.RedisRateLimiter;
import vn.edu.uth.smartward.security.OfficerAuthService.OfficerPrincipal;
import vn.edu.uth.smartward.security.OfficerDeskAuthorization;
import vn.edu.uth.smartward.triage.dto.CivicReportRequest;
import vn.edu.uth.smartward.triage.dto.CivicReportResponse;
import vn.edu.uth.smartward.triage.dto.IssueClusterDto;

import java.util.List;
import java.util.Locale;

/**
 * REST Controller for Civic Incident Reporting and Spatial-Semantic Triage.
 */
@Slf4j
@RestController
@RequestMapping("/api/v1/issues")
@Tag(name = "Civic Triage", description = "Phân luồng và Gom cụm Phản ánh Hiện trường Đô thị 2 Pha (Redis GEO + pgvector)")
public class TriageController {

    private final TwoStageTriageService triageService;
    private final IncidentPhotoService incidentPhotoService;
    private final RedisRateLimiter rateLimiter;
    private final ClientIpResolver clientIpResolver;
    private final vn.edu.uth.smartward.notification.PushNotificationService pushNotificationService;

    @Autowired
    public TriageController(TwoStageTriageService triageService,
                            @Autowired(required = false) IncidentPhotoService incidentPhotoService,
                            @Autowired(required = false) RedisRateLimiter rateLimiter,
                            @Autowired(required = false) ClientIpResolver clientIpResolver,
                            @Autowired(required = false) vn.edu.uth.smartward.notification.PushNotificationService pushNotificationService) {
        this.triageService = triageService;
        this.incidentPhotoService = incidentPhotoService;
        this.rateLimiter = rateLimiter;
        this.clientIpResolver = clientIpResolver != null ? clientIpResolver : new ClientIpResolver();
        this.pushNotificationService = pushNotificationService;
    }

    public TriageController(TwoStageTriageService triageService,
                            IncidentPhotoService incidentPhotoService,
                            RedisRateLimiter rateLimiter,
                            ClientIpResolver clientIpResolver) {
        this(triageService, incidentPhotoService, rateLimiter, clientIpResolver, null);
    }

    public TriageController(TwoStageTriageService triageService) {
        this(triageService, null, null, new ClientIpResolver(), null);
    }

    @PostMapping("/report")
    @Operation(
            summary = "Gửi phản ánh hiện trường (Hạ tầng, Ngập nước, Rác thải, Chiếu sáng)",
            description = "Tiếp nhận phản ánh từ công dân, kích hoạt Pha 1 (Lọc không gian Redis GEO trong bán kính R mét) " +
                          "và Pha 2 (So khớp nghiệp vụ cùng lĩnh vực & đo độ tương đồng Cosine ngữ nghĩa >= tau). " +
                          "Tự động gộp phản ánh trùng lặp vào cụm sẵn có hoặc khởi tạo cụm sự cố mới."
    )
    @ApiResponses(value = {
            @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "200", description = "Tiếp nhận và phân luồng thành công"),
            @io.swagger.v3.oas.annotations.responses.ApiResponse(responseCode = "422", description = "Dữ liệu phản ánh không hợp lệ (tọa độ ngoài phạm vi, thiếu mô tả)")
    })
    public ResponseEntity<ApiResponse<CivicReportResponse>> reportIssue(
            @Valid @RequestBody CivicReportRequest request,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey) {

        double coarseLat = request.getLatitude() != null ? request.getLatitude().doubleValue() : 0.0;
        double coarseLon = request.getLongitude() != null ? request.getLongitude().doubleValue() : 0.0;
        log.info("Received civic issue report: category='{}', coarseCoords=[{}, {}]",
                request.getCategory(),
                String.format(Locale.US, "%.3f", coarseLat),
                String.format(Locale.US, "%.3f", coarseLon));

        if (incidentPhotoService == null) {
            throw new BusinessException(ErrorCode.STORAGE_UNAVAILABLE, "Dịch vụ lưu trữ ảnh hiện trường chưa sẵn sàng.");
        }
        var keys = request.getPhotoKeys();
        if (keys == null || keys.isEmpty()) {
            incidentPhotoService.requireUploadedPhoto(request.getImageUrl(), request.getWardCode());
        } else {
            keys.forEach(key -> incidentPhotoService.requireUploadedPhoto(key, request.getWardCode()));
        }
        CivicReportResponse response = (idempotencyKey != null && !idempotencyKey.isBlank())
                ? triageService.processReport(request, idempotencyKey.trim())
                : triageService.processReport(request);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    @PostMapping(value = "/photos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Tải ảnh hiện trường sự cố (JPEG/PNG/WebP <= 5MB, <= 4096px, tự động bóc sạch EXIF GPS/thiết bị)")
    public ResponseEntity<ApiResponse<IncidentPhotoService.UploadedPhotoResult>> uploadIncidentPhoto(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "wardCode", required = false) String wardCode,
            @RequestHeader(value = "X-Session-Id", required = false) String sessionId,
            HttpServletRequest httpRequest) {
        if (incidentPhotoService == null) {
            throw new BusinessException(ErrorCode.STORAGE_UNAVAILABLE, "Dịch vụ lưu trữ ảnh hiện trường chưa sẵn sàng.");
        }
        if (rateLimiter != null) {
            String clientIp = clientIpResolver.resolve(httpRequest);
            if (!rateLimiter.allowVaultUpload(clientIp, sessionId)) {
                throw new BusinessException(ErrorCode.RATE_LIMIT_EXCEEDED,
                        "Bạn đã vượt quá giới hạn tải ảnh hiện trường. Vui lòng thử lại sau ít phút.");
            }
        }
        IncidentPhotoService.UploadedPhotoResult result = incidentPhotoService.uploadPhoto(file, wardCode);
        return ResponseEntity.ok(ApiResponse.ok("Tải ảnh hiện trường thành công (đã loại bỏ siêu dữ liệu EXIF).", result));
    }

    @GetMapping("/officer/photos/{photoKey}")
    @Operation(summary = "Xem ảnh hiện trường sự cố dành cho Cán bộ UBND đúng xã (SEC-09, hỗ trợ xem nhiều lần)")
    public ResponseEntity<byte[]> viewOfficerIncidentPhoto(
            @PathVariable("photoKey") String photoKey,
            HttpServletRequest httpRequest) {
        if (incidentPhotoService == null) {
            throw new BusinessException(ErrorCode.STORAGE_UNAVAILABLE, "Dịch vụ lưu trữ ảnh hiện trường chưa sẵn sàng.");
        }
        OfficerPrincipal principal = (OfficerPrincipal) httpRequest.getAttribute("officerPrincipal");
        OfficerDeskAuthorization.requireIncidentDesk(principal);
        IncidentPhotoService.OfficerPhotoResource resource = incidentPhotoService.loadPhotoForOfficer(photoKey, principal);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(resource.contentType()))
                .header(HttpHeaders.CACHE_CONTROL, "private, max-age=300")
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + resource.photoKey() + "\"")
                .body(resource.bytes());
    }

    @GetMapping("/clusters")
    @Operation(
            summary = "Lấy danh sách cụm sự cố công khai (tọa độ làm tròn 3 chữ số thập phân, ẩn thông tin nhạy cảm)",
            description = "Phục vụ hiển thị cụm sự cố công khai cho người dân; tọa độ được làm tròn 3 chữ số thập phân (%.3f) " +
                          "và loại bỏ hoàn toàn addressText, locationAccuracyM, locationSource."
    )
    public ResponseEntity<ApiResponse<List<IssueClusterDto>>> getClusters(
            @Parameter(description = "Trạng thái cụm sự cố (mặc định: OPEN)")
            @RequestParam(value = "status", defaultValue = "OPEN") String status,

            @Parameter(description = "Lĩnh vực sự cố cần lọc (ROAD_DAMAGE, FLOODING, ENVIRONMENT, LIGHTING_ELECTRICAL, ORDER_SECURITY, TRAFFIC_ACCIDENT)")
            @RequestParam(value = "category", required = false) String category) {

        List<IssueClusterDto> publicClusters = triageService.getActiveClusters(status, category).stream()
                .map(TwoStageTriageService::sanitizeForPublic)
                .toList();
        return ResponseEntity.ok(ApiResponse.ok(publicClusters));
    }

    @GetMapping("/officer/clusters")
    @Operation(
            summary = "Lấy danh sách cụm sự cố chi tiết cho Cán bộ UBND (lọc theo địa bàn xã/phường)",
            description = "Yêu cầu xác thực cán bộ (ROLE_OFFICER). Trả về tọa độ chi tiết, địa chỉ, nguồn vị trí và sai số, " +
                          "chỉ bao gồm các cụm thuộc đơn vị hành chính của cán bộ."
    )
    public ResponseEntity<ApiResponse<List<IssueClusterDto>>> getOfficerClusters(
            @RequestParam(value = "status", defaultValue = "OPEN") String status,
            @RequestParam(value = "category", required = false) String category,
            @RequestParam(value = "wardCode", required = false) String requestedWardCode,
            HttpServletRequest httpRequest) {

        OfficerPrincipal principal = (OfficerPrincipal) httpRequest.getAttribute("officerPrincipal");
        if (principal == null) {
            throw new BusinessException(ErrorCode.UNAUTHORIZED, "Yêu cầu xác thực cán bộ.");
        }
        OfficerDeskAuthorization.requireIncidentDesk(principal);
        if (requestedWardCode != null && !requestedWardCode.isBlank()
                && principal.wardCode() != null && !principal.wardCode().isBlank()
                && !requestedWardCode.trim().equalsIgnoreCase(principal.wardCode().trim())) {
            log.warn("SEC-09: Officer '{}' of ward '{}' attempted cross-ward cluster query for '{}'. Blocking with 403.",
                    principal.badgeId(), principal.wardCode(), requestedWardCode.trim());
            throw new BusinessException(ErrorCode.FORBIDDEN,
                    "SEC-09: Cán bộ thuộc đơn vị " + principal.wardCode() + " không được xem cụm sự cố chi tiết của đơn vị " + requestedWardCode.trim() + ".");
        }

        List<IssueClusterDto> clusters = triageService.getOfficerClusters(status, category, principal.wardCode());
        log.info("Officer '{}' (ward='{}', desk='{}') fetched {} clusters (status='{}')",
                principal.badgeId(), principal.wardCode(), principal.deskScope(), clusters.size(), status);
        return ResponseEntity.ok(ApiResponse.ok(clusters));
    }

    @GetMapping("/officer/clusters/{clusterCode}")
    @Operation(
            summary = "Lấy chi tiết đầy đủ 1 cụm sự cố và từng báo cáo người dân dành cho Cán bộ bàn Sự cố UBND",
            description = "Yêu cầu xác thực cán bộ bàn UBND_INCIDENT đúng địa bàn (SEC-09). Trả về từng báo cáo gốc kèm mô tả, thời điểm, ảnh hiện trường và SĐT người báo."
    )
    public ResponseEntity<ApiResponse<IssueClusterDto>> getOfficerClusterDetail(
            @PathVariable("clusterCode") String clusterCode,
            HttpServletRequest httpRequest) {
        OfficerPrincipal principal = (OfficerPrincipal) httpRequest.getAttribute("officerPrincipal");
        IssueClusterDto detail = triageService.getOfficerClusterDetail(clusterCode, principal);
        return ResponseEntity.ok(ApiResponse.ok(detail));
    }

    @GetMapping("/officer/urgent-alerts")
    @Operation(
            summary = "TASK-080: Lấy danh sách cảnh báo khẩn cho cán bộ trực bàn Sự cố UBND đúng địa bàn",
            description = "Yêu cầu xác thực cán bộ bàn UBND_INCIDENT / ALL_DESKS. Chỉ trả về cảnh báo khẩn thuộc địa bàn của cán bộ, kèm thông tin người đã nhận xử lý."
    )
    public ResponseEntity<ApiResponse<List<vn.edu.uth.smartward.triage.dto.UrgentIncidentAlertDto>>> getOfficerUrgentAlerts(
            HttpServletRequest httpRequest) {
        OfficerPrincipal principal = (OfficerPrincipal) httpRequest.getAttribute("officerPrincipal");
        List<vn.edu.uth.smartward.triage.dto.UrgentIncidentAlertDto> alerts =
                triageService.getUrgentAlertsForOfficer(principal);
        return ResponseEntity.ok(ApiResponse.ok(alerts));
    }

    @PostMapping("/officer/push-token")
    @Operation(
            summary = "TASK-080: Đăng ký Expo Push Token theo địa bàn, bàn sự cố và trạng thái trực ca cho cán bộ UBND"
    )
    public ResponseEntity<ApiResponse<vn.edu.uth.smartward.notification.DeviceRegistrationResponse>> registerOfficerPushToken(
            @Valid @RequestBody vn.edu.uth.smartward.notification.RegisterOfficerPushRequest request,
            HttpServletRequest httpRequest) {
        OfficerPrincipal principal = (OfficerPrincipal) httpRequest.getAttribute("officerPrincipal");
        if (pushNotificationService == null) {
            throw new BusinessException(ErrorCode.INVALID_REQUEST, "Dịch vụ thông báo đẩy chưa sẵn sàng.");
        }
        return ResponseEntity.ok(ApiResponse.ok(pushNotificationService.registerOfficerDevice(request, principal)));
    }

    @PostMapping("/officer/push-token/unregister")
    @Operation(
            summary = "TASK-080: Hủy đăng ký / tắt nhận cảnh báo khẩn khi cán bộ hết ca hoặc đăng xuất"
    )
    public ResponseEntity<ApiResponse<java.util.Map<String, Object>>> unregisterOfficerPushToken(
            @RequestBody(required = false) java.util.Map<String, String> payload,
            HttpServletRequest httpRequest) {
        OfficerPrincipal principal = (OfficerPrincipal) httpRequest.getAttribute("officerPrincipal");
        if (pushNotificationService == null) {
            return ResponseEntity.ok(ApiResponse.ok(java.util.Map.of("unregistered", false)));
        }
        String token = payload != null ? payload.get("expoPushToken") : null;
        boolean ok = pushNotificationService.unregisterOfficerDevice(token, principal);
        return ResponseEntity.ok(ApiResponse.ok(java.util.Map.of("unregistered", ok)));
    }

    @PostMapping("/clusters/rebuild-index")
    @Operation(
            summary = "Đồng bộ và phục hồi chỉ mục không gian Redis GEO từ PostgreSQL",
            description = "Nạp lại toàn bộ tọa độ các cụm sự cố đang hoạt động (OPEN, IN_PROGRESS) trong 72 giờ gần nhất từ PostgreSQL lên Redis GEO " +
                          "nhằm đảm bảo khả năng chịu lỗi (Fault Tolerance) khi Redis khởi động lại."
    )
    public ResponseEntity<ApiResponse<java.util.Map<String, Object>>> rebuildSpatialIndex() {
        int count = triageService.warmUpSpatialIndexFromDatabase();
        return ResponseEntity.ok(ApiResponse.ok(java.util.Map.of(
                "reindexedClusters", count,
                "status", "SYNCHRONIZED"
        )));
    }

    @GetMapping("/track")
    @Operation(
            summary = "Tra cứu tiến độ xử lý phản ánh hiện trường dành cho người dân",
            description = "Cho phép công dân tra cứu bằng mã phản ánh (RPT_...) hoặc mã cụm sự cố (CLUST_...) để xem đơn vị phụ trách, kết quả xử lý và lịch sử cập nhật từ UBND."
    )
    public ResponseEntity<ApiResponse<IssueClusterDto>> trackCitizenIncident(
            @RequestParam("code") String code) {
        IssueClusterDto tracked = triageService.trackIncidentForCitizen(code);
        return ResponseEntity.ok(ApiResponse.ok(tracked));
    }

    @PatchMapping("/clusters/{clusterCode}/status")
    @Operation(
            summary = "Cập nhật trạng thái, phân công xử lý, ghi nhiều cuộc gọi liên hệ, cập nhật tiến độ, hoàn tất hoặc mở lại sự cố",
            description = "Yêu cầu cán bộ bàn Sự cố UBND (UBND_INCIDENT / ALL_DESKS). Hỗ trợ TASK-073 & TASK-074 kèm kiểm tra expectedVersion (409 CONFLICT)."
    )
    public ResponseEntity<ApiResponse<IssueClusterDto>> updateClusterStatus(
            @PathVariable("clusterCode") String clusterCode,
            @RequestBody(required = false) vn.edu.uth.smartward.triage.dto.ClusterHandlingUpdateRequest body,
            jakarta.servlet.http.HttpServletRequest httpRequest) {
        vn.edu.uth.smartward.security.OfficerAuthService.OfficerPrincipal principal =
                (vn.edu.uth.smartward.security.OfficerAuthService.OfficerPrincipal) httpRequest.getAttribute("officerPrincipal");
        OfficerDeskAuthorization.requireIncidentDesk(principal);
        if (principal != null) {
            log.info("SEC-09: Officer '{}' from ward '{}' updating cluster '{}' (actionType='{}', status='{}')",
                    principal.badgeId(), principal.wardCode(), clusterCode,
                    body != null ? body.getActionType() : null,
                    body != null ? body.getStatus() : null);
        }
        IssueClusterDto updated = triageService.handleClusterUpdate(clusterCode, body, principal);
        return ResponseEntity.ok(ApiResponse.ok(updated));
    }
}
