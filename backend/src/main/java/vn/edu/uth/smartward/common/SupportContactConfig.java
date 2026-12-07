package vn.edu.uth.smartward.common;

import jakarta.annotation.PostConstruct;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * Cấu hình thông tin liên hệ hỗ trợ công dân (tổng đài, Bộ phận Một cửa).
 * Nguồn mặc định 18001096: Tổng đài hỗ trợ Cổng Dịch vụ công Quốc gia (dichvucong.gov.vn, Văn phòng Chính phủ).
 */
@Component
@ConfigurationProperties(prefix = "smartward.support")
@Getter
@Setter
public class SupportContactConfig {

    public static final String DEFAULT_HOTLINE = "18001096";
    public static final String DEFAULT_HOTLINE_SOURCE =
            "Cổng Dịch vụ công Quốc gia (dichvucong.gov.vn, Văn phòng Chính phủ)";
    public static final String DEFAULT_ONE_STOP_OFFICE_LABEL =
            "Bộ phận Tiếp nhận và Trả kết quả (Một cửa)";

    private static volatile String activeHotline = DEFAULT_HOTLINE;
    private static volatile String activeOfficeLabel = DEFAULT_ONE_STOP_OFFICE_LABEL;
    private static volatile String activeHotlineSource = DEFAULT_HOTLINE_SOURCE;

    private String hotline = DEFAULT_HOTLINE;
    private String hotlineLabel = "Tổng đài " + DEFAULT_HOTLINE;
    private String hotlineSource = DEFAULT_HOTLINE_SOURCE;
    private String oneStopOfficeLabel = DEFAULT_ONE_STOP_OFFICE_LABEL;

    @PostConstruct
    void syncStaticAccessors() {
        activeHotline = (hotline != null && !hotline.isBlank()) ? hotline.trim() : DEFAULT_HOTLINE;
        activeOfficeLabel = (oneStopOfficeLabel != null && !oneStopOfficeLabel.isBlank())
                ? oneStopOfficeLabel.trim()
                : DEFAULT_ONE_STOP_OFFICE_LABEL;
        activeHotlineSource = (hotlineSource != null && !hotlineSource.isBlank())
                ? hotlineSource.trim()
                : DEFAULT_HOTLINE_SOURCE;
    }

    public static String getActiveHotline() {
        return activeHotline;
    }

    public static String getActiveOfficeLabel() {
        return activeOfficeLabel;
    }

    public static String getActiveHotlineSource() {
        return activeHotlineSource;
    }
}
