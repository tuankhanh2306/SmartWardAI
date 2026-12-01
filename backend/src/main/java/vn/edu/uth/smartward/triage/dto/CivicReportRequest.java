package vn.edu.uth.smartward.triage.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.*;
import lombok.*;
import vn.edu.uth.smartward.triage.IncidentPhotoService;

import java.math.BigDecimal;
import java.util.List;

/**
 * Citizen civic incident report payload with GPS location and text description.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonIgnoreProperties(ignoreUnknown = true)
@Schema(description = "Yêu cầu gửi phản ánh hiện trường cấp phường/xã")
public class CivicReportRequest {

    @NotBlank(message = "Danh mục sự cố không được để trống")
    @Pattern(regexp = "(?i)ROAD_DAMAGE|ROAD|INFRASTRUCTURE|FLOODING|FLOOD|LIGHTING_ELECTRICAL|LIGHTING|ELECTRICAL|ENVIRONMENT|GARBAGE|SANITATION|ORDER_SECURITY|SECURITY|PUBLIC_ORDER|TRAFFIC_ACCIDENT|TRAFFIC|ACCIDENT", message = "Danh mục sự cố không hợp lệ")
    @Schema(description = "Danh mục sự cố (ROAD_DAMAGE, FLOODING, ENVIRONMENT, LIGHTING_ELECTRICAL, ORDER_SECURITY, TRAFFIC_ACCIDENT)", example = "ROAD_DAMAGE")
    private String category;

    @NotBlank(message = "Mô tả chi tiết sự cố không được để trống")
    @Size(min = 10, max = 2000, message = "Mô tả cần từ 10 đến 2000 ký tự")
    @Schema(description = "Mô tả chi tiết hiện trường sự cố của công dân", example = "Đoạn trước số 15 Võ Oanh có ổ gà khá sâu, trời mưa đọng nước rất dễ té ngã xe máy.")
    private String description;

    @NotNull(message = "Tọa độ vĩ độ (Latitude) không được để trống")
    @DecimalMin(value = "-90.0", message = "Vĩ độ không hợp lệ")
    @DecimalMax(value = "90.0", message = "Vĩ độ không hợp lệ")
    @Schema(description = "Tọa độ vĩ độ WGS84", example = "10.8035600")
    private BigDecimal latitude;

    @NotNull(message = "Tọa độ kinh độ (Longitude) không được để trống")
    @DecimalMin(value = "-180.0", message = "Kinh độ không hợp lệ")
    @DecimalMax(value = "180.0", message = "Kinh độ không hợp lệ")
    @Schema(description = "Tọa độ kinh độ WGS84", example = "106.7142160")
    private BigDecimal longitude;

    @Schema(description = "Đường dẫn hình ảnh chụp hiện trường (tùy chọn)", example = "https://minio.smartward.vn/photos/pothole.jpg")
    private String imageUrl;

    @Size(max = 3, message = "Mỗi phản ánh hiện trường chỉ đính kèm tối đa 3 ảnh")
    @Schema(description = "Danh sách tối đa 3 mã ảnh hiện trường đã tải lên POST /api/v1/issues/photos")
    private List<String> photoKeys;

    @com.fasterxml.jackson.annotation.JsonIgnore
    @AssertTrue(message = "Vui lòng đính kèm ít nhất một ảnh hiện trường hợp lệ")
    public boolean isIncidentPhotoAttached() {
        if (photoKeys == null || photoKeys.isEmpty()) {
            return IncidentPhotoService.isValidPhotoKey(imageUrl);
        }
        return photoKeys.stream().allMatch(IncidentPhotoService::isValidPhotoKey);
    }

    @Schema(description = "Số điện thoại người dân báo tin khẩn để người giám sát liên hệ", example = "0918234567")
    private String reporterPhone;

    @Schema(description = "Địa chỉ hiện trường từ ô vị trí (sau khi quét GPS và chỉnh sửa tay)", example = "Số 18 Đường Phan Văn Vàng, Phường Châu Đốc, Tỉnh An Giang")
    private String addressText;

    @Schema(description = "Mã đơn vị hành chính cấp xã/phường tiếp nhận theo vị trí", example = "AG_P_CHAUDOC")
    private String wardCode;

    @Schema(description = "Tên đơn vị hành chính cấp xã/phường tiếp nhận theo vị trí", example = "Phường Châu Đốc")
    private String wardName;

    @Schema(description = "Độ chính xác định vị GPS theo mét (accuracy > 100m cần cảnh báo kiểm tra)", example = "15.0")
    private Double locationAccuracyM;

    @Schema(description = "Nguồn gốc xác định tọa độ ('gps' | 'manual_pin')", example = "gps")
    private String locationSource;
}
